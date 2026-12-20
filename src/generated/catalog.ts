// 由 tools/catalog/gen.mjs 根据 spec/catalog.json 生成，请勿手工修改。
// catalog version 0.2.0

import { Op, Intent } from './op';

/** 会话类型（一期不含聊天室） */
export enum ConversationType {
  Single = 'single',
  Group = 'group',
}

/** 选择成员时的候选来源 */
export enum CandidateSource {
  Contacts = 'contacts',
  GroupMembers = 'groupMembers',
}

/** 拍摄模式 */
export enum CaptureMode {
  Photo = 'photo',
  Video = 'video',
}

/** 系统权限 */
export enum PermissionKind {
  Camera = 'camera',
  PhotoLibrary = 'photoLibrary',
  Microphone = 'microphone',
  Location = 'location',
}

/** 连接状态 */
export enum ConnectionState {
  Connecting = 'connecting',
  Connected = 'connected',
  Disconnected = 'disconnected',
}

/** 消息类型，取值与 messageTypes 一致 */
export enum MessageType {
  Text = 'text',
  Image = 'image',
  Voice = 'voice',
  Video = 'video',
  File = 'file',
  Location = 'location',
  UserCard = 'userCard',
  Combine = 'combine',
}

/** 消息状态 */
export enum MessageStatus {
  Sending = 'sending',
  Sent = 'sent',
  Failed = 'failed',
  Received = 'received',
}

/** 消息方向 */
export enum MessageDirection {
  Send = 'send',
  Receive = 'receive',
}

/** 群成员角色 */
export enum GroupMemberRole {
  Owner = 'owner',
  Admin = 'admin',
  Member = 'member',
}

/** 好友申请状态 */
export enum ContactRequestStatus {
  Pending = 'pending',
  Accepted = 'accepted',
  Declined = 'declined',
}

/** 会话 */
export interface Conversation {
  conversationId: string;
  type: ConversationType;
  unreadCount: number;
  lastMessage?: Message;
  lastMessageAt: number;
  isPinned: boolean;
  isMuted: boolean;
  name?: string;
  avatarUrl?: string;
}

/** 消息（主键 messageId；发送中为本地 id，确认后换成服务端 id，localId 保留为别名） */
export interface Message {
  messageId: string;
  localId: string;
  conversationId: string;
  conversationType: ConversationType;
  from: string;
  to: string;
  type: MessageType;
  text?: string;
  attachment?: Attachment;
  location?: Location;
  card?: UserCard;
  combine?: CombineBody;
  quote?: QuoteRef;
  isEdited?: boolean;
  editedAt?: number;
  isPinned?: boolean;
  reactions?: ReactionItem[];
  threadInfo?: ChatThreadInfo;
  translation?: TranslationResult;
  timestamp: number;
  localTimestamp: number;
  status: MessageStatus;
  direction: MessageDirection;
  ext: Record<string, string>;
}

/** 用户资料（主键 userId） */
export interface User {
  userId: string;
  nickname?: string;
  avatarUrl?: string;
}

/** 好友申请（主键 userId，同一人多次申请只保留最新一条） */
export interface ContactRequest {
  userId: string;
  nickname?: string;
  avatarUrl?: string;
  reason?: string;
  timestamp: number;
  status: ContactRequestStatus;
}

/** 群组（主键 groupId） */
export interface Group {
  groupId: string;
  name?: string;
  description?: string;
  announcement?: string;
  ownerId?: string;
  memberCount: number;
}

/** 群成员（主键 groupId + userId） */
export interface GroupMember {
  groupId: string;
  userId: string;
  role: GroupMemberRole;
}

