/**
 * src/pages/CombineDetailPage.tsx
 *
 * 合并转发聊天记录详情页：
 * - 统一使用零依赖 EmNavBar
 * - 调用 Ops.messageDownloadCombine 拉取合并消息内的原始消息列表并展示
 */

import React, { useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import EmAvatar from '../components/EmAvatar';
import EmNavBar from '../components/EmNavBar';
import { KitEngine } from '../core/engine';
import { Message } from '../core/models';
import { Ops } from '../generated/catalog';
import { formatMessagePreview } from './ConversationListPage';
import { EM_COLORS } from '../theme';

export interface CombineDetailPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 合并转发消息 ID */
  messageId: string;
  /** 可选标题（如「聊天记录」） */
  title?: string;
  /** 返回回调 */
  onBack?: () => void;
}

/** 格式化消息时间 */
function formatMsgTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mi}`;
}

export default function CombineDetailPage({
  kit,
  messageId,
  title = '聊天记录',
  onBack,
}: CombineDetailPageProps): React.ReactElement {
  const [items, setItems] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorText, setErrorText] = useState<string | null>(null);

  // 加载合并转发消息详情
  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorText(null);
    if (!kit.hasOp(Ops.messageDownloadCombine.name)) {
      setLoading(false);
      setErrorText('未注册 message.downloadCombine 操作');
      return () => {
        active = false;
      };
    }
    void kit
      .run(Ops.messageDownloadCombine, { messageId })
      .then((res) => {
        if (!active) return;
        setItems(res.messages ?? []);
      })
      .catch((err) => {
        if (!active) return;
        setErrorText(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kit, messageId]);

  return (
    <View style={styles.container} testID="combine-detail-page">
      {/* 统一零依赖顶部导航栏 */}
      <EmNavBar title={title} onBack={onBack} backTestID="combine-detail-back-btn" />

      {errorText ? (
        <View style={styles.centerWrap} testID="combine-detail-error">
          <Text style={styles.errorText}>{errorText}</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, idx) => item.messageId || item.localId || String(idx)}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.centerWrap}>
              <Text style={styles.mutedText}>
                {loading ? '正在解析聊天记录…' : '暂无聊天记录'}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.row} testID={`combine-msg-${item.messageId}`}>
              <EmAvatar
                seed={item.from}
                name={item.from}
                size={34}
                borderRadius={8}
                style={styles.avatar}
              />
              <View style={styles.body}>
                <View style={styles.metaRow}>
                  <Text style={styles.sender}>{item.from}</Text>
                  <Text style={styles.time}>{formatMsgTime(item.timestamp)}</Text>
                </View>
                <Text style={styles.content}>{formatMessagePreview(item)}</Text>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  listContent: { padding: 12, gap: 10 },
  centerWrap: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20 },
  mutedText: { fontSize: 14, color: EM_COLORS.muted },
  errorText: { fontSize: 14, color: EM_COLORS.danger, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    backgroundColor: EM_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    padding: 12,
  },
  avatar: { marginRight: 10 },
  body: { flex: 1 },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sender: { fontSize: 13, fontWeight: '600', color: EM_COLORS.ink },
  time: { fontSize: 11, color: EM_COLORS.muted },
  content: { fontSize: 14, color: EM_COLORS.ink, lineHeight: 20 },
});
