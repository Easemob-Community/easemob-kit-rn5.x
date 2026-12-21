/**
 * src/data/DataLayer.ts
 *
 * emkit 内存数据层：统一维护会话、消息窗口、联系人、好友申请、群组、群成员与用户资料。
 * 所有写入按主键幂等合并，每次变更同步推送快照给订阅方。
 *
 * 主键约定（遵循 docs/data-layer.md）：
 * - 会话：`${type}:${conversationId}`
 * - 消息：`messageId`（发送中为本地 id，确认后替换为服务端 id，`localId` 作为别名关联）
 * - 联系人/用户：`userId`
 * - 好友申请：`userId`（同一人多次申请保留最新一条）
 * - 群组：`groupId`
 * - 群成员：`${groupId}:${userId}`
 */

import {
  ChatThreadInfo,
  ContactRequest,
  ContactRequestStatus,
  Conversation,
  ConversationType,
  Group,
  GroupMember,
  Message,
  MessageStatus,
  PinnedMessageInfo,
  ReactionItem,
  TranslationResult,
  User,
} from '../core/models';

/** 每个会话默认维护的消息窗口大小 */
export const DEFAULT_WINDOW_SIZE = 20;

/** 消息排序：sending 排最后；其余按 timestamp 升序，同毫秒按 messageId 字典序 */
function msgSort(a: Message, b: Message): number {
  if (a.status === MessageStatus.Sending && b.status !== MessageStatus.Sending) return 1;
  if (a.status !== MessageStatus.Sending && b.status === MessageStatus.Sending) return -1;
  const dt = a.timestamp - b.timestamp;
  if (dt !== 0) return dt;
  return a.messageId < b.messageId ? -1 : a.messageId > b.messageId ? 1 : 0;
}

/** 会话排序：置顶优先，其次按 lastMessageAt 降序 */
function convSort(a: Conversation, b: Conversation): number {
  if (a.isPinned !== b.isPinned) {
    return a.isPinned ? -1 : 1;
  }
  return b.lastMessageAt - a.lastMessageAt;
}

/** 好友申请排序：按申请时间戳降序 */
function requestSort(a: ContactRequest, b: ContactRequest): number {
  return b.timestamp - a.timestamp;
}

export class DataLayer {
  /** 会话存储：convKey -> Conversation */
  private _convStore = new Map<string, Conversation>();

  /** 消息窗口：convKey -> 排序后的 Message[] */
  private _windows = new Map<string, Message[]>();

  /** 联系人存储：userId -> User */
  private _contacts = new Map<string, User>();

  /** 好友申请存储：userId -> ContactRequest */
  private _contactRequests = new Map<string, ContactRequest>();

  /** 群组存储：groupId -> Group */
  private _groups = new Map<string, Group>();

  /** 群成员存储：groupId -> Map<userId, GroupMember> */
  private _groupMembers = new Map<string, Map<string, GroupMember>>();

  /** 用户资料缓存：userId -> User */
  private _users = new Map<string, User>();

  /** 会话置顶消息表：convKey -> PinnedMessageInfo[]（按 pinnedAt 降序） */
  private _pinnedMessages = new Map<string, PinnedMessageInfo[]>();

  /** 群话题表：groupId -> Map<threadId, ChatThreadInfo> */
  private _threads = new Map<string, Map<string, ChatThreadInfo>>();

  /** 各类订阅者集合 */
  private _convSubs = new Set<(convs: Conversation[]) => void>();
  private _msgSubs = new Map<string, Set<(msgs: Message[]) => void>>();
  private _contactSubs = new Set<(contacts: User[]) => void>();
  private _requestSubs = new Set<(requests: ContactRequest[]) => void>();
  private _groupSubs = new Set<(groups: Group[]) => void>();
  private _groupMemberSubs = new Map<string, Set<(members: GroupMember[]) => void>>();
  private _userSubs = new Set<(users: Map<string, User>) => void>();
  private _pinnedSubs = new Map<string, Set<(items: PinnedMessageInfo[]) => void>>();
  private _threadSubs = new Map<string, Set<(items: ChatThreadInfo[]) => void>>();

  /** 当前正在查看的会话键（用于自动清零未读） */
  private _openConvKey: string | null = null;

  // ---- 辅助方法 ----

  /** 生成会话复合键 */
  convKey(type: ConversationType | 'single' | 'group', conversationId: string): string {
    return `${type}:${conversationId}`;
  }

