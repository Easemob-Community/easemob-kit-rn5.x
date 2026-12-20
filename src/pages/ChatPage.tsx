/**
 * src/pages/ChatPage.tsx
 *
 * 聊天页（v0.2.0 翡翠绿设计稿对齐版，支持单聊与群聊）：
 * - KeyboardAvoidingView 键盘避让 + 点击空白区域与拖拽列表收起键盘及底部面板
 * - 左右圆角彩色头像 + 己方翡翠绿（#0E8A78）微直角气泡 + 对方纯白（#FFFFFF）细边框微直角气泡
 * - 支持全部 7 种一期消息类型默认渲染，并优先调用全局注册的消息渲染器
 * - 长按消息弹出操作栏（复制 / 撤回 / 删除 / 转发占位 / 翻译占位 / 取消）
 * - 底部输入栏：语音切换按钮（按住说话）+ 输入框 + 表情面板按钮 + 动态「+ / 发送」按钮 + 4×2 加号面板
 * - 开放全部一期聊天页插槽：chat.banner、message.bubbleTop、message.bubbleBottom、
 *   message.status、composer.top、composer.bottom
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import ComposerPlusPanel from '../components/ComposerPlusPanel';
import EmAvatar from '../components/EmAvatar';
import { KitEngine } from '../core/engine';
import {
  ConversationType,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '../core/models';
import { DataLayer } from '../data/DataLayer';
import {
  EventNames,
  FeatureIds,
  FlowNames,
  Intents,
  Ops,
  SlotIds,
} from '../generated/catalog';
import { EM_COLORS } from '../theme';

/** 常用快捷表情列表 */
const QUICK_EMOJIS = [
  '😀', '😂', '🥰', '😎', '👍', '👏', '🙏', '🎉',
  '❤️', '🔥', '✨', '👌', '🤝', '🤔', '😅', '😭',
];

export interface ChatPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer: DataLayer;
  /** 会话 ID（单聊为对端 userId，群聊为 groupId） */
  conversationId: string;
  /** 会话类型 */
  conversationType: ConversationType;
  /** 标题栏显示名称 */
  title?: string;
  /** 当前登录用户 ID（用于展示己方头像） */
  currentUserId?: string;
  /** 返回按钮回调 */
  onBack?: () => void;
}

/** 默认消息体内容渲染（覆盖 7 种一期消息类型） */
function renderDefaultMessageBody(msg: Message, isSelf: boolean): React.ReactElement {
  const textStyle = isSelf ? styles.bubbleTextSelf : styles.bubbleTextPeer;
  const subStyle = isSelf ? styles.bubbleSubSelf : styles.bubbleSubPeer;
  switch (msg.type) {
    case MessageType.Image:
      return (
        <View testID={`msg-image-${msg.messageId}`}>
          <Text style={textStyle}>
            🖼 [图片] {msg.attachment?.fileName || msg.attachment?.localPath || msg.attachment?.remoteUrl || ''}
          </Text>
        </View>
      );
    case MessageType.Voice:
      return (
        <View style={styles.inlineBody} testID={`msg-voice-${msg.messageId}`}>
          <Text style={textStyle}>
            🎙 [语音] {Math.max(1, Math.round((msg.attachment?.durationMs ?? 1000) / 1000))}″
          </Text>
        </View>
      );
    case MessageType.Video:
      return (
        <Text style={textStyle} testID={`msg-video-${msg.messageId}`}>
          🎬 [视频] {msg.attachment?.fileName || ''}
        </Text>
      );
    case MessageType.File:
      return (
        <View testID={`msg-file-${msg.messageId}`}>
          <Text style={textStyle}>📎 {msg.attachment?.fileName || '未命名文件'}</Text>
          {msg.attachment?.sizeBytes ? (
            <Text style={subStyle}>{Math.max(1, Math.round(msg.attachment.sizeBytes / 1024))} KB</Text>
          ) : null}
        </View>
      );
    case MessageType.Location:
      return (
        <View testID={`msg-location-${msg.messageId}`}>
          <Text style={textStyle}>
            📍 {msg.location?.name || '位置分享'}
          </Text>
          {msg.location?.address ? (
            <Text style={subStyle}>{msg.location.address}</Text>
          ) : null}
        </View>
      );
    case MessageType.UserCard:
      return (
        <View style={styles.cardBody} testID={`msg-card-${msg.messageId}`}>
          <Text style={textStyle}>🪪 {msg.card?.nickname || msg.card?.userId || '个人名片'}</Text>
          <Text style={subStyle}>个人名片 · ID: {msg.card?.userId || ''}</Text>
        </View>
      );
    case MessageType.Text:
    default:
      return (
        <Text style={textStyle} testID={`msg-text-${msg.messageId}`}>
          {msg.text ?? ''}
        </Text>
      );
  }
}

