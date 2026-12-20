/**
 * src/pages/MemberSelectPage.tsx
 *
 * 成员选择步骤页（与上下文无关）：支持单选与多选，完成后回传选中的 userId 数组。
 */

import React, { useState } from 'react';
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { EM_COLORS } from '../theme';

export interface MemberSelectPageProps {
  /** 候选用户 ID 列表 */
  candidates: string[];
  /** 已预选列表 */
  preselected?: string[];
  /** 最大可选数量（1 表示单选） */
  max?: number;
  /** 确认选择回调 */
  onComplete: (userIds: string[]) => void;
  /** 返回取消回调 */
  onBack: () => void;
}

export default function MemberSelectPage({
  candidates,
  preselected = [],
  max = 200,
  onComplete,
  onBack,
}: MemberSelectPageProps): React.ReactElement {
  const [selected, setSelected] = useState<string[]>(preselected);

  const toggle = (uid: string) => {
    setSelected((prev) => {
      if (prev.includes(uid)) {
        return prev.filter((id) => id !== uid);
      }
      if (max === 1) {
        return [uid];
      }
      if (prev.length >= max) {
        return prev;
      }
      return [...prev, uid];
    });
  };

  return (
    <View style={styles.container} testID="member-select-page">
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} testID="member-select-back">
          <Text style={styles.link}>取消</Text>
        </TouchableOpacity>
        <Text style={styles.title}>选择成员 ({selected.length})</Text>
        <TouchableOpacity
          testID="member-select-confirm"
          onPress={() => onComplete(selected)}
        >
          <Text style={styles.link}>完成</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={candidates}
        keyExtractor={(item) => item}
        renderItem={({ item }) => {
          const checked = selected.includes(item);
          return (
            <TouchableOpacity
              style={styles.row}
              testID={`select-candidate-${item}`}
              onPress={() => toggle(item)}
            >
              <Text style={styles.name}>{item}</Text>
              <Text style={styles.check}>{checked ? '✓' : ''}</Text>
            </TouchableOpacity>
          );
        }}
      />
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
  title: { fontSize: 16, fontWeight: '700', color: EM_COLORS.ink },
  link: { fontSize: 14, color: EM_COLORS.brand, fontWeight: '600' },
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
  check: { fontSize: 16, color: EM_COLORS.brand, fontWeight: '700' },
});
