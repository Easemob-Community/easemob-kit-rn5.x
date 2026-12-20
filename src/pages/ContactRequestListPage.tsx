/**
 * src/pages/ContactRequestListPage.tsx
 *
 * 好友申请列表页：
 * - 展示所有收到的好友申请及状态（待处理 / 已同意 / 已拒绝）
 * - 点击同意/拒绝调用对应标准 Op（contact.acceptRequest / contact.declineRequest）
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
import { ContactRequest, ContactRequestStatus } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Ops } from '../generated/catalog';

export interface ContactRequestListPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer: DataLayer;
  /** 返回回调 */
  onBack?: () => void;
}

export default function ContactRequestListPage({
  kit,
  dataLayer,
  onBack,
}: ContactRequestListPageProps): React.ReactElement {
  const [requests, setRequests] = useState<ContactRequest[]>(() =>
    dataLayer.getContactRequests(),
  );

  useEffect(() => {
    return dataLayer.subscribeContactRequests(setRequests);
  }, [dataLayer]);

  return (
    <View style={styles.container} testID="contact-request-list-page">
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <Text style={styles.backText}>返回</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.title}>好友申请</Text>
      </View>

      <FlatList
        data={requests}
        keyExtractor={(item) => item.userId}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>暂无好友申请</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.row} testID={`request-item-${item.userId}`}>
            <View style={styles.info}>
              <Text style={styles.name}>{item.nickname || item.userId}</Text>
              <Text style={styles.reason}>{item.reason || '请求添加你为好友'}</Text>
            </View>
            {item.status === ContactRequestStatus.Pending ? (
              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.acceptBtn}
                  testID={`accept-req-${item.userId}`}
                  onPress={() =>
                    void kit.run(Ops.contactAcceptRequest, { userId: item.userId }).catch(() => {})
                  }
                >
                  <Text style={styles.acceptText}>同意</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.declineBtn}
                  testID={`decline-req-${item.userId}`}
                  onPress={() =>
                    void kit
                      .run(Ops.contactDeclineRequest, { userId: item.userId })
                      .catch(() => {})
                  }
                >
                  <Text style={styles.declineText}>拒绝</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.statusLabel}>
                {item.status === ContactRequestStatus.Accepted ? '已同意' : '已拒绝'}
              </Text>
            )}
          </View>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E8E9EC',
  },
  backBtn: { marginRight: 12 },
  backText: { color: '#1677FF', fontSize: 14 },
  title: { fontSize: 18, fontWeight: '700', color: '#1A1A1A' },
  emptyBox: { padding: 40, alignItems: 'center' },
  emptyText: { color: '#8C929B', fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  info: { flex: 1, marginRight: 10 },
  name: { fontSize: 15, fontWeight: '600', color: '#1A1A1A' },
  reason: { fontSize: 13, color: '#7A8089', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8 },
  acceptBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#1677FF',
  },
  acceptText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  declineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#F0F2F5',
  },
  declineText: { color: '#555555', fontSize: 13 },
  statusLabel: { fontSize: 13, color: '#8C929B' },
});
