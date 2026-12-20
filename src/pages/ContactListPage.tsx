/**
 * src/pages/ContactListPage.tsx
 *
 * 通讯录页（v0.2.0 翡翠绿设计稿对齐版）：
 * - 顶部标题栏「通讯录」+「添加好友」翡翠绿按钮
 * - 顶部搜索框支持按昵称/ID 过滤好友
 * - 彩色图标固定入口：「新的朋友」（含待处理红点）与「我的群聊」
 * - 好友列表采用圆角彩色头像，点击发出 contact.tap 意图
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import EmAvatar from '../components/EmAvatar';
import EmSearchBar from '../components/EmSearchBar';
import { KitEngine } from '../core/engine';
import { ContactRequestStatus, User } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Intents } from '../generated/catalog';
import { EM_COLORS } from '../theme';

export interface ContactListPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer: DataLayer;
}

export default function ContactListPage({
  kit,
  dataLayer,
}: ContactListPageProps): React.ReactElement {
  const [contacts, setContacts] = useState<User[]>(() => dataLayer.getContacts());
  const [keyword, setKeyword] = useState('');
  const [pendingCount, setPendingCount] = useState<number>(
    () =>
      dataLayer
        .getContactRequests()
        .filter((r) => r.status === ContactRequestStatus.Pending).length,
  );

  useEffect(() => {
    const unsubContacts = dataLayer.subscribeContacts(setContacts);
    const unsubReqs = dataLayer.subscribeContactRequests((reqs) => {
      setPendingCount(reqs.filter((r) => r.status === ContactRequestStatus.Pending).length);
    });
    return () => {
      unsubContacts();
      unsubReqs();
    };
  }, [dataLayer]);

  /** 按搜索词过滤好友列表 */
  const filteredContacts = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.userId.toLowerCase().includes(q) ||
        (c.nickname ?? '').toLowerCase().includes(q),
    );
  }, [contacts, keyword]);

  return (
    <View style={styles.container} testID="contact-list-page">
      {/* 顶部标题栏 */}
      <View style={styles.header}>
        <Text style={styles.title}>通讯录</Text>
        <TouchableOpacity
          style={styles.addBtn}
          testID="contacts-add-btn"
          onPress={() => void kit.intents.emit(Intents.contactsAddTap, undefined)}
        >
          <Text style={styles.addBtnText}>+ 添加好友</Text>
        </TouchableOpacity>
      </View>

      {/* 顶部搜索框 */}
      <EmSearchBar
        value={keyword}
        onChangeText={setKeyword}
        placeholder="搜索联系人"
        testID="contact-search-input"
      />

      {/* 固定功能入口卡片：新的朋友 & 我的群聊 */}
      <View style={styles.entryCard}>
        <TouchableOpacity
          style={styles.entryRow}
          testID="contact-requests-entry"
          onPress={() => void kit.intents.emit(Intents.contactListRequestsTap, undefined)}
        >
          <View style={styles.entryLeft}>
            <View style={[styles.entryIcon, { backgroundColor: EM_COLORS.amber }]}>
              <Text style={styles.entryIconText}>友</Text>
            </View>
            <Text style={styles.entryText}>新的朋友</Text>
          </View>
          <View style={styles.entryRight}>
            {pendingCount > 0 && (
              <View style={styles.badge} testID="pending-requests-badge">
                <Text style={styles.badgeText}>{pendingCount > 99 ? '99+' : pendingCount}</Text>
              </View>
            )}
            <Text style={styles.chevron}>›</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.entryRow, styles.entryRowLast]}
          testID="contact-groups-entry"
          onPress={() => void kit.intents.emit(Intents.contactListGroupsTap, undefined)}
        >
          <View style={styles.entryLeft}>
            <View style={[styles.entryIcon, { backgroundColor: EM_COLORS.indigo }]}>
              <Text style={styles.entryIconText}>群</Text>
            </View>
            <Text style={styles.entryText}>我的群聊</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      </View>

      {/* 好友分组标题 */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>好友 ({filteredContacts.length})</Text>
      </View>

      {/* 好友列表 */}
      <FlatList
        data={filteredContacts}
        keyExtractor={(item) => item.userId}
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {keyword.trim() ? '未找到匹配的联系人' : '暂无联系人，点击右上角添加好友'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.contactRow}
            testID={`contact-item-${item.userId}`}
            onPress={() => void kit.intents.emit(Intents.contactTap, { userId: item.userId })}
          >
            <EmAvatar
              seed={item.userId}
              name={item.nickname || item.userId}
              size={40}
              borderRadius={10}
              style={styles.avatar}
            />
            <View style={styles.contactInfo}>
              <Text style={styles.name}>{item.nickname || item.userId}</Text>
              {item.nickname && item.nickname !== item.userId ? (
                <Text style={styles.subId}>ID: {item.userId}</Text>
              ) : null}
            </View>
          </TouchableOpacity>
        )}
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
  addBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  addBtnText: { fontSize: 13, color: '#FFFFFF', fontWeight: '600' },
  entryCard: {
    marginTop: 10,
    backgroundColor: EM_COLORS.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: EM_COLORS.line,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  entryRowLast: { borderBottomWidth: 0 },
  entryLeft: { flexDirection: 'row', alignItems: 'center' },
  entryIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  entryIconText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  entryText: { fontSize: 15, fontWeight: '600', color: EM_COLORS.ink },
  entryRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chevron: { fontSize: 18, color: EM_COLORS.muted },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: EM_COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  sectionTitle: { fontSize: 12, fontWeight: '600', color: EM_COLORS.muted },
  emptyBox: { padding: 40, alignItems: 'center' },
  emptyText: { color: EM_COLORS.muted, fontSize: 14 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  avatar: { marginRight: 12 },
  contactInfo: { flex: 1 },
  name: { fontSize: 15, fontWeight: '500', color: EM_COLORS.ink },
  subId: { fontSize: 12, color: EM_COLORS.muted, marginTop: 2 },
});
