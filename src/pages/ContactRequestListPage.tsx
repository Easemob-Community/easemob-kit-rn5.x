/**
 * src/pages/ContactRequestListPage.tsx
 *
 * 好友申请列表页（v0.2.0 翡翠绿设计稿对齐版）：
 * - 展示所有收到的好友申请、圆角彩色头像与完整附言（不截断）
 * - 待处理状态直接展示「同意 / 拒绝」按钮，调用标准 Op（contact.acceptRequest / contact.declineRequest）
 */

import React, { useEffect, useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import EmAvatar from '../components/EmAvatar';
import { KitEngine } from '../core/engine';
import { ContactRequest, ContactRequestStatus } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Ops } from '../generated/catalog';
import { EM_COLORS } from '../theme';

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
            <Text style={styles.backText}>‹ 返回</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.title}>新的朋友</Text>
      </View>

      <FlatList
        data={requests}
        keyExtractor={(item) => item.userId}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>暂无好友申请</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card} testID={`request-item-${item.userId}`}>
            <View style={styles.topRow}>
              <EmAvatar
                seed={item.userId}
                name={item.nickname || item.userId}
                size={44}
                borderRadius={10}
                style={styles.avatar}
              />
              <View style={styles.info}>
                <Text style={styles.name}>{item.nickname || item.userId}</Text>
                <Text style={styles.userId}>ID: {item.userId}</Text>
              </View>
              {item.status !== ContactRequestStatus.Pending && (
                <Text
                  style={[
                    styles.statusLabel,
                    item.status === ContactRequestStatus.Accepted && styles.statusAccepted,
                  ]}
                >
                  {item.status === ContactRequestStatus.Accepted ? '已同意' : '已拒绝'}
                </Text>
              )}
            </View>

            {/* 完整附言展示（不截断） */}
            <View style={styles.reasonBox}>
              <Text style={styles.reason}>{item.reason || '请求添加你为好友'}</Text>
            </View>

            {/* 待处理状态直接展示“同意 / 拒绝”按钮 */}
            {item.status === ContactRequestStatus.Pending && (
              <View style={styles.actions}>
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
                <TouchableOpacity
                  style={styles.acceptBtn}
                  testID={`accept-req-${item.userId}`}
                  onPress={() =>
                    void kit.run(Ops.contactAcceptRequest, { userId: item.userId }).catch(() => {})
                  }
                >
                  <Text style={styles.acceptText}>同意</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  backBtn: { marginRight: 12 },
  backText: { color: EM_COLORS.brand, fontSize: 15, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '700', color: EM_COLORS.ink },
  listContent: { padding: 12 },
  emptyBox: { padding: 48, alignItems: 'center' },
  emptyText: { color: EM_COLORS.muted, fontSize: 14 },
  card: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    padding: 14,
    marginBottom: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: { marginRight: 12 },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', color: EM_COLORS.ink },
  userId: { fontSize: 12, color: EM_COLORS.muted, marginTop: 2 },
  reasonBox: {
    marginTop: 10,
    backgroundColor: EM_COLORS.bg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  reason: { fontSize: 13, color: EM_COLORS.ink, lineHeight: 19 },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 12,
  },
  acceptBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  acceptText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  declineBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: EM_COLORS.bg,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
  },
  declineText: { color: EM_COLORS.muted, fontSize: 13, fontWeight: '600' },
  statusLabel: { fontSize: 13, color: EM_COLORS.muted, fontWeight: '600' },
  statusAccepted: { color: EM_COLORS.brand },
});
