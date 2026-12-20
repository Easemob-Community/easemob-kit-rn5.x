/**
 * packages/plugin-reaction/src/ReactionBar.tsx
 *
 * 气泡下方表情回应组件：
 * - 快捷表情选择器栏（收到 reaction.openPicker 事件后展开，点击添加/切换回应）
 * - 表情回应胶囊条（显示表情、计数、己方高亮，点击一键切换 add/remove）
 * - 长按任意胶囊弹出回应成员详情弹窗（调用 Ops.messageReactionDetail）
 */

import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  EM_COLORS,
  EventNames,
  KitEngine,
  Message,
  Ops,
  ReactionItem,
} from '@emkit/react-native';

export interface ReactionBarProps {
  /** Kit 引擎实例 */
  engine: KitEngine;
  /** 所属消息对象 */
  message: Message;
  /** 快捷表情列表 */
  quickEmojis: readonly string[];
}

export default function ReactionBar({
  engine,
  message,
  quickEmojis,
}: ReactionBarProps): React.ReactElement | null {
  const [pickerVisible, setPickerVisible] = useState(false);
  const [detailReaction, setDetailReaction] = useState<string | null>(null);
  const [detailUsers, setDetailUsers] = useState<string[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // 监听长按菜单派发的「展开表情回应选择器」事件
  useEffect(() => {
    return engine.onKitEvent(EventNames.featureCustom, (payload) => {
      const p = payload as { actionId?: string; messageId?: string };
      if (p.actionId === 'reaction.openPicker') {
        setPickerVisible(p.messageId === message.messageId);
      }
    });
  }, [engine, message.messageId]);

  const reactions: ReactionItem[] = message.reactions ?? [];

  /** 点击快捷表情或已有胶囊：切换添加/移除回应 */
  const handleToggleReaction = async (emoji: string) => {
    setPickerVisible(false);
    const existing = reactions.find((r) => r.reaction === emoji);
    const isAdded = Boolean(existing?.isAddedBySelf);
    try {
      if (isAdded) {
        if (engine.hasOp(Ops.messageReactionRemove.name)) {
          await engine.run(Ops.messageReactionRemove, {
            messageId: message.messageId,
            reaction: emoji,
          });
        }
      } else if (engine.hasOp(Ops.messageReactionAdd.name)) {
        await engine.run(Ops.messageReactionAdd, {
          messageId: message.messageId,
          reaction: emoji,
        });
      }
    } catch (err) {
      engine.emitKitEvent(EventNames.feedback, {
        kind: 'error',
        messageKey: 'reaction.failed',
        message: err instanceof Error ? err.message : '表情回应操作失败',
      });
    }
  };

  /** 长按回应胶囊查看回应成员详情 */
  const handleOpenDetail = async (item: ReactionItem) => {
    setDetailReaction(item.reaction);
    setDetailUsers(item.userList ?? []);
    if (!engine.hasOp(Ops.messageReactionDetail.name)) return;
    setLoadingDetail(true);
    try {
      const res = await engine.run(Ops.messageReactionDetail, {
        messageId: message.messageId,
        reaction: item.reaction,
        limit: 50,
      });
      if (res.userIds && res.userIds.length > 0) {
        setDetailUsers(res.userIds);
      }
    } catch {
      // 拉取失败时保留已有 userList 展示
    } finally {
      setLoadingDetail(false);
    }
  };

  if (!pickerVisible && reactions.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrap} testID={`reaction-bar-${message.messageId}`}>
      {/* 快捷表情选择栏 */}
      {pickerVisible && (
        <View style={styles.pickerRow} testID={`reaction-picker-${message.messageId}`}>
          {quickEmojis.map((emoji) => (
            <TouchableOpacity
              key={emoji}
              style={styles.pickerBtn}
              testID={`reaction-pick-${message.messageId}-${emoji}`}
              onPress={() => void handleToggleReaction(emoji)}
            >
              <Text style={styles.pickerEmoji}>{emoji}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            style={styles.pickerClose}
            onPress={() => setPickerVisible(false)}
          >
            <Text style={styles.pickerCloseText}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 已有回应胶囊列表 */}
      {reactions.length > 0 && (
        <View style={styles.chipRow}>
          {reactions.map((item) => (
            <TouchableOpacity
              key={item.reaction}
              style={[styles.chip, item.isAddedBySelf && styles.chipSelf]}
              testID={`reaction-chip-${message.messageId}-${item.reaction}`}
              onPress={() => void handleToggleReaction(item.reaction)}
              onLongPress={() => void handleOpenDetail(item)}
            >
              <Text style={styles.chipEmoji}>{item.reaction}</Text>
              <Text style={[styles.chipCount, item.isAddedBySelf && styles.chipCountSelf]}>
                {item.count}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* 回应成员详情弹窗 */}
      <Modal
        visible={Boolean(detailReaction)}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailReaction(null)}
      >
        <View style={styles.modalBackdrop} testID="reaction-detail-modal">
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>回应成员 {detailReaction ?? ''}</Text>
              <TouchableOpacity
                testID="reaction-detail-close"
                onPress={() => setDetailReaction(null)}
              >
                <Text style={styles.modalClose}>关闭</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalList}>
              {loadingDetail && detailUsers.length === 0 ? (
                <Text style={styles.emptyText}>正在加载成员列表…</Text>
              ) : detailUsers.length === 0 ? (
                <Text style={styles.emptyText}>暂无成员详情</Text>
              ) : (
                detailUsers.map((uid) => (
                  <View key={uid} style={styles.userRow}>
                    <Text style={styles.userText}>{uid}</Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 4 },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EM_COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 4,
    gap: 4,
  },
  pickerBtn: { paddingHorizontal: 5, paddingVertical: 2 },
  pickerEmoji: { fontSize: 18 },
  pickerClose: { paddingHorizontal: 5, paddingVertical: 2 },
  pickerCloseText: { fontSize: 12, color: EM_COLORS.muted },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: EM_COLORS.surface,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    gap: 4,
  },
  chipSelf: {
    backgroundColor: EM_COLORS.brandTint,
    borderColor: EM_COLORS.brand,
  },
  chipEmoji: { fontSize: 13 },
  chipCount: { fontSize: 11.5, color: EM_COLORS.muted, fontWeight: '600' },
  chipCountSelf: { color: EM_COLORS.brand },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 14,
    padding: 16,
    maxHeight: 320,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 15, fontWeight: '700', color: EM_COLORS.ink },
  modalClose: { fontSize: 14, color: EM_COLORS.brand, fontWeight: '600' },
  modalList: { maxHeight: 220 },
  emptyText: { fontSize: 13, color: EM_COLORS.muted, textAlign: 'center', paddingVertical: 16 },
  userRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  userText: { fontSize: 14, color: EM_COLORS.ink },
});
