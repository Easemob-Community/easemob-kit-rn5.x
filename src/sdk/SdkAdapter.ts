/**
 * src/sdk/SdkAdapter.ts
 *
 * 将真实的 react-native-chat-sdk 5.x ChatClient 接入 KitEngine：
 * - setupKit(engine, sdkClient, config)：初始化数据层、安装内置与宿主插件、注册全部一期数据层 Op 与 SDK 事件监听
 * - loginKit(engine, userId)：执行可拦截的 auth.login 操作，并触发插件 onLogin 回调
 * - logoutKit(engine)：执行 auth.logout 操作，清空数据层并触发插件 onLogout 回调
 *
 * 注意：本文件依赖原生 react-native-chat-sdk，不在 Jest 纯逻辑入口中强行加载；
 * 业务宿主可通过 '@emkit/react-native/sdk' 或 '@emkit/react-native/src/sdk/SdkAdapter' 引入。
 */

import {
  ChatClient,
  ChatContactEventListener,
  ChatConversationType,
  ChatCustomMessageBody,
  ChatDataSyncType,
  ChatFileMessageBody,
  ChatGroup,
  ChatGroupConfigs,
  ChatGroupEventListener,
  ChatGroupPermissionType,
  ChatImageMessageBody,
  ChatLocationMessageBody,
  ChatMessage,
  ChatMessageChatType,
  ChatMessageDirection,
  ChatMessageEventListener,
  ChatMessageStatus,
  ChatMessageType,
  ChatPushRemindType,
  ChatRecalledMessageInfo,
  ChatSearchDirection,
  ChatSilentModeParam,
  ChatSilentModeParamType,
  ChatTextMessageBody,
  ChatVideoMessageBody,
  ChatVoiceMessageBody,
} from 'react-native-chat-sdk';

import { KitConfig, KitEngine } from '../core/engine';
import type { EmPlugin } from '../core/plugin';
import { DataLayer } from '../data/DataLayer';
import {
  ConnectionState,
  ContactRequestStatus,
  Conversation,
  ConversationType,
  EventNames,
  Group,
  GroupMember,
  GroupMemberRole,
  Message,
  MessageDirection,
  MessageDownloadAttachmentInput,
  MessageDownloadAttachmentOutput,
  MessageLoadHistoryInput,
  MessageLoadHistoryOutput,
  MessageResendInput,
  MessageResendOutput,
  MessageSendInput,
  MessageSendOutput,
  MessageStatus,
  MessageType,
  Ops,
  User,
} from '../generated/catalog';
import {
  createAllBuiltinPlugins,
  registerPhase1CoreOpsAndFlows,
} from '../plugins/builtinPlugins';

// ---------------------------------------------------------------------------
// 配置定义
// ---------------------------------------------------------------------------

export interface KitSdkConfig extends KitConfig {
  /** 登录及 token 即将过期时，向宿主索取最新 token */
  tokenProvider: (userId: string) => Promise<{ token: string }>;
  /** 宿主传入的扩展插件列表（在内置插件之后按顺序加载） */
  plugins?: EmPlugin[];
  /** 是否跳过默认内置插件安装（默认 false） */
  skipBuiltinPlugins?: boolean;
}

// ---------------------------------------------------------------------------
// 每个引擎实例关联的 SDK 运行态
// ---------------------------------------------------------------------------

interface SdkState {
  sdkClient: ChatClient;
  config: KitSdkConfig;
  dataLayer: DataLayer;
  currentUserId?: string;
  msgListener: ChatMessageEventListener;
  contactListener: ChatContactEventListener;
  groupListener: ChatGroupEventListener;
}

const _sdkStateMap = new WeakMap<KitEngine, SdkState>();

// ---------------------------------------------------------------------------
// SDK ↔ kit 模型双向转换
// ---------------------------------------------------------------------------

function toSdkConvType(t: ConversationType): ChatConversationType {
  return t === ConversationType.Single
    ? ChatConversationType.PeerChat
    : ChatConversationType.GroupChat;
}

function toSdkChatType(t: ConversationType): ChatMessageChatType {
  return t === ConversationType.Single
    ? ChatMessageChatType.PeerChat
    : ChatMessageChatType.GroupChat;
}

function sdkConvTypeToKit(t: ChatConversationType): ConversationType {
  return t === ChatConversationType.PeerChat
    ? ConversationType.Single
    : ConversationType.Group;
}

function sdkMsgTypeToKit(sdkMsg: ChatMessage): MessageType {
  const t = sdkMsg.body?.type;
  switch (t) {
    case ChatMessageType.TXT:
      return MessageType.Text;
    case ChatMessageType.IMAGE:
      return MessageType.Image;
    case ChatMessageType.VOICE:
      return MessageType.Voice;
    case ChatMessageType.VIDEO:
      return MessageType.Video;
    case ChatMessageType.FILE:
      return MessageType.File;
    case ChatMessageType.LOCATION:
      return MessageType.Location;
    case ChatMessageType.CUSTOM:
      return MessageType.UserCard;
    default:
      return MessageType.Text;
  }
}