/** 位置，坐标使用 GCJ-02 */
export interface Location {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

/** 消息附件（图片、语音、视频、文件），按消息类型填写需要的字段 */
export interface Attachment {
  remoteUrl?: string;
  localPath?: string;
  thumbnailUrl?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  durationMs?: number;
}

/** 选择或录制得到的本地文件 */
export interface MediaFile {
  localPath: string;
  mimeType?: string;
  fileName?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  durationMs?: number;
}

/** 名片消息内容（自定义消息 userCard） */
export interface UserCard {
  userId: string;
  nickname?: string;
  avatarUrl?: string;
}

/** 合并转发消息体（COMBINE） */
export interface CombineBody {
  title: string;
  summary: string;
  compatibleText?: string;
  remoteUrl?: string;
  secret?: string;
  localPath?: string;
}

/** 引用回复元数据（存入消息扩展字段 msgQuote） */
export interface QuoteRef {
  msgId: string;
  msgSender: string;
  msgType: MessageType;
  msgPreview: string;
}

/** 单条消息的表情回应汇总 */
export interface ReactionItem {
  reaction: string;
  count: number;
  isAddedBySelf: boolean;
  userList: string[];
}

/** 会话置顶消息信息 */
export interface PinnedMessageInfo {
  messageId: string;
  conversationId: string;
  operatorId: string;
  pinnedAt: number;
}

/** 群话题信息 */
export interface ChatThreadInfo {
  threadId: string;
  threadName: string;
  parentId: string;
  messageId: string;
  ownerId?: string;
  messageCount: number;
  memberCount: number;
  createdAt: number;
  lastMessagePreview?: string;
  lastMessageFrom?: string;
  lastMessageAt?: number;
}

/** 消息翻译结果 */
export interface TranslationResult {
  messageId: string;
  languageCode: string;
  translatedText: string;
}

/** 消息转发目标会话 */
export interface ForwardTarget {
  conversationId: string;
  type: ConversationType;
}

/** auth.login 的输入 */
export interface AuthLoginInput {
  userId: string;
}

/** conversation.loadList 的输入 */
export interface ConversationLoadListInput {
  cursor?: string;
}

/** conversation.loadList 的输出 */
export interface ConversationLoadListOutput {
  items: Conversation[];
  nextCursor?: string;
}

/** conversation.delete 的输入 */
export interface ConversationDeleteInput {
  conversationId: string;
  type: ConversationType;
  deleteMessages: boolean;
}

/** conversation.clearMessages 的输入 */
export interface ConversationClearMessagesInput {
  conversationId: string;
  type: ConversationType;
}

/** conversation.markRead 的输入 */
export interface ConversationMarkReadInput {
  conversationId: string;
  type: ConversationType;
}

/** conversation.setPinned 的输入 */
export interface ConversationSetPinnedInput {
  conversationId: string;
  type: ConversationType;
  pinned: boolean;
}

/** conversation.setMuted 的输入 */
export interface ConversationSetMutedInput {
  conversationId: string;
  type: ConversationType;
  muted: boolean;
}

/** message.send 的输入 */
export interface MessageSendInput {
  message: Message;
}

/** message.send 的输出 */
export interface MessageSendOutput {
  message: Message;
}

/** message.resend 的输入 */
export interface MessageResendInput {
  messageId: string;
}

/** message.resend 的输出 */
export interface MessageResendOutput {
  message: Message;
}

/** message.loadHistory 的输入 */
export interface MessageLoadHistoryInput {
  conversationId: string;
  type: ConversationType;
  beforeMessageId?: string;
  limit: number;
}

/** message.loadHistory 的输出 */
export interface MessageLoadHistoryOutput {
  items: Message[];
}

/** message.recall 的输入 */
export interface MessageRecallInput {
  messageId: string;
}

/** message.delete 的输入 */
export interface MessageDeleteInput {
  messageId: string;
}

/** message.sendReadAck 的输入 */
export interface MessageSendReadAckInput {
  conversationId: string;
  messageId: string;
}

/** message.downloadAttachment 的输入 */
export interface MessageDownloadAttachmentInput {
  messageId: string;
}

/** message.downloadAttachment 的输出 */
export interface MessageDownloadAttachmentOutput {
  localPath: string;
}

/** message.edit 的输入 */
export interface MessageEditInput {
  messageId: string;
  text: string;
}

/** message.edit 的输出 */
export interface MessageEditOutput {
  message: Message;
}

/** message.pin 的输入 */
export interface MessagePinInput {
  messageId: string;
}

/** message.pin 的输出 */
export interface MessagePinOutput {
  info: PinnedMessageInfo;
}

/** message.unpin 的输入 */
export interface MessageUnpinInput {
  messageId: string;
}

/** message.loadPinned 的输入 */
export interface MessageLoadPinnedInput {
  conversationId: string;
  type: ConversationType;
}

/** message.loadPinned 的输出 */
export interface MessageLoadPinnedOutput {
  items: PinnedMessageInfo[];
}

/** message.forward 的输入 */
export interface MessageForwardInput {
  messageIds: string[];
  targets: ForwardTarget[];
}

/** message.forward 的输出 */
export interface MessageForwardOutput {
  messages: Message[];
}

/** message.forwardCombine 的输入 */
export interface MessageForwardCombineInput {
  messageIds: string[];
  targets: ForwardTarget[];
  title: string;
  summary: string;
  compatibleText?: string;
}

/** message.forwardCombine 的输出 */
export interface MessageForwardCombineOutput {
  messages: Message[];
}

/** message.downloadCombine 的输入 */
export interface MessageDownloadCombineInput {
  messageId: string;
}

/** message.downloadCombine 的输出 */
export interface MessageDownloadCombineOutput {
  messages: Message[];
}

/** message.report 的输入 */
export interface MessageReportInput {
  messageId: string;
  tag: string;
  reason?: string;
}

/** message.reactionAdd 的输入 */
export interface MessageReactionAddInput {
  messageId: string;
  reaction: string;
}

/** message.reactionRemove 的输入 */
export interface MessageReactionRemoveInput {
  messageId: string;
  reaction: string;
}

/** message.reactionList 的输入 */
export interface MessageReactionListInput {
  messageIds: string[];
  type: ConversationType;
  groupId?: string;
}

/** message.reactionList 的输出 */
export interface MessageReactionListOutput {
  items: ReactionItem[];
}

/** message.reactionDetail 的输入 */
export interface MessageReactionDetailInput {
  messageId: string;
  reaction: string;
  cursor?: string;
  limit: number;
}

/** message.reactionDetail 的输出 */
export interface MessageReactionDetailOutput {
  userIds: string[];
  nextCursor?: string;
}

/** message.translate 的输入 */
export interface MessageTranslateInput {
  messageId: string;
  targetLanguages: string[];
}

/** message.translate 的输出 */
export interface MessageTranslateOutput {
  result: TranslationResult;
}

/** contact.loadList 的输出 */
export interface ContactLoadListOutput {
  items: User[];
}

/** contact.searchUser 的输入 */
export interface ContactSearchUserInput {
  keyword: string;
}

/** contact.searchUser 的输出 */
export interface ContactSearchUserOutput {
  items: User[];
}

/** contact.sendRequest 的输入 */
export interface ContactSendRequestInput {
  userId: string;
  reason?: string;
}

/** contact.loadRequests 的输出 */
export interface ContactLoadRequestsOutput {
  items: ContactRequest[];
}

/** contact.acceptRequest 的输入 */
export interface ContactAcceptRequestInput {
  userId: string;
}

/** contact.declineRequest 的输入 */
export interface ContactDeclineRequestInput {
  userId: string;
}

/** contact.remove 的输入 */
export interface ContactRemoveInput {
  userId: string;
}

/** group.loadJoined 的输入 */
export interface GroupLoadJoinedInput {
  cursor?: string;
}

/** group.loadJoined 的输出 */
export interface GroupLoadJoinedOutput {
  items: Group[];
  nextCursor?: string;
}

/** group.fetchInfo 的输入 */
export interface GroupFetchInfoInput {
  groupId: string;
}

/** group.fetchInfo 的输出 */
export interface GroupFetchInfoOutput {
  group: Group;
}

/** group.create 的输入 */
export interface GroupCreateInput {
  name: string;
  description?: string;
  memberIds: string[];
  allowMemberInvite: boolean;
}

/** group.create 的输出 */
export interface GroupCreateOutput {
  groupId: string;
}

/** group.updateInfo 的输入 */
export interface GroupUpdateInfoInput {
  groupId: string;
  name?: string;
  description?: string;
  announcement?: string;
}

/** group.loadMembers 的输入 */
export interface GroupLoadMembersInput {
  groupId: string;
  cursor?: string;
}

/** group.loadMembers 的输出 */
export interface GroupLoadMembersOutput {
  items: GroupMember[];
  nextCursor?: string;
}

/** group.addMembers 的输入 */
export interface GroupAddMembersInput {
  groupId: string;
  userIds: string[];
}

/** group.removeMembers 的输入 */
export interface GroupRemoveMembersInput {
  groupId: string;
  userIds: string[];
}

/** group.setAdmin 的输入 */
export interface GroupSetAdminInput {
  groupId: string;
  userId: string;
  admin: boolean;
}

/** group.leave 的输入 */
export interface GroupLeaveInput {
  groupId: string;
}

/** group.destroy 的输入 */
export interface GroupDestroyInput {
  groupId: string;
}

/** group.transferOwner 的输入 */
export interface GroupTransferOwnerInput {
  groupId: string;
  newOwnerId: string;
}

/** thread.create 的输入 */
export interface ThreadCreateInput {
  groupId: string;
  messageId: string;
  name: string;
}

/** thread.create 的输出 */
export interface ThreadCreateOutput {
  thread: ChatThreadInfo;
}

/** thread.loadList 的输入 */
export interface ThreadLoadListInput {
  groupId: string;
  cursor?: string;
  limit: number;
}

/** thread.loadList 的输出 */
export interface ThreadLoadListOutput {
  items: ChatThreadInfo[];
  nextCursor?: string;
}

/** thread.fetchDetail 的输入 */
export interface ThreadFetchDetailInput {
  threadId: string;
}

/** thread.fetchDetail 的输出 */
export interface ThreadFetchDetailOutput {
  thread: ChatThreadInfo;
}

/** thread.updateName 的输入 */
export interface ThreadUpdateNameInput {
  threadId: string;
  name: string;
}

/** thread.leave 的输入 */
export interface ThreadLeaveInput {
  threadId: string;
}

/** thread.destroy 的输入 */
export interface ThreadDestroyInput {
  threadId: string;
}

/** members.select 的输入 */
export interface MembersSelectInput {
  source: CandidateSource;
  groupId?: string;
  preselected: string[];
  excluded: string[];
  min: number;
  max: number;
}

/** members.select 的输出 */
export interface MembersSelectOutput {
  userIds: string[];
}

/** contact.pick 的输入 */
export interface ContactPickInput {
  source: CandidateSource;
  groupId?: string;
}

/** contact.pick 的输出 */
export interface ContactPickOutput {
  userId: string;
}

/** media.pickImage 的输入 */
export interface MediaPickImageInput {
  maxCount: number;
}

/** media.pickImage 的输出 */
export interface MediaPickImageOutput {
  files: MediaFile[];
}

/** media.pickVideo 的输出 */
export interface MediaPickVideoOutput {
  file: MediaFile;
}

/** media.capture 的输入 */
export interface MediaCaptureInput {
  mode: CaptureMode;
}

/** media.capture 的输出 */
export interface MediaCaptureOutput {
  file: MediaFile;
}

/** file.pick 的输出 */
export interface FilePickOutput {
  file: MediaFile;
}

/** location.pick 的输出 */
export interface LocationPickOutput {
  location: Location;
}

/** location.view 的输入 */
export interface LocationViewInput {
  location: Location;
  messageId: string;
}

/** voice.record 的输入 */
export interface VoiceRecordInput {
  maxDurationMs: number;
}

/** voice.record 的输出 */
export interface VoiceRecordOutput {
  file: MediaFile;
}

/** dialog.confirm 的输入 */
export interface DialogConfirmInput {
  title: string;
  message?: string;
  confirmText?: string;
  destructive: boolean;
}

/** dialog.confirm 的输出 */
export interface DialogConfirmOutput {
  confirmed: boolean;
}

/** contact.addFlow 的输入 */
export interface ContactAddFlowInput {
  userId: string;
}

/** contact.addFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface ContactAddFlowData {
  userId: string;
  reason?: string;
  extra?: Record<string, string>;
}

/** contact.removeFlow 的输入 */
export interface ContactRemoveFlowInput {
  userId: string;
}

/** contact.removeFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface ContactRemoveFlowData {
  userId: string;
  extra?: Record<string, string>;
}

/** conversation.deleteFlow 的输入 */
export interface ConversationDeleteFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** conversation.deleteFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface ConversationDeleteFlowData {
  conversationId: string;
  type: ConversationType;
  extra?: Record<string, string>;
}

/** group.createFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface GroupCreateFlowData {
  memberIds: string[];
  name?: string;
  description?: string;
  allowMemberInvite: boolean;
  groupId?: string;
  extra?: Record<string, string>;
}

/** group.createFlow 的输出 */
export interface GroupCreateFlowOutput {
  groupId: string;
}

/** group.inviteFlow 的输入 */
export interface GroupInviteFlowInput {
  groupId: string;
}

/** group.inviteFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface GroupInviteFlowData {
  groupId: string;
  userIds: string[];
  extra?: Record<string, string>;
}

/** group.kickFlow 的输入 */
export interface GroupKickFlowInput {
  groupId: string;
}

/** group.kickFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface GroupKickFlowData {
  groupId: string;
  userIds: string[];
  extra?: Record<string, string>;
}

/** group.leaveFlow 的输入 */
export interface GroupLeaveFlowInput {
  groupId: string;
}

/** group.leaveFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface GroupLeaveFlowData {
  groupId: string;
  extra?: Record<string, string>;
}

/** group.destroyFlow 的输入 */
export interface GroupDestroyFlowInput {
  groupId: string;
}

/** group.destroyFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface GroupDestroyFlowData {
  groupId: string;
  extra?: Record<string, string>;
}

/** group.transferFlow 的输入 */
export interface GroupTransferFlowInput {
  groupId: string;
}

/** group.transferFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface GroupTransferFlowData {
  groupId: string;
  newOwnerId?: string;
  extra?: Record<string, string>;
}

/** message.sendImageFlow 的输入 */
export interface MessageSendImageFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendImageFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageSendImageFlowData {
  conversationId: string;
  type: ConversationType;
  files: MediaFile[];
  extra?: Record<string, string>;
}

/** message.sendVideoFlow 的输入 */
export interface MessageSendVideoFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendVideoFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageSendVideoFlowData {
  conversationId: string;
  type: ConversationType;
  file?: MediaFile;
  extra?: Record<string, string>;
}

/** message.sendCaptureFlow 的输入 */
export interface MessageSendCaptureFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendCaptureFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageSendCaptureFlowData {
  conversationId: string;
  type: ConversationType;
  file?: MediaFile;
  extra?: Record<string, string>;
}

/** message.sendFileFlow 的输入 */
export interface MessageSendFileFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendFileFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageSendFileFlowData {
  conversationId: string;
  type: ConversationType;
  file?: MediaFile;
  extra?: Record<string, string>;
}

/** message.sendLocationFlow 的输入 */
export interface MessageSendLocationFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendLocationFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageSendLocationFlowData {
  conversationId: string;
  type: ConversationType;
  location?: Location;
  extra?: Record<string, string>;
}

/** message.sendCardFlow 的输入 */
export interface MessageSendCardFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendCardFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageSendCardFlowData {
  conversationId: string;
  type: ConversationType;
  userId?: string;
  extra?: Record<string, string>;
}

/** message.sendVoiceFlow 的输入 */
export interface MessageSendVoiceFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendVoiceFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageSendVoiceFlowData {
  conversationId: string;
  type: ConversationType;
  file?: MediaFile;
  extra?: Record<string, string>;
}

/** message.recallFlow 的输入 */
export interface MessageRecallFlowInput {
  messageId: string;
}

/** message.recallFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageRecallFlowData {
  messageId: string;
  extra?: Record<string, string>;
}

/** message.forwardFlow 的输入 */
export interface MessageForwardFlowInput {
  messageIds: string[];
}

/** message.forwardFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageForwardFlowData {
  messageIds: string[];
  targets: ForwardTarget[];
  extra?: Record<string, string>;
}

/** message.forwardCombineFlow 的输入 */
export interface MessageForwardCombineFlowInput {
  messageIds: string[];
  title: string;
  summary: string;
}

/** message.forwardCombineFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageForwardCombineFlowData {
  messageIds: string[];
  title: string;
  summary: string;
  targets: ForwardTarget[];
  extra?: Record<string, string>;
}

/** message.reportFlow 的输入 */
export interface MessageReportFlowInput {
  messageId: string;
}

/** message.reportFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface MessageReportFlowData {
  messageId: string;
  tag?: string;
  reason?: string;
  extra?: Record<string, string>;
}

/** thread.createFlow 的输入 */
export interface ThreadCreateFlowInput {
  groupId: string;
  messageId: string;
}

/** thread.createFlow 的会话数据（ctx.data）；extra 是宿主自定义数据 */
export interface ThreadCreateFlowData {
  groupId: string;
  messageId: string;
  name?: string;
  threadId?: string;
  extra?: Record<string, string>;
}

/** thread.createFlow 的输出 */
export interface ThreadCreateFlowOutput {
  threadId: string;
}

/** conversation.tap 的载荷 */
export interface ConversationTapPayload {
  conversationId: string;
  type: ConversationType;
}

/** conversation.longPress 的载荷 */
export interface ConversationLongPressPayload {
  conversationId: string;
  type: ConversationType;
}

/** contact.tap 的载荷 */
export interface ContactTapPayload {
  userId: string;
}

/** contactRequest.tap 的载荷 */
export interface ContactRequestTapPayload {
  userId: string;
}

/** groupMember.tap 的载荷 */
export interface GroupMemberTapPayload {
  groupId: string;
  userId: string;
}

/** groupMember.longPress 的载荷 */
export interface GroupMemberLongPressPayload {
  groupId: string;
  userId: string;
}

/** groupMember.viewProfile 的载荷 */
export interface GroupMemberViewProfilePayload {
  groupId: string;
  userId: string;
}

/** message.avatarTap 的载荷 */
export interface MessageAvatarTapPayload {
  conversationId: string;
  userId: string;
}

/** message.tap 的载荷 */
export interface MessageTapPayload {
  messageId: string;
}

/** message.longPress 的载荷 */
export interface MessageLongPressPayload {
  messageId: string;
}

/** chat.infoTap 的载荷 */
export interface ChatInfoTapPayload {
  conversationId: string;
  type: ConversationType;
}

/** userProfile.addContact 的载荷 */
export interface UserProfileAddContactPayload {
  userId: string;
}

/** userProfile.sendMessage 的载荷 */
export interface UserProfileSendMessagePayload {
  userId: string;
}

/** groupDetail.membersTap 的载荷 */
export interface GroupDetailMembersTapPayload {
  groupId: string;
}

/** composer.plusAction 的载荷 */
export interface ComposerPlusActionPayload {
  actionId: string;
  conversationId: string;
  type: ConversationType;
}

/** newChat.contactTap 的载荷 */
export interface NewChatContactTapPayload {
  userId: string;
}

/** message.quoteTap 的载荷 */
export interface MessageQuoteTapPayload {
  conversationId: string;
  messageId: string;
  quotedMessageId: string;
}

/** message.combineTap 的载荷 */
export interface MessageCombineTapPayload {
  messageId: string;
}

/** message.threadTap 的载荷 */
export interface MessageThreadTapPayload {
  groupId: string;
  threadId: string;
  messageId: string;
}

/** chat.pinnedBannerTap 的载荷 */
export interface ChatPinnedBannerTapPayload {
  conversationId: string;
  type: ConversationType;
}

/** groupDetail.threadsTap 的载荷 */
export interface GroupDetailThreadsTapPayload {
  groupId: string;
}

/** flow.completed 的载荷 */
export interface FlowCompletedPayload {
  flow: string;
  sessionId: string;
}

/** flow.cancelled 的载荷 */
export interface FlowCancelledPayload {
  flow: string;
  sessionId: string;
}

/** flow.failed 的载荷 */
export interface FlowFailedPayload {
  flow: string;
  sessionId: string;
  errorCode: string;
  errorMessage?: string;
}

/** op.started 的载荷 */
export interface OpStartedPayload {
  op: string;
}

/** op.finished 的载荷 */
export interface OpFinishedPayload {
  op: string;
  errorCode?: string;
}

/** feature.unavailable 的载荷 */
export interface FeatureUnavailablePayload {
  feature: string;
}

/** feature.custom 的载荷 */
export interface FeatureCustomPayload {
  actionId: string;
}

/** permission.denied 的载荷 */
export interface PermissionDeniedPayload {
  permission: PermissionKind;
}

/** feedback 的载荷 */
export interface FeedbackPayload {
  kind: string;
  messageKey: string;
}

/** connection.changed 的载荷 */
export interface ConnectionChangedPayload {
  state: ConnectionState;
}

/** message.edited 的载荷 */
export interface MessageEditedPayload {
  conversationId: string;
  messageId: string;
  text: string;
  editedAt: number;
}

/** message.pinnedChanged 的载荷 */
export interface MessagePinnedChangedPayload {
  conversationId: string;
  messageId: string;
  pinned: boolean;
  operatorId: string;
  timestamp: number;
}

/** message.reactionChanged 的载荷 */
export interface MessageReactionChangedPayload {
  conversationId: string;
  messageId: string;
  reactions: ReactionItem[];
}

/** thread.changed 的载荷 */
export interface ThreadChangedPayload {
  groupId: string;
  threadId: string;
  eventType: string;
}

export class Ops {
  static readonly authLogin = new Op<AuthLoginInput, void>('auth.login');
  static readonly authLogout = new Op<void, void>('auth.logout');
  static readonly conversationLoadList = new Op<ConversationLoadListInput, ConversationLoadListOutput>('conversation.loadList');
  static readonly conversationDelete = new Op<ConversationDeleteInput, void>('conversation.delete');
  static readonly conversationClearMessages = new Op<ConversationClearMessagesInput, void>('conversation.clearMessages');
  static readonly conversationMarkRead = new Op<ConversationMarkReadInput, void>('conversation.markRead');
  static readonly conversationSetPinned = new Op<ConversationSetPinnedInput, void>('conversation.setPinned');
  static readonly conversationSetMuted = new Op<ConversationSetMutedInput, void>('conversation.setMuted');
  static readonly messageSend = new Op<MessageSendInput, MessageSendOutput>('message.send');
  static readonly messageResend = new Op<MessageResendInput, MessageResendOutput>('message.resend');
  static readonly messageLoadHistory = new Op<MessageLoadHistoryInput, MessageLoadHistoryOutput>('message.loadHistory');
  static readonly messageRecall = new Op<MessageRecallInput, void>('message.recall');
  static readonly messageDelete = new Op<MessageDeleteInput, void>('message.delete');
  static readonly messageSendReadAck = new Op<MessageSendReadAckInput, void>('message.sendReadAck');
  static readonly messageDownloadAttachment = new Op<MessageDownloadAttachmentInput, MessageDownloadAttachmentOutput>('message.downloadAttachment');
  static readonly messageEdit = new Op<MessageEditInput, MessageEditOutput>('message.edit');
  static readonly messagePin = new Op<MessagePinInput, MessagePinOutput>('message.pin');
  static readonly messageUnpin = new Op<MessageUnpinInput, void>('message.unpin');
  static readonly messageLoadPinned = new Op<MessageLoadPinnedInput, MessageLoadPinnedOutput>('message.loadPinned');
  static readonly messageForward = new Op<MessageForwardInput, MessageForwardOutput>('message.forward');
  static readonly messageForwardCombine = new Op<MessageForwardCombineInput, MessageForwardCombineOutput>('message.forwardCombine');
  static readonly messageDownloadCombine = new Op<MessageDownloadCombineInput, MessageDownloadCombineOutput>('message.downloadCombine');
  static readonly messageReport = new Op<MessageReportInput, void>('message.report');
  static readonly messageReactionAdd = new Op<MessageReactionAddInput, void>('message.reactionAdd');
  static readonly messageReactionRemove = new Op<MessageReactionRemoveInput, void>('message.reactionRemove');
  static readonly messageReactionList = new Op<MessageReactionListInput, MessageReactionListOutput>('message.reactionList');
  static readonly messageReactionDetail = new Op<MessageReactionDetailInput, MessageReactionDetailOutput>('message.reactionDetail');
  static readonly messageTranslate = new Op<MessageTranslateInput, MessageTranslateOutput>('message.translate');
  static readonly contactLoadList = new Op<void, ContactLoadListOutput>('contact.loadList');
  static readonly contactSearchUser = new Op<ContactSearchUserInput, ContactSearchUserOutput>('contact.searchUser');
  static readonly contactSendRequest = new Op<ContactSendRequestInput, void>('contact.sendRequest');
  static readonly contactLoadRequests = new Op<void, ContactLoadRequestsOutput>('contact.loadRequests');
  static readonly contactAcceptRequest = new Op<ContactAcceptRequestInput, void>('contact.acceptRequest');
  static readonly contactDeclineRequest = new Op<ContactDeclineRequestInput, void>('contact.declineRequest');
  static readonly contactRemove = new Op<ContactRemoveInput, void>('contact.remove');
  static readonly groupLoadJoined = new Op<GroupLoadJoinedInput, GroupLoadJoinedOutput>('group.loadJoined');
  static readonly groupFetchInfo = new Op<GroupFetchInfoInput, GroupFetchInfoOutput>('group.fetchInfo');
  static readonly groupCreate = new Op<GroupCreateInput, GroupCreateOutput>('group.create');
  static readonly groupUpdateInfo = new Op<GroupUpdateInfoInput, void>('group.updateInfo');
  static readonly groupLoadMembers = new Op<GroupLoadMembersInput, GroupLoadMembersOutput>('group.loadMembers');
  static readonly groupAddMembers = new Op<GroupAddMembersInput, void>('group.addMembers');
  static readonly groupRemoveMembers = new Op<GroupRemoveMembersInput, void>('group.removeMembers');
  static readonly groupSetAdmin = new Op<GroupSetAdminInput, void>('group.setAdmin');
  static readonly groupLeave = new Op<GroupLeaveInput, void>('group.leave');
  static readonly groupDestroy = new Op<GroupDestroyInput, void>('group.destroy');
  static readonly groupTransferOwner = new Op<GroupTransferOwnerInput, void>('group.transferOwner');
  static readonly threadCreate = new Op<ThreadCreateInput, ThreadCreateOutput>('thread.create');
  static readonly threadLoadList = new Op<ThreadLoadListInput, ThreadLoadListOutput>('thread.loadList');
  static readonly threadFetchDetail = new Op<ThreadFetchDetailInput, ThreadFetchDetailOutput>('thread.fetchDetail');
  static readonly threadUpdateName = new Op<ThreadUpdateNameInput, void>('thread.updateName');
  static readonly threadLeave = new Op<ThreadLeaveInput, void>('thread.leave');
  static readonly threadDestroy = new Op<ThreadDestroyInput, void>('thread.destroy');
  static readonly membersSelect = new Op<MembersSelectInput, MembersSelectOutput>('members.select');
  static readonly contactPick = new Op<ContactPickInput, ContactPickOutput>('contact.pick');
  static readonly mediaPickImage = new Op<MediaPickImageInput, MediaPickImageOutput>('media.pickImage');
  static readonly mediaPickVideo = new Op<void, MediaPickVideoOutput>('media.pickVideo');
  static readonly mediaCapture = new Op<MediaCaptureInput, MediaCaptureOutput>('media.capture');
  static readonly filePick = new Op<void, FilePickOutput>('file.pick');
  static readonly locationPick = new Op<void, LocationPickOutput>('location.pick');
  static readonly locationView = new Op<LocationViewInput, void>('location.view');
  static readonly voiceRecord = new Op<VoiceRecordInput, VoiceRecordOutput>('voice.record');
  static readonly dialogConfirm = new Op<DialogConfirmInput, DialogConfirmOutput>('dialog.confirm');
  static readonly contactAddFlow = new Op<ContactAddFlowInput, void>('contact.addFlow');
  static readonly contactRemoveFlow = new Op<ContactRemoveFlowInput, void>('contact.removeFlow');
  static readonly conversationDeleteFlow = new Op<ConversationDeleteFlowInput, void>('conversation.deleteFlow');
  static readonly groupCreateFlow = new Op<void, GroupCreateFlowOutput>('group.createFlow');
  static readonly groupInviteFlow = new Op<GroupInviteFlowInput, void>('group.inviteFlow');
  static readonly groupKickFlow = new Op<GroupKickFlowInput, void>('group.kickFlow');
  static readonly groupLeaveFlow = new Op<GroupLeaveFlowInput, void>('group.leaveFlow');
  static readonly groupDestroyFlow = new Op<GroupDestroyFlowInput, void>('group.destroyFlow');
  static readonly groupTransferFlow = new Op<GroupTransferFlowInput, void>('group.transferFlow');
  static readonly messageSendImageFlow = new Op<MessageSendImageFlowInput, void>('message.sendImageFlow');
  static readonly messageSendVideoFlow = new Op<MessageSendVideoFlowInput, void>('message.sendVideoFlow');
  static readonly messageSendCaptureFlow = new Op<MessageSendCaptureFlowInput, void>('message.sendCaptureFlow');
  static readonly messageSendFileFlow = new Op<MessageSendFileFlowInput, void>('message.sendFileFlow');
  static readonly messageSendLocationFlow = new Op<MessageSendLocationFlowInput, void>('message.sendLocationFlow');
  static readonly messageSendCardFlow = new Op<MessageSendCardFlowInput, void>('message.sendCardFlow');
  static readonly messageSendVoiceFlow = new Op<MessageSendVoiceFlowInput, void>('message.sendVoiceFlow');
  static readonly messageRecallFlow = new Op<MessageRecallFlowInput, void>('message.recallFlow');
  static readonly messageForwardFlow = new Op<MessageForwardFlowInput, void>('message.forwardFlow');
  static readonly messageForwardCombineFlow = new Op<MessageForwardCombineFlowInput, void>('message.forwardCombineFlow');
  static readonly messageReportFlow = new Op<MessageReportFlowInput, void>('message.reportFlow');
  static readonly threadCreateFlow = new Op<ThreadCreateFlowInput, ThreadCreateFlowOutput>('thread.createFlow');
}

export class Intents {
  static readonly conversationTap = new Intent<ConversationTapPayload>('conversation.tap');
  static readonly conversationLongPress = new Intent<ConversationLongPressPayload>('conversation.longPress');
  static readonly contactTap = new Intent<ContactTapPayload>('contact.tap');
  static readonly contactRequestTap = new Intent<ContactRequestTapPayload>('contactRequest.tap');
  static readonly groupMemberTap = new Intent<GroupMemberTapPayload>('groupMember.tap');
  static readonly groupMemberLongPress = new Intent<GroupMemberLongPressPayload>('groupMember.longPress');
  static readonly groupMemberViewProfile = new Intent<GroupMemberViewProfilePayload>('groupMember.viewProfile');
  static readonly messageAvatarTap = new Intent<MessageAvatarTapPayload>('message.avatarTap');
  static readonly messageTap = new Intent<MessageTapPayload>('message.tap');
  static readonly messageLongPress = new Intent<MessageLongPressPayload>('message.longPress');
  static readonly chatInfoTap = new Intent<ChatInfoTapPayload>('chat.infoTap');
  static readonly userProfileAddContact = new Intent<UserProfileAddContactPayload>('userProfile.addContact');
  static readonly userProfileSendMessage = new Intent<UserProfileSendMessagePayload>('userProfile.sendMessage');
  static readonly groupDetailMembersTap = new Intent<GroupDetailMembersTapPayload>('groupDetail.membersTap');
  static readonly composerPlusAction = new Intent<ComposerPlusActionPayload>('composer.plusAction');
  static readonly contactsAddTap = new Intent<void>('contacts.addTap');
  static readonly contactListRequestsTap = new Intent<void>('contactList.requestsTap');
  static readonly contactListGroupsTap = new Intent<void>('contactList.groupsTap');
  static readonly conversationsCreateGroupTap = new Intent<void>('conversations.createGroupTap');
  static readonly conversationsNewChatTap = new Intent<void>('conversations.newChatTap');
  static readonly newChatContactTap = new Intent<NewChatContactTapPayload>('newChat.contactTap');
  static readonly newChatCreateGroupTap = new Intent<void>('newChat.createGroupTap');
  static readonly messageQuoteTap = new Intent<MessageQuoteTapPayload>('message.quoteTap');
  static readonly messageCombineTap = new Intent<MessageCombineTapPayload>('message.combineTap');
  static readonly messageThreadTap = new Intent<MessageThreadTapPayload>('message.threadTap');
  static readonly chatPinnedBannerTap = new Intent<ChatPinnedBannerTapPayload>('chat.pinnedBannerTap');
  static readonly groupDetailThreadsTap = new Intent<GroupDetailThreadsTapPayload>('groupDetail.threadsTap');
}

export class PageIds {
  /** 会话列表 */
  static readonly conversationList: string = 'conversationList';
  /** 聊天页（单聊、群聊） */
  static readonly chat: string = 'chat';
  /** 发起聊天：选择联系人或搜索用户 ID，可新建群聊 */
  static readonly newChat: string = 'newChat';
  /** 通讯录 */
  static readonly contactList: string = 'contactList';
  /** 好友申请列表 */
  static readonly contactRequestList: string = 'contactRequestList';
  /** 用户资料 */
  static readonly userProfile: string = 'userProfile';
  /** 群详情 */
  static readonly groupDetail: string = 'groupDetail';
  /** 群成员列表 */
  static readonly groupMemberList: string = 'groupMemberList';
  /** 群列表 */
  static readonly groupList: string = 'groupList';
  /** 选择成员 */
  static readonly memberSelect: string = 'memberSelect';
  /** 选择联系人（单选） */
  static readonly contactPick: string = 'contactPick';
  /** 填写好友申请附言 */
  static readonly requestCompose: string = 'requestCompose';
  /** 填写群名称和简介 */
  static readonly groupInfoForm: string = 'groupInfoForm';
  /** 示例位置页 */
  static readonly locationExample: string = 'locationExample';
  /** 按住说话浮层 */
  static readonly voiceRecorder: string = 'voiceRecorder';
  /** 确认框 */
  static readonly confirmDialog: string = 'confirmDialog';
  /** 合并转发聊天记录详情 */
  static readonly combineDetail: string = 'combineDetail';
  /** 会话置顶消息列表 */
  static readonly pinnedMessages: string = 'pinnedMessages';
  /** 选择举报原因并填写说明 */
  static readonly reportMessage: string = 'reportMessage';
  /** 群话题列表 */
  static readonly threadList: string = 'threadList';
  /** 群话题聊天页 */
  static readonly threadChat: string = 'threadChat';
  /** 选择转发目标会话（联系人或群组） */
  static readonly forwardTarget: string = 'forwardTarget';
}

export class EventNames {
  /** 另带流程输出 */
  static readonly flowCompleted: string = 'flow.completed';
  static readonly flowCancelled: string = 'flow.cancelled';
  static readonly flowFailed: string = 'flow.failed';
  /** 另带输入 */
  static readonly opStarted: string = 'op.started';
  /** 另带输出 */
  static readonly opFinished: string = 'op.finished';
  /** 后续期入口被点击 */
  static readonly featureUnavailable: string = 'feature.unavailable';
  /** kit 内置占位行为被触发，另带当前页面上下文 */
  static readonly featureCustom: string = 'feature.custom';
  static readonly permissionDenied: string = 'permission.denied';
  /** kit 不直接弹 toast，由宿主处理 */
  static readonly feedback: string = 'feedback';
  static readonly connectionChanged: string = 'connection.changed';
  /** kit 会先尝试通过 tokenProvider 续期 */
  static readonly authTokenWillExpire: string = 'auth.tokenWillExpire';
  static readonly authTokenExpired: string = 'auth.tokenExpired';
  /** 消息内容被编辑 */
  static readonly messageEdited: string = 'message.edited';
  /** 消息置顶状态变更 */
  static readonly messagePinnedChanged: string = 'message.pinnedChanged';
  /** 消息表情回应变更 */
  static readonly messageReactionChanged: string = 'message.reactionChanged';
  /** 群话题创建、更新、解散或成员变更 */
  static readonly threadChanged: string = 'thread.changed';
}

export class FeatureIds {
  /** 转发 */
  static readonly messageForward: string = 'message.forward';
  /** 多选 */
  static readonly messageMultiSelect: string = 'message.multiSelect';
  /** 表情回应 */
  static readonly messageReaction: string = 'message.reaction';
  /** 翻译 */
  static readonly messageTranslate: string = 'message.translate';
  /** 消息置顶 */
  static readonly messagePin: string = 'message.pin';
  /** 编辑 */
  static readonly messageEdit: string = 'message.edit';
  /** 举报 */
  static readonly messageReport: string = 'message.report';
  /** 话题 */
  static readonly messageThread: string = 'message.thread';
  /** 快捷回复 */
  static readonly quickReply: string = 'quickReply';
  /** 语音通话 */
  static readonly callAudio: string = 'call.audio';
  /** 视频通话 */
  static readonly callVideo: string = 'call.video';
  /** 语音转文字 */
  static readonly messageVoiceToText: string = 'message.voiceToText';
}

export class SlotIds {
  /** 气泡上方 */
  static readonly messageBubbleTop: string = 'message.bubbleTop';
  /** 气泡下方（如表情回应） */
  static readonly messageBubbleBottom: string = 'message.bubbleBottom';
  /** 消息状态区域 */
  static readonly messageStatus: string = 'message.status';
  /** 输入框上方（如引用预览） */
  static readonly composerTop: string = 'composer.top';
  /** 输入框下方 */
  static readonly composerBottom: string = 'composer.bottom';
  /** 会话列表项右侧 */
  static readonly conversationItemTrailing: string = 'conversation.itemTrailing';
  /** 聊天页顶部横幅 */
  static readonly chatBanner: string = 'chat.banner';
}

export class ActionListIds {
  /** 加号面板，网格分页，默认每行 4 个、每页 2 行 */
  static readonly composerPlus: string = 'composer.plus';
  /** 消息长按菜单 */
  static readonly messageLongPress: string = 'message.longPress';
  /** 会话长按菜单 */
  static readonly conversationLongPress: string = 'conversation.longPress';
  /** 会话侧滑（移动端） */
  static readonly conversationSwipe: string = 'conversation.swipe';
  /** 聊天页标题栏 */
  static readonly chatHeaderActions: string = 'chat.headerActions';
  /** 用户资料页操作 */
  static readonly userProfileActions: string = 'userProfile.actions';
  /** 群详情页操作 */
  static readonly groupDetailActions: string = 'groupDetail.actions';
  /** 群成员操作面板 */
  static readonly groupMemberActions: string = 'groupMember.actions';
}

export class MessageTypeIds {
  /** 文字 */
  static readonly text: string = 'text';
  /** 图片 */
  static readonly image: string = 'image';
  /** 语音 */
  static readonly voice: string = 'voice';
  /** 视频 */
  static readonly video: string = 'video';
  /** 文件 */
  static readonly file: string = 'file';
  /** 位置，消息体为 latitude、longitude、address、buildingName，扩展字段 coordType = gcj02，可选 thumbnailUrl */
  static readonly location: string = 'location';
  /** 名片 */
  static readonly userCard: string = 'userCard';
  /** 合并转发消息，预览为 [聊天记录] */
  static readonly combine: string = 'combine';
}

export class BuiltinPluginIds {
  /** 示例位置页、默认位置气泡、location.view 提示；可被地图插件替换 */
  static readonly location: string = 'builtin.location';
  /** 名片消息的选择、发送和气泡 */
  static readonly card: string = 'builtin.card';
  /** 文件消息的选择、发送、气泡和打开 */
  static readonly file: string = 'builtin.file';
  /** 图片、视频、拍摄的选择、发送和气泡 */
  static readonly media: string = 'builtin.media';
  /** 录音、发送、语音气泡和播放 */
  static readonly voice: string = 'builtin.voice';
  /** 消息引用回复：输入框引用预览条、气泡内引用块、点击回跳原消息 */
  static readonly quote: string = 'builtin.quote';
  /** 消息编辑：已发文本消息编辑与“已编辑”角标展示 */
  static readonly edit: string = 'builtin.edit';
  /** 消息置顶：聊天页顶部置顶横幅、置顶/取消置顶与置顶消息列表 */
  static readonly pin: string = 'builtin.pin';
  /** 消息转发与多选：单条转发、多选工具栏、逐条/合并转发与聊天记录详情页 */
  static readonly forward: string = 'builtin.forward';
  /** 消息举报：举报原因选择弹窗与提交举报 */
  static readonly report: string = 'builtin.report';
}

export class FlowNames {
  /** 填写申请附言后发送 */
  static readonly contactAddFlow: string = 'contact.addFlow';
  static readonly contactRemoveFlow: string = 'contact.removeFlow';
  static readonly conversationDeleteFlow: string = 'conversation.deleteFlow';
  /** create 调用 group.create；openChat 打开新群的聊天页 */
  static readonly groupCreateFlow: string = 'group.createFlow';
  /** 候选为联系人，排除已在群内的成员 */
  static readonly groupInviteFlow: string = 'group.inviteFlow';
  /** 候选为群成员 */
  static readonly groupKickFlow: string = 'group.kickFlow';
  static readonly groupLeaveFlow: string = 'group.leaveFlow';
  static readonly groupDestroyFlow: string = 'group.destroyFlow';
  static readonly groupTransferFlow: string = 'group.transferFlow';
  static readonly messageSendImageFlow: string = 'message.sendImageFlow';
  static readonly messageSendVideoFlow: string = 'message.sendVideoFlow';
  /** 拍照或录像后发送 */
  static readonly messageSendCaptureFlow: string = 'message.sendCaptureFlow';
  static readonly messageSendFileFlow: string = 'message.sendFileFlow';
  static readonly messageSendLocationFlow: string = 'message.sendLocationFlow';
  static readonly messageSendCardFlow: string = 'message.sendCardFlow';
  static readonly messageSendVoiceFlow: string = 'message.sendVoiceFlow';
  static readonly messageRecallFlow: string = 'message.recallFlow';
  /** 选择转发目标后逐条转发消息 */
  static readonly messageForwardFlow: string = 'message.forwardFlow';
  /** 选择转发目标后合并转发为一条聊天记录消息 */
  static readonly messageForwardCombineFlow: string = 'message.forwardCombineFlow';
  /** 选择举报分类与说明后提交举报 */
  static readonly messageReportFlow: string = 'message.reportFlow';
  /** 基于群消息创建话题并进入话题聊天页 */
  static readonly threadCreateFlow: string = 'thread.createFlow';
}

export class ContactAddFlowSteps {
  static readonly compose: string = 'compose';
  static readonly send: string = 'send';
}

export class ContactRemoveFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly remove: string = 'remove';
}

