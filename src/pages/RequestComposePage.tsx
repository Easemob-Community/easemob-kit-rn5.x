/**
 * src/pages/RequestComposePage.tsx
 *
 * 好友申请附言步骤页（v0.2.0 翡翠绿设计稿对齐版）：
 * - 接收 initialReason，通过 onReasonChange 回写草稿，通过 onComplete 提交确认的附言
 */

import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { EM_COLORS } from '../theme';

export interface RequestComposePageProps {
  /** 初始附言 */
  initialReason: string;
  /** 确认发送回调 */
  onComplete: (reason: string) => void;
  /** 返回上一步回调 */
  onBack: () => void;
  /** 草稿变化回调 */
  onReasonChange?: (reason: string) => void;
}

export default function RequestComposePage({
  initialReason,
  onComplete,
  onBack,
  onReasonChange,
}: RequestComposePageProps): React.ReactElement {
  const [reason, setReason] = useState(initialReason);

  const handleChange = (text: string) => {
    setReason(text);
    onReasonChange?.(text);
  };

  return (
    <View style={styles.container} testID="request-compose-page">
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.backText}>‹ 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>验证附言</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.body}>
        <Text style={styles.label}>请填写好友验证信息</Text>
        <TextInput
          style={styles.input}
          testID="reason-input"
          value={reason}
          onChangeText={handleChange}
          placeholder="申请理由"
          placeholderTextColor={EM_COLORS.muted}
          multiline
        />
        <TouchableOpacity
          style={styles.sendBtn}
          testID="send-btn"
          onPress={() => onComplete(reason)}
        >
          <Text style={styles.sendText}>发送</Text>
        </TouchableOpacity>
      </View>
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
  backText: { fontSize: 15, color: EM_COLORS.brand, fontWeight: '600' },
  title: { fontSize: 17, fontWeight: '700', color: EM_COLORS.ink },
  body: { padding: 16 },
  label: { fontSize: 13, color: EM_COLORS.muted, marginBottom: 8 },
  input: {
    minHeight: 88,
    backgroundColor: EM_COLORS.surface,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: EM_COLORS.ink,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  sendBtn: {
    backgroundColor: EM_COLORS.brand,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  sendText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
