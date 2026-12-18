/**
 * src/pages/GroupDetailPage.tsx
 *
 * Base page: simulates a group detail screen with a member button.
 * Clicking the member emits the groupMember.tap intent.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { KitEngine } from '../core/engine';
import { groupMemberTap } from '../core/ops';

export interface GroupDetailPageProps {
  kit: KitEngine;
  groupId: string;
  memberUserId: string;
}

export default function GroupDetailPage({
  kit,
  groupId,
  memberUserId,
}: GroupDetailPageProps): React.ReactElement {
  return (
    <View style={styles.container} testID="group-detail-page">
      <Text testID="group-id">{groupId}</Text>
      <TouchableOpacity
        testID="member-btn"
        onPress={() => kit.intents.emit(groupMemberTap, { groupId, userId: memberUserId })}
      >
        <Text>成员 {memberUserId}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
});
