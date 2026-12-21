/**
 * demo/__tests__/phase2.e2e.test.tsx
 *
 * React Native 端二期 8 项全链路互动 E2E 验收测试：
 * - 真实直连本地 server-demo（http://127.0.0.1:3000）：完成账号注册/登录拿取真实 token 与 sessionToken
 * - 通过完整的内存态 react-native-chat-sdk 5.x 模拟器接入真实 SdkAdapter.setupKit / loginKit
 * - 挂载真实 demo/App.tsx（含 EmkitStackHost、5 个内置插件、3 个独立外部插件包）
 * - 逐项端到端验证二期全部 8 项交互闭环与异常降级，同时验证不会误触发 feature.custom 占位弹窗
 */

import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';

// ---------------------------------------------------------------------------
// 构造具备完整状态机行为的 react-native-chat-sdk 5.x 内存模拟器
// （原生桥接无法在 Node Jest 中运行，但上层 SdkAdapter / DataLayer / 8 大插件 / UI 均为 100% 真实运行）
// ---------------------------------------------------------------------------

interface MockSdkMessage {
  msgId: string;
  localMsgId: string;
  conversationId: string;
  chatType: number;
  from: string;
  to: string;
  serverTime: number;
  localTime: number;
  status: number;
  direction: number;
  attributes: Record<string, unknown>;
  body: Record<string, unknown>;
  isChatThread?: boolean;
}

interface MockSdkThread {
  threadId: string;
  threadName: string;
  parentId: string;
  msgId: string;
  owner: string;
  msgCount: number;
  memberCount: number;
  createAt: number;
  lastMessage?: MockSdkMessage;
}

const mockSdkState = {
  currentUserId: '',
  msgSeq: 100,
  threadSeq: 10,
  messages: new Map<string, MockSdkMessage>(),
  combinePayloads: new Map<string, MockSdkMessage[]>(),
  pinnedByConv: new Map<string, Set<string>>(),
  pinInfo: new Map<string, { operatorId: string; pinTime: number }>(),
  reactions: new Map<string, Map<string, Set<string>>>(),
  threads: new Map<string, MockSdkThread>(),
  shouldFailEdit: false,
  shouldFailTranslate: false,
  translateErrorMessage: 'translation service unavailable',
  reset() {
    this.currentUserId = '';
    this.msgSeq = 100;
    this.threadSeq = 10;
    this.messages.clear();
    this.combinePayloads.clear();
    this.pinnedByConv.clear();
    this.pinInfo.clear();
    this.reactions.clear();
    this.threads.clear();
    this.shouldFailEdit = false;
    this.shouldFailTranslate = false;
    this.translateErrorMessage = 'translation service unavailable';
  },
};

