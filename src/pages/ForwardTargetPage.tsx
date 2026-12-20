/**
 * src/pages/ForwardTargetPage.tsx
 *
 * 选择转发目标会话页（支持联系人、最近会话与群组多选）：
 * - 统一使用零依赖 EmNavBar
 * - 内置实时搜索过滤，支持多选目标并返回 ForwardTarget[]
 */

import React, { useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import EmAvatar from '../components/EmAvatar';
import EmNavBar from '../components/EmNavBar';
import EmSearchBar from '../components/EmSearchBar';
import { ConversationType, ForwardTarget } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { EM_COLORS } from '../theme';

export interface ForwardTargetCandidate {
  /** 目标会话 ID */
  conversationId: string;
  /** 目标会话类型（单聊或群聊） */
  type: ConversationType;
  /** 展示名称 */
  title: string;
  /** 可选头像 URL */
  avatarUrl?: string;
}

export interface ForwardTargetPageProps {
  /** 内存数据层（用于默认读取最近会话、联系人与群组） */
  dataLayer?: DataLayer;
  /** 外部显式传入的候选目标列表（优先于 dataLayer 自动聚合） */
  candidates?: ForwardTargetCandidate[];
  /** 确认选择回调 */
  onComplete: (targets: ForwardTarget[]) => void;
  /** 返回取消回调 */
  onBack: () => void;
}

export default function ForwardTargetPage({
  dataLayer,
  candidates,
  onComplete,
  onBack,
}: ForwardTargetPageProps): React.ReactElement {
  const [keyword, setKeyword] = useState('');
  const [selectedMap, setSelectedMap] = useState<Record<string, ForwardTarget>>({});

  // 聚合候选转发目标（最近会话 + 联系人 + 群组，按 type:id 去重）
  const allCandidates = useMemo<ForwardTargetCandidate[]>(() => {
    if (candidates) return candidates;
    if (!dataLayer) return [];
    const seen = new Map<string, ForwardTargetCandidate>();
    for (const c of dataLayer.getConversationList()) {
      const k = `${c.type}:${c.conversationId}`;
      seen.set(k, {
        conversationId: c.conversationId,
        type: c.type,
        title: c.name || c.conversationId,
        avatarUrl: c.avatarUrl,
      });
    }
    for (const u of dataLayer.getContacts()) {
      const k = `${ConversationType.Single}:${u.userId}`;
      if (!seen.has(k)) {
        seen.set(k, {
          conversationId: u.userId,
          type: ConversationType.Single,
          title: u.nickname || u.userId,
          avatarUrl: u.avatarUrl,
        });
      }
    }
    for (const g of dataLayer.getGroups()) {
      const k = `${ConversationType.Group}:${g.groupId}`;
      if (!seen.has(k)) {
        seen.set(k, {
          conversationId: g.groupId,
          type: ConversationType.Group,
          title: g.name || g.groupId,
        });
      }
    }
    return [...seen.values()];
  }, [candidates, dataLayer]);

  // 按关键词过滤候选列表
  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return allCandidates;
    return allCandidates.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.conversationId.toLowerCase().includes(q),
    );
  }, [allCandidates, keyword]);

  const selectedTargets = Object.values(selectedMap);

  /** 切换单个目标的选中状态 */
  const toggleTarget = (item: ForwardTargetCandidate) => {
    const key = `${item.type}:${item.conversationId}`;
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = { conversationId: item.conversationId, type: item.type };
      }
      return next;
    });
  };

  return (
    <View style={styles.container} testID="forward-target-page">
      {/* 统一零依赖顶部导航栏 */}
      <EmNavBar
        title="选择转发目标"
        onBack={onBack}
        backTestID="forward-target-back-btn"
        right={
          <TouchableOpacity
            style={[
              styles.confirmBtn,
              selectedTargets.length === 0 && styles.confirmBtnDisabled,
            ]}
            disabled={selectedTargets.length === 0}
            testID="forward-target-confirm-btn"
            onPress={() => onComplete(selectedTargets)}
          >
            <Text style={styles.confirmBtnText}>
              发送{selectedTargets.length > 0 ? `(${selectedTargets.length})` : ''}
            </Text>
          </TouchableOpacity>
        }
      />

      <View style={styles.searchWrap}>
        <EmSearchBar
          value={keyword}
          onChangeText={setKeyword}
          placeholder="搜索联系人或群聊"
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => `${item.type}:${item.conversationId}`}
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>暂无可选转发目标</Text>
          </View>
        }
        renderItem={({ item }) => {
          const key = `${item.type}:${item.conversationId}`;
          const checked = Boolean(selectedMap[key]);
          return (
            <TouchableOpacity
              style={styles.row}
              testID={`forward-target-${item.conversationId}`}
              onPress={() => toggleTarget(item)}
            >
              <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                {checked && <Text style={styles.checkMark}>✓</Text>}
              </View>
              <EmAvatar
                seed={item.conversationId}
                name={item.title}
                isGroup={item.type === ConversationType.Group}
                size={40}
                borderRadius={10}
                style={styles.avatar}
              />
              <View style={styles.rowBody}>
                <Text style={styles.rowTitle}>{item.title}</Text>
                <Text style={styles.rowSub}>
                  {item.type === ConversationType.Group ? '群聊' : '单聊'} · {item.conversationId}
                </Text>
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
  searchWrap: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  confirmBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  confirmBtnDisabled: {
    opacity: 0.45,
  },
  confirmBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  emptyWrap: { alignItems: 'center', paddingVertical: 48 },
  emptyText: { fontSize: 14, color: EM_COLORS.muted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: EM_COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkboxChecked: {
    backgroundColor: EM_COLORS.brand,
    borderColor: EM_COLORS.brand,
  },
  checkMark: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  avatar: { marginRight: 12 },
  rowBody: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: EM_COLORS.ink },
  rowSub: { fontSize: 12, color: EM_COLORS.muted, marginTop: 2 },
});
