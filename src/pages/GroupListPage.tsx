/**
 * src/pages/GroupListPage.tsx
 *
 * 群列表页：展示当前用户已加入的所有群组，点击发出 conversation.tap 进入群聊。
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
import { ConversationType, Group } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Intents } from '../generated/catalog';
import { EM_COLORS } from '../theme';

export interface GroupListPageProps {
  kit: KitEngine;
  dataLayer: DataLayer;
  onBack?: () => void;
}

export default function GroupListPage({
  kit,
  dataLayer,
  onBack,
}: GroupListPageProps): React.ReactElement {
  const [groups, setGroups] = useState<Group[]>(() => dataLayer.getGroups());

  useEffect(() => {
    return dataLayer.subscribeGroups(setGroups);
  }, [dataLayer]);

  return (
    <View style={styles.container} testID="group-list-page">
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <Text style={styles.backText}>返回</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.title}>我的群聊</Text>
      </View>

      <FlatList
        data={groups}
        keyExtractor={(item) => item.groupId}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>暂未加入任何群聊</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            testID={`group-item-${item.groupId}`}
            onPress={() =>
              void kit.intents.emit(Intents.conversationTap, {
                conversationId: item.groupId,
                type: ConversationType.Group,
              })
            }
          >
            <EmAvatar
              seed={item.groupId}
              name={item.name || item.groupId}
              isGroup
              size={42}
              borderRadius={10}
              style={styles.avatar}
            />
            <View style={styles.info}>
              <Text style={styles.name}>{item.name || item.groupId}</Text>
              <Text style={styles.sub}>{item.memberCount} 人</Text>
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  backBtn: { marginRight: 12 },
  backText: { color: EM_COLORS.brand, fontSize: 15, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '700', color: EM_COLORS.ink },
  emptyBox: { padding: 48, alignItems: 'center' },
  emptyText: { color: EM_COLORS.muted, fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  avatar: { marginRight: 12 },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', color: EM_COLORS.ink },
  sub: { fontSize: 12, color: EM_COLORS.muted, marginTop: 2 },
});