  /** 获取当前打开的会话键 */
  get openConvKey(): string | null {
    return this._openConvKey;
  }

  /** 设置当前打开的会话键 */
  setOpenConversation(key: string | null): void {
    this._openConvKey = key;
  }

  // ---- 会话 CRUD ----

  /** 幂等写入或合并会话 */
  upsertConversation(conv: Conversation): void {
    const key = this.convKey(conv.type, conv.conversationId);
    const existing = this._convStore.get(key);
    this._convStore.set(key, { ...existing, ...conv });
    this._notifyConvSubs();
  }

  /** 获取单个会话 */
  getConversation(type: ConversationType, conversationId: string): Conversation | undefined {
    return this._convStore.get(this.convKey(type, conversationId));
  }

  /** 更新会话未读数 */
  updateConversationUnread(
    type: ConversationType,
    conversationId: string,
    unreadCount: number,
  ): void {
    const key = this.convKey(type, conversationId);
    const existing = this._convStore.get(key);
    if (existing) {
      this._convStore.set(key, { ...existing, unreadCount });
      this._notifyConvSubs();
    }
  }

  /** 更新会话置顶状态 */
  updateConversationPinned(
    type: ConversationType,
    conversationId: string,
    isPinned: boolean,
  ): void {
    const key = this.convKey(type, conversationId);
    const existing = this._convStore.get(key);
    if (existing) {
      this._convStore.set(key, { ...existing, isPinned });
      this._notifyConvSubs();
    }
  }

  /** 更新会话免打扰状态 */
  updateConversationMuted(
    type: ConversationType,
    conversationId: string,
    isMuted: boolean,
  ): void {
    const key = this.convKey(type, conversationId);
    const existing = this._convStore.get(key);
    if (existing) {
      this._convStore.set(key, { ...existing, isMuted });
      this._notifyConvSubs();
    }
  }

  /** 删除会话（可选同时清空本地窗口消息） */
  deleteConversation(
    type: ConversationType,
    conversationId: string,
    deleteMessages = true,
  ): void {
    const key = this.convKey(type, conversationId);
    this._convStore.delete(key);
    if (deleteMessages) {
      this._windows.delete(key);
      this._notifyMsgSubs(key);
    }
    this._notifyConvSubs();
  }

  /** 清空指定会话的消息窗口 */
  clearConversationMessages(type: ConversationType, conversationId: string): void {
    const key = this.convKey(type, conversationId);
    this._windows.set(key, []);
    const existing = this._convStore.get(key);
    if (existing) {
      this._convStore.set(key, { ...existing, lastMessage: undefined, unreadCount: 0 });
      this._notifyConvSubs();
    }
    this._notifyMsgSubs(key);
  }

  /** 获取排序后的会话列表快照 */
  getConversationList(): Conversation[] {
    return [...this._convStore.values()].sort(convSort);
  }

  // ---- 消息窗口 CRUD ----

  /** 整体替换某会话的消息窗口 */
  setMessageWindow(convKey: string, messages: Message[]): void {
    const sorted = [...messages].sort(msgSort);
    this._windows.set(convKey, sorted);
    this._notifyMsgSubs(convKey);
  }

  /** 幂等写入单条消息到会话窗口 */
  upsertMessage(msg: Message): void {
    const key = this.convKey(msg.conversationType, msg.conversationId);
    if (!this._windows.has(key)) this._windows.set(key, []);
    const win = this._windows.get(key)!;
    const idx = win.findIndex((m) => m.messageId === msg.messageId);
    if (idx >= 0) {
      win[idx] = msg;
    } else {
      win.push(msg);
    }
    win.sort(msgSort);
    this._notifyMsgSubs(key);
  }

  /**
   * 服务端确认发送成功：用 serverMsg 替换本地 sending 占位，
   * 通过 localId 或临时 messageId 关联，保证窗口内不会出现重复消息。
   */
  confirmMessage(localId: string, convKey: string, serverMsg: Message): void {
    if (!this._windows.has(convKey)) this._windows.set(convKey, []);
    const win = this._windows.get(convKey)!;

    const localIdx = win.findIndex((m) => m.localId === localId || m.messageId === localId);
    if (localIdx >= 0) win.splice(localIdx, 1);

    const serverIdx = win.findIndex((m) => m.messageId === serverMsg.messageId);
    if (serverIdx >= 0) {
      win[serverIdx] = serverMsg;
    } else {
      win.push(serverMsg);
    }
    win.sort(msgSort);
    this._notifyMsgSubs(convKey);
  }

