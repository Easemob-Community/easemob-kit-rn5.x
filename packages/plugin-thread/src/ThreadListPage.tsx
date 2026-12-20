/**
 * packages/plugin-thread/src/ThreadListPage.tsx
 *
 * 群话题列表页：
 * - 统一使用零依赖 EmNavBar
 * - 订阅 DataLayer.subscribeGroupThreads 并调用 Ops.threadLoadList 拉取远端群话题
 * - 点击话题项发出 Intents.messageThreadTap 进入话题聊天页
 */

import React, { useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ChatThreadInfo,
  DataLayer,
  EM_COLORS,
  EmNavBar,
  Intents,
  KitEngine,
  Ops,
} from '@emkit/react-native';

export interface ThreadListPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer?: DataLayer;
  /** 所属群组 ID */
  groupId: string;
  /** 点击某条话题回调（可选） */
  onSelectThread?: (thread: ChatThreadInfo) => void;
  /** 返回回调 */
  onBack?: () => void;
}

export default function ThreadListPage({
  kit,
  dataLayer,
  groupId,
  onSelectThread,
  onBack,
}: ThreadListPageProps): React.ReactElement {
  const [threads, setThreads] = useState<ChatThreadInfo[]>(() =>
    dataLayer ? dataLayer.getGroupThreads(groupId) : [],
  );
  const [loading, setLoading] = useState(false);

  // 订阅数据层群话题列表，并主动向服务端拉取最新列表
  useEffect(() => {
    const unsub = dataLayer ? dataLayer.subscribeGroupThreads(groupId, setThreads) : undefined;
    if (kit.hasOp(Ops.threadLoadList.name)) {
      setLoading(true);
      void kit
        .run(Ops.threadLoadList, { groupId, limit: 20 })
        .then((res) => {
          if (!dataLayer) {
            setThreads(res.items ?? []);
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }
    return () => {
      unsub?.();
    };
  }, [kit, dataLayer, groupId]);

  /** 点击话题项 */
  const handlePressThread = (item: ChatThreadInfo) => {
    onSelectThread?.(item);
    void kit.intents.emit(Intents.messageThreadTap, {
      groupId,
      threadId: item.threadId,
      messageId: item.messageId,
    });
  };

  return (
    <View style={styles.container} testID="thread-list-page">
      {/* 统一零依赖顶部导航栏 */}
      <EmNavBar title="群话题" onBack={onBack} backTestID="thread-list-back-btn" />

      <FlatList
        data={threads}
        keyExtractor={(item) => item.threadId}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyWrap} testID="thread-list-empty">
            <Text style={styles.emptyText}>
              {loading ? '正在加载群话题…' : '暂无群话题，可在群消息长按菜单中发起话题'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            testID={`thread-item-${item.threadId}`}
            onPress={() => handlePressThread(item)}
          >
            <View style={styles.cardTop}>
              <Text style={styles.name} numberOfLines={1}>
                # {item.threadName}
              </Text>
              <Text style={styles.badge}>{item.messageCount} 条回复</Text>
            </View>
            {item.lastMessagePreview ? (
              <Text style={styles.preview} numberOfLines={1}>
                {item.lastMessageFrom ? `${item.lastMessageFrom}: ` : ''}
                {item.lastMessagePreview}
              </Text>
            ) : (
              <Text style={styles.preview}>暂无最新回复</Text>
            )}
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  listContent: { padding: 12, gap: 10 },
  emptyWrap: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyText: { fontSize: 14, color: EM_COLORS.muted, textAlign: 'center' },
  card: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  name: { flex: 1, fontSize: 15, fontWeight: '700', color: EM_COLORS.ink, marginRight: 8 },
  badge: { fontSize: 12, color: EM_COLORS.brand, fontWeight: '600' },
  preview: { fontSize: 13, color: EM_COLORS.muted },
});