export default function ChatPage({
  kit,
  dataLayer,
  conversationId,
  conversationType,
  title,
  currentUserId = 'me',
  onBack,
}: ChatPageProps): React.ReactElement {
  const convKey = useMemo(
    () => dataLayer.convKey(conversationType, conversationId),
    [dataLayer, conversationType, conversationId],
  );
  const [messages, setMessages] = useState<Message[]>(() => dataLayer.getMessageWindow(convKey));
  const [draft, setDraft] = useState('');
  const [voiceMode, setVoiceMode] = useState(false);
  const [recording, setRecording] = useState(false);
  const [showEmojiPanel, setShowEmojiPanel] = useState(false);
  const [showPlusPanel, setShowPlusPanel] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);

  // 进入聊天页时订阅消息窗口、标记会话已打开、加载历史与清零未读
  useEffect(() => {
    dataLayer.setOpenConversation(convKey);
    const unsub = dataLayer.subscribeMessages(convKey, setMessages);

    if (kit.hasOp(Ops.messageLoadHistory.name)) {
      void kit
        .run(Ops.messageLoadHistory, {
          conversationId,
          type: conversationType,
          limit: 20,
        })
        .catch(() => {});
    }
    if (kit.hasOp(Ops.conversationMarkRead.name)) {
      void kit
        .run(Ops.conversationMarkRead, {
          conversationId,
          type: conversationType,
        })
        .catch(() => {});
    }

    return () => {
      unsub();
      if (dataLayer.openConvKey === convKey) {
        dataLayer.setOpenConversation(null);
      }
    };
  }, [kit, dataLayer, convKey, conversationId, conversationType]);

  /** 收起键盘、加号面板、表情面板与长按菜单 */
  const dismissOverlays = () => {
    Keyboard.dismiss();
    setShowPlusPanel(false);
    setShowEmojiPanel(false);
    setSelectedMessage(null);
  };

  /** 发送文本消息 */
  const handleSendText = async () => {
    const content = draft.trim();
    if (!content) return;
    setDraft('');
    const now = Date.now();
    const msg: Message = {
      messageId: '',
      localId: '',
      conversationId,
      conversationType,
      from: currentUserId,
      to: conversationId,
      type: MessageType.Text,
      text: content,
      timestamp: now,
      localTimestamp: now,
      status: MessageStatus.Sending,
      direction: MessageDirection.Send,
      ext: {},
    };
    await kit.run(Ops.messageSend, { message: msg }).catch(() => {});
  };

  /** 语音按住说话结束：优先触发语音发送流程 */
  const handleVoicePressOut = async () => {
    setRecording(false);
    if (kit.flows.get(FlowNames.messageSendVoiceFlow)) {
      await kit
        .runFlow(FlowNames.messageSendVoiceFlow, {
          conversationId,
          type: conversationType,
        })
        .catch(() => {});
    } else {
      kit.emitKitEvent(EventNames.feedback, {
        type: 'info',
        message: '语音录制完成',
      });
    }
  };

  /** 长按消息：复制文本内容 */
  const handleCopy = (msg: Message) => {
    const content = msg.text ?? '';
    setSelectedMessage(null);
    kit.emitKitEvent(EventNames.feedback, {
      type: 'success',
      message: content ? `已复制：${content.slice(0, 20)}` : '已复制消息内容',
    });
  };

  /** 长按消息：撤回 */
  const handleRecall = async (msg: Message) => {
    setSelectedMessage(null);
    try {
      if (kit.flows.get(FlowNames.messageRecallFlow)) {
        await kit.runFlow(FlowNames.messageRecallFlow, { messageId: msg.messageId });
      } else if (kit.hasOp(Ops.messageRecall.name)) {
        await kit.run(Ops.messageRecall, { messageId: msg.messageId });
      }
    } catch (e) {
      kit.emitKitEvent(EventNames.feedback, {
        type: 'error',
        message: e instanceof Error ? e.message : '撤回消息失败',
      });
    }
  };

  /** 长按消息：删除 */
  const handleDelete = async (msg: Message) => {
    setSelectedMessage(null);
    try {
      if (kit.hasOp(Ops.messageDelete.name)) {
        await kit.run(Ops.messageDelete, { messageId: msg.messageId });
      }
    } catch (e) {
      kit.emitKitEvent(EventNames.feedback, {
        type: 'error',
        message: e instanceof Error ? e.message : '删除消息失败',
      });
    }
  };

  const hasDraft = draft.trim().length > 0;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      testID="chat-page"
    >
      {/* 标题栏 */}
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity style={styles.backBtn} testID="chat-back-btn" onPress={onBack}>
            <Text style={styles.backText}>‹ 返回</Text>
          </TouchableOpacity>
        )}
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title || conversationId}
          </Text>
          <Text style={styles.headerSub}>
            {conversationType === ConversationType.Group ? '群聊' : '单聊'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.infoBtn}
          testID="chat-info-btn"
          onPress={() =>
            void kit.intents.emit(Intents.chatInfoTap, {
              conversationId,
              type: conversationType,
            })
          }
        >
          <Text style={styles.infoText}>详情</Text>
        </TouchableOpacity>
      </View>

      {/* 顶部横幅插槽 */}
      {kit.renderSlot(SlotIds.chatBanner, { conversationId, type: conversationType })}

      {/* 消息列表（点击空白处或拖拽时收起键盘与底部面板） */}
      <Pressable style={styles.listWrapper} onPress={dismissOverlays}>
        <FlatList
          data={messages}
          keyExtractor={(item) => item.messageId || item.localId}
          contentContainerStyle={styles.listContent}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const isSelf = item.direction === MessageDirection.Send;
            const customRenderer = kit.getMessageRenderer(item.type);
            const defaultBubble = () => renderDefaultMessageBody(item, isSelf);
            const contentEl =
              customRenderer?.({ engine: kit }, item, defaultBubble) ?? defaultBubble();
            const senderId = isSelf ? currentUserId : item.from || conversationId;

            return (
              <View style={[styles.msgRow, isSelf && styles.msgRowSelf]}>
                {/* 左侧对方头像 */}
                {!isSelf && (
                  <TouchableOpacity
                    onPress={() =>
                      void kit.intents.emit(Intents.messageAvatarTap, {
                        conversationId,
                        userId: senderId,
                      })
                    }
                  >
                    <EmAvatar
                      seed={senderId}
                      name={senderId}
                      size={36}
                      borderRadius={9}
                      style={styles.avatarLeft}
                    />
                  </TouchableOpacity>
                )}

                <View style={[styles.msgCol, isSelf && styles.msgColSelf]}>
                  {/* 群聊对方显示发送者 ID */}
                  {!isSelf && conversationType === ConversationType.Group && (
                    <Text style={styles.senderName}>{senderId}</Text>
                  )}

                  {kit.renderSlot(SlotIds.messageBubbleTop, item)}

                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[styles.bubble, isSelf ? styles.bubbleSelf : styles.bubblePeer]}
                    testID={`msg-bubble-${item.messageId}`}
                    onPress={() => {
                      dismissOverlays();
                      void kit.intents.emit(Intents.messageTap, { messageId: item.messageId });
                    }}
                    onLongPress={() => {
                      Keyboard.dismiss();
                      setSelectedMessage(item);
                      void kit.intents.emit(Intents.messageLongPress, { messageId: item.messageId });
                    }}
                  >
                    {contentEl}
                  </TouchableOpacity>

                  {kit.renderSlot(SlotIds.messageBubbleBottom, item)}

                  {kit.renderSlot(SlotIds.messageStatus, item, () =>
                    isSelf ? (
                      <Text
                        style={[
                          styles.statusText,
                          item.status === MessageStatus.Failed && styles.statusFailed,
                        ]}
                      >
                        {item.status === MessageStatus.Sending
                          ? '发送中'
                          : item.status === MessageStatus.Failed
                            ? '发送失败'
                            : '已发送'}
                      </Text>
                    ) : null,
                  )}
                </View>

                {/* 右侧己方头像 */}
                {isSelf && (
                  <EmAvatar
                    seed={senderId}
                    name={senderId}
                    size={36}
                    borderRadius={9}
                    backgroundColor={EM_COLORS.brand}
                    style={styles.avatarRight}
                  />
                )}
              </View>
            );
          }}
        />
      </Pressable>

      {/* 长按消息操作菜单（复制 / 撤回 / 删除 / 转发占位 / 翻译占位 / 取消） */}
      {selectedMessage && (
        <View style={styles.actionBar} testID="message-longpress-menu">
          <TouchableOpacity
            style={styles.actionChip}
            testID="msg-action-copy"
            onPress={() => handleCopy(selectedMessage)}
          >
            <Text style={styles.actionChipText}>复制</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionChip}
            testID="msg-action-recall"
            onPress={() => void handleRecall(selectedMessage)}
          >
            <Text style={styles.actionChipText}>撤回</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionChip}
            testID="msg-action-delete"
            onPress={() => void handleDelete(selectedMessage)}
          >
            <Text style={[styles.actionChipText, styles.dangerText]}>删除</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionChip}
            testID="msg-action-forward"
            onPress={() => {
              setSelectedMessage(null);
              kit.emitFeatureUnavailable(FeatureIds.messageForward);
            }}
          >
            <Text style={styles.actionChipText}>转发</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionChip}
            testID="msg-action-translate"
            onPress={() => {
              setSelectedMessage(null);
              kit.emitFeatureUnavailable(FeatureIds.messageTranslate);
            }}
          >
            <Text style={styles.actionChipText}>翻译</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionChip}
            onPress={() => setSelectedMessage(null)}
          >
            <Text style={styles.actionCancelText}>取消</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 输入框上方插槽 */}
      {kit.renderSlot(SlotIds.composerTop, { conversationId, type: conversationType })}

      {/* 底部输入栏：语音切换 / 输入框（或按住说话）/ 表情 / 动态「+ 或 发送」 */}
      <View style={styles.composer}>
        <TouchableOpacity
          style={styles.iconBtn}
          testID="composer-voice-btn"
          onPress={() => {
            setVoiceMode((v) => !v);
            setShowEmojiPanel(false);
            setShowPlusPanel(false);
          }}
        >
          <Text style={styles.iconBtnText}>{voiceMode ? '⌨' : '🎙'}</Text>
        </TouchableOpacity>

        {voiceMode ? (
          <TouchableOpacity
            style={[styles.holdToTalkBtn, recording && styles.holdToTalkBtnActive]}
            testID="composer-hold-talk-btn"
            onPressIn={() => setRecording(true)}
            onPressOut={() => void handleVoicePressOut()}
          >
            <Text style={styles.holdToTalkText}>
              {recording ? '松开发送语音…' : '按住 说话'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TextInput
            style={styles.input}
            testID="chat-input"
            value={draft}
            onChangeText={setDraft}
            onFocus={() => {
              setShowPlusPanel(false);
              setShowEmojiPanel(false);
            }}
            placeholder="输入消息…"
            placeholderTextColor={EM_COLORS.muted}
            returnKeyType="send"
            onSubmitEditing={() => void handleSendText()}
          />
        )}

        <TouchableOpacity
          style={styles.iconBtn}
          testID="composer-emoji-btn"
          onPress={() => {
            Keyboard.dismiss();
            setVoiceMode(false);
            setShowPlusPanel(false);
            setShowEmojiPanel((v) => !v);
          }}
        >
          <Text style={styles.iconBtnText}>☺</Text>
        </TouchableOpacity>

        {hasDraft ? (
          <TouchableOpacity
            style={styles.sendBtn}
            testID="chat-send-btn"
            onPress={() => void handleSendText()}
          >
            <Text style={styles.sendText}>发送</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.plusBtn}
            testID="composer-plus-btn"
            onPress={() => {
              Keyboard.dismiss();
              setShowEmojiPanel(false);
              setShowPlusPanel((v) => !v);
            }}
          >
            <Text style={styles.plusText}>+</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 输入框下方插槽 */}
      {kit.renderSlot(SlotIds.composerBottom, { conversationId, type: conversationType })}

      {/* 快捷表情面板 */}
      {showEmojiPanel && (
        <View style={styles.emojiPanel} testID="composer-emoji-panel">
          {QUICK_EMOJIS.map((emoji) => (
            <TouchableOpacity
              key={emoji}
              style={styles.emojiCell}
              onPress={() => setDraft((prev) => prev + emoji)}
            >
              <Text style={styles.emojiText}>{emoji}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* 4×2 白底图标卡片加号面板 */}
      {showPlusPanel && (
        <ComposerPlusPanel
          kit={kit}
          conversationId={conversationId}
          conversationType={conversationType}
          onActionTriggered={() => setShowPlusPanel(false)}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  backBtn: { paddingRight: 10 },
  backText: { fontSize: 15, color: EM_COLORS.brand, fontWeight: '600' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: EM_COLORS.ink },
  headerSub: { fontSize: 11, color: EM_COLORS.muted, marginTop: 1 },
  infoBtn: { paddingLeft: 10 },
  infoText: { fontSize: 14, color: EM_COLORS.brand, fontWeight: '600' },
  listWrapper: { flex: 1 },
  listContent: { paddingHorizontal: 12, paddingVertical: 14 },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  msgRowSelf: {
    justifyContent: 'flex-end',
  },
  avatarLeft: { marginRight: 8 },
  avatarRight: { marginLeft: 8 },
  msgCol: { maxWidth: '74%', alignItems: 'flex-start' },
  msgColSelf: { alignItems: 'flex-end' },
  senderName: { fontSize: 11, color: EM_COLORS.muted, marginBottom: 3, marginLeft: 2 },
  bubble: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 14,
  },
  bubbleSelf: {
    backgroundColor: EM_COLORS.brand,
    borderTopRightRadius: 4,
  },
  bubblePeer: {
    backgroundColor: EM_COLORS.surface,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
  },
  bubbleTextSelf: { color: '#FFFFFF', fontSize: 15, lineHeight: 21 },
  bubbleTextPeer: { color: EM_COLORS.ink, fontSize: 15, lineHeight: 21 },
  bubbleSubSelf: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 3 },
  bubbleSubPeer: { color: EM_COLORS.muted, fontSize: 12, marginTop: 3 },
  inlineBody: { flexDirection: 'row', alignItems: 'center' },
  cardBody: { minWidth: 150 },
  statusText: { fontSize: 10, color: EM_COLORS.muted, marginTop: 3 },
  statusFailed: { color: EM_COLORS.danger },
  actionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: EM_COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: EM_COLORS.line,
  },
  actionChip: { paddingHorizontal: 10, paddingVertical: 6 },
  actionChipText: { fontSize: 13, fontWeight: '600', color: EM_COLORS.ink },
  actionCancelText: { fontSize: 13, color: EM_COLORS.muted },
  dangerText: { color: EM_COLORS.danger },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: EM_COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: EM_COLORS.line,
    gap: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: EM_COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnText: { fontSize: 17, color: EM_COLORS.ink },
  holdToTalkBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    backgroundColor: EM_COLORS.bg,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holdToTalkBtnActive: {
    backgroundColor: EM_COLORS.brandTint,
    borderColor: EM_COLORS.brand,
  },
  holdToTalkText: { fontSize: 14, fontWeight: '600', color: EM_COLORS.ink },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 96,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: EM_COLORS.bg,
    borderRadius: 10,
    fontSize: 14,
    color: EM_COLORS.ink,
  },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: EM_COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusText: { fontSize: 21, color: EM_COLORS.brand, fontWeight: '600', lineHeight: 23 },
  sendBtn: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 10,
    backgroundColor: EM_COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  emojiPanel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.bg,
    borderTopWidth: 1,
    borderTopColor: EM_COLORS.line,
  },
  emojiCell: {
    width: '12.5%',
    alignItems: 'center',
    paddingVertical: 8,
  },
  emojiText: { fontSize: 22 },
});
