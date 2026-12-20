/**
 * src/pages/ContactListPage.tsx
 *
 * 通讯录页：
 * - 顶部固定入口：新的好友（好友申请列表）、我的群聊（群列表）
 * - 下方展示联系人列表，点击发出 contact.tap 意图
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
import { ContactRequestStatus, User } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Intents } from '../generated/catalog';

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

  return (
    <View style={styles.container} testID="contact-list-page">
      <View style={styles.header}>
        <Text style={styles.title}>通讯录</Text>
        <TouchableOpacity
          style={styles.addBtn}
          testID="contacts-add-btn"
          onPress={() => void kit.intents.emit(Intents.contactsAddTap, undefined)}
        >
          <Text style={styles.addBtnText}>添加好友</Text>
        </TouchableOpacity>
      </View>

      {/* 固定入口：好友申请与群聊 */}
      <TouchableOpacity
        style={styles.entryRow}
        testID="contact-requests-entry"
        onPress={() => void kit.intents.emit(Intents.contactListRequestsTap, undefined)}
      >
        <Text style={styles.entryText}>新的好友</Text>
        {pendingCount > 0 && (
          <View style={styles.badge} testID="pending-requests-badge">
            <Text style={styles.badgeText}>{pendingCount}</Text>
          </View>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.entryRow}
        testID="contact-groups-entry"
        onPress={() => void kit.intents.emit(Intents.contactListGroupsTap, undefined)}
      >
        <Text style={styles.entryText}>我的群聊</Text>
      </TouchableOpacity>

      <FlatList
        data={contacts}
        keyExtractor={(item) => item.userId}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>暂无联系人</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.contactRow}
            testID={`contact-item-${item.userId}`}
            onPress={() => void kit.intents.emit(Intents.contactTap, { userId: item.userId })}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(item.nickname || item.userId).slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <Text style={styles.name}>{item.nickname || item.userId}</Text>
          </TouchableOpacity>
        )}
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
  addBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#F0F4FF',
  },
  addBtnText: { fontSize: 13, color: '#1677FF', fontWeight: '600' },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  entryText: { fontSize: 15, fontWeight: '600', color: '#1A1A1A' },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FF4D4F',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  emptyBox: { padding: 36, alignItems: 'center' },
  emptyText: { color: '#8C929B', fontSize: 14 },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#1677FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { color: '#FFFFFF', fontWeight: '700' },
  name: { fontSize: 15, color: '#1A1A1A' },
});
