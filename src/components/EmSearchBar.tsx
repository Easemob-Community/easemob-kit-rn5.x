/**
 * src/components/EmSearchBar.tsx
 *
 * 统一顶部搜索栏组件（对齐设计稿浅灰绿胶囊输入框风格）：
 * - 支持受控 value / onChangeText
 * - 内置清除按钮与可选右侧操作按钮
 */

import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { EM_COLORS } from '../theme';

export interface EmSearchBarProps {
  /** 搜索关键词 */
  value: string;
  /** 输入变化回调 */
  onChangeText: (text: string) => void;
  /** 占位提示文案 */
  placeholder?: string;
  /** 提交键盘搜索回调 */
  onSubmitEditing?: () => void;
  /** 测试用 testID */
  testID?: string;
  /** 容器样式 */
  style?: StyleProp<ViewStyle>;
}

export default function EmSearchBar({
  value,
  onChangeText,
  placeholder = '搜索',
  onSubmitEditing,
  testID = 'em-search-input',
  style,
}: EmSearchBarProps): React.ReactElement {
  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.bar}>
        <Text style={styles.icon}>🔍</Text>
        <TextInput
          style={styles.input}
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={EM_COLORS.muted}
          returnKeyType="search"
          onSubmitEditing={onSubmitEditing}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {value.length > 0 && (
          <TouchableOpacity
            style={styles.clearBtn}
            testID={`${testID}-clear`}
            onPress={() => onChangeText('')}
          >
            <Text style={styles.clearText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EM_COLORS.bg,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 36,
  },
  icon: {
    fontSize: 13,
    marginRight: 6,
    color: EM_COLORS.muted,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: EM_COLORS.ink,
    paddingVertical: 0,
  },
  clearBtn: {
    paddingLeft: 8,
    paddingVertical: 4,
  },
  clearText: {
    fontSize: 12,
    color: EM_COLORS.muted,
  },
});
