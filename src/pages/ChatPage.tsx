/**
 * src/pages/ChatPage.tsx
 *
 * 聊天页（支持单聊与群聊）：
 * - 订阅 DataLayer 对应会话的消息窗口，进入时标记会话打开并清理未读，离开时释放
 * - 支持全部 7 种一期消息类型默认渲染，并优先调用全局注册的消息渲染器
 * - 开放全部一期聊天页插槽：chat.banner、message.bubbleTop、message.bubbleBottom、
 *   message.status、composer.top、composer.bottom
 * - 内置文本输入、发送、加号分页网格面板（ComposerPlusPanel）以及消息长按菜单
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import ComposerPlusPanel from '../components/ComposerPlusPanel';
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
  FeatureIds,
  FlowNames,
  Intents,
  Ops,
  SlotIds,
} from '../generated/catalog';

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
  /** 返回按钮回调 */
  onBack?: () => void;
}

/** 默认消息体内容渲染（覆盖 7 种一期消息类型） */
function renderDefaultMessageBody(msg: Message, isSelf: boolean): React.ReactElement {
  const textStyle = isSelf ? styles.bubbleTextSelf : styles.bubbleTextPeer;
  switch (msg.type) {
    case MessageType.Image:
      return (
        <Text style={textStyle} testID={`msg-image-${msg.messageId}`}>
          [图片] {msg.attachment?.fileName || msg.attachment?.localPath || msg.attachment?.remoteUrl || ''}
        </Text>
      );
    case MessageType.Voice:
      return (
        <Text style={textStyle} testID={`msg-voice-${msg.messageId}`}>
          [语音] {Math.max(1, Math.round((msg.attachment?.durationMs ?? 1000) / 1000))}″
        </Text>
      );
    case MessageType.Video:
      return (
        <Text style={textStyle} testID={`msg-video-${msg.messageId}`}>
          [视频] {msg.attachment?.fileName || ''}
        </Text>
      );
    case MessageType.File:
      return (
        <Text style={textStyle} testID={`msg-file-${msg.messageId}`}>
          [文件] {msg.attachment?.fileName || '未命名文件'}
        </Text>
      );
    case MessageType.Location:
      return (
        <Text style={textStyle} testID={`msg-location-${msg.messageId}`}>
          [位置] {msg.location?.name || msg.location?.address || `${msg.location?.latitude},${msg.location?.longitude}`}
        </Text>
      );
    case MessageType.UserCard:
      return (
        <Text style={textStyle} testID={`msg-card-${msg.messageId}`}>
          [名片] {msg.card?.nickname || msg.card?.userId || ''}
        </Text>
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
  onBack,
}: ChatPageProps): React.ReactElement {
  const convKey = useMemo(
    () => dataLayer.convKey(conversationType, conversationId),
    [dataLayer, conversationType, conversationId],
  );
  const [messages, setMessages] = useState<Message[]>(() => dataLayer.getMessageWindow(convKey));
  const [draft, setDraft] = useState('');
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

  // 发送文本消息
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
      from: '',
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

  // 长按消息弹出的快捷操作（包含一期与后续期占位）
  const handleRecall = async (msg: Message) => {
    setSelectedMessage(null);
    if (kit.flows.get(FlowNames.messageRecallFlow)) {
      await kit.runFlow(FlowNames.messageRecallFlow, { messageId: msg.messageId });
    } else if (kit.hasOp(Ops.messageRecall.name)) {
      await kit.run(Ops.messageRecall, { messageId: msg.messageId });
    }
  };

  const handleDelete = async (msg: Message) => {
    setSelectedMessage(null);
    if (kit.hasOp(Ops.messageDelete.name)) {
      await kit.run(Ops.messageDelete, { messageId: msg.messageId });
    }
  };

  return (
    <View style={styles.container} testID="chat-page">
      {/* 标题栏 */}
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity style={styles.backBtn} testID="chat-back-btn" onPress={onBack}>
            <Text style={styles.backText}>返回</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title || conversationId}
        </Text>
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

      {/* 消息列表 */}
      <FlatList
        data={messages}
        keyExtractor={(item) => item.messageId || item.localId}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => {
          const isSelf = item.direction === MessageDirection.Send;
          const customRenderer = kit.getMessageRenderer(item.type);
          const defaultBubble = () => renderDefaultMessageBody(item, isSelf);
          const contentEl =
            customRenderer?.({ engine: kit }, item, defaultBubble) ?? defaultBubble();

          return (
            <View style={[styles.msgRow, isSelf && styles.msgRowSelf]}>
              {kit.renderSlot(SlotIds.messageBubbleTop, item)}
              <TouchableOpacity
                style={[styles.bubble, isSelf ? styles.bubbleSelf : styles.bubblePeer]}
                testID={`msg-bubble-${item.messageId}`}
                onPress={() =>
                  void kit.intents.emit(Intents.messageTap, { messageId: item.messageId })
                }
                onLongPress={() => {
                  setSelectedMessage(item);
                  void kit.intents.emit(Intents.messageLongPress, { messageId: item.messageId });
                }}
              >
                {contentEl}
              </TouchableOpacity>
              {kit.renderSlot(SlotIds.messageBubbleBottom, item)}
              {kit.renderSlot(SlotIds.messageStatus, item, () =>
                isSelf ? (
                  <Text style={styles.statusText}>
                    {item.status === MessageStatus.Sending
                      ? '发送中'
                      : item.status === MessageStatus.Failed
                        ? '失败'
                        : '已发送'}
                  </Text>
                ) : null,
              )}
            </View>
          );
        }}
      />

      {/* 消息长按操作栏 */}
      {selectedMessage && (
        <View style={styles.actionBar} testID="message-longpress-menu">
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
            onPress={() => setSelectedMessage(null)}
          >
            <Text style={styles.actionChipText}>取消</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 输入框上方插槽 */}
      {kit.renderSlot(SlotIds.composerTop, { conversationId, type: conversationType })}

      {/* 底部输入栏 */}
      <View style={styles.composer}>
        <TouchableOpacity
          style={styles.plusBtn}
          testID="composer-plus-btn"
          onPress={() => setShowPlusPanel((v) => !v)}
        >
          <Text style={styles.plusText}>+</Text>
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          testID="chat-input"
          value={draft}
          onChangeText={setDraft}
          placeholder="输入消息…"
        />
        <TouchableOpacity
          style={styles.sendBtn}
          testID="chat-send-btn"
          onPress={() => void handleSendText()}
        >
          <Text style={styles.sendText}>发送</Text>
        </TouchableOpacity>
      </View>

      {/* 输入框下方插槽 */}
      {kit.renderSlot(SlotIds.composerBottom, { conversationId, type: conversationType })}

      {/* 加号分页网格面板 */}
      {showPlusPanel && (
        <ComposerPlusPanel
          kit={kit}
          conversationId={conversationId}
          conversationType={conversationType}
          onActionTriggered={() => setShowPlusPanel(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F6F8' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E8E9EC',
  },
  backBtn: { paddingRight: 10 },
  backText: { fontSize: 14, color: '#1677FF' },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: '#1A1A1A' },
  infoBtn: { paddingLeft: 10 },
  infoText: { fontSize: 14, color: '#1677FF' },
  listContent: { padding: 12 },
  msgRow: { marginBottom: 10, alignItems: 'flex-start' },
  msgRowSelf: { alignItems: 'flex-end' },
  bubble: { maxWidth: '80%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  bubbleSelf: { backgroundColor: '#1677FF' },
  bubblePeer: { backgroundColor: '#FFFFFF' },
  bubbleTextSelf: { color: '#FFFFFF', fontSize: 15 },
  bubbleTextPeer: { color: '#1A1A1A', fontSize: 15 },
  statusText: { fontSize: 10, color: '#8C929B', marginTop: 2 },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E8E9EC',
  },
  actionChip: { paddingHorizontal: 12, paddingVertical: 6 },
  actionChipText: { fontSize: 13, color: '#1A1A1A' },
  dangerText: { color: '#FF4D4F' },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E8E9EC',
    gap: 8,
  },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F0F2F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusText: { fontSize: 20, color: '#1A1A1A', fontWeight: '600' },
  input: {
    flex: 1,
    minHeight: 36,
    paddingHorizontal: 10,
    backgroundColor: '#F5F6F8',
    borderRadius: 8,
    fontSize: 14,
  },
  sendBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#1677FF',
  },
  sendText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