function sdkMsgStatusToKit(
  status: ChatMessageStatus,
  direction: ChatMessageDirection,
): MessageStatus {
  if (direction === ChatMessageDirection.RECEIVE) return MessageStatus.Received;
  switch (status) {
    case ChatMessageStatus.SUCCESS:
      return MessageStatus.Sent;
    case ChatMessageStatus.FAIL:
      return MessageStatus.Failed;
    default:
      return MessageStatus.Sending;
  }
}

function sdkRoleToKit(role: ChatGroupPermissionType): GroupMemberRole {
  switch (role) {
    case ChatGroupPermissionType.Owner:
      return GroupMemberRole.Owner;
    case ChatGroupPermissionType.Admin:
      return GroupMemberRole.Admin;
    default:
      return GroupMemberRole.Member;
  }
}

/** 将 SDK attributes 安全规范为 Record<string, string> */
function normalizeExt(attrs?: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!attrs) return out;
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      out[k] = typeof v === 'string' ? v : String(v);
    }
  }
  return out;
}

/** 判断消息类型是否属于带附件上传的消息（图片、视频、文件、语音） */
function isAttachmentMessageType(type: MessageType): boolean {
  return (
    type === MessageType.Image ||
    type === MessageType.Video ||
    type === MessageType.File ||
    type === MessageType.Voice
  );
}

/** 将 SDK ChatMessage 转换为定稿 Message 模型 */
export function sdkMsgToKit(sdkMsg: ChatMessage): Message {
  const convType = sdkConvTypeToKit(
    sdkMsg.chatType === ChatMessageChatType.PeerChat
      ? ChatConversationType.PeerChat
      : ChatConversationType.GroupChat,
  );
  const type = sdkMsgTypeToKit(sdkMsg);
  const ext = normalizeExt(sdkMsg.attributes as Record<string, unknown> | undefined);
  const direction =
    sdkMsg.direction === ChatMessageDirection.RECEIVE
      ? MessageDirection.Receive
      : MessageDirection.Send;

  const base: Message = {
    messageId: sdkMsg.msgId,
    localId: sdkMsg.localMsgId,
    conversationId: sdkMsg.conversationId,
    conversationType: convType,
    from: sdkMsg.from,
    to: sdkMsg.to,
    type,
    timestamp: sdkMsg.serverTime || sdkMsg.localTime,
    localTimestamp: sdkMsg.localTime,
    status: sdkMsgStatusToKit(sdkMsg.status, sdkMsg.direction),
    direction,
    ext,
  };

  // 按消息体类型提取详细内容
  const body = sdkMsg.body;
  if (!body) return base;

  if (body.type === ChatMessageType.TXT) {
    base.text = (body as ChatTextMessageBody).content;
  } else if (body.type === ChatMessageType.IMAGE) {
    const img = body as ChatImageMessageBody;
    base.attachment = {
      remoteUrl: img.remotePath,
      localPath: img.localPath,
      thumbnailUrl: img.thumbnailRemotePath || img.thumbnailLocalPath,
      fileName: img.displayName,
      sizeBytes: img.fileSize,
      width: img.width,
      height: img.height,
    };
  } else if (body.type === ChatMessageType.VOICE) {
    const voice = body as ChatVoiceMessageBody;
    base.attachment = {
      remoteUrl: voice.remotePath,
      localPath: voice.localPath,
      fileName: voice.displayName,
      sizeBytes: voice.fileSize,
      durationMs: (voice.duration ?? 0) * 1000,
    };
  } else if (body.type === ChatMessageType.VIDEO) {
    const video = body as ChatVideoMessageBody;
    base.attachment = {
      remoteUrl: video.remotePath,
      localPath: video.localPath,
      thumbnailUrl: video.thumbnailRemotePath || video.thumbnailLocalPath,
      fileName: video.displayName,
      sizeBytes: video.fileSize,
      width: video.width,
      height: video.height,
      durationMs: (video.duration ?? 0) * 1000,
    };
  } else if (body.type === ChatMessageType.FILE) {
    const file = body as ChatFileMessageBody;
    base.attachment = {
      remoteUrl: file.remotePath,
      localPath: file.localPath,
      fileName: file.displayName,
      sizeBytes: file.fileSize,
    };
  } else if (body.type === ChatMessageType.LOCATION) {
    const loc = body as ChatLocationMessageBody;
    base.location = {
      latitude: Number(loc.latitude) || 0,
      longitude: Number(loc.longitude) || 0,
      address: loc.address,
      name: ext.buildingName,
    };
  } else if (body.type === ChatMessageType.CUSTOM) {
    const custom = body as ChatCustomMessageBody;
    const p = custom.params ?? {};
    base.card = {
      userId: p.userId ?? p.uid ?? '',
      nickname: p.nickname,
      avatarUrl: p.avatarUrl ?? p.avatar,
    };
  }

  return base;
}

