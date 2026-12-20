/**
 * src/pages/GroupDetailPage.tsx
 *
 * 群详情页（v0.2.0 翡翠绿设计稿对齐版）：
 * - 展示群头像、群名称/ID 与群成员入口（点击发出 groupMember.tap 意图）
 * - 危险操作（退出群聊 / 解散群聊）均配备 Alert 二次确认弹窗
 */

import React, { useMemo } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import EmAvatar from '../components/EmAvatar';
import EmNavBar from '../components/EmNavBar';
import { KitEngine } from '../core/engine';
import { groupMemberTap } from '../core/ops';
import type { EmActionItem } from '../core/plugin';
import {
  ActionListIds,
  GroupDetailActionsActions,
  Intents,
  Ops,
  PageIds,
} from '../generated/catalog';
import { EM_COLORS } from '../theme';

export interface GroupDetailPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 群组 ID */
  groupId: string;
  /** 示例/快捷成员 ID（用于触发 groupMember.tap 意图） */
  memberUserId: string;
  /** 可选群名称 */
  groupName?: string;
  /** 当前用户是否为群主（决定展示解散群聊还是退出群聊） */
  isOwner?: boolean;
  /** 返回回调 */
  onBack?: () => void;
  /** 退群或解散完成回调 */
  onExited?: () => void;
}

export default function GroupDetailPage({
  kit,
  groupId,
  memberUserId,
  groupName,
  isOwner = false,
  onBack,
  onExited,
}: GroupDetailPageProps): React.ReactElement {
  const title = groupName || groupId;

  // 通过 groupDetail.actions 扩展点解析群详情扩展条目（如 plugin.thread 提供的「群话题」入口）
  const extraActions = useMemo<EmActionItem[]>(() => {
    const defaults: EmActionItem[] = [
      {
        id: GroupDetailActionsActions.thread,
        label: '群话题',
        visible: false,
        perform: () => void kit.intents.emit(Intents.groupDetailThreadsTap, { groupId }),
      },
    ];
    return kit.resolveActions(
      ActionListIds.groupDetailActions,
      { groupId },
      defaults,
      PageIds.groupDetail,
    );
  }, [kit, groupId]);

  /** 危险操作二次确认：退出群聊 */
  const handleLeaveGroup = () => {
    Alert.alert('退出群聊', `确定退出群聊「${title}」吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '退出',
        style: 'destructive',
        onPress: () => {
          if (kit.hasOp(Ops.groupLeave.name)) {
            void kit
              .run(Ops.groupLeave, { groupId })
              .then(() => onExited?.())
              .catch((e) => Alert.alert('退出失败', e instanceof Error ? e.message : String(e)));
          } else {
            onExited?.();
          }
        },
      },
    ]);
  };

  /** 危险操作二次确认：解散群聊 */
  const handleDestroyGroup = () => {
    Alert.alert('解散群聊', `确定解散群聊「${title}」吗？此操作不可恢复。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '解散',
        style: 'destructive',
        onPress: () => {
          if (kit.hasOp(Ops.groupDestroy.name)) {
            void kit
              .run(Ops.groupDestroy, { groupId })
              .then(() => onExited?.())
              .catch((e) => Alert.alert('解散失败', e instanceof Error ? e.message : String(e)));
          } else {
            onExited?.();
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container} testID="group-detail-page">
      {/* 统一零依赖顶部导航栏 */}
      <EmNavBar title="群聊详情" onBack={onBack} />

      <View style={styles.card}>
        <EmAvatar seed={groupId} name={title} isGroup size={56} borderRadius={14} style={styles.avatar} />
        <View style={styles.info}>
          <Text style={styles.name}>{title}</Text>
          <Text style={styles.subId} testID="group-id">
            {groupId}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <TouchableOpacity
          style={styles.row}
          testID="member-btn"
          onPress={() => kit.intents.emit(groupMemberTap, { groupId, userId: memberUserId })}
        >
          <Text style={styles.rowLabel}>成员 {memberUserId}</Text>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.row, extraActions.length === 0 && styles.rowLast]}
          testID="group-members-entry"
          onPress={() => void kit.intents.emit(Intents.groupDetailMembersTap, { groupId })}
        >
          <Text style={styles.rowLabel}>查看全部群成员</Text>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
        {extraActions.map((act, idx) => (
          <TouchableOpacity
            key={act.id}
            style={[styles.row, idx === extraActions.length - 1 && styles.rowLast]}
            testID={`group-detail-action-${act.id}`}
            onPress={() => void act.perform()}
          >
            <Text style={styles.rowLabel}>{act.label}</Text>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.actions}>
        {isOwner ? (
          <TouchableOpacity
            style={styles.dangerBtn}
            testID="group-destroy-btn"
            onPress={handleDestroyGroup}
          >
            <Text style={styles.dangerBtnText}>解散群聊</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.dangerBtn}
            testID="group-leave-btn"
            onPress={handleLeaveGroup}
          >
            <Text style={styles.dangerBtnText}>退出群聊</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  backBtn: { marginRight: 12 },
  backText: { fontSize: 15, color: EM_COLORS.brand, fontWeight: '600' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: EM_COLORS.ink },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EM_COLORS.surface,
    padding: 16,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: EM_COLORS.line,
  },
  avatar: { marginRight: 14 },
  info: { flex: 1 },
  name: { fontSize: 17, fontWeight: '700', color: EM_COLORS.ink },
  subId: { fontSize: 13, color: EM_COLORS.muted, marginTop: 4 },
  section: {
    marginTop: 12,
    backgroundColor: EM_COLORS.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: EM_COLORS.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  rowLast: { borderBottomWidth: 0 },
  rowLabel: { fontSize: 15, color: EM_COLORS.ink },
  chevron: { fontSize: 18, color: EM_COLORS.muted },
  actions: { padding: 16 },
  dangerBtn: {
    backgroundColor: EM_COLORS.surface,
    borderWidth: 1,
    borderColor: EM_COLORS.danger,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  dangerBtnText: { color: EM_COLORS.danger, fontSize: 15, fontWeight: '600' },
});
