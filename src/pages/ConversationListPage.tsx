/**
 * src/pages/ConversationListPage.tsx
 *
 * 会话列表页（v0.2.0 翡翠绿设计稿对齐版）：
 * - 订阅 DataLayer 会话列表快照，内置顶部搜索框实时过滤
 * - 展示圆角彩色头像、会话名称、时间、最后一条消息摘要、置顶浅绿底、免打扰标记与未读红点
 * - 开放 conversation.itemTrailing 插槽
 * - 点击发出 conversation.tap；长按弹出快捷操作（置顶/取消置顶、标为已读、删除会话二次确认）并发出 conversation.longPress
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import EmAvatar from '../components/EmAvatar';
import EmSearchBar from '../components/EmSearchBar';
import { KitEngine } from '../core/engine';
import { Conversation, ConversationType, Message, MessageType, User } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Intents, Ops, SlotIds } from '../generated/catalog';
import { EM_COLORS } from '../theme';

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
    case MessageType.Combine:
      return '[聊天记录]';
    case MessageType.Text:
    default:
      return msg.text ?? '';
  }
}

/** 将时间戳格式化为简短的会话时间文案（今日显示 HH:mm，非今日显示 MM/DD） */
function formatConversationTime(ts?: number): string {
  if (!ts) return '';
  const date = new Date(ts);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

export default function ConversationListPage({
  kit,
  dataLayer,
  onSelectConversation,
}: ConversationListPageProps): React.ReactElement {
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    dataLayer.getConversationList(),
  );
  // 订阅用户资料缓存，单聊会话实时渲染真实昵称与头像
  const [users, setUsers] = useState<Map<string, User>>(() => dataLayer.getUsers());
  // 记录已触发过资料拉取的单聊对端 ID，避免重复请求
  const requestedUserIdsRef = useRef<Set<string>>(new Set());
  // 组件挂载状态引用（避免列表刷新取消在途资料请求）
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    const unsubConvs = dataLayer.subscribeConversations(setConversations);
    const unsubUsers = dataLayer.subscribeUsers(setUsers);
    return () => {
      unsubConvs();
      unsubUsers();
    };
  }, [dataLayer]);

  // 会话列表变化时自动补齐缺失资料的单聊对端用户昵称与头像
  useEffect(() => {
    const missingIds: string[] = [];
    for (const conv of conversations) {
      if (conv.type !== ConversationType.Single) continue;
      const uid = conv.conversationId;
      if (!uid || requestedUserIdsRef.current.has(uid)) continue;
      const cached = dataLayer.getUser(uid);
      if (!cached?.nickname && !cached?.avatarUrl) {
        missingIds.push(uid);
      }
    }
    if (missingIds.length === 0) return;
    for (const uid of missingIds) {
      requestedUserIdsRef.current.add(uid);
    }
    void kit
      .fetchUserProfiles(missingIds)
      .then((fetched) => {
        if (mountedRef.current && fetched && fetched.length > 0) {
          dataLayer.upsertUsers(fetched);
        }
      })
      .catch(() => {
        for (const uid of missingIds) {
          requestedUserIdsRef.current.delete(uid);
        }
      });
  }, [kit, dataLayer, conversations]);

  /** 按关键词实时过滤会话（匹配会话名称、用户昵称、ID 或最新消息摘要） */
  const filteredConversations = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((item) => {
      const peerUser = item.type === ConversationType.Single ? users.get(item.conversationId) : undefined;
      const name = (item.name || peerUser?.nickname || item.conversationId).toLowerCase();
      const preview = formatMessagePreview(item.lastMessage).toLowerCase();
      return (
        name.includes(q) ||
        item.conversationId.toLowerCase().includes(q) ||
        preview.includes(q)
      );
    });
  }, [conversations, users, keyword]);

  const handleTap = (item: Conversation) => {
    onSelectConversation?.(item);
    void kit.intents.emit(Intents.conversationTap, {
      conversationId: item.conversationId,
      type: item.type,
    });
  };

  /** 二次确认删除会话 */
  const confirmDeleteConversation = (item: Conversation) => {
    const label = item.name || item.conversationId;
    Alert.alert('删除会话', `确定删除与「${label}」的会话吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          if (kit.hasOp(Ops.conversationDelete.name)) {
            void kit
              .run(Ops.conversationDelete, {
                conversationId: item.conversationId,
                type: item.type,
                deleteMessages: false,
              })
              .catch(() => {});
          } else {
            dataLayer.deleteConversation(item.type, item.conversationId);
          }
        },
      },
    ]);
  };

  /** 长按会话：发出标准意图并弹出快捷操作菜单 */
  const handleLongPress = (item: Conversation) => {
    void kit.intents.emit(Intents.conversationLongPress, {
      conversationId: item.conversationId,
      type: item.type,
    });
    const title = item.name || item.conversationId;
    Alert.alert(title, '选择会话操作', [
      {
        text: item.isPinned ? '取消置顶' : '置顶会话',
        onPress: () => {
          if (kit.hasOp(Ops.conversationSetPinned.name)) {
            void kit
              .run(Ops.conversationSetPinned, {
                conversationId: item.conversationId,
                type: item.type,
                pinned: !item.isPinned,
              })
              .catch(() => {});
          } else {
            // 未注册 SDK Op 时降级更新本地数据层置顶状态
            dataLayer.updateConversationPinned(item.type, item.conversationId, !item.isPinned);
          }
        },
      },
      {
        text: '标为已读',
        onPress: () => {
          if (kit.hasOp(Ops.conversationMarkRead.name)) {
            void kit
              .run(Ops.conversationMarkRead, {
                conversationId: item.conversationId,
                type: item.type,
              })
              .catch(() => {});
          } else {
            // 未注册 SDK Op 时降级清零本地未读数
            dataLayer.updateConversationUnread(item.type, item.conversationId, 0);
          }
        },
      },
      {
        text: '删除会话',
        style: 'destructive',
        onPress: () => confirmDeleteConversation(item),
      },
      { text: '取消', style: 'cancel' },
    ]);
  };

  return (
    <View style={styles.container} testID="conversation-list-page">
      {/* 顶部标题栏 */}
      <View style={styles.header}>
        <Text style={styles.title}>消息</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.headerBtn}
            testID="new-chat-btn"
            onPress={() => void kit.intents.emit(Intents.conversationsNewChatTap, undefined)}
          >
            <Text style={styles.headerBtnText}>新聊天</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.headerBtn, styles.headerBtnPrimary]}
            testID="create-group-btn"
            onPress={() => void kit.intents.emit(Intents.conversationsCreateGroupTap, undefined)}
          >
            <Text style={styles.headerBtnPrimaryText}>+ 建群</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 顶部搜索框 */}
      <EmSearchBar
        value={keyword}
        onChangeText={setKeyword}
        placeholder="搜索会话或消息"
        testID="conversation-search-input"
      />

      {/* 会话列表 */}
      <FlatList
        data={filteredConversations}
        extraData={users}
        keyExtractor={(item) => `${item.type}:${item.conversationId}`}
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <View style={styles.emptyBox} testID="conversation-empty">
            <Text style={styles.emptyText}>
              {keyword.trim() ? '未找到匹配的会话' : '暂无会话'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const peerUser =
            item.type === ConversationType.Single ? users.get(item.conversationId) : undefined;
          const title = item.name || peerUser?.nickname || item.conversationId;
          const avatarUrl = item.avatarUrl || peerUser?.avatarUrl;
          const badgeText = item.unreadCount > 99 ? '99+' : String(item.unreadCount);
          const trailingSlot = kit.renderSlot(SlotIds.conversationItemTrailing, item);
          const timeText = formatConversationTime(item.lastMessageAt || item.lastMessage?.timestamp);

          return (
            <TouchableOpacity
              style={[styles.row, item.isPinned && styles.pinnedRow]}
              testID={`conv-item-${item.conversationId}`}
              onPress={() => handleTap(item)}
              onLongPress={() => handleLongPress(item)}
            >
              {/* 圆角彩色头像（有真实头像 URL 时优先展示图片） */}
              <EmAvatar
                seed={item.conversationId}
                name={title}
                avatarUrl={avatarUrl}
                isGroup={item.type === ConversationType.Group}
                size={46}
                borderRadius={11}
                style={styles.avatar}
                testID={`conv-avatar-${item.conversationId}`}
              />

              <View style={styles.content}>
                <View style={styles.topLine}>
                  <Text style={styles.name} numberOfLines={1}>
                    {title}
                  </Text>
                  <View style={styles.topRight}>
                    {item.isPinned && <Text style={styles.tag}>置顶</Text>}
                    {item.isMuted && <Text style={styles.mutedTag}>免打扰</Text>}
                    {timeText ? <Text style={styles.timeText}>{timeText}</Text> : null}
                  </View>
                </View>
                <View style={styles.bottomLine}>
                  <Text style={styles.preview} numberOfLines={1}>
                    {formatMessagePreview(item.lastMessage)}
                  </Text>
                  <View style={styles.trailing}>
                    {trailingSlot}
                    {item.unreadCount > 0 && (
                      <View style={styles.badge} testID={`conv-unread-${item.conversationId}`}>
                        <Text style={styles.badgeText}>{badgeText}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  title: { fontSize: 19, fontWeight: '700', color: EM_COLORS.ink },
  headerActions: { flexDirection: 'row', gap: 8 },
  headerBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brandSoft,
  },
  headerBtnText: { fontSize: 13, color: EM_COLORS.brand, fontWeight: '600' },
  headerBtnPrimary: {
    backgroundColor: EM_COLORS.brand,
  },
  headerBtnPrimaryText: { fontSize: 13, color: '#FFFFFF', fontWeight: '600' },
  emptyBox: { padding: 48, alignItems: 'center' },
  emptyText: { color: EM_COLORS.muted, fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  pinnedRow: { backgroundColor: EM_COLORS.brandSoft },
  avatar: { marginRight: 12 },
  content: { flex: 1 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  name: { fontSize: 15, fontWeight: '600', color: EM_COLORS.ink, flex: 1 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 5, marginLeft: 8 },
  tag: {
    fontSize: 10,
    color: EM_COLORS.brand,
    backgroundColor: EM_COLORS.brandTint,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  mutedTag: {
    fontSize: 10,
    color: EM_COLORS.muted,
    backgroundColor: EM_COLORS.bg,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  timeText: { fontSize: 11, color: EM_COLORS.muted },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  preview: { fontSize: 13, color: EM_COLORS.muted, flex: 1 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: EM_COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
});
