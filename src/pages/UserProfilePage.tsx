/**
 * src/pages/UserProfilePage.tsx
 *
 * Minimal step page: shows userId, one button "加好友" → complete.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

export interface UserProfilePageProps {
  userId: string;
  onComplete: (value: void) => void;
  onBack: () => void;
}

export default function UserProfilePage({
  userId,
  onComplete,
  onBack: _onBack,
}: UserProfilePageProps): React.ReactElement {
  return (
    <View style={styles.container} testID="user-profile-page">
      <Text testID="user-id">{userId}</Text>
      <TouchableOpacity
        testID="add-friend-btn"
        onPress={() => onComplete(undefined as unknown as void)}
      >
        <Text>加好友</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
});