export class ConversationDeleteFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly delete: string = 'delete';
}

export class GroupCreateFlowSteps {
  static readonly selectMembers: string = 'selectMembers';
  static readonly fillInfo: string = 'fillInfo';
  static readonly create: string = 'create';
  static readonly openChat: string = 'openChat';
}

export class GroupInviteFlowSteps {
  static readonly selectMembers: string = 'selectMembers';
  static readonly add: string = 'add';
}

export class GroupKickFlowSteps {
  static readonly selectMembers: string = 'selectMembers';
  static readonly confirm: string = 'confirm';
  static readonly remove: string = 'remove';
}

export class GroupLeaveFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly leave: string = 'leave';
  static readonly exitToList: string = 'exitToList';
}

export class GroupDestroyFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly destroy: string = 'destroy';
  static readonly exitToList: string = 'exitToList';
}

export class GroupTransferFlowSteps {
  static readonly selectMember: string = 'selectMember';
  static readonly confirm: string = 'confirm';
  static readonly transfer: string = 'transfer';
}

export class MessageSendImageFlowSteps {
  static readonly pick: string = 'pick';
  static readonly send: string = 'send';
}

export class MessageSendVideoFlowSteps {
  static readonly pick: string = 'pick';
  static readonly send: string = 'send';
}