jest.mock('react-native-chat-sdk', () => {
  const ChatMessageType = {
    TXT: 'txt',
    IMAGE: 'img',
    VIDEO: 'video',
    LOCATION: 'loc',
    VOICE: 'voice',
    FILE: 'file',
    CUSTOM: 'custom',
    COMBINE: 'combine',
  };
  const ChatConversationType = { PeerChat: 0, GroupChat: 1, RoomChat: 2 };
  const ChatMessageChatType = { PeerChat: 0, GroupChat: 1, ChatRoom: 2 };
  const ChatMessageDirection = { SEND: 'send', RECEIVE: 'rec' };
  const ChatMessageStatus = { CREATE: 0, PROGRESS: 1, SUCCESS: 2, FAIL: 3 };
  const ChatSearchDirection = { UP: 0, DOWN: 1 };
  const ChatGroupPermissionType = { None: -1, Member: 0, Admin: 1, Owner: 2 };
  const ChatPushRemindType = { ALL: 0, MENTION_ONLY: 1, NONE: 2 };
  const ChatSilentModeParamType = { REMIND_TYPE: 0, SILENT_MODE_DURATION: 1, SILENT_MODE_INTERVAL: 2 };
  const ChatDataSyncType = { ALL: 0 };

  class ChatTextMessageBody {
    type = ChatMessageType.TXT;
    content: string;
    lastModifyTime = 0;
    translations?: Record<string, string>;
    constructor(params: { content: string }) {
      this.content = params.content;
    }
  }

  class ChatGroupConfigs {
    params: unknown;
    constructor(p: unknown) {
      this.params = p;
    }
  }

  class ChatSilentModeParam {
    params: unknown;
    constructor(p: unknown) {
      this.params = p;
    }
  }

  /** 生成模拟 SDK 消息 */
  const createSdkMsg = (
    targetId: string,
    chatType: number,
    body: Record<string, unknown>,
    opts?: { isChatThread?: boolean },
  ): MockSdkMessage => {
    mockSdkState.msgSeq += 1;
    const id = `sdk_msg_${mockSdkState.msgSeq}`;
    const now = Date.now() + mockSdkState.msgSeq;
    return {
      msgId: id,
      localMsgId: `local_${id}`,
      conversationId: targetId,
      chatType,
      from: mockSdkState.currentUserId || 'me',
      to: targetId,
      serverTime: now,
      localTime: now,
      status: ChatMessageStatus.CREATE,
      direction: ChatMessageDirection.SEND,
      attributes: {},
      body,
      isChatThread: Boolean(opts?.isChatThread),
    };
  };

  const ChatMessage = {
    createTextMessage: (targetId: string, content: string, chatType: number, opts?: { isChatThread?: boolean }) =>
      createSdkMsg(targetId, chatType, { type: ChatMessageType.TXT, content }, opts),
    createCombineMessage: (
      targetId: string,
      msgIds: string[],
      chatType: number,
      opts?: { title?: string; summary?: string; compatibleText?: string; isChatThread?: boolean },
    ) => {
      const msg = createSdkMsg(
        targetId,
        chatType,
        {
          type: ChatMessageType.COMBINE,
          title: opts?.title ?? '聊天记录',
          summary: opts?.summary ?? '',
          compatibleText: opts?.compatibleText ?? '',
        },
        opts,
      );
      const snapshots = msgIds
        .map((id) => mockSdkState.messages.get(id))
        .filter((m): m is MockSdkMessage => Boolean(m))
        .map((m) => ({ ...m, body: { ...m.body } }));
      mockSdkState.combinePayloads.set(msg.msgId, snapshots);
      return msg;
    },
    createLocationMessage: (targetId: string, latitude: string, longitude: string, chatType: number, opts?: { address?: string }) =>
      createSdkMsg(targetId, chatType, {
        type: ChatMessageType.LOCATION,
        latitude,
        longitude,
        address: opts?.address ?? '',
      }),
    createCustomMessage: (targetId: string, event: string, chatType: number, opts?: { params?: Record<string, string>; isChatThread?: boolean }) =>
      createSdkMsg(targetId, chatType, { type: ChatMessageType.CUSTOM, event, params: opts?.params ?? {} }, opts),
    createImageMessage: (targetId: string, localPath: string, chatType: number) =>
      createSdkMsg(targetId, chatType, { type: ChatMessageType.IMAGE, localPath }),
    createVoiceMessage: (targetId: string, localPath: string, chatType: number) =>
      createSdkMsg(targetId, chatType, { type: ChatMessageType.VOICE, localPath, duration: 2 }),
    createVideoMessage: (targetId: string, localPath: string, chatType: number) =>
      createSdkMsg(targetId, chatType, { type: ChatMessageType.VIDEO, localPath, duration: 3 }),
    createFileMessage: (targetId: string, localPath: string, chatType: number) =>
      createSdkMsg(targetId, chatType, { type: ChatMessageType.FILE, localPath }),
  };

  const clientInstance = {
    init: jest.fn(async () => {}),
    loginWithToken: jest.fn(async (userId: string) => {
      mockSdkState.currentUserId = userId;
    }),
    logout: jest.fn(async () => {
      mockSdkState.currentUserId = '';
    }),
    addConnectionListener: jest.fn(),
    removeConnectionListener: jest.fn(),
    chatManager: {
      addMessageListener: jest.fn(),
      removeMessageListener: jest.fn(),
      getAllConversations: jest.fn(async () => []),
      getConversation: jest.fn(async () => null),
      clearConversationUnreadMessageCount: jest.fn(async () => {}),
      deleteConversation: jest.fn(async () => {}),
      deleteConversationAllMessages: jest.fn(async () => {}),
      pinConversation: jest.fn(async () => {}),
      getMessage: jest.fn(async (msgId: string) => mockSdkState.messages.get(msgId) ?? null),
      sendMessage: jest.fn(
        (
          sdkMsg: MockSdkMessage,
          cb?: { onSuccess?: (m: MockSdkMessage) => void; onError?: (id: string, err: unknown) => void },
        ) => {
          sdkMsg.status = ChatMessageStatus.SUCCESS;
          sdkMsg.from = mockSdkState.currentUserId || sdkMsg.from;
          mockSdkState.messages.set(sdkMsg.msgId, sdkMsg);
          cb?.onSuccess?.(sdkMsg);
        },
      ),
      deleteMessage: jest.fn(async (_convId: string, _convType: number, msgId: string) => {
        mockSdkState.messages.delete(msgId);
      }),
      recallMessage: jest.fn(async (msgId: string) => {
        mockSdkState.messages.delete(msgId);
      }),
      modifyMsgBody: jest.fn(async ({ msgId, body }: { msgId: string; body: { content: string } }) => {
        if (mockSdkState.shouldFailEdit) {
          throw new Error('消息超过可编辑时限');
        }
        const existing = mockSdkState.messages.get(msgId);
        const now = Date.now();
        const updated: MockSdkMessage = existing
          ? {
              ...existing,
              body: { ...existing.body, type: ChatMessageType.TXT, content: body.content, lastModifyTime: now },
            }
          : {
              msgId,
              localMsgId: msgId,
              conversationId: 'peer_e2e',
              chatType: ChatMessageChatType.PeerChat,
              from: mockSdkState.currentUserId,
              to: 'peer_e2e',
              serverTime: now,
              localTime: now,
              status: ChatMessageStatus.SUCCESS,
              direction: ChatMessageDirection.SEND,
              attributes: {},
              body: { type: ChatMessageType.TXT, content: body.content, lastModifyTime: now },
            };
        mockSdkState.messages.set(msgId, updated);
        return updated;
      }),
      pinMessage: jest.fn(async (msgId: string) => {
        const msg = mockSdkState.messages.get(msgId);
        const convId = msg?.conversationId ?? 'peer_e2e';
        const set = mockSdkState.pinnedByConv.get(convId) ?? new Set<string>();
        set.add(msgId);
        mockSdkState.pinnedByConv.set(convId, set);
        mockSdkState.pinInfo.set(msgId, {
          operatorId: mockSdkState.currentUserId,
          pinTime: Date.now(),
        });
      }),
      unpinMessage: jest.fn(async (msgId: string) => {
        for (const set of mockSdkState.pinnedByConv.values()) {
          set.delete(msgId);
        }
        mockSdkState.pinInfo.delete(msgId);
      }),
      fetchPinnedMessages: jest.fn(async (convId: string) => {
        const ids = [...(mockSdkState.pinnedByConv.get(convId) ?? [])];
        return ids
          .map((id) => mockSdkState.messages.get(id))
          .filter((m): m is MockSdkMessage => Boolean(m));
      }),
      getMessagePinInfo: jest.fn(async (msgId: string) => mockSdkState.pinInfo.get(msgId) ?? null),
      fetchCombineMessageDetail: jest.fn(async (sdkMsg: MockSdkMessage) => {
        return [...(mockSdkState.combinePayloads.get(sdkMsg.msgId) ?? [])];
      }),
      addReaction: jest.fn(async (reaction: string, msgId: string) => {
        const byEmoji = mockSdkState.reactions.get(msgId) ?? new Map<string, Set<string>>();
        const users = byEmoji.get(reaction) ?? new Set<string>();
        users.add(mockSdkState.currentUserId);
        byEmoji.set(reaction, users);
        mockSdkState.reactions.set(msgId, byEmoji);
      }),
      removeReaction: jest.fn(async (reaction: string, msgId: string) => {
        const byEmoji = mockSdkState.reactions.get(msgId);
        byEmoji?.get(reaction)?.delete(mockSdkState.currentUserId);
      }),
      fetchReactionDetail: jest.fn(async (msgId: string, reaction: string) => {
        const users = [...(mockSdkState.reactions.get(msgId)?.get(reaction) ?? [])];
        return {
          list: [{ reaction, count: users.length, userList: users }],
          cursor: '',
        };
      }),
      translateMessage: jest.fn(async (sdkMsg: MockSdkMessage, langs: string[]) => {
        if (mockSdkState.shouldFailTranslate) {
          throw new Error(mockSdkState.translateErrorMessage);
        }
        const targetLang = langs[0] ?? 'zh-Hans';
        const content = String(sdkMsg.body?.content ?? '');
        return {
          ...sdkMsg,
          body: {
            ...sdkMsg.body,
            translations: {
              [targetLang]: `[SDK译文·${targetLang}] ${content}`,
            },
          },
        };
      }),
      createChatThread: jest.fn(async (name: string, msgId: string, groupId: string) => {
        mockSdkState.threadSeq += 1;
        const thread: MockSdkThread = {
          threadId: `thread_${mockSdkState.threadSeq}`,
          threadName: name,
          parentId: groupId,
          msgId,
          owner: mockSdkState.currentUserId,
          msgCount: 0,
          memberCount: 1,
          createAt: Date.now(),
        };
        mockSdkState.threads.set(thread.threadId, thread);
        return thread;
      }),
      fetchChatThreadWithParentFromServer: jest.fn(async (groupId: string) => ({
        list: [...mockSdkState.threads.values()].filter((t) => t.parentId === groupId),
        cursor: '',
      })),
      fetchChatThreadFromServer: jest.fn(async (threadId: string) => mockSdkState.threads.get(threadId) ?? null),
      leaveChatThread: jest.fn(async () => {}),
      destroyChatThread: jest.fn(async (threadId: string) => {
        mockSdkState.threads.delete(threadId);
      }),
    },
    contactManager: {
      addContactListener: jest.fn(),
      removeContactListener: jest.fn(),
      getAllContactsFromDB: jest.fn(async () => []),
      addContact: jest.fn(async () => {}),
      acceptInvitation: jest.fn(async () => {}),
      declineInvitation: jest.fn(async () => {}),
      deleteContact: jest.fn(async () => {}),
    },
    groupManager: {
      addGroupListener: jest.fn(),
      removeGroupListener: jest.fn(),
      getJoinedGroups: jest.fn(async () => []),
      leaveGroup: jest.fn(async () => {}),
      destroyGroup: jest.fn(async () => {}),
    },
    pushManager: {
      setSilentModeForConversation: jest.fn(async () => {}),
      removeSilentModeForConversation: jest.fn(async () => {}),
    },
  };

  return {
    ChatClient: { getInstance: () => clientInstance },
    ChatOptions: { withAppKey: (opts: unknown) => opts },
    ChatMessage,
    ChatMessageType,
    ChatConversationType,
    ChatMessageChatType,
    ChatMessageDirection,
    ChatMessageStatus,
    ChatSearchDirection,
    ChatGroupPermissionType,
    ChatPushRemindType,
    ChatSilentModeParamType,
    ChatDataSyncType,
    ChatTextMessageBody,
    ChatGroupConfigs,
    ChatSilentModeParam,
  };
});