  /** 根据 messageId 在所有窗口中查找消息 */
  findMessageById(messageId: string): Message | undefined {
    for (const win of this._windows.values()) {
      const found = win.find((m) => m.messageId === messageId || m.localId === messageId);
      if (found) return found;
    }
    return undefined;
  }

  /** 根据 messageId 从窗口中删除消息 */
  removeMessageById(messageId: string): boolean {
    for (const [key, win] of this._windows.entries()) {
      const idx = win.findIndex((m) => m.messageId === messageId || m.localId === messageId);
      if (idx >= 0) {
        win.splice(idx, 1);
        this._notifyMsgSubs(key);
        return true;
      }
    }
    return false;
  }

  /** 获取指定会话的消息窗口快照 */
  getMessageWindow(convKey: string): Message[] {
    return [...(this._windows.get(convKey) ?? [])];
  }

  // ---- 二期消息状态幂等更新（编辑 / 置顶 / 表情回应 / 话题 / 译文） ----

  /** 内部辅助：按 messageId 查找并原地替换消息，随后通知对应会话订阅者 */
  private _mutateMessage(
    messageId: string,
    updater: (msg: Message) => Message,
  ): Message | undefined {
    for (const [key, win] of this._windows.entries()) {
      const idx = win.findIndex((m) => m.messageId === messageId || m.localId === messageId);
      if (idx >= 0) {
        const updated = updater(win[idx]!);
        win[idx] = updated;
        this._notifyMsgSubs(key);
        // 若该消息正好是会话的最后一条消息，同步更新会话预览
        const conv = this._convStore.get(key);
        if (conv?.lastMessage && conv.lastMessage.messageId === updated.messageId) {
          this._convStore.set(key, { ...conv, lastMessage: updated });
          this._notifyConvSubs();
        }
        return updated;
      }
    }
    return undefined;
  }

  /** 更新已编辑消息的正文与编辑时间戳 */
  updateMessageText(messageId: string, text: string, editedAt: number = Date.now()): Message | undefined {
    return this._mutateMessage(messageId, (m) => ({
      ...m,
      text,
      isEdited: true,
      editedAt,
    }));
  }

  /** 更新单条消息的表情回应列表 */
  updateMessageReactions(messageId: string, reactions: ReactionItem[]): Message | undefined {
    return this._mutateMessage(messageId, (m) => ({
      ...m,
      reactions: [...reactions],
    }));
  }

  /** 增量切换单条消息上的某个表情回应（用于乐观更新或增量回调） */
  toggleMessageReaction(
    messageId: string,
    reaction: string,
    added: boolean,
    userId: string,
  ): Message | undefined {
    return this._mutateMessage(messageId, (m) => {
      const current = [...(m.reactions ?? [])];
      const idx = current.findIndex((r) => r.reaction === reaction);
      if (added) {
        if (idx >= 0) {
          const item = current[idx]!;
          const userSet = new Set(item.userList);
          const alreadyIn = userSet.has(userId);
          userSet.add(userId);
          current[idx] = {
            ...item,
            count: alreadyIn ? item.count : item.count + 1,
            isAddedBySelf: true,
            userList: [...userSet],
          };
        } else {
          current.push({
            reaction,
            count: 1,
            isAddedBySelf: true,
            userList: [userId],
          });
        }
      } else if (idx >= 0) {
        const item = current[idx]!;
        const nextCount = Math.max(0, item.count - 1);
        const nextUsers = item.userList.filter((u) => u !== userId);
        if (nextCount === 0) {
          current.splice(idx, 1);
        } else {
          current[idx] = {
            ...item,
            count: nextCount,
            isAddedBySelf: false,
            userList: nextUsers,
          };
        }
      }
      return { ...m, reactions: current };
    });
  }

  /** 更新单条消息绑定的群话题概览 */
  updateMessageThreadInfo(
    messageId: string,
    threadInfo: ChatThreadInfo | undefined,
  ): Message | undefined {
    return this._mutateMessage(messageId, (m) => ({
      ...m,
      threadInfo,
    }));
  }

  /** 更新或清除单条消息的翻译结果缓存 */
  setMessageTranslation(
    messageId: string,
    translation: TranslationResult | undefined,
  ): Message | undefined {
    return this._mutateMessage(messageId, (m) => ({
      ...m,
      translation,
    }));
  }

  // ---- 会话置顶消息表 CRUD ----