export class MessageSendCaptureFlowSteps {
  static readonly capture: string = 'capture';
  static readonly send: string = 'send';
}

export class MessageSendFileFlowSteps {
  static readonly pick: string = 'pick';
  static readonly send: string = 'send';
}

export class MessageSendLocationFlowSteps {
  static readonly pick: string = 'pick';
  static readonly send: string = 'send';
}

export class MessageSendCardFlowSteps {
  static readonly pick: string = 'pick';
  static readonly confirm: string = 'confirm';
  static readonly send: string = 'send';
}

export class MessageSendVoiceFlowSteps {
  static readonly record: string = 'record';
  static readonly send: string = 'send';
}

export class MessageRecallFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly recall: string = 'recall';
}

export class MessageForwardFlowSteps {
  static readonly selectTarget: string = 'selectTarget';
  static readonly forward: string = 'forward';
}

export class MessageForwardCombineFlowSteps {
  static readonly selectTarget: string = 'selectTarget';
  static readonly forwardCombine: string = 'forwardCombine';
}

export class MessageReportFlowSteps {
  static readonly fillReason: string = 'fillReason';
  static readonly report: string = 'report';
}

export class ThreadCreateFlowSteps {
  static readonly create: string = 'create';
  static readonly openThread: string = 'openThread';
}

