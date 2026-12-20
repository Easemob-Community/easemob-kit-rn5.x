/**
 * packages/plugin-thread/src/ThreadChatPage.tsx
 *
 * 群话题聊天页：
 * - 统一使用零依赖 EmNavBar（右侧提供话题管理操作：退出 / 解散）
 * - 自动拉取话题详情（Ops.threadFetchDetail），展示父消息概要、话题内消息列表与发送输入框
 * - 发送消息时携带 ext._isChatThread = 'true' 交由 Ops.messageSend 发送
 */

import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ChatThreadInfo,
  ConversationType,
  DataLayer,
  EM_COLORS,
  EmNavBar,
  KitEngine,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
} from '@emkit/react-native';

export interface ThreadChatPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer?: DataLayer;
  /** 所属群组 ID */
  groupId: string;
  /** 话题 ID */
  threadId: string;
  /** 话题关联的父消息 ID */
  messageId?: string;
  /** 当前用户 ID */
  currentUserId?: string;
  /** 返回回调 */
  onBack?: () => void;
}

export default function ThreadChatPage({
  kit,
  dataLayer,
  groupId,
  threadId,
  currentUserId = 'me',
  onBack,
}: ThreadChatPageProps): React.ReactElement {
  const [thread, setThread] = useState<ChatThreadInfo | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');

  // 拉取话题详情与历史消息
  useEffect(() => {
    if (kit.hasOp(Ops.threadFetchDetail.name)) {
      void kit
        .run(Ops.threadFetchDetail, { threadId })
        .then((res) => setThread(res.thread))
        .catch(() => {});
    }
    const convKey = dataLayer?.convKey(ConversationType.Group, threadId);
    const unsub =
      dataLayer && convKey ? dataLayer.subscribeMessages(convKey, setMessages) : undefined;
    if (kit.hasOp(Ops.messageLoadHistory.name)) {
      void kit
        .run(Ops.messageLoadHistory, {
          conversationId: threadId,
          type: ConversationType.Group,
          limit: 20,
        })
        .then((res) => {
          if (!dataLayer) setMessages(res.items ?? []);
        })
        .catch(() => {});
    }
    return () => {
      unsub?.();
    };
  }, [kit, dataLayer, threadId]);

  /** 发送话题文本消息 */
  const handleSend = async () => {
    const content = draft.trim();
    if (!content) return;
    setDraft('');
    const now = Date.now();
    const msg: Message = {
      messageId: '',
      localId: '',
      conversationId: threadId,
      conversationType: ConversationType.Group,
      from: currentUserId,
      to: threadId,
      type: MessageType.Text,
      text: content,
      timestamp: now,
      localTimestamp: now,
      status: MessageStatus.Sending,
      direction: MessageDirection.Send,
      ext: {
        _isChatThread: 'true',
        _parentGroupId: groupId,
      },
    };
    if (kit.hasOp(Ops.messageSend.name)) {
      const res = await kit.run(Ops.messageSend, { message: msg }).catch(() => null);
      if (res?.message && !dataLayer) {
        setMessages((prev) => [...prev, res.message]);
      }
    }
  };

  /** 退出当前话题 */
  const handleLeave = () => {
    Alert.alert('退出话题', '确定退出当前话题吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出',
        style: 'destructive',
        onPress: () => {
          if (kit.hasOp(Ops.threadLeave.name)) {
            void kit
              .run(Ops.threadLeave, { threadId })
              .then(() => onBack?.())
              .catch(() => {});
          } else {
            onBack?.();
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container} testID="thread-chat-page">
      {/* 统一零依赖顶部导航栏 */}
      <EmNavBar
        title={thread?.threadName || '话题讨论'}
        onBack={onBack}
        backTestID="thread-chat-back-btn"
        right={
          <TouchableOpacity testID="thread-leave-btn" onPress={handleLeave}>
            <Text style={styles.leaveText}>退出</Text>
          </TouchableOpacity>
        }
      />

      {/* 话题元信息概览条 */}
      <View style={styles.metaBar}>
        <Text style={styles.metaText}>
          群组 {groupId} · {thread?.memberCount ?? 1} 位成员 · {thread?.messageCount ?? messages.length} 条回复
        </Text>
      </View>

      <FlatList
        data={messages}
        keyExtractor={(item, idx) => item.messageId || item.localId || String(idx)}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>暂无回复，发一条消息参与话题讨论</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.msgCard} testID={`thread-msg-${item.messageId}`}>
            <Text style={styles.msgSender}>{item.from}</Text>
            <Text style={styles.msgText}>{item.text ?? ''}</Text>
          </View>
        )}
      />

      {/* 底部输入栏 */}
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          testID="thread-chat-input"
          value={draft}
          onChangeText={setDraft}
          placeholder="回复话题…"
          placeholderTextColor={EM_COLORS.muted}
          returnKeyType="send"
          onSubmitEditing={() => void handleSend()}
        />
        <TouchableOpacity
          style={[styles.sendBtn, !draft.trim() && styles.sendBtnDisabled]}
          disabled={!draft.trim()}
          testID="thread-chat-send-btn"
          onPress={() => void handleSend()}
        >
          <Text style={styles.sendText}>发送</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  leaveText: { fontSize: 13.5, color: EM_COLORS.danger, fontWeight: '600' },
  metaBar: {
    backgroundColor: EM_COLORS.brandTint,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  metaText: { fontSize: 12, color: EM_COLORS.brand, fontWeight: '500' },
  listContent: { padding: 12, gap: 10 },
  emptyWrap: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { fontSize: 13.5, color: EM_COLORS.muted },
  msgCard: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    padding: 10,
  },
  msgSender: { fontSize: 12, fontWeight: '600', color: EM_COLORS.brand, marginBottom: 3 },
  msgText: { fontSize: 14, color: EM_COLORS.ink, lineHeight: 20 },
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
  input: {
    flex: 1,
    height: 38,
    backgroundColor: EM_COLORS.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: EM_COLORS.ink,
  },
  sendBtn: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 10,
    backgroundColor: EM_COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { opacity: 0.45 },
  sendText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
});
