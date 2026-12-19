/**
 * src/sdk/SdkAdapter.ts
 *
 * Wires a real ChatClient (react-native-chat-sdk) into KitEngine:
 *   kit.setup(sdkClient, config)  → registers listeners + ops
 *   kit.login(userId)             → runs auth.login op (interceptable)
 *
 * SDK deps (ChatClient) are imported here only, keeping core/engine.ts clean.
 *
 * NOTE: This file is NOT imported by src/index.ts because it imports native
 * react-native-chat-sdk, which must not be pulled into Jest test environments.
 * Example apps import it directly: '@emkit/react-native/src/sdk/SdkAdapter'.
 *
 * Catalog version: 0.1.0 (copied from spec/generated/ts/catalog.ts)
 */

import {
  ChatClient,
  ChatConversationType,
  ChatDataSyncType,
  ChatMessage,
  ChatMessageChatType,
  ChatMessageDirection,
  ChatMessageEventListener,
  ChatMessageStatus,
  ChatMessageType,
  ChatSearchDirection,
  ChatTextMessageBody,
} from 'react-native-chat-sdk';

import { KitEngine } from '../core/engine';
import { Conversation, ConversationType, Message, MessageStatus, MessageType } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import {
  ConversationType as CatalogConversationType,
  EventNames,
  MessageLoadHistoryInput,
  MessageLoadHistoryOutput,
  MessageSendInput,
  MessageSendOutput,
  Ops,
} from '../generated/catalog';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

export interface KitSdkConfig {
  /** Called by auth.login op to obtain a token for userId. */
  tokenProvider: (userId: string) => Promise<{ token: string }>;
}

// ---------------------------------------------------------------------------
// Per-engine state (stored externally to keep KitEngine clean)
// ---------------------------------------------------------------------------

interface SdkState {
  sdkClient: ChatClient;
  config: KitSdkConfig;
  dataLayer: DataLayer;
  currentUserId?: string;
  msgListener: ChatMessageEventListener;
}

const _sdkStateMap = new WeakMap<KitEngine, SdkState>();

// ---------------------------------------------------------------------------
// SDK ↔ kit type conversions
// ---------------------------------------------------------------------------

function sdkConvTypeToKit(t: ChatConversationType): ConversationType {
  return t === ChatConversationType.PeerChat ? 'single' : 'group';
}

function sdkMsgTypeToKit(t: ChatMessageType): MessageType {
  switch (t) {
    case ChatMessageType.TXT: return 'text';
    case ChatMessageType.IMAGE: return 'image';
    case ChatMessageType.VOICE: return 'voice';
    case ChatMessageType.VIDEO: return 'video';
    case ChatMessageType.FILE: return 'file';
    case ChatMessageType.LOCATION: return 'location';
    case ChatMessageType.CUSTOM: return 'userCard'; // kit treats custom as userCard for now
    default: return 'unknown';
  }
}

function sdkMsgStatusToKit(
  status: ChatMessageStatus,
  direction: ChatMessageDirection,
): MessageStatus {
  if (direction === ChatMessageDirection.RECEIVE) return 'received';
  switch (status) {
    case ChatMessageStatus.SUCCESS: return 'sent';
    case ChatMessageStatus.FAIL: return 'failed';
    default: return 'sending';
  }
}

export function sdkMsgToKit(sdkMsg: ChatMessage): Message {
  const textBody =
    sdkMsg.body?.type === ChatMessageType.TXT
      ? (sdkMsg.body as ChatTextMessageBody)
      : undefined;

  const convType = sdkConvTypeToKit(
    sdkMsg.chatType === ChatMessageChatType.PeerChat
      ? ChatConversationType.PeerChat
      : ChatConversationType.GroupChat,
  );

  return {
    messageId: sdkMsg.msgId,
    localId: sdkMsg.localMsgId,
    conversationId: sdkMsg.conversationId,
    conversationType: convType,
    type: sdkMsgTypeToKit(sdkMsg.body?.type ?? ChatMessageType.TXT),
    from: sdkMsg.from,
    to: sdkMsg.to,
    text: textBody?.content,
    ext: sdkMsg.attributes ?? {},
    timestamp: sdkMsg.serverTime,
    localTime: sdkMsg.localTime,
    status: sdkMsgStatusToKit(sdkMsg.status, sdkMsg.direction),
    isRead: sdkMsg.isRead,
  };
}