export class ComposerPlusActions {
  /** 相册 */
  static readonly image: string = 'image';
  /** 拍摄 */
  static readonly camera: string = 'camera';
  /** 视频 */
  static readonly video: string = 'video';
  /** 文件 */
  static readonly file: string = 'file';
  /** 位置 */
  static readonly location: string = 'location';
  /** 名片 */
  static readonly card: string = 'card';
  /** 快捷回复 */
  static readonly quickReply: string = 'quickReply';
  /** 语音通话 */
  static readonly callAudio: string = 'callAudio';
  /** 视频通话 */
  static readonly callVideo: string = 'callVideo';
}

export class MessageLongPressActions {
  /** 复制 */
  static readonly copy: string = 'copy';
  /** 引用 */
  static readonly reply: string = 'reply';
  /** 撤回 */
  static readonly recall: string = 'recall';
  /** 删除 */
  static readonly delete: string = 'delete';
  /** 转发 */
  static readonly forward: string = 'forward';
  /** 多选 */
  static readonly multiSelect: string = 'multiSelect';
  /** 表情回应 */
  static readonly reaction: string = 'reaction';
  /** 翻译 */
  static readonly translate: string = 'translate';
  /** 转文字 */
  static readonly voiceToText: string = 'voiceToText';
  /** 置顶 */
  static readonly pin: string = 'pin';
  /** 编辑 */
  static readonly edit: string = 'edit';
  /** 举报 */
  static readonly report: string = 'report';
  /** 话题 */
  static readonly thread: string = 'thread';
}

