/**
 * src/pages/GroupMemberListPage.tsx
 *
 * 群成员列表页：展示群内成员及群主/管理员角色标签，点击/长按发出标准群成员意图。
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
import { GroupMember, GroupMemberRole } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Intents } from '../generated/catalog';
import { EM_COLORS } from '../theme';

export interface GroupMemberListPageProps {
  kit: KitEngine;
  dataLayer: DataLayer;
  groupId: string;
  onBack?: () => void;
}

function roleLabel(role: GroupMemberRole): string {
  switch (role) {
    case GroupMemberRole.Owner:
      return '群主';
    case GroupMemberRole.Admin:
      return '管理员';
    default:
      return '成员';
  }
}

export default function GroupMemberListPage({
  kit,
  dataLayer,
  groupId,
  onBack,
}: GroupMemberListPageProps): React.ReactElement {
  const [members, setMembers] = useState<GroupMember[]>(() =>
    dataLayer.getGroupMembers(groupId),
  );

  useEffect(() => {
    return dataLayer.subscribeGroupMembers(groupId, setMembers);
  }, [dataLayer, groupId]);

  return (
    <View style={styles.container} testID="group-member-list-page">
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <Text style={styles.backText}>返回</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.title}>群成员 ({members.length})</Text>
      </View>

      <FlatList
        data={members}
        keyExtractor={(item) => item.userId}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            testID={`group-member-${item.userId}`}
            onPress={() =>
              void kit.intents.emit(Intents.groupMemberTap, {
                groupId,
                userId: item.userId,
              })
            }
            onLongPress={() =>
              void kit.intents.emit(Intents.groupMemberLongPress, {
                groupId,
                userId: item.userId,
              })
            }
          >
            <Text style={styles.name}>{item.userId}</Text>
            <Text style={styles.role}>{roleLabel(item.role)}</Text>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  name: { fontSize: 15, color: EM_COLORS.ink },
  role: { fontSize: 12, color: EM_COLORS.brand, fontWeight: '600' },
});
