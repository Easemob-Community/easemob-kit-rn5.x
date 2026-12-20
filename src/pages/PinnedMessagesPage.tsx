/**
 * src/pages/PinnedMessagesPage.tsx
 *
 * 会话置顶消息列表页：
 * - 统一使用零依赖 EmNavBar
 * - 订阅 DataLayer 的会话置顶列表，并自动拉取最新服务端置顶消息（Ops.messageLoadPinned）
 * - 支持点击条目定位原消息，或点击「取消置顶」执行 Ops.messageUnpin
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import EmNavBar from '../components/EmNavBar';
import { KitEngine } from '../core/engine';
import { ConversationType, PinnedMessageInfo } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Ops } from '../generated/catalog';
import { formatMessagePreview } from './ConversationListPage';
import { EM_COLORS } from '../theme';

export interface PinnedMessagesPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer: DataLayer;
  /** 会话 ID */
  conversationId: string;
  /** 会话类型 */
  conversationType: ConversationType;
  /** 点击某条置顶消息定位回调 */
  onSelectMessage?: (messageId: string) => void;
  /** 返回回调 */
  onBack?: () => void;
}

/** 格式化置顶时间 */
function formatPinTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${mi}`;
}

export default function PinnedMessagesPage({
  kit,
  dataLayer,
  conversationId,
  conversationType,
  onSelectMessage,
  onBack,
}: PinnedMessagesPageProps): React.ReactElement {
  const convKey = useMemo(
    () => dataLayer.convKey(conversationType, conversationId),
    [dataLayer, conversationType, conversationId],
  );
  const [pinnedList, setPinnedList] = useState<PinnedMessageInfo[]>(() =>
    dataLayer.getPinnedMessages(convKey),
  );
  const [loading, setLoading] = useState(false);

  // 订阅置顶消息列表并触发一次远端同步
  useEffect(() => {
    const unsub = dataLayer.subscribePinnedMessages(convKey, setPinnedList);
    if (kit.hasOp(Ops.messageLoadPinned.name)) {
      setLoading(true);
      void kit
        .run(Ops.messageLoadPinned, { conversationId, type: conversationType })
        .catch(() => {})
        .finally(() => setLoading(false));
    }
    return unsub;
  }, [kit, dataLayer, convKey, conversationId, conversationType]);

  /** 取消置顶单条消息 */
  const handleUnpin = async (messageId: string) => {
    try {
      if (kit.hasOp(Ops.messageUnpin.name)) {
        await kit.run(Ops.messageUnpin, { messageId });
      } else {
        dataLayer.unpinMessage(convKey, messageId);
      }
    } catch (err) {
      Alert.alert('操作失败', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <View style={styles.container} testID="pinned-messages-page">
      {/* 统一零依赖顶部导航栏 */}
      <EmNavBar title={`置顶消息 (${pinnedList.length})`} onBack={onBack} backTestID="pinned-back-btn" />

      <FlatList
        data={pinnedList}
        keyExtractor={(item) => item.messageId}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyWrap} testID="pinned-empty">
            <Text style={styles.emptyText}>{loading ? '正在加载置顶消息…' : '暂无置顶消息'}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const msg = dataLayer.findMessageById(item.messageId);
          const preview = msg ? formatMessagePreview(msg) : `消息 ${item.messageId}`;
          return (
            <TouchableOpacity
              style={styles.card}
              testID={`pinned-item-${item.messageId}`}
              onPress={() => onSelectMessage?.(item.messageId)}
            >
              <View style={styles.cardMain}>
                <Text style={styles.previewText} numberOfLines={2}>
                  {preview}
                </Text>
                <Text style={styles.metaText}>
                  {item.operatorId ? `由 ${item.operatorId} 置顶` : '已置顶'}
                  {item.pinnedAt ? ` · ${formatPinTime(item.pinnedAt)}` : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.unpinBtn}
                testID={`unpin-btn-${item.messageId}`}
                onPress={() => void handleUnpin(item.messageId)}
              >
                <Text style={styles.unpinText}>移除</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  listContent: { padding: 12, gap: 10 },
  emptyWrap: { alignItems: 'center', paddingVertical: 48 },
  emptyText: { fontSize: 14, color: EM_COLORS.muted },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EM_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  cardMain: { flex: 1, marginRight: 10 },
  previewText: { fontSize: 15, color: EM_COLORS.ink, fontWeight: '500', lineHeight: 20 },
  metaText: { fontSize: 12, color: EM_COLORS.muted, marginTop: 4 },
  unpinBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: EM_COLORS.bg,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
  },
  unpinText: { fontSize: 12, color: EM_COLORS.danger, fontWeight: '600' },
});