export class ConversationLongPressActions {
  /** 置顶 */
  static readonly pin: string = 'pin';
  /** 免打扰 */
  static readonly mute: string = 'mute';
  /** 标为已读 */
  static readonly markRead: string = 'markRead';
  /** 清空聊天记录 */
  static readonly clearMessages: string = 'clearMessages';
  /** 删除 */
  static readonly delete: string = 'delete';
}

export class ConversationSwipeActions {
  /** 置顶 */
  static readonly pin: string = 'pin';
  /** 免打扰 */
  static readonly mute: string = 'mute';
  /** 删除 */
  static readonly delete: string = 'delete';
}

export class ChatHeaderActionsActions {
  /** 语音通话 */
  static readonly callAudio: string = 'callAudio';
  /** 视频通话 */
  static readonly callVideo: string = 'callVideo';
}

export class UserProfileActionsActions {
  /** 发消息 */
  static readonly sendMessage: string = 'sendMessage';
  /** 加好友 */
  static readonly addContact: string = 'addContact';
  /** 删除好友 */
  static readonly removeContact: string = 'removeContact';
}

export class GroupDetailActionsActions {
  /** 邀请成员 */
  static readonly invite: string = 'invite';
  /** 移除成员 */
  static readonly kick: string = 'kick';
  /** 转让群主 */
  static readonly transfer: string = 'transfer';
  /** 话题 */
  static readonly thread: string = 'thread';
  /** 退出群聊 */
  static readonly leave: string = 'leave';
  /** 解散群聊 */
  static readonly destroy: string = 'destroy';
}

