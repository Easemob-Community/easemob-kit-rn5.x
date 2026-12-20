/**
 * src/pages/ConfirmDialogPage.tsx
 *
 * 内置确认框步骤页（dialog.confirm 的默认实现）。
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { EM_COLORS } from '../theme';

export interface ConfirmDialogPageProps {
  title: string;
  message?: string;
  confirmText?: string;
  destructive?: boolean;
  onComplete: (confirmed: boolean) => void;
  onBack: () => void;
}

export default function ConfirmDialogPage({
  title,
  message,
  confirmText = '确定',
  destructive = false,
  onComplete,
  onBack,
}: ConfirmDialogPageProps): React.ReactElement {
  return (
    <View style={styles.backdrop} testID="confirm-dialog-page">
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.cancelBtn}
            testID="confirm-cancel-btn"
            onPress={() => {
              // 仅调用 onComplete(false)，由适配层单次弹出页面，避免与 onBack 双重 pop 导航栈
              onComplete(false);
            }}
          >
            <Text style={styles.cancelText}>取消</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.confirmBtn, destructive && styles.destructiveBtn]}
            testID="confirm-ok-btn"
            onPress={() => onComplete(true)}
          >
            <Text style={styles.confirmText}>{confirmText}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: EM_COLORS.surface,
    borderRadius: 14,
    padding: 20,
  },
  title: { fontSize: 16, fontWeight: '700', color: EM_COLORS.ink, marginBottom: 8 },
  message: { fontSize: 14, color: EM_COLORS.muted, marginBottom: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: EM_COLORS.bg,
  },
  cancelText: { fontSize: 14, color: EM_COLORS.muted },
  confirmBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  destructiveBtn: { backgroundColor: EM_COLORS.danger },
  confirmText: { fontSize: 14, color: '#FFFFFF', fontWeight: '600' },
});