  /** 整体设置某会话的置顶消息列表（按 pinnedAt 降序） */
  setPinnedMessages(convKey: string, items: PinnedMessageInfo[]): void {
    const sorted = [...items].sort((a, b) => b.pinnedAt - a.pinnedAt);
    this._pinnedMessages.set(convKey, sorted);
    const pinnedSet = new Set(sorted.map((p) => p.messageId));
    // 同步刷新消息窗口内每条消息的 isPinned 标记
    const win = this._windows.get(convKey);
    if (win) {
      let changed = false;
      for (let i = 0; i < win.length; i++) {
        const m = win[i]!;
        const shouldPin = pinnedSet.has(m.messageId);
        if (Boolean(m.isPinned) !== shouldPin) {
          win[i] = { ...m, isPinned: shouldPin };
          changed = true;
        }
      }
      if (changed) this._notifyMsgSubs(convKey);
    }
    this._notifyPinnedSubs(convKey);
  }

  /** 幂等写入单条置顶消息记录 */
  pinMessage(convKey: string, info: PinnedMessageInfo): void {
    const list = [...(this._pinnedMessages.get(convKey) ?? [])];
    const idx = list.findIndex((p) => p.messageId === info.messageId);
    if (idx >= 0) {
      list[idx] = info;
    } else {
      list.push(info);
    }
    list.sort((a, b) => b.pinnedAt - a.pinnedAt);
    this._pinnedMessages.set(convKey, list);
    this._mutateMessage(info.messageId, (m) => ({ ...m, isPinned: true }));
    this._notifyPinnedSubs(convKey);
  }

  /** 移除单条置顶消息记录 */
  unpinMessage(convKey: string, messageId: string): void {
    const list = [...(this._pinnedMessages.get(convKey) ?? [])];
    const next = list.filter((p) => p.messageId !== messageId);
    this._pinnedMessages.set(convKey, next);
    this._mutateMessage(messageId, (m) => ({ ...m, isPinned: false }));
    this._notifyPinnedSubs(convKey);
  }

  /** 获取某会话的置顶消息列表快照 */
  getPinnedMessages(convKey: string): PinnedMessageInfo[] {
    return [...(this._pinnedMessages.get(convKey) ?? [])];
  }

  // ---- 群话题列表 CRUD ----

  /** 整体设置或合并某群的话题列表 */
  setGroupThreads(groupId: string, threads: ChatThreadInfo[], replace = true): void {
    if (replace || !this._threads.has(groupId)) {
      this._threads.set(groupId, new Map());
    }
    const map = this._threads.get(groupId)!;
    for (const t of threads) {
      map.set(t.threadId, { ...map.get(t.threadId), ...t });
      if (t.messageId) {
        this.updateMessageThreadInfo(t.messageId, map.get(t.threadId));
      }
    }
    this._notifyThreadSubs(groupId);
  }

  /** 幂等写入或更新单个群话题 */
  upsertGroupThread(thread: ChatThreadInfo): void {
    if (!this._threads.has(thread.parentId)) {
      this._threads.set(thread.parentId, new Map());
    }
    const map = this._threads.get(thread.parentId)!;
    const merged: ChatThreadInfo = { ...map.get(thread.threadId), ...thread };
    map.set(thread.threadId, merged);
    if (merged.messageId) {
      this.updateMessageThreadInfo(merged.messageId, merged);
    }
    this._notifyThreadSubs(thread.parentId);
  }

  /** 删除单个群话题（如话题解散） */
  removeGroupThread(groupId: string, threadId: string): void {
    const map = this._threads.get(groupId);
    const existing = map?.get(threadId);
    if (map) {
      map.delete(threadId);
    }
    if (existing?.messageId) {
      this.updateMessageThreadInfo(existing.messageId, undefined);
    }
    this._notifyThreadSubs(groupId);
  }

  /** 获取某群话题列表快照（按创建时间降序） */
  getGroupThreads(groupId: string): ChatThreadInfo[] {
    return [...(this._threads.get(groupId)?.values() ?? [])].sort(
      (a, b) => (b.lastMessageAt ?? b.createdAt) - (a.lastMessageAt ?? a.createdAt),
    );
  }

  // ---- 联系人与好友申请 CRUD ----

  /** 整体设置联系人列表 */
  setContacts(users: User[]): void {
    this._contacts.clear();
    for (const u of users) {
      this._contacts.set(u.userId, u);
      this._users.set(u.userId, { ...this._users.get(u.userId), ...u });
    }
    this._notifyContactSubs();
    this._notifyUserSubs();
  }