export class GroupMemberActionsActions {
  /** 发消息 */
  static readonly sendMessage: string = 'sendMessage';
  /** 查看资料 */
  static readonly viewProfile: string = 'viewProfile';
  /** 设为管理员 */
  static readonly setAdmin: string = 'setAdmin';
  /** 移出群聊 */
  static readonly remove: string = 'remove';
}

export interface FlowStepSpec {
  readonly id: string;
  readonly kind: 'op' | 'page' | 'nav';
  readonly target: string;
}

export class FlowStepSpecs {
  static readonly contactAddFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'compose', kind: 'page', target: 'requestCompose' },
    { id: 'send', kind: 'op', target: 'contact.sendRequest' },
  ];
  static readonly contactRemoveFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'confirm', kind: 'op', target: 'dialog.confirm' },
    { id: 'remove', kind: 'op', target: 'contact.remove' },
  ];
  static readonly conversationDeleteFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'confirm', kind: 'op', target: 'dialog.confirm' },
    { id: 'delete', kind: 'op', target: 'conversation.delete' },
  ];
  static readonly groupCreateFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'selectMembers', kind: 'op', target: 'members.select' },
    { id: 'fillInfo', kind: 'page', target: 'groupInfoForm' },
    { id: 'create', kind: 'op', target: 'group.create' },
    { id: 'openChat', kind: 'nav', target: 'chat' },
  ];
  static readonly groupInviteFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'selectMembers', kind: 'op', target: 'members.select' },
    { id: 'add', kind: 'op', target: 'group.addMembers' },
  ];
  static readonly groupKickFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'selectMembers', kind: 'op', target: 'members.select' },
    { id: 'confirm', kind: 'op', target: 'dialog.confirm' },
    { id: 'remove', kind: 'op', target: 'group.removeMembers' },
  ];
  static readonly groupLeaveFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'confirm', kind: 'op', target: 'dialog.confirm' },
    { id: 'leave', kind: 'op', target: 'group.leave' },
    { id: 'exitToList', kind: 'nav', target: 'conversationList' },
  ];
  static readonly groupDestroyFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'confirm', kind: 'op', target: 'dialog.confirm' },
    { id: 'destroy', kind: 'op', target: 'group.destroy' },
    { id: 'exitToList', kind: 'nav', target: 'conversationList' },
  ];
  static readonly groupTransferFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'selectMember', kind: 'op', target: 'members.select' },
    { id: 'confirm', kind: 'op', target: 'dialog.confirm' },
    { id: 'transfer', kind: 'op', target: 'group.transferOwner' },
  ];
  static readonly messageSendImageFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'pick', kind: 'op', target: 'media.pickImage' },
    { id: 'send', kind: 'op', target: 'message.send' },
  ];
  static readonly messageSendVideoFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'pick', kind: 'op', target: 'media.pickVideo' },
    { id: 'send', kind: 'op', target: 'message.send' },
  ];
  static readonly messageSendCaptureFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'capture', kind: 'op', target: 'media.capture' },
    { id: 'send', kind: 'op', target: 'message.send' },
  ];
  static readonly messageSendFileFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'pick', kind: 'op', target: 'file.pick' },
    { id: 'send', kind: 'op', target: 'message.send' },
  ];
  static readonly messageSendLocationFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'pick', kind: 'op', target: 'location.pick' },
    { id: 'send', kind: 'op', target: 'message.send' },
  ];
  static readonly messageSendCardFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'pick', kind: 'op', target: 'contact.pick' },
    { id: 'confirm', kind: 'op', target: 'dialog.confirm' },
    { id: 'send', kind: 'op', target: 'message.send' },
  ];
  static readonly messageSendVoiceFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'record', kind: 'op', target: 'voice.record' },
    { id: 'send', kind: 'op', target: 'message.send' },
  ];
  static readonly messageRecallFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'confirm', kind: 'op', target: 'dialog.confirm' },
    { id: 'recall', kind: 'op', target: 'message.recall' },
  ];
  static readonly messageForwardFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'selectTarget', kind: 'page', target: 'forwardTarget' },
    { id: 'forward', kind: 'op', target: 'message.forward' },
  ];
  static readonly messageForwardCombineFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'selectTarget', kind: 'page', target: 'forwardTarget' },
    { id: 'forwardCombine', kind: 'op', target: 'message.forwardCombine' },
  ];
  static readonly messageReportFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'fillReason', kind: 'page', target: 'reportMessage' },
    { id: 'report', kind: 'op', target: 'message.report' },
  ];
  static readonly threadCreateFlow: ReadonlyArray<FlowStepSpec> = [
    { id: 'create', kind: 'op', target: 'thread.create' },
    { id: 'openThread', kind: 'nav', target: 'threadChat' },
  ];
}