/** 将定稿 Message 构造为 SDK ChatMessage（覆盖全部 7 种一期消息） */
function kitMsgToSdk(kitMsg: Message): ChatMessage {
  const sdkChatType = toSdkChatType(kitMsg.conversationType);
  let sdkMsg: ChatMessage;

  switch (kitMsg.type) {
    case MessageType.Image:
      sdkMsg = ChatMessage.createImageMessage(
        kitMsg.to,
        kitMsg.attachment?.localPath ?? '',
        sdkChatType,
        {
          displayName: kitMsg.attachment?.fileName,
          width: kitMsg.attachment?.width,
          height: kitMsg.attachment?.height,
          fileSize: kitMsg.attachment?.sizeBytes,
        },
      );
      break;
    case MessageType.Voice:
      sdkMsg = ChatMessage.createVoiceMessage(
        kitMsg.to,
        kitMsg.attachment?.localPath ?? '',
        sdkChatType,
        {
          displayName: kitMsg.attachment?.fileName,
          duration: Math.max(1, Math.round((kitMsg.attachment?.durationMs ?? 1000) / 1000)),
          fileSize: kitMsg.attachment?.sizeBytes,
        },
      );
      break;
    case MessageType.Video:
      sdkMsg = ChatMessage.createVideoMessage(
        kitMsg.to,
        kitMsg.attachment?.localPath ?? '',
        sdkChatType,
        {
          displayName: kitMsg.attachment?.fileName,
          duration: Math.max(1, Math.round((kitMsg.attachment?.durationMs ?? 1000) / 1000)),
          width: kitMsg.attachment?.width,
          height: kitMsg.attachment?.height,
          fileSize: kitMsg.attachment?.sizeBytes,
        },
      );
      break;
    case MessageType.File:
      sdkMsg = ChatMessage.createFileMessage(
        kitMsg.to,
        kitMsg.attachment?.localPath ?? '',
        sdkChatType,
        {
          displayName: kitMsg.attachment?.fileName,
          fileSize: kitMsg.attachment?.sizeBytes,
        },
      );
      break;
    case MessageType.Location:
      // 注意：RN SDK createLocationMessage 的经纬度要求为 string，且缺少 buildingName 参数，
      // 因此将 name 写入 ext.buildingName 透传。
      sdkMsg = ChatMessage.createLocationMessage(
        kitMsg.to,
        String(kitMsg.location?.latitude ?? 0),
        String(kitMsg.location?.longitude ?? 0),
        sdkChatType,
        { address: kitMsg.location?.address ?? '' },
      );
      break;
    case MessageType.UserCard:
      sdkMsg = ChatMessage.createCustomMessage(kitMsg.to, 'userCard', sdkChatType, {
        params: {
          userId: kitMsg.card?.userId ?? '',
          nickname: kitMsg.card?.nickname ?? '',
          avatarUrl: kitMsg.card?.avatarUrl ?? '',
        },
      });
      break;
    case MessageType.Text:
    default:
      sdkMsg = ChatMessage.createTextMessage(kitMsg.to, kitMsg.text ?? '', sdkChatType);
      break;
  }

  // 合并扩展字段
  const attrs: Record<string, string> = { ...(kitMsg.ext ?? {}) };
  if (kitMsg.type === MessageType.Location) {
    attrs.coordType = attrs.coordType || 'gcj02';
    if (kitMsg.location?.name) {
      attrs.buildingName = kitMsg.location.name;
    }
  }
  if (Object.keys(attrs).length > 0) {
    sdkMsg.attributes = attrs;
  }

  return sdkMsg;
}

/** 将 SDK ChatGroup 转换为定稿 Group 模型 */
function sdkGroupToKit(g: ChatGroup): Group {
  return {
    groupId: g.groupId,
    name: g.groupName,
    description: g.description,
    announcement: g.announcement,
    ownerId: g.owner,
    memberCount: g.memberCount ?? 0,
  };
}

// ---------------------------------------------------------------------------
// 内部同步刷新辅助
// ---------------------------------------------------------------------------

/** 从 SDK 重新拉取全部会话写入数据层 */
async function reloadConversations(state: SdkState): Promise<Conversation[]> {
  const items: Conversation[] = [];
  try {
    const sdkConvs = await state.sdkClient.chatManager.getAllConversations(true);
    for (const sdkConv of sdkConvs) {
      const unread = await sdkConv.getUnreadCount();
      const latestMsg = await sdkConv.getLatestMessage();
      const convType = sdkConvTypeToKit(sdkConv.convType);
      const existing = state.dataLayer.getConversation(convType, sdkConv.convId);
      const kitConv: Conversation = {
        conversationId: sdkConv.convId,
        type: convType,
        unreadCount: unread,
        lastMessage: latestMsg ? sdkMsgToKit(latestMsg) : undefined,
        lastMessageAt: latestMsg?.serverTime ?? latestMsg?.localTime ?? 0,
        isPinned: sdkConv.isPinned ?? false,
        isMuted: existing?.isMuted ?? false,
        name: sdkConv.displayName || existing?.name,
        avatarUrl: sdkConv.displayAvatar || existing?.avatarUrl,
      };
      state.dataLayer.upsertConversation(kitConv);
      items.push(kitConv);
    }
  } catch (e) {
    console.warn('[SdkAdapter] reloadConversations failed', e);
  }
  return items;
}