  /** 添加或更新单个联系人 */
  upsertContact(user: User): void {
    this._contacts.set(user.userId, { ...this._contacts.get(user.userId), ...user });
    this._users.set(user.userId, { ...this._users.get(user.userId), ...user });
    this._notifyContactSubs();
    this._notifyUserSubs();
  }

  /** 移除联系人 */
  removeContact(userId: string): void {
    if (this._contacts.delete(userId)) {
      this._notifyContactSubs();
    }
  }

  /** 获取联系人列表快照 */
  getContacts(): User[] {
    return [...this._contacts.values()].sort((a, b) => a.userId.localeCompare(b.userId));
  }

  /** 写入或更新好友申请（按 userId 幂等） */
  upsertContactRequest(req: ContactRequest): void {
    this._contactRequests.set(req.userId, { ...this._contactRequests.get(req.userId), ...req });
    this._notifyRequestSubs();
  }

  /** 更新好友申请状态 */
  updateContactRequestStatus(userId: string, status: ContactRequestStatus): void {
    const existing = this._contactRequests.get(userId);
    if (existing) {
      this._contactRequests.set(userId, { ...existing, status });
      this._notifyRequestSubs();
    }
  }

  /** 获取好友申请列表快照 */
  getContactRequests(): ContactRequest[] {
    return [...this._contactRequests.values()].sort(requestSort);
  }

  // ---- 群组与群成员 CRUD ----

  /** 整体设置已加入群组 */
  setGroups(groups: Group[]): void {
    this._groups.clear();
    for (const g of groups) {
      this._groups.set(g.groupId, g);
    }
    this._notifyGroupSubs();
  }

  /** 幂等写入或合并群组信息 */
  upsertGroup(group: Group): void {
    this._groups.set(group.groupId, { ...this._groups.get(group.groupId), ...group });
    this._notifyGroupSubs();
  }

  /** 删除群组及本地群成员缓存 */
  removeGroup(groupId: string): void {
    this._groups.delete(groupId);
    this._groupMembers.delete(groupId);
    this._notifyGroupSubs();
    this._notifyGroupMemberSubs(groupId);
  }

  /** 获取单个群组 */
  getGroup(groupId: string): Group | undefined {
    return this._groups.get(groupId);
  }

  /** 获取已加入群组列表快照 */
  getGroups(): Group[] {
    return [...this._groups.values()];
  }

  /** 写入或合并某群成员列表 */
  upsertGroupMembers(groupId: string, members: GroupMember[], replace = false): void {
    if (replace || !this._groupMembers.has(groupId)) {
      this._groupMembers.set(groupId, new Map());
    }
    const map = this._groupMembers.get(groupId)!;
    for (const m of members) {
      map.set(m.userId, { ...map.get(m.userId), ...m });
    }
    this._notifyGroupMemberSubs(groupId);
  }

  /** 从群成员缓存移除指定用户 */
  removeGroupMembers(groupId: string, userIds: string[]): void {
    const map = this._groupMembers.get(groupId);
    if (!map) return;
    for (const uid of userIds) {
      map.delete(uid);
    }
    this._notifyGroupMemberSubs(groupId);
  }

  /** 获取某群成员快照 */
  getGroupMembers(groupId: string): GroupMember[] {
    return [...(this._groupMembers.get(groupId)?.values() ?? [])];
  }

  // ---- 用户资料缓存（宿主可主动写入补充资料） ----

  /** 批量写入用户资料 */
  upsertUsers(users: User[]): void {
    for (const u of users) {
      this._users.set(u.userId, { ...this._users.get(u.userId), ...u });
    }
    this._notifyUserSubs();
  }

  /** 读取单个用户资料 */
  getUser(userId: string): User | undefined {
    return this._users.get(userId);
  }

  /** 读取全部用户资料快照 */
  getUsers(): Map<string, User> {
    return new Map(this._users);
  }

  // ---- 订阅 API ----

  subscribeConversations(cb: (convs: Conversation[]) => void): () => void {
    cb(this.getConversationList());
    this._convSubs.add(cb);
    return () => this._convSubs.delete(cb);
  }

  subscribeMessages(convKey: string, cb: (msgs: Message[]) => void): () => void {
    cb(this.getMessageWindow(convKey));
    if (!this._msgSubs.has(convKey)) this._msgSubs.set(convKey, new Set());
    this._msgSubs.get(convKey)!.add(cb);
    return () => this._msgSubs.get(convKey)?.delete(cb);
  }