async function sdkConvToKit(
  sdkConv: ChatConversationType,
  convId: string,
  client: ChatClient,
): Promise<Conversation | null> {
  try {
    const conv = await client.chatManager.getConversation(convId, sdkConv, false);
    if (!conv) return null;
    const unread = await conv.getUnreadCount();
    const latestMsg = await conv.getLatestMessage();
    const convType = sdkConvTypeToKit(sdkConv);
    return {
      conversationId: convId,
      type: convType,
      unreadCount: unread,
      lastMessage: latestMsg ? sdkMsgToKit(latestMsg) : undefined,
      timestamp: latestMsg?.serverTime ?? 0,
      pinned: conv.isPinned ?? false,
      name: conv.displayName,
      avatar: conv.displayAvatar,
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Reload conversations into the data layer
// ---------------------------------------------------------------------------

async function reloadConversations(state: SdkState): Promise<void> {
  try {
    const sdkConvs = await state.sdkClient.chatManager.getAllConversations(true);
    for (const sdkConv of sdkConvs) {
      const unread = await sdkConv.getUnreadCount();
      const latestMsg = await sdkConv.getLatestMessage();
      const convType = sdkConvTypeToKit(sdkConv.convType);
      const kitConv: Conversation = {
        conversationId: sdkConv.convId,
        type: convType,
        unreadCount: unread,
        lastMessage: latestMsg ? sdkMsgToKit(latestMsg) : undefined,
        timestamp: latestMsg?.serverTime ?? 0,
        pinned: sdkConv.isPinned ?? false,
        name: sdkConv.displayName,
        avatar: sdkConv.displayAvatar,
      };
      state.dataLayer.upsertConversation(kitConv);
    }
  } catch (e) {
    console.warn('[SdkAdapter] reloadConversations failed', e);
  }
}

// ---------------------------------------------------------------------------
// Reload message window for the open conversation
// ---------------------------------------------------------------------------

async function reloadOpenConvWindow(state: SdkState, engine: KitEngine): Promise<void> {
  const openKey = state.dataLayer.openConvKey;
  if (!openKey) return;
  const [typeStr, ...convIdParts] = openKey.split(':');
  const convId = convIdParts.join(':');
  const sdkConvType =
    typeStr === 'single' ? ChatConversationType.PeerChat : ChatConversationType.GroupChat;
  try {
    const conv = await state.sdkClient.chatManager.getConversation(convId, sdkConvType, false);
    if (!conv) return;
    const msgs = await conv.getMsgs({
      startMsgId: '',
      direction: ChatSearchDirection.DOWN,
      loadCount: 20,
    });
    const existing = state.dataLayer.getMessageWindow(openKey);
    const existingIds = new Set(existing.map(m => m.messageId));
    for (const sdkMsg of msgs) {
      if (!existingIds.has(sdkMsg.msgId)) {
        state.dataLayer.upsertMessage(sdkMsgToKit(sdkMsg));
      }
    }
  } catch (e) {
    console.warn('[SdkAdapter] reloadOpenConvWindow failed', e);
  }
}

// ---------------------------------------------------------------------------
// Register SDK ops on the engine
// ---------------------------------------------------------------------------

function registerSdkOps(engine: KitEngine, state: SdkState): void {
  const { sdkClient, config, dataLayer } = state;

  // auth.login
  engine.register(Ops.authLogin, async ({ userId }) => {
    const { token } = await config.tokenProvider(userId);
    await sdkClient.loginWithToken(userId, token);
    state.currentUserId = userId;
    // Conversation list loaded on onConnected
  });

  // auth.logout
  engine.register(Ops.authLogout, async () => {
    await sdkClient.logout(false);
    state.currentUserId = undefined;
    dataLayer.clear();
  });

  // conversation.loadList
  engine.register(Ops.conversationLoadList, async () => {
    const sdkConvs = await sdkClient.chatManager.getAllConversations(true);
    const items: Conversation[] = [];
    for (const sdkConv of sdkConvs) {
      const unread = await sdkConv.getUnreadCount();
      const latestMsg = await sdkConv.getLatestMessage();
      const convType = sdkConvTypeToKit(sdkConv.convType);
      const kitConv: Conversation = {
        conversationId: sdkConv.convId,
        type: convType,
        unreadCount: unread,
        lastMessage: latestMsg ? sdkMsgToKit(latestMsg) : undefined,
        timestamp: latestMsg?.serverTime ?? 0,
        pinned: sdkConv.isPinned ?? false,
        name: sdkConv.displayName,
        avatar: sdkConv.displayAvatar,
      };
      dataLayer.upsertConversation(kitConv);
      items.push(kitConv);
    }
    return { items };
  });

  // conversation.markRead
  engine.register(Ops.conversationMarkRead, async ({ conversationId, type }) => {
    const sdkConvType =
      type === CatalogConversationType.Single
        ? ChatConversationType.PeerChat
        : ChatConversationType.GroupChat;
    await sdkClient.chatManager.clearConversationUnreadMessageCount(conversationId);
    // Update data layer unread to 0
    const convType: ConversationType = type === CatalogConversationType.Single ? 'single' : 'group';
    dataLayer.updateConversationUnread(convType, conversationId, 0);
    // Verify from SDK
    const conv = await sdkClient.chatManager.getConversation(conversationId, sdkConvType, false);
    if (conv) {
      const realUnread = await conv.getUnreadCount();
      dataLayer.updateConversationUnread(convType, conversationId, realUnread);
    }
  });

  // message.send
  engine.register(Ops.messageSend, async (input: MessageSendInput): Promise<MessageSendOutput> => {
    const kitMsg = input.message;
    const sdkChatType =
      kitMsg.conversationType === 'single'
        ? ChatMessageChatType.PeerChat
        : ChatMessageChatType.GroupChat;

    const sdkMsg = ChatMessage.createTextMessage(kitMsg.to, kitMsg.text ?? '', sdkChatType);
    // Map kit ext → SDK attributes
    if (kitMsg.ext && Object.keys(kitMsg.ext).length > 0) {
      sdkMsg.attributes = kitMsg.ext as Record<string, unknown>;
    }

    // Insert local "sending" placeholder
    const localKitMsg: Message = {
      messageId: sdkMsg.msgId,   // local UUID (pre-send)
      localId: sdkMsg.localMsgId, // localTime.toString()
      conversationId: kitMsg.conversationId,
      conversationType: kitMsg.conversationType,
      type: 'text',
      from: kitMsg.from || (state.currentUserId ?? ''),
      to: kitMsg.to,
      text: kitMsg.text,
      ext: kitMsg.ext,
      timestamp: sdkMsg.localTime,
      localTime: sdkMsg.localTime,
      status: 'sending',
      isRead: true,
    };
    const convKey = dataLayer.convKey(kitMsg.conversationType, kitMsg.conversationId);
    dataLayer.upsertMessage(localKitMsg);

    return new Promise<MessageSendOutput>((resolve, reject) => {
      sdkClient.chatManager.sendMessage(sdkMsg, {
        onSuccess: (serverSdkMsg: ChatMessage) => {
          const serverKitMsg = sdkMsgToKit(serverSdkMsg);
          // Preserve ext from kit msg (server confirmed it, attributes returned as well)
          if (kitMsg.ext) serverKitMsg.ext = kitMsg.ext;
          dataLayer.confirmMessage(sdkMsg.localMsgId, convKey, serverKitMsg);
          resolve({ message: serverKitMsg });
        },
        onError: (_localId: string, error: { description?: string }) => {
          const failedMsg: Message = { ...localKitMsg, status: 'failed' };
          dataLayer.upsertMessage(failedMsg);
          reject(new Error(error?.description ?? 'send failed'));
        },
      });
    });
  });

  // message.loadHistory — load older messages (pagination upward)
  engine.register(
    Ops.messageLoadHistory,
    async (input: MessageLoadHistoryInput): Promise<MessageLoadHistoryOutput> => {
      const sdkConvType =
        input.type === CatalogConversationType.Single
          ? ChatConversationType.PeerChat
          : ChatConversationType.GroupChat;
      const conv = await sdkClient.chatManager.getConversation(
        input.conversationId,
        sdkConvType,
        false,
      );
      if (!conv) return { items: [] };

      const sdkMsgs = await conv.getMsgs({
        startMsgId: input.beforeMessageId ?? '',
        direction: ChatSearchDirection.UP,
        loadCount: input.limit,
      });
      // UP direction returns newest-first; reverse for chronological prepend
      const items = sdkMsgs.reverse().map(sdkMsgToKit);
      const convType: ConversationType =
        input.type === CatalogConversationType.Single ? 'single' : 'group';
      const convKey = dataLayer.convKey(convType, input.conversationId);
      for (const m of items) dataLayer.upsertMessage(m);
      return { items };
    },
  );
}

// ---------------------------------------------------------------------------
// Public API: setupKit / loginKit
// ---------------------------------------------------------------------------

/**
 * Wire a real ChatClient into KitEngine. Must be called once before kit.login.
 *
 * @param engine  KitEngine instance
 * @param sdkClient  Already-initialized ChatClient.getInstance()
 * @param config  Configuration including tokenProvider
 */
export function setupKit(
  engine: KitEngine,
  sdkClient: ChatClient,
  config: KitSdkConfig,
): DataLayer {
  const dataLayer = new DataLayer();

  const msgListener: ChatMessageEventListener = {
    onMessagesReceived(messages: ChatMessage[]) {
      for (const sdkMsg of messages) {
        const kitMsg = sdkMsgToKit(sdkMsg);
        dataLayer.upsertMessage(kitMsg);

        // If this conversation's window is open, mark as read (keep unread=0)
        const key = dataLayer.convKey(kitMsg.conversationType, kitMsg.conversationId);
        if (key === dataLayer.openConvKey) {
          sdkClient.chatManager
            .clearConversationUnreadMessageCount(kitMsg.conversationId)
            .catch(() => {});
        }

        // Update conversation lastMessage/unread in data layer
        const convKey = key;
        const existing = dataLayer.getConversationList().find(
          c =>
            c.conversationId === kitMsg.conversationId &&
            c.type === kitMsg.conversationType,
        );
        if (existing) {
          dataLayer.upsertConversation({
            ...existing,
            lastMessage: kitMsg,
            timestamp: kitMsg.timestamp,
            unreadCount:
              key === dataLayer.openConvKey
                ? 0
                : existing.unreadCount + 1,
          });
        }
      }
    },
    onConversationsUpdate() {
      // SDK fires this (native EMConversationListener / EMConversationDelegate) whenever
      // the conversation list changes: new or removed conversation, unread change,
      // last message, pin. Reload from SDK rather than diffing.
      reloadConversations(state).catch(() => {});
      reloadOpenConvWindow(state, engine).catch(() => {});
    },
  };
  sdkClient.chatManager.addMessageListener(msgListener);

  const state: SdkState = {
    sdkClient,
    config,
    dataLayer,
    msgListener,
  };
  _sdkStateMap.set(engine, state);

  // Connection events
  sdkClient.addConnectionListener({
    onConnected() {
      engine.emitKitEvent(EventNames.connectionChanged, { state: 'connected' });
      reloadConversations(state).then(() =>
        reloadOpenConvWindow(state, engine).catch(() => {}),
      ).catch(() => {});
    },
    onDisconnected() {
      engine.emitKitEvent(EventNames.connectionChanged, { state: 'disconnected' });
    },
    onTokenWillExpire() {
      engine.emitKitEvent(EventNames.authTokenWillExpire, {});
      if (state.currentUserId) {
        config.tokenProvider(state.currentUserId)
          .then(({ token }) => sdkClient.renewToken(token))
          .catch(() => {});
      }
    },
    onTokenDidExpire() {
      engine.emitKitEvent(EventNames.authTokenExpired, {});
    },
    onDataSyncFinish(type: ChatDataSyncType, errorCode: number) {
      // SDK auto-syncs the conversation list after login (default dataSyncType).
      if (errorCode === 0 && (type & ChatDataSyncType.Conversations) !== 0) {
        reloadConversations(state).then(() =>
          reloadOpenConvWindow(state, engine).catch(() => {}),
        ).catch(() => {});
      }
    },
    onOfflineMessageSyncFinish() {
      // Offline messages synced — reload conversations so data layer is up to date.
      reloadConversations(state).then(() =>
        reloadOpenConvWindow(state, engine).catch(() => {}),
      ).catch(() => {});
      engine.emitKitEvent('offline.sync.done', {});
    },
  });

  registerSdkOps(engine, state);

  return dataLayer;
}

/**
 * Run auth.login op (interceptable) for the given userId.
 */
export async function loginKit(engine: KitEngine, userId: string): Promise<void> {
  return engine.run(Ops.authLogin, { userId });
}

/**
 * Run auth.logout op.
 */
export async function logoutKit(engine: KitEngine): Promise<void> {
  return engine.run(Ops.authLogout, undefined as unknown as void);
}

/**
 * Get the data layer associated with this engine (after setupKit).
 */
export function getDataLayer(engine: KitEngine): DataLayer {
  const state = _sdkStateMap.get(engine);
  if (!state) throw new Error('kit not set up — call setupKit first');
  return state.dataLayer;
}
