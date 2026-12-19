/**
 * src/pages/RequestComposePage.tsx
 *
 * Page only: receives initialReason as prop (read from session by the step/screen),
 * reports each draft change via onReasonChange (which the adapter writes
 * back to the session via kit.updateSessionData).
 * Returns the confirmed reason via onComplete.
 * Does NOT touch session or ctx directly.
 */

import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';

export interface RequestComposePageProps {
  initialReason: string;
  onComplete: (reason: string) => void;
  onBack: () => void;
  onReasonChange?: (reason: string) => void;
}

export default function RequestComposePage({
  initialReason,
  onComplete,
  onBack: _onBack,
  onReasonChange,
}: RequestComposePageProps): React.ReactElement {
  const [reason, setReason] = useState(initialReason);

  const handleChange = (text: string) => {
    setReason(text);
    onReasonChange?.(text);
  };

  return (
    <View style={styles.container} testID="request-compose-page">
      <TextInput
        testID="reason-input"
        value={reason}
        onChangeText={handleChange}
        placeholder="申请理由"
      />
      <TouchableOpacity testID="send-btn" onPress={() => onComplete(reason)}>
        <Text>发送</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
});