  subscribeContacts(cb: (contacts: User[]) => void): () => void {
    cb(this.getContacts());
    this._contactSubs.add(cb);
    return () => this._contactSubs.delete(cb);
  }

  subscribeContactRequests(cb: (requests: ContactRequest[]) => void): () => void {
    cb(this.getContactRequests());
    this._requestSubs.add(cb);
    return () => this._requestSubs.delete(cb);
  }

  subscribeGroups(cb: (groups: Group[]) => void): () => void {
    cb(this.getGroups());
    this._groupSubs.add(cb);
    return () => this._groupSubs.delete(cb);
  }

  subscribeGroupMembers(groupId: string, cb: (members: GroupMember[]) => void): () => void {
    cb(this.getGroupMembers(groupId));
    if (!this._groupMemberSubs.has(groupId)) this._groupMemberSubs.set(groupId, new Set());
    this._groupMemberSubs.get(groupId)!.add(cb);
    return () => this._groupMemberSubs.get(groupId)?.delete(cb);
  }

  subscribeUsers(cb: (users: Map<string, User>) => void): () => void {
    cb(new Map(this._users));
    this._userSubs.add(cb);
    return () => this._userSubs.delete(cb);
  }

  /** 订阅指定会话的置顶消息列表 */
  subscribePinnedMessages(convKey: string, cb: (items: PinnedMessageInfo[]) => void): () => void {
    cb(this.getPinnedMessages(convKey));
    if (!this._pinnedSubs.has(convKey)) this._pinnedSubs.set(convKey, new Set());
    this._pinnedSubs.get(convKey)!.add(cb);
    return () => this._pinnedSubs.get(convKey)?.delete(cb);
  }

  /** 订阅指定群组的话题列表 */
  subscribeGroupThreads(groupId: string, cb: (items: ChatThreadInfo[]) => void): () => void {
    cb(this.getGroupThreads(groupId));
    if (!this._threadSubs.has(groupId)) this._threadSubs.set(groupId, new Set());
    this._threadSubs.get(groupId)!.add(cb);
    return () => this._threadSubs.get(groupId)?.delete(cb);
  }

  // ---- 登出清空（不清空宿主注册的订阅者引用） ----

  clear(): void {
    this._convStore.clear();
    this._windows.clear();
    this._contacts.clear();
    this._contactRequests.clear();
    this._groups.clear();
    this._groupMembers.clear();
    this._users.clear();
    this._pinnedMessages.clear();
    this._threads.clear();
    this._openConvKey = null;
    this._notifyConvSubs();
    this._notifyContactSubs();
    this._notifyRequestSubs();
    this._notifyGroupSubs();
    this._notifyUserSubs();
    for (const key of this._pinnedSubs.keys()) this._notifyPinnedSubs(key);
    for (const gid of this._threadSubs.keys()) this._notifyThreadSubs(gid);
  }

  // ---- 内部通知 ----

  private _notifyConvSubs(): void {
    const list = this.getConversationList();
    for (const cb of this._convSubs) cb(list);
  }

  private _notifyMsgSubs(convKey: string): void {
    const msgs = this.getMessageWindow(convKey);
    for (const cb of this._msgSubs.get(convKey) ?? []) cb(msgs);
  }

  private _notifyContactSubs(): void {
    const list = this.getContacts();
    for (const cb of this._contactSubs) cb(list);
  }

  private _notifyRequestSubs(): void {
    const list = this.getContactRequests();
    for (const cb of this._requestSubs) cb(list);
  }

  private _notifyGroupSubs(): void {
    const list = this.getGroups();
    for (const cb of this._groupSubs) cb(list);
  }

  private _notifyGroupMemberSubs(groupId: string): void {
    const list = this.getGroupMembers(groupId);
    for (const cb of this._groupMemberSubs.get(groupId) ?? []) cb(list);
  }

  private _notifyUserSubs(): void {
    const snapshot = new Map(this._users);
    for (const cb of this._userSubs) cb(snapshot);
  }

  private _notifyPinnedSubs(convKey: string): void {
    const items = this.getPinnedMessages(convKey);
    for (const cb of this._pinnedSubs.get(convKey) ?? []) cb(items);
  }

  private _notifyThreadSubs(groupId: string): void {
    const items = this.getGroupThreads(groupId);
    for (const cb of this._threadSubs.get(groupId) ?? []) cb(items);
  }
}