import { ChatClient } from 'react-native-chat-sdk';
import {
  ChatPage,
  ConversationType,
  DataLayer,
  EventNames,
  KitEngine,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
} from '@emkit/react-native';
import { setupKit } from '@emkit/react-native/sdk';
import { createTranslatePlugin } from '@emkit/react-native-translate';
import App from '../App';
import { demoKit, fetchMyMessageReports, initDemoKit } from '../src/chatService';

describe('RN 端二期 8 项全链路互动 E2E 验收（真实 server-demo http://127.0.0.1:3000 + 完整 Demo 渲染）', () => {
  const uniqueSuffix = Date.now().toString(36);
  const testUser = `rn_p2_${uniqueSuffix}`;
  const testPass = 'pass123456';
  const alertSpy = jest.spyOn(Alert, 'alert');

  beforeAll(async () => {
    // 确认本地真实 server-demo 健康在线
    const healthResp = await fetch('http://127.0.0.1:3000/health');
    expect(healthResp.ok).toBe(true);
    const healthJson = (await healthResp.json()) as { status?: string };
    expect(healthJson.status).toBe('ok');
  });

  beforeEach(() => {
    alertSpy.mockReset();
    alertSpy.mockImplementation(() => {});
  });

  afterAll(() => {
    alertSpy.mockRestore();
  });

  it('全链路验收 1~6 & 8：真实 server-demo 注册登录进入 Demo → 逐项交互验收引用/编辑/置顶/多选合并转发与批量删除/举报/表情回应/群话题', async () => {
    const view = render(<App />);

    // 0. 通过真实 server-demo 注册并登录进入 Demo 主界面
    await waitFor(() => expect(view.getByTestId('auth-tab-register')).toBeTruthy(), { timeout: 10000 });
    fireEvent.press(view.getByTestId('auth-tab-register'));
    fireEvent.changeText(view.getByTestId('auth-username-input'), testUser);
    fireEvent.changeText(view.getByTestId('auth-password-input'), testPass);
    fireEvent.changeText(view.getByTestId('auth-confirm-password-input'), testPass);
    fireEvent.changeText(view.getByTestId('auth-nickname-input'), '二期验收用户');
    fireEvent.press(view.getByTestId('auth-submit-btn'));

    // 等待进入主界面三 Tab 栏
    await waitFor(() => expect(view.getByTestId('main-tab-bar')).toBeTruthy(), { timeout: 15000 });

    const { dataLayer } = await initDemoKit(() => testPass);
    // 预置一个单聊目标会话（peer_a）、一个转发目标联系人（peer_b）与一个群聊会话（group_p2）
    act(() => {
      dataLayer.upsertContact({ userId: 'peer_b', nickname: '转发目标B' });
      dataLayer.upsertConversation({
        conversationId: 'peer_a',
        type: ConversationType.Single,
        unreadCount: 0,
        lastMessageAt: Date.now(),
        isPinned: false,
        isMuted: false,
        name: '单聊好友A',
      });
      dataLayer.upsertGroup({
        groupId: 'group_p2',
        name: '二期验收群',
        ownerId: testUser,
        memberCount: 3,
      });
      dataLayer.upsertConversation({
        conversationId: 'group_p2',
        type: ConversationType.Group,
        unreadCount: 0,
        lastMessageAt: Date.now() - 1000,
        isPinned: false,
        isMuted: false,
        name: '二期验收群',
      });
    });

    // 进入单聊好友A
    await waitFor(() => expect(view.getByTestId('conv-item-peer_a')).toBeTruthy());
    fireEvent.press(view.getByTestId('conv-item-peer_a'));
    await waitFor(() => expect(view.getByTestId('chat-page')).toBeTruthy());

    // 先发送两条原始文本消息，作为后续所有交互的真实目标消息
    fireEvent.changeText(view.getByTestId('chat-input'), '第一条原始消息');
    fireEvent.press(view.getByTestId('chat-send-btn'));
    const singleKey = dataLayer.convKey(ConversationType.Single, 'peer_a');
    await waitFor(() => expect(dataLayer.getMessageWindow(singleKey)).toHaveLength(1));
    const msg1 = dataLayer.getMessageWindow(singleKey)[0]!;

    fireEvent.changeText(view.getByTestId('chat-input'), '第二条原始消息');
    fireEvent.press(view.getByTestId('chat-send-btn'));
    await waitFor(() => expect(dataLayer.getMessageWindow(singleKey)).toHaveLength(2));
    const msg2 = dataLayer.getMessageWindow(singleKey)[1]!;

    // =========================================================================
    // 验收 1：引用回复（builtin.quote）
    // 长按点引用 → composer.top 预览条出现 → 发送写入 ext.msgQuote → 气泡顶渲染引用块 → 点击触发回跳高亮
    // =========================================================================
    fireEvent(view.getByTestId(`msg-bubble-${msg1.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-reply'));
    expect(view.getByTestId('quote-composer-bar')).toBeTruthy();

    fireEvent.changeText(view.getByTestId('chat-input'), '这是引用第一条的回复');
    fireEvent.press(view.getByTestId('chat-send-btn'));
    await waitFor(() => expect(dataLayer.getMessageWindow(singleKey)).toHaveLength(3));
    const replyMsg = dataLayer.getMessageWindow(singleKey)[2]!;
    expect(replyMsg.ext.msgQuote).toContain('第一条原始消息');
    expect(replyMsg.quote?.msgId).toBe(msg1.messageId);

    // 气泡顶渲染引用块，点击触发回跳高亮
    await waitFor(() => expect(view.getByTestId(`msg-quote-block-${replyMsg.messageId}`)).toBeTruthy());
    fireEvent.press(view.getByTestId(`msg-quote-block-${replyMsg.messageId}`));
    await waitFor(() => {
      expect(view.getByTestId(`msg-row-${msg1.messageId}`).props.accessibilityState).toEqual({
        selected: true,
      });
    });

    // =========================================================================
    // 验收 2：消息编辑（builtin.edit）
    // 长按点编辑 → 弹窗修改提交 → 气泡文案更新与「已编辑」标注显示；失败时优雅 feedback 不崩溃
    // =========================================================================
    fireEvent(view.getByTestId(`msg-bubble-${msg1.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-edit'));
    expect(view.getByTestId('edit-message-modal')).toBeTruthy();
    fireEvent.changeText(view.getByTestId('edit-message-input'), '第一条已编辑文案');
    fireEvent.press(view.getByTestId('edit-message-confirm'));

    await waitFor(() => {
      expect(view.getByTestId(`msg-text-${msg1.messageId}`).props.children).toBe('第一条已编辑文案');
      expect(view.getByTestId(`msg-edited-${msg1.messageId}`)).toBeTruthy();
    });

    // 模拟编辑失败：验证触发 feedback 错误提示且不崩溃
    mockSdkState.shouldFailEdit = true;
    const editFeedbacks: Array<{ kind?: string; message?: string }> = [];
    const unsubEditFb = demoKit.onKitEvent(EventNames.feedback, (p) => {
      editFeedbacks.push(p as { kind?: string; message?: string });
    });
    fireEvent(view.getByTestId(`msg-bubble-${msg1.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-edit'));
    fireEvent.changeText(view.getByTestId('edit-message-input'), '将会失败的修改');
    fireEvent.press(view.getByTestId('edit-message-confirm'));
    await waitFor(() =>
      expect(editFeedbacks.some((f) => f.kind === 'error' && f.message?.includes('可编辑时限'))).toBe(true),
    );
    fireEvent.press(view.getByTestId('edit-message-cancel'));
    unsubEditFb();
    mockSdkState.shouldFailEdit = false;

    // =========================================================================
    // 验收 3：消息置顶（builtin.pin）
    // 长按置顶 → chat.banner 横幅出现 → 点击进入 PinnedMessagesPage → 取消置顶横幅消失
    // =========================================================================
    fireEvent(view.getByTestId(`msg-bubble-${msg1.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-pin'));
    await waitFor(() => expect(view.getByTestId('chat-pinned-banner')).toBeTruthy());

    // 点击顶部横幅进入 PinnedMessagesPage
    fireEvent.press(view.getByTestId('chat-pinned-banner'));
    await waitFor(() => expect(view.getByTestId('pinned-messages-page')).toBeTruthy());
    expect(view.getByTestId(`pinned-item-${msg1.messageId}`)).toBeTruthy();

    // 取消置顶并返回聊天页，验证横幅消失
    fireEvent.press(view.getByTestId(`unpin-btn-${msg1.messageId}`));
    await waitFor(() => expect(view.getByTestId('pinned-empty')).toBeTruthy());
    fireEvent.press(view.getByTestId('pinned-back-btn'));
    await waitFor(() => expect(view.getByTestId('chat-page')).toBeTruthy());
    expect(view.queryByTestId('chat-pinned-banner')).toBeNull();

    // =========================================================================
    // 验收 5：消息举报（builtin.report + Demo override -> server-demo /api/messages/report）
    // 长按举报 → 打开 ReportMessagePage 选原因提交 → 真实命中 server-demo 落盘并触发 1 次 success feedback
    // =========================================================================
    const reportFeedbacks: Array<{ kind?: string; messageKey?: string }> = [];
    const unsubReportFb = demoKit.onKitEvent(EventNames.feedback, (p) => {
      reportFeedbacks.push(p as { kind?: string; messageKey?: string });
    });
    fireEvent(view.getByTestId(`msg-bubble-${msg2.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-report'));
    await waitFor(() => expect(view.getByTestId('report-message-page')).toBeTruthy());
    fireEvent.press(view.getByTestId('report-tag-垃圾广告'));
    fireEvent.changeText(view.getByTestId('report-reason-input'), '疑似广告推广');
    fireEvent.press(view.getByTestId('report-submit-btn'));
    await waitFor(() => expect(view.queryByTestId('report-message-page')).toBeNull());
    await waitFor(() => expect(reportFeedbacks).toHaveLength(1));
    expect(reportFeedbacks[0]?.kind).toBe('success');
    unsubReportFb();

    // 校验真实 server-demo 已持久化该条消息举报记录
    const persistedReports = await fetchMyMessageReports();
    const matchedReport = persistedReports.find((r) => r.messageId === msg2.messageId);
    expect(matchedReport).toBeTruthy();
    expect(matchedReport?.conversationId).toBe('peer_a');
    expect(matchedReport?.conversationType).toBe('single');
    expect(matchedReport?.tag).toBe('垃圾广告');
    expect(matchedReport?.reason).toBe('疑似广告推广');
    expect(matchedReport?.status).toBe('received');

    // =========================================================================
    // 验收 6：表情回应（@emkit/react-native-reaction）
    // 长按添加 👍 → 气泡下方胶囊渲染 👍 1 → 长按查看成员详情 → 再次点击取消回应
    // 同时验证不会误触发 feature.custom 弹窗
    // =========================================================================
    alertSpy.mockClear();
    fireEvent(view.getByTestId(`msg-bubble-${msg2.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-reaction'));
    expect(view.getByTestId(`reaction-picker-${msg2.messageId}`)).toBeTruthy();
    // 确认未弹出「需接入原生能力」误报 Alert
    expect(alertSpy).not.toHaveBeenCalledWith('需接入原生能力', expect.anything());

    fireEvent.press(view.getByTestId(`reaction-pick-${msg2.messageId}-👍`));
    await waitFor(() => expect(view.getByTestId(`reaction-chip-${msg2.messageId}-👍`)).toBeTruthy());
    expect(view.getByText('👍')).toBeTruthy();
    expect(view.getByText('1')).toBeTruthy();

    // 长按胶囊查看回应成员详情
    fireEvent(view.getByTestId(`reaction-chip-${msg2.messageId}-👍`), 'longPress');
    await waitFor(() => expect(view.getByTestId('reaction-detail-modal')).toBeTruthy());
    await waitFor(() =>
      expect(within(view.getByTestId('reaction-detail-modal')).getByText(testUser)).toBeTruthy(),
    );
    fireEvent.press(view.getByTestId('reaction-detail-close'));

    // 再次点击胶囊取消回应
    fireEvent.press(view.getByTestId(`reaction-chip-${msg2.messageId}-👍`));
    await waitFor(() => expect(view.queryByTestId(`reaction-chip-${msg2.messageId}-👍`)).toBeNull());

    // =========================================================================
    // 验收 7（Demo 端完整交互部分）：消息翻译（@emkit/react-native-translate）
    // 长按翻译 → 气泡下方译文卡片渲染 → 点击「收起」隐藏 → 再次长按可重新展开（无误报 Alert）
    // =========================================================================
    alertSpy.mockClear();
    fireEvent(view.getByTestId(`msg-bubble-${msg2.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-translate'));
    await waitFor(() => expect(view.getByTestId(`translation-card-${msg2.messageId}`)).toBeTruthy());
    expect(view.getByTestId(`translation-text-${msg2.messageId}`).props.children).toContain('第二条原始消息');
    expect(alertSpy).not.toHaveBeenCalledWith('需接入原生能力', expect.anything());

    // 点击「收起」隐藏译文卡片
    fireEvent.press(view.getByTestId(`translation-hide-${msg2.messageId}`));
    await waitFor(() => expect(view.queryByTestId(`translation-card-${msg2.messageId}`)).toBeNull());

    // 再次长按消息：菜单应恢复显示「翻译」，点击后重新展开译文卡片
    fireEvent(view.getByTestId(`msg-bubble-${msg2.messageId}`), 'longPress');
    expect(view.getByTestId('msg-action-translate')).toBeTruthy();
    fireEvent.press(view.getByTestId('msg-action-translate'));
    await waitFor(() => expect(view.getByTestId(`translation-card-${msg2.messageId}`)).toBeTruthy());

    // =========================================================================
    // 验收 4：多选与合并转发（builtin.forward）+ 批量删除
    // 进入多选勾选 2 条 → 合并转发选目标 → 目标会话渲染 [聊天记录] 卡片 → 打开 CombineDetailPage 展示子消息
    // 以及多选批量删除
    // =========================================================================
    fireEvent(view.getByTestId(`msg-bubble-${msg1.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-multiSelect'));
    expect(view.getByTestId('multi-select-toolbar')).toBeTruthy();
    // 勾选第 2 条消息（第 1 条已自动勾选）
    fireEvent.press(view.getByTestId(`msg-select-${msg2.messageId}`));
    fireEvent.press(view.getByTestId('multi-combine-btn'));

    // EmkitStackHost 弹出转发目标选择页
    await waitFor(() => expect(view.getByTestId('forward-target-page')).toBeTruthy());
    fireEvent.press(view.getByTestId('forward-target-peer_b'));
    fireEvent.press(view.getByTestId('forward-target-confirm-btn'));
    await waitFor(() => expect(view.queryByTestId('forward-target-page')).toBeNull());

    // 验证目标会话 peer_b 已收到合并转发消息
    const targetKey = dataLayer.convKey(ConversationType.Single, 'peer_b');
    await waitFor(() => expect(dataLayer.getMessageWindow(targetKey)).toHaveLength(1));
    const combineMsg = dataLayer.getMessageWindow(targetKey)[0]!;
    expect(combineMsg.type).toBe(MessageType.Combine);

    // 验证当前会话多选批量删除：勾选 msg1 与 msg2 并点击批量删除
    fireEvent(view.getByTestId(`msg-bubble-${msg1.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-multiSelect'));
    fireEvent.press(view.getByTestId(`msg-select-${msg2.messageId}`));
    fireEvent.press(view.getByTestId('multi-delete-btn'));
    await waitFor(() => expect(dataLayer.getMessageWindow(singleKey)).toHaveLength(1));
    expect(dataLayer.findMessageById(msg1.messageId)).toBeUndefined();
    expect(dataLayer.findMessageById(msg2.messageId)).toBeUndefined();

    // 返回主界面进入 peer_b 聊天页，验证渲染 [聊天记录] 卡片并点击进入 CombineDetailPage
    fireEvent.press(view.getByTestId('chat-back-btn'));
    await waitFor(() => expect(view.getByTestId('conv-item-peer_b')).toBeTruthy());
    fireEvent.press(view.getByTestId('conv-item-peer_b'));
    await waitFor(() => expect(view.getByTestId(`msg-combine-${combineMsg.messageId}`)).toBeTruthy());

    fireEvent.press(view.getByTestId(`msg-combine-${combineMsg.messageId}`));
    await waitFor(() => expect(view.getByTestId('combine-detail-page')).toBeTruthy());
    await waitFor(() => expect(view.getByText('第一条已编辑文案')).toBeTruthy());
    expect(view.getByText('第二条原始消息')).toBeTruthy();

    // 从 CombineDetailPage 返回应回到 peer_b 聊天页而非主 Tab
    fireEvent.press(view.getByTestId('combine-detail-back-btn'));
    await waitFor(() => expect(view.getByTestId('chat-page')).toBeTruthy());
    fireEvent.press(view.getByTestId('chat-back-btn'));

    // =========================================================================
    // 验收 8：群话题（@emkit/react-native-thread）
    // 进入群聊 → 发群消息 → 长按发起话题进入 ThreadChatPage 回复 → 群详情点「群话题」进入 ThreadListPage 验证
    // =========================================================================
    await waitFor(() => expect(view.getByTestId('conv-item-group_p2')).toBeTruthy());
    fireEvent.press(view.getByTestId('conv-item-group_p2'));
    await waitFor(() => expect(view.getByTestId('chat-page')).toBeTruthy());

    // 发送一条群消息作为话题父消息
    fireEvent.changeText(view.getByTestId('chat-input'), '群里讨论二期验收方案');
    fireEvent.press(view.getByTestId('chat-send-btn'));
    const groupKey = dataLayer.convKey(ConversationType.Group, 'group_p2');
    await waitFor(() => expect(dataLayer.getMessageWindow(groupKey)).toHaveLength(1));
    const groupMsg = dataLayer.getMessageWindow(groupKey)[0]!;

    // 长按群消息发起话题 → 自动跳转 ThreadChatPage
    fireEvent(view.getByTestId(`msg-bubble-${groupMsg.messageId}`), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-thread'));
    await waitFor(() => expect(view.getByTestId('thread-chat-page')).toBeTruthy());

    // 在 ThreadChatPage 发送一条话题回复
    fireEvent.changeText(view.getByTestId('thread-chat-input'), '这是一条话题内回复');
    fireEvent.press(view.getByTestId('thread-chat-send-btn'));
    await waitFor(() => expect(view.getByText('这是一条话题内回复')).toBeTruthy());

    // 确认话题消息没有污染主会话列表（不会出现以 thread_ 开头的普通会话）
    const convIds = dataLayer.getConversationList().map((c) => c.conversationId);
    expect(convIds.some((id) => id.startsWith('thread_'))).toBe(false);

    // 从 ThreadChatPage 返回进入 ThreadListPage，再返回群详情页验证「群话题」入口
    fireEvent.press(view.getByTestId('thread-chat-back-btn'));
    await waitFor(() => expect(view.getByTestId('thread-list-page')).toBeTruthy());
    const threads = dataLayer.getGroupThreads('group_p2');
    expect(threads.length).toBeGreaterThanOrEqual(1);
    const createdThread = threads[0]!;
    expect(view.getByTestId(`thread-item-${createdThread.threadId}`)).toBeTruthy();

    // 返回群详情页，再点击「群话题」入口进入 ThreadListPage
    fireEvent.press(view.getByTestId('thread-list-back-btn'));
    await waitFor(() => expect(view.getByTestId('group-detail-page')).toBeTruthy());
    fireEvent.press(view.getByTestId('group-detail-action-thread'));
    await waitFor(() => expect(view.getByTestId('thread-list-page')).toBeTruthy());
    fireEvent.press(view.getByTestId(`thread-item-${createdThread.threadId}`));
    await waitFor(() => expect(view.getByTestId('thread-chat-page')).toBeTruthy());
  }, 30000);

  it('验收 7（独立验证）：translateProvider 自定义接管与 SDK 翻译报错优雅降级', async () => {
    // 场景 A：传入自定义 translateProvider，接管 Ops.messageTranslate 并自动写回 DataLayer 渲染译文卡片
    const customEngine = new KitEngine();
    const customProvider = jest.fn(async (text: string, targetLang: string) => `[自定义译文:${targetLang}] ${text}`);
    const customDl = setupKit(customEngine, ChatClient.getInstance(), {
      plugins: [createTranslatePlugin({ defaultTargetLang: 'en', translateProvider: customProvider })],
      tokenProvider: async () => ({ token: 'tok' }),
    });
    const customMsg: Message = {
      messageId: 'tr_custom_1',
      localId: 'tr_custom_1',
      conversationId: 'peer_tr',
      conversationType: ConversationType.Single,
      from: 'alice',
      to: 'me',
      type: MessageType.Text,
      text: '你好翻译插件',
      timestamp: Date.now(),
      localTimestamp: Date.now(),
      status: MessageStatus.Received,
      direction: MessageDirection.Receive,
      ext: {},
    };
    customDl.upsertMessage(customMsg);

    const viewA = render(
      <ChatPage
        kit={customEngine}
        dataLayer={customDl}
        conversationId="peer_tr"
        conversationType={ConversationType.Single}
      />,
    );

    fireEvent(viewA.getByTestId('msg-bubble-tr_custom_1'), 'longPress');
    fireEvent.press(viewA.getByTestId('msg-action-translate'));
    await waitFor(() => expect(viewA.getByTestId('translation-card-tr_custom_1')).toBeTruthy());
    expect(customProvider).toHaveBeenCalledWith('你好翻译插件', 'en', expect.objectContaining({ messageId: 'tr_custom_1' }));
    expect(viewA.getByTestId('translation-text-tr_custom_1').props.children).toBe('[自定义译文:en] 你好翻译插件');

    // 场景 B：未配置 translateProvider 且 SDK translateMessage 报错，优雅派发 feedback 不崩溃
    const failEngine = new KitEngine();
    const failDl = setupKit(failEngine, ChatClient.getInstance(), {
      plugins: [createTranslatePlugin()],
      tokenProvider: async () => ({ token: 'tok' }),
    });
    const feedbacks: Array<{ kind?: string; messageKey?: string; message?: string }> = [];
    failEngine.onKitEvent(EventNames.feedback, (p) => {
      feedbacks.push(p as { kind?: string; messageKey?: string; message?: string });
    });

    const failMsg: Message = {
      ...customMsg,
      messageId: 'tr_fail_1',
      localId: 'tr_fail_1',
      text: 'Hello unavailable',
    };
    failDl.upsertMessage(failMsg);
    // 在模拟 SDK 中写入该消息并开启翻译报错开关
    mockSdkState.messages.set('tr_fail_1', {
      msgId: 'tr_fail_1',
      localMsgId: 'tr_fail_1',
      conversationId: 'peer_tr',
      chatType: 0,
      from: 'alice',
      to: 'me',
      serverTime: Date.now(),
      localTime: Date.now(),
      status: 2,
      direction: 1,
      attributes: {},
      body: { type: 'txt', content: 'Hello unavailable' },
    });
    mockSdkState.shouldFailTranslate = true;

    const viewB = render(
      <ChatPage
        kit={failEngine}
        dataLayer={failDl}
        conversationId="peer_tr"
        conversationType={ConversationType.Single}
      />,
    );

    fireEvent(viewB.getByTestId('msg-bubble-tr_fail_1'), 'longPress');
    fireEvent.press(viewB.getByTestId('msg-action-translate'));
    await waitFor(() =>
      expect(feedbacks.some((f) => f.kind === 'error' && f.messageKey === 'translation.unavailable')).toBe(true),
    );
    expect(viewB.queryByTestId('translation-card-tr_fail_1')).toBeNull();
    mockSdkState.shouldFailTranslate = false;
  });

  it('分层边界验证：Kit 层 Ops.messageReport 默认实现仅提示由宿主 override 对接业务 AppServer', async () => {
    const rawEngine = new KitEngine();
    setupKit(rawEngine, ChatClient.getInstance(), {
      tokenProvider: async () => ({ token: 'tok' }),
    });
    await expect(
      rawEngine.run(Ops.messageReport, {
        messageId: 'msg_no_override',
        tag: '垃圾广告',
        reason: '测试默认提示',
      }),
    ).rejects.toThrow(/override\(Ops\.messageReport\).*AppServer/);
  });
});
