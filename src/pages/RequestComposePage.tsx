/**
 * src/pages/RequestComposePage.tsx
 *
 * Minimal step page: text input + "发送" button.
 * Calls onReasonChange on every keystroke so ctx.data.reason is preserved
 * when hardware back is pressed (T3 back-restore).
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
