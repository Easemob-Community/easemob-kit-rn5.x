/**
 * src/pages/ConversationListPage.tsx
 *
 * 会话列表页：
 * - 订阅 DataLayer 会话列表快照
 * - 展示会话名称、最后一条消息摘要、置顶/免打扰标记与未读角标
 * - 开放 conversation.itemTrailing 插槽
 * - 点击/长按仅发出标准意图（conversation.tap / conversation.longPress / conversations.newChatTap / conversations.createGroupTap）
 */

import React, { useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { KitEngine } from '../core/engine';
import { Conversation, ConversationType, Message, MessageType } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Intents, SlotIds } from '../generated/catalog';

export interface ConversationListPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer: DataLayer;
  /** 可选直接点击回调（便于宿主直接路由） */
  onSelectConversation?: (conv: Conversation) => void;
}

/** 生成最后一条消息的一期摘要文案 */
export function formatMessagePreview(msg?: Message): string {
  if (!msg) return '暂无消息';
  switch (msg.type) {
    case MessageType.Image:
      return '[图片]';
    case MessageType.Voice:
      return '[语音]';
    case MessageType.Video:
      return '[视频]';
    case MessageType.File:
      return `[文件] ${msg.attachment?.fileName ?? ''}`.trim();
    case MessageType.Location:
      return `[位置] ${msg.location?.name ?? msg.location?.address ?? ''}`.trim();
    case MessageType.UserCard:
      return `[名片] ${msg.card?.nickname || msg.card?.userId || ''}`.trim();
    case MessageType.Text:
    default:
      return msg.text ?? '';
  }
}

export default function ConversationListPage({
  kit,
  dataLayer,
  onSelectConversation,
}: ConversationListPageProps): React.ReactElement {
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    dataLayer.getConversationList(),
  );

  useEffect(() => {
    return dataLayer.subscribeConversations(setConversations);
  }, [dataLayer]);

  const handleTap = (item: Conversation) => {
    onSelectConversation?.(item);
    void kit.intents.emit(Intents.conversationTap, {
      conversationId: item.conversationId,
      type: item.type,
    });
  };

  const handleLongPress = (item: Conversation) => {
    void kit.intents.emit(Intents.conversationLongPress, {
      conversationId: item.conversationId,
      type: item.type,
    });
  };

  return (
    <View style={styles.container} testID="conversation-list-page">
      <View style={styles.header}>
        <Text style={styles.title}>会话</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.headerBtn}
            testID="new-chat-btn"
            onPress={() => void kit.intents.emit(Intents.conversationsNewChatTap, undefined)}
          >
            <Text style={styles.headerBtnText}>新聊天</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerBtn}
            testID="create-group-btn"
            onPress={() => void kit.intents.emit(Intents.conversationsCreateGroupTap, undefined)}
          >
            <Text style={styles.headerBtnText}>建群</Text>
          </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={conversations}
        keyExtractor={(item) => `${item.type}:${item.conversationId}`}
        ListEmptyComponent={
          <View style={styles.emptyBox} testID="conversation-empty">
            <Text style={styles.emptyText}>暂无会话</Text>
          </View>
        }
        renderItem={({ item }) => {
          const title = item.name || item.conversationId;
          const badgeText = item.unreadCount > 99 ? '99+' : String(item.unreadCount);
          const trailingSlot = kit.renderSlot(SlotIds.conversationItemTrailing, item);

          return (
            <TouchableOpacity
              style={[styles.row, item.isPinned && styles.pinnedRow]}
              testID={`conv-item-${item.conversationId}`}
              onPress={() => handleTap(item)}
              onLongPress={() => handleLongPress(item)}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {item.type === ConversationType.Group ? '群' : title.slice(0, 1).toUpperCase()}
                </Text>
              </View>

              <View style={styles.content}>
                <View style={styles.topLine}>
                  <Text style={styles.name} numberOfLines={1}>
                    {title}
                  </Text>
                  <View style={styles.tags}>
                    {item.isPinned && <Text style={styles.tag}>置顶</Text>}
                    {item.isMuted && <Text style={styles.tag}>免打扰</Text>}
                  </View>
                </View>
                <Text style={styles.preview} numberOfLines={1}>
                  {formatMessagePreview(item.lastMessage)}
                </Text>
              </View>

              <View style={styles.trailing}>
                {trailingSlot}
                {item.unreadCount > 0 && (
                  <View style={styles.badge} testID={`conv-unread-${item.conversationId}`}>
                    <Text style={styles.badgeText}>{badgeText}</Text>
                  </View>
                )}
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E8E9EC',
  },
  title: { fontSize: 18, fontWeight: '700', color: '#1A1A1A' },
  headerActions: { flexDirection: 'row', gap: 10 },
  headerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#F0F4FF',
  },
  headerBtnText: { fontSize: 13, color: '#1677FF', fontWeight: '600' },
  emptyBox: { padding: 40, alignItems: 'center' },
  emptyText: { color: '#8C929B', fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  pinnedRow: { backgroundColor: '#F7FAFF' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1677FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  content: { flex: 1 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { fontSize: 15, fontWeight: '600', color: '#1A1A1A', flex: 1 },
  tags: { flexDirection: 'row', gap: 4, marginLeft: 6 },
  tag: {
    fontSize: 10,
    color: '#1677FF',
    backgroundColor: '#EBF3FF',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  preview: { fontSize: 13, color: '#7A8089', marginTop: 4 },
  trailing: { alignItems: 'flex-end', marginLeft: 8 },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FF4D4F',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
});