/** 重新加载当前打开会话的最新消息窗口 */
async function reloadOpenConvWindow(state: SdkState): Promise<void> {
  const openKey = state.dataLayer.openConvKey;
  if (!openKey) return;
  const [typeStr, ...convIdParts] = openKey.split(':');
  const convId = convIdParts.join(':');
  const sdkConvType =
    typeStr === ConversationType.Single
      ? ChatConversationType.PeerChat
      : ChatConversationType.GroupChat;
  try {
    const conv = await state.sdkClient.chatManager.getConversation(convId, sdkConvType, false);
    if (!conv) return;
    const msgs = await conv.getMsgs({
      startMsgId: '',
      direction: ChatSearchDirection.DOWN,
      loadCount: 20,
    });
    const existing = state.dataLayer.getMessageWindow(openKey);
    const existingIds = new Set(existing.map((m) => m.messageId));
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
// 注册一期全部 33 个数据层 Op
// ---------------------------------------------------------------------------

function registerSdkOps(engine: KitEngine, state: SdkState): void {
  const { sdkClient, config, dataLayer } = state;

  // ==================== 1. 认证 ====================

  engine.register(Ops.authLogin, async ({ userId }) => {
    const { token } = await config.tokenProvider(userId);
    // 切换用户时先清空上一个用户的数据层
    if (state.currentUserId && state.currentUserId !== userId) {
      dataLayer.clear();
    }
    await sdkClient.loginWithToken(userId, token);
    state.currentUserId = userId;
    await engine.notifyPluginLogin(userId);
  });

  engine.register(Ops.authLogout, async () => {
    await sdkClient.logout(false);
    state.currentUserId = undefined;
    dataLayer.clear();
    await engine.notifyPluginLogout();
  });

  // ==================== 2. 会话 ====================

  engine.register(Ops.conversationLoadList, async () => {
    const items = await reloadConversations(state);
    return { items };
  });

  engine.register(Ops.conversationDelete, async ({ conversationId, type, deleteMessages }) => {
    await sdkClient.chatManager.deleteConversation(conversationId, deleteMessages);
    dataLayer.deleteConversation(type, conversationId, deleteMessages);
  });

  engine.register(Ops.conversationClearMessages, async ({ conversationId, type }) => {
    await sdkClient.chatManager.deleteConversationAllMessages(
      conversationId,
      toSdkConvType(type),
    );
    dataLayer.clearConversationMessages(type, conversationId);
  });

  engine.register(Ops.conversationMarkRead, async ({ conversationId, type }) => {
    await sdkClient.chatManager.clearConversationUnreadMessageCount(conversationId);
    dataLayer.updateConversationUnread(type, conversationId, 0);
    const conv = await sdkClient.chatManager.getConversation(
      conversationId,
      toSdkConvType(type),
      false,
    );
    if (conv) {
      const realUnread = await conv.getUnreadCount();
      dataLayer.updateConversationUnread(type, conversationId, realUnread);
    }
  });

  engine.register(Ops.conversationSetPinned, async ({ conversationId, type, pinned }) => {
    await sdkClient.chatManager.pinConversation(conversationId, pinned);
    dataLayer.updateConversationPinned(type, conversationId, pinned);
  });

  engine.register(Ops.conversationSetMuted, async ({ conversationId, type, muted }) => {
    const sdkConvType = toSdkConvType(type);
    if (muted) {
      await sdkClient.pushManager.setSilentModeForConversation({
        convId: conversationId,
        convType: sdkConvType,
        option: new ChatSilentModeParam({
          paramType: ChatSilentModeParamType.REMIND_TYPE,
          remindType: ChatPushRemindType.NONE,
        }),
      });
    } else {
      await sdkClient.pushManager.removeSilentModeForConversation({
        convId: conversationId,
        convType: sdkConvType,
      });
    }
    dataLayer.updateConversationMuted(type, conversationId, muted);
  });

  // ==================== 3. 消息 ====================

  engine.register(Ops.messageSend, async (input: MessageSendInput): Promise<MessageSendOutput> => {
    // 先执行全局 beforeSend 中间件管道（可修改消息或返回 null 取消发送）
    const processed = await engine.runBeforeSend(input.message);
    if (!processed) {
      throw new Error('消息被 beforeSend 中间件取消发送');
    }

    const sdkMsg = kitMsgToSdk(processed);
    const localKitMsg: Message = {
      ...processed,
      messageId: sdkMsg.msgId,
      localId: sdkMsg.localMsgId,
      from: processed.from || state.currentUserId || '',
      timestamp: sdkMsg.localTime,
      localTimestamp: sdkMsg.localTime,
      status: MessageStatus.Sending,
      direction: MessageDirection.Send,
      ext: processed.ext ?? {},
    };
    const convKey = dataLayer.convKey(processed.conversationType, processed.conversationId);
    dataLayer.upsertMessage(localKitMsg);
    // 附件类消息（图片/视频/文件/语音）在发送前先派发 0% 初始上传进度
    const hasAttachment = isAttachmentMessageType(processed.type);
    if (hasAttachment) {
      engine.emitKitEvent('attachment.upload.progress', {
        messageId: sdkMsg.msgId,
        localId: sdkMsg.localMsgId,
        progress: 0,
      });
    }

    return new Promise<MessageSendOutput>((resolve, reject) => {
      sdkClient.chatManager.sendMessage(sdkMsg, {
        onProgress: (localMsgId: string, progress: number) => {
          if (!hasAttachment) return;
          // 实时透传附件上传进度百分比到 UI 层
          engine.emitKitEvent('attachment.upload.progress', {
            messageId: sdkMsg.msgId,
            localId: localMsgId || sdkMsg.localMsgId,
            progress,
          });
        },
        onSuccess: (serverSdkMsg: ChatMessage) => {
          if (hasAttachment) {
            // 上传成功后清理进度记录
            engine.emitKitEvent('attachment.upload.progress', {
              messageId: serverSdkMsg.msgId,
              localId: sdkMsg.localMsgId,
              progress: null,
            });
          }
          const serverKitMsg = sdkMsgToKit(serverSdkMsg);
          if (processed.ext && Object.keys(processed.ext).length > 0) {
            serverKitMsg.ext = { ...serverKitMsg.ext, ...processed.ext };
          }
          dataLayer.confirmMessage(sdkMsg.localMsgId, convKey, serverKitMsg);
          // 同步更新会话最后一条消息
          const existingConv = dataLayer.getConversation(
            processed.conversationType,
            processed.conversationId,
          );
          dataLayer.upsertConversation({
            conversationId: processed.conversationId,
            type: processed.conversationType,
            unreadCount: existingConv?.unreadCount ?? 0,
            lastMessage: serverKitMsg,
            lastMessageAt: serverKitMsg.timestamp,
            isPinned: existingConv?.isPinned ?? false,
            isMuted: existingConv?.isMuted ?? false,
            name: existingConv?.name,
            avatarUrl: existingConv?.avatarUrl,
          });
          resolve({ message: serverKitMsg });
        },
        onError: (_localId: string, error: { description?: string }) => {
          if (hasAttachment) {
            // 上传失败后清理进度记录，避免气泡停留在进度态
            engine.emitKitEvent('attachment.upload.progress', {
              messageId: sdkMsg.msgId,
              localId: sdkMsg.localMsgId,
              progress: null,
            });
          }
          const failedMsg: Message = { ...localKitMsg, status: MessageStatus.Failed };
          dataLayer.upsertMessage(failedMsg);
          reject(new Error(error?.description ?? 'send failed'));
        },
      });
    });
  });

  engine.register(
    Ops.messageResend,
    async (input: MessageResendInput): Promise<MessageResendOutput> => {
      const sdkMsg = await sdkClient.chatManager.getMessage(input.messageId);
      if (!sdkMsg) {
        throw new Error(`未找到待重发消息：${input.messageId}`);
      }
      const existing = sdkMsgToKit(sdkMsg);
      const convKey = dataLayer.convKey(existing.conversationType, existing.conversationId);
      dataLayer.upsertMessage({ ...existing, status: MessageStatus.Sending });
      // 重发附件消息时同样派发初始上传进度
      const hasAttachment = isAttachmentMessageType(existing.type);
      if (hasAttachment) {
        engine.emitKitEvent('attachment.upload.progress', {
          messageId: sdkMsg.msgId,
          localId: sdkMsg.localMsgId,
          progress: 0,
        });
      }

      return new Promise<MessageResendOutput>((resolve, reject) => {
        sdkClient.chatManager.resendMessage(sdkMsg, {
          onProgress: (localMsgId: string, progress: number) => {
            if (!hasAttachment) return;
            engine.emitKitEvent('attachment.upload.progress', {
              messageId: sdkMsg.msgId,
              localId: localMsgId || sdkMsg.localMsgId,
              progress,
            });
          },
          onSuccess: (serverSdkMsg: ChatMessage) => {
            if (hasAttachment) {
              engine.emitKitEvent('attachment.upload.progress', {
                messageId: serverSdkMsg.msgId,
                localId: sdkMsg.localMsgId,
                progress: null,
              });
            }
            const serverKitMsg = sdkMsgToKit(serverSdkMsg);
            dataLayer.confirmMessage(sdkMsg.localMsgId, convKey, serverKitMsg);
            resolve({ message: serverKitMsg });
          },
          onError: (_localId: string, error: { description?: string }) => {
            if (hasAttachment) {
              engine.emitKitEvent('attachment.upload.progress', {
                messageId: sdkMsg.msgId,
                localId: sdkMsg.localMsgId,
                progress: null,
              });
            }
            dataLayer.upsertMessage({ ...existing, status: MessageStatus.Failed });
            reject(new Error(error?.description ?? 'resend failed'));
          },
        });
      });
    },
  );

  engine.register(
    Ops.messageLoadHistory,
    async (input: MessageLoadHistoryInput): Promise<MessageLoadHistoryOutput> => {
      const conv = await sdkClient.chatManager.getConversation(
        input.conversationId,
        toSdkConvType(input.type),
        false,
      );
      if (!conv) return { items: [] };

      const sdkMsgs = await conv.getMsgs({
        startMsgId: input.beforeMessageId ?? '',
        direction: ChatSearchDirection.UP,
        loadCount: input.limit,
      });
      const rawItems = sdkMsgs.reverse().map(sdkMsgToKit);
      const items: Message[] = [];
      for (const raw of rawItems) {
        const processed = await engine.runAfterReceive(raw);
        if (!processed) continue;
        dataLayer.upsertMessage(processed);
        items.push(processed);
      }
      return { items };
    },
  );

  engine.register(Ops.messageRecall, async ({ messageId }) => {
    await sdkClient.chatManager.recallMessage(messageId);
    dataLayer.removeMessageById(messageId);
  });

  engine.register(Ops.messageDelete, async ({ messageId }) => {
    const cached = dataLayer.findMessageById(messageId);
    if (cached) {
      await sdkClient.chatManager.deleteMessage(
        cached.conversationId,
        toSdkConvType(cached.conversationType),
        messageId,
      );
    } else {
      const sdkMsg = await sdkClient.chatManager.getMessage(messageId);
      if (sdkMsg) {
        const convType = sdkConvTypeToKit(
          sdkMsg.chatType === ChatMessageChatType.PeerChat
            ? ChatConversationType.PeerChat
            : ChatConversationType.GroupChat,
        );
        await sdkClient.chatManager.deleteMessage(
          sdkMsg.conversationId,
          toSdkConvType(convType),
          messageId,
        );
      }
    }
    dataLayer.removeMessageById(messageId);
  });

  engine.register(Ops.messageSendReadAck, async ({ messageId }) => {
    await sdkClient.chatManager.sendMessageReadReceipts([messageId]);
  });

  engine.register(
    Ops.messageDownloadAttachment,
    async (
      input: MessageDownloadAttachmentInput,
    ): Promise<MessageDownloadAttachmentOutput> => {
      const sdkMsg = await sdkClient.chatManager.getMessage(input.messageId);
      if (!sdkMsg) {
        throw new Error(`未找到附件所属消息：${input.messageId}`);
      }
      return new Promise<MessageDownloadAttachmentOutput>((resolve, reject) => {
        sdkClient.chatManager.downloadAttachment(sdkMsg, {
          onProgress: (_localId: string, progress: number) => {
            engine.emitKitEvent('attachment.download.progress', {
              messageId: input.messageId,
              progress,
            });
          },
          onSuccess: (updated: ChatMessage) => {
            const kitMsg = sdkMsgToKit(updated);
            dataLayer.upsertMessage(kitMsg);
            resolve({ localPath: kitMsg.attachment?.localPath ?? '' });
          },
          onError: (_localId: string, error: { description?: string }) => {
            reject(new Error(error?.description ?? 'downloadAttachment failed'));
          },
        });
      });
    },
  );

  // ==================== 4. 联系人与好友申请 ====================

  engine.register(Ops.contactLoadList, async () => {
    const ids = await sdkClient.contactManager.getAllContactsFromDB();
    let items: User[] = ids.map((userId) => ({
      userId,
      nickname: dataLayer.getUser(userId)?.nickname,
      avatarUrl: dataLayer.getUser(userId)?.avatarUrl,
    }));
    // 若宿主配置了资料提供者，批量补全昵称与头像
    if (config.userProvider && ids.length > 0) {
      try {
        const enriched = await config.userProvider(ids);
        const byId = new Map(enriched.map((u) => [u.userId, u]));
        items = items.map((u) => ({ ...u, ...byId.get(u.userId) }));
      } catch {
        // 资料补充失败不阻断联系人列表展示
      }
    }
    dataLayer.setContacts(items);
    return { items };
  });

  engine.register(Ops.contactSearchUser, async ({ keyword }) => {
    const trimmed = keyword.trim();
    if (!trimmed) return { items: [] };
    // 环信 IM SDK 不提供全局用户搜索接口，默认按精准 userId 返回候选（宿主可 override 接业务搜索）
    const cached = dataLayer.getUser(trimmed);
    const items: User[] = [cached ?? { userId: trimmed }];
    return { items };
  });

  engine.register(Ops.contactSendRequest, async ({ userId, reason }) => {
    await sdkClient.contactManager.addContact(userId, reason);
  });

  engine.register(Ops.contactLoadRequests, async () => {
    return { items: dataLayer.getContactRequests() };
  });

  engine.register(Ops.contactAcceptRequest, async ({ userId }) => {
    await sdkClient.contactManager.acceptInvitation(userId);
    dataLayer.updateContactRequestStatus(userId, ContactRequestStatus.Accepted);
    dataLayer.upsertContact({ userId });
  });

  engine.register(Ops.contactDeclineRequest, async ({ userId }) => {
    await sdkClient.contactManager.declineInvitation(userId);
    dataLayer.updateContactRequestStatus(userId, ContactRequestStatus.Declined);
  });

  engine.register(Ops.contactRemove, async ({ userId }) => {
    await sdkClient.contactManager.deleteContact(userId, false);
    dataLayer.removeContact(userId);
  });

  // ==================== 5. 群组 ====================

  engine.register(Ops.groupLoadJoined, async () => {
    const sdkGroups = await sdkClient.groupManager.getJoinedGroups();
    const items = sdkGroups.map(sdkGroupToKit);
    dataLayer.setGroups(items);
    return { items };
  });

  engine.register(Ops.groupFetchInfo, async ({ groupId }) => {
    const sdkGroup = await sdkClient.groupManager.fetchGroupInfoWithoutMembersFromServer(groupId);
    if (!sdkGroup) {
      throw new Error(`未找到群组：${groupId}`);
    }
    const group = sdkGroupToKit(sdkGroup);
    dataLayer.upsertGroup(group);
    return { group };
  });

  engine.register(
    Ops.groupCreate,
    async ({ name, description, memberIds, allowMemberInvite }) => {
      const configs = new ChatGroupConfigs({
        maxCount: 200,
        isPublic: false,
        joinApprovalRequired: false,
        allowInvites: allowMemberInvite,
        inviteNeedConfirm: false,
      });
      const created = await sdkClient.groupManager.createGroupEx({
        configs,
        groupName: name,
        desc: description ?? '',
        inviteMembers: memberIds,
      });
      const group = sdkGroupToKit(created);
      dataLayer.upsertGroup(group);
      return { groupId: group.groupId };
    },
  );

  engine.register(Ops.groupUpdateInfo, async ({ groupId, name, description, announcement }) => {
    if (name !== undefined) {
      await sdkClient.groupManager.changeGroupName(groupId, name);
    }
    if (description !== undefined) {
      await sdkClient.groupManager.changeGroupDescription(groupId, description);
    }
    if (announcement !== undefined) {
      await sdkClient.groupManager.updateGroupAnnouncement(groupId, announcement);
    }
    const existing = dataLayer.getGroup(groupId);
    dataLayer.upsertGroup({
      groupId,
      name: name ?? existing?.name,
      description: description ?? existing?.description,
      announcement: announcement ?? existing?.announcement,
      ownerId: existing?.ownerId,
      memberCount: existing?.memberCount ?? 0,
    });
  });

  engine.register(Ops.groupLoadMembers, async ({ groupId, cursor }) => {
    const res = await sdkClient.groupManager.fetchMemberInfoListFromServer(
      groupId,
      cursor ?? '',
      50,
    );
    const items: GroupMember[] = (res.list ?? []).map((m) => ({
      groupId,
      userId: m.memberId,
      role: sdkRoleToKit(m.role),
    }));
    dataLayer.upsertGroupMembers(groupId, items, !cursor);
    return {
      items,
      nextCursor: res.cursor || undefined,
    };
  });

  engine.register(Ops.groupAddMembers, async ({ groupId, userIds }) => {
    await sdkClient.groupManager.addMembers(groupId, userIds);
    dataLayer.upsertGroupMembers(
      groupId,
      userIds.map((userId) => ({
        groupId,
        userId,
        role: GroupMemberRole.Member,
      })),
    );
  });

  engine.register(Ops.groupRemoveMembers, async ({ groupId, userIds }) => {
    await sdkClient.groupManager.removeMembers(groupId, userIds);
    dataLayer.removeGroupMembers(groupId, userIds);
  });

  engine.register(Ops.groupSetAdmin, async ({ groupId, userId, admin }) => {
    if (admin) {
      await sdkClient.groupManager.addAdmin(groupId, userId);
    } else {
      await sdkClient.groupManager.removeAdmin(groupId, userId);
    }
    dataLayer.upsertGroupMembers(groupId, [
      {
        groupId,
        userId,
        role: admin ? GroupMemberRole.Admin : GroupMemberRole.Member,
      },
    ]);
  });

  engine.register(Ops.groupLeave, async ({ groupId }) => {
    await sdkClient.groupManager.leaveGroup(groupId);
    dataLayer.removeGroup(groupId);
  });

  engine.register(Ops.groupDestroy, async ({ groupId }) => {
    await sdkClient.groupManager.destroyGroup(groupId);
    dataLayer.removeGroup(groupId);
  });

  engine.register(Ops.groupTransferOwner, async ({ groupId, newOwnerId }) => {
    await sdkClient.groupManager.changeOwner(groupId, newOwnerId);
    const existing = dataLayer.getGroup(groupId);
    if (existing) {
      dataLayer.upsertGroup({ ...existing, ownerId: newOwnerId });
    }
    dataLayer.upsertGroupMembers(groupId, [
      { groupId, userId: newOwnerId, role: GroupMemberRole.Owner },
    ]);
  });
}

// ---------------------------------------------------------------------------
// 公开入口：setupKit / loginKit / logoutKit / getDataLayer
// ---------------------------------------------------------------------------

/**
 * 将已初始化的 ChatClient 接入 KitEngine，完成数据层、事件监听、一期 Op 与插件安装。
 */
export function setupKit(
  engine: KitEngine,
  sdkClient: ChatClient,
  config: KitSdkConfig,
): DataLayer {
  const dataLayer = new DataLayer();

  // 注入集中配置
  engine.configure({
    theme: config.theme,
    userProvider: config.userProvider,
    messageMenuStyle: config.messageMenuStyle,
    conversationActionTrigger: config.conversationActionTrigger,
  });

  // 消息事件监听
  const msgListener: ChatMessageEventListener = {
    onMessagesReceived(messages: ChatMessage[]) {
      void (async () => {
        for (const sdkMsg of messages) {
          const rawKitMsg = sdkMsgToKit(sdkMsg);
          // 经过全局 afterReceive 中间件管道，返回 null 表示过滤
          const kitMsg = await engine.runAfterReceive(rawKitMsg);
          if (!kitMsg) continue;

          dataLayer.upsertMessage(kitMsg);

          // 若当前会话正处于打开状态，自动清零未读数
          const key = dataLayer.convKey(kitMsg.conversationType, kitMsg.conversationId);
          if (key === dataLayer.openConvKey) {
            sdkClient.chatManager
              .clearConversationUnreadMessageCount(kitMsg.conversationId)
              .catch(() => {});
          }

          const existing = dataLayer.getConversation(
            kitMsg.conversationType,
            kitMsg.conversationId,
          );
          dataLayer.upsertConversation({
            conversationId: kitMsg.conversationId,
            type: kitMsg.conversationType,
            lastMessage: kitMsg,
            lastMessageAt: kitMsg.timestamp,
            unreadCount:
              key === dataLayer.openConvKey ? 0 : (existing?.unreadCount ?? 0) + 1,
            isPinned: existing?.isPinned ?? false,
            isMuted: existing?.isMuted ?? false,
            name: existing?.name,
            avatarUrl: existing?.avatarUrl,
          });
        }
      })();
    },
    onMessagesRecalledInfo(infos: ChatRecalledMessageInfo[]) {
      for (const info of infos) {
        dataLayer.removeMessageById(info.recalledMessageId);
      }
    },
    onConversationsUpdate() {
      reloadConversations(state).catch(() => {});
      reloadOpenConvWindow(state).catch(() => {});
    },
  };
  sdkClient.chatManager.addMessageListener(msgListener);

  // 联系人事件监听
  const contactListener: ChatContactEventListener = {
    onContactInvited(userName: string, reason?: string) {
      dataLayer.upsertContactRequest({
        userId: userName,
        reason,
        timestamp: Date.now(),
        status: ContactRequestStatus.Pending,
      });
    },
    onContactAdded(userName: string) {
      dataLayer.upsertContact({ userId: userName });
    },
    onContactDeleted(userName: string) {
      dataLayer.removeContact(userName);
    },
    onFriendRequestAccepted(userName: string) {
      dataLayer.updateContactRequestStatus(userName, ContactRequestStatus.Accepted);
      dataLayer.upsertContact({ userId: userName });
    },
    onFriendRequestDeclined(userName: string) {
      dataLayer.updateContactRequestStatus(userName, ContactRequestStatus.Declined);
    },
  };
  sdkClient.contactManager.addContactListener(contactListener);

  // 群组事件监听
  const groupListener: ChatGroupEventListener = {
    onDestroyed(params) {
      dataLayer.removeGroup(params.groupId);
    },
    onMemberRemoved(params) {
      dataLayer.removeGroup(params.groupId);
    },
    onOwnerChanged(params) {
      const existing = dataLayer.getGroup(params.groupId);
      if (existing) {
        dataLayer.upsertGroup({ ...existing, ownerId: params.newOwner });
      }
    },
    onMembersJoined(params) {
      dataLayer.upsertGroupMembers(
        params.groupId,
        params.members.map((userId) => ({
          groupId: params.groupId,
          userId,
          role: GroupMemberRole.Member,
        })),
      );
    },
    onMembersExited(params) {
      dataLayer.removeGroupMembers(params.groupId, params.members);
    },
  };
  sdkClient.groupManager.addGroupListener(groupListener);

  const state: SdkState = {
    sdkClient,
    config,
    dataLayer,
    msgListener,
    contactListener,
    groupListener,
  };
  _sdkStateMap.set(engine, state);

  // 连接与数据同步事件监听
  sdkClient.addConnectionListener({
    onConnected() {
      engine.emitKitEvent(EventNames.connectionChanged, { state: ConnectionState.Connected });
      reloadConversations(state)
        .then(() => reloadOpenConvWindow(state).catch(() => {}))
        .catch(() => {});
    },
    onDisconnected() {
      engine.emitKitEvent(EventNames.connectionChanged, {
        state: ConnectionState.Disconnected,
      });
    },
    onTokenWillExpire() {
      engine.emitKitEvent(EventNames.authTokenWillExpire, {});
      if (state.currentUserId) {
        config
          .tokenProvider(state.currentUserId)
          .then(({ token }) => sdkClient.renewToken(token))
          .catch(() => {});
      }
    },
    onTokenDidExpire() {
      engine.emitKitEvent(EventNames.authTokenExpired, {});
    },
    onDataSyncFinish(type: ChatDataSyncType, errorCode: number) {
      if (errorCode === 0 && (type & ChatDataSyncType.Conversations) !== 0) {
        reloadConversations(state)
          .then(() => reloadOpenConvWindow(state).catch(() => {}))
          .catch(() => {});
      }
    },
    onOfflineMessageSyncFinish() {
      reloadConversations(state)
        .then(() => reloadOpenConvWindow(state).catch(() => {}))
        .catch(() => {});
      engine.emitKitEvent('offline.sync.done', {});
    },
  });

  // 1. 注册全部一期 SDK 数据层 Op
  registerSdkOps(engine, state);

  // 2. 注册一期核心 UI Op 与标准流程
  registerPhase1CoreOpsAndFlows(engine);

  // 3. 按顺序安装插件：内置插件 → 宿主插件
  if (!config.skipBuiltinPlugins) {
    engine.installPlugins(createAllBuiltinPlugins(engine));
  }
  if (config.plugins && config.plugins.length > 0) {
    engine.installPlugins(config.plugins);
  }

  return dataLayer;
}

/** 通过可拦截的 auth.login 操作登录指定用户 */
export async function loginKit(engine: KitEngine, userId: string): Promise<void> {
  return engine.run(Ops.authLogin, { userId });
}

/** 通过 auth.logout 操作退出登录 */
export async function logoutKit(engine: KitEngine): Promise<void> {
  return engine.run(Ops.authLogout, undefined as unknown as void);
}

/** 获取绑定到指定 KitEngine 的数据层实例 */
export function getDataLayer(engine: KitEngine): DataLayer {
  const state = _sdkStateMap.get(engine);
  if (!state) throw new Error('kit 尚未初始化，请先调用 setupKit');
  return state.dataLayer;
}
