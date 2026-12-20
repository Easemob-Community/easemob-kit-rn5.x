/**
 * src/pages/CreateGroupPage.tsx
 *
 * 发起群聊页（v0.2.0 新增）：
 * - 顶部填写群名称（必填/可自动默认）与选填群简介
 * - 内置搜索框过滤好友，展示圆角彩色头像 + 翡翠绿多选勾选框
 * - 点击「创建」调用标准 Op（Ops.groupCreate）创建群聊并回调返回
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import EmAvatar from '../components/EmAvatar';
import EmSearchBar from '../components/EmSearchBar';
import { KitEngine } from '../core/engine';
import { Group, User } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Ops } from '../generated/catalog';
import { EM_COLORS } from '../theme';

export interface CreateGroupPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer: DataLayer;
  /** 返回回调 */
  onBack?: () => void;
  /** 群聊创建成功回调 */
  onCreated?: (group: Group) => void;
}

export default function CreateGroupPage({
  kit,
  dataLayer,
  onBack,
  onCreated,
}: CreateGroupPageProps): React.ReactElement {
  const [contacts, setContacts] = useState<User[]>(() => dataLayer.getContacts());
  const [groupName, setGroupName] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return dataLayer.subscribeContacts(setContacts);
  }, [dataLayer]);

  /** 按搜索词过滤可选好友 */
  const filteredContacts = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.userId.toLowerCase().includes(q) ||
        (c.nickname ?? '').toLowerCase().includes(q),
    );
  }, [contacts, keyword]);

  /** 切换勾选好友 */
  const toggleSelect = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  /** 提交建群请求 */
  const handleCreate = async () => {
    const finalName =
      groupName.trim() ||
      (selectedIds.length > 0 ? `群聊 (${selectedIds.length + 1}人)` : '新建群聊');
    setSubmitting(true);
    try {
      const res = await kit.run(Ops.groupCreate, {
        name: finalName,
        memberIds: selectedIds,
        allowMemberInvite: true,
      });
      onCreated?.({
        groupId: res.groupId,
        name: finalName,
        memberCount: selectedIds.length + 1,
      });
    } catch (e) {
      Alert.alert('创建群聊失败', e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container} testID="create-group-page">
      {/* 顶部导航栏 */}
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity onPress={onBack} style={styles.backBtn} testID="create-group-back">
            <Text style={styles.backText}>取消</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.title}>发起群聊</Text>
        <TouchableOpacity
          style={[styles.createBtn, submitting && styles.createBtnDisabled]}
          testID="create-group-submit"
          disabled={submitting}
          onPress={() => void handleCreate()}
        >
          <Text style={styles.createBtnText}>
            {submitting ? '创建中' : `创建(${selectedIds.length})`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 群名称输入卡片 */}
      <View style={styles.formCard}>
        <Text style={styles.formLabel}>群名称</Text>
        <TextInput
          style={styles.formInput}
          testID="create-group-name-input"
          value={groupName}
          onChangeText={setGroupName}
          placeholder="请输入群名称（选填，留空将自动命名）"
          placeholderTextColor={EM_COLORS.muted}
        />
      </View>

      {/* 搜索可选好友 */}
      <EmSearchBar
        value={keyword}
        onChangeText={setKeyword}
        placeholder="搜索好友"
        testID="create-group-search-input"
      />

      {/* 多选好友列表 */}
      <FlatList
        data={filteredContacts}
        keyExtractor={(item) => item.userId}
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {keyword.trim() ? '未找到匹配的好友' : '暂无可选好友，可直接创建空群或先添加好友'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const checked = selectedIds.includes(item.userId);
          return (
            <TouchableOpacity
              style={styles.row}
              testID={`create-group-member-${item.userId}`}
              onPress={() => toggleSelect(item.userId)}
            >
              <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                {checked && <Text style={styles.checkMark}>✓</Text>}
              </View>
              <EmAvatar
                seed={item.userId}
                name={item.nickname || item.userId}
                size={40}
                borderRadius={10}
                style={styles.avatar}
              />
              <View style={styles.info}>
                <Text style={styles.name}>{item.nickname || item.userId}</Text>
                <Text style={styles.subId}>ID: {item.userId}</Text>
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
  backBtn: { paddingRight: 8 },
  backText: { color: EM_COLORS.muted, fontSize: 15, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '700', color: EM_COLORS.ink },
  createBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  createBtnDisabled: { opacity: 0.6 },
  createBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  formCard: {
    backgroundColor: EM_COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  formLabel: { fontSize: 12, fontWeight: '600', color: EM_COLORS.muted, marginBottom: 6 },
  formInput: {
    height: 40,
    backgroundColor: EM_COLORS.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: EM_COLORS.ink,
  },
  emptyBox: { padding: 44, alignItems: 'center' },
  emptyText: { color: EM_COLORS.muted, fontSize: 14, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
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
    backgroundColor: EM_COLORS.surface,
  },
  checkboxChecked: {
    backgroundColor: EM_COLORS.brand,
    borderColor: EM_COLORS.brand,
  },
  checkMark: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  avatar: { marginRight: 12 },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '500', color: EM_COLORS.ink },
  subId: { fontSize: 12, color: EM_COLORS.muted, marginTop: 2 },
});
