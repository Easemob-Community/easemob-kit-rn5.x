/**
 * src/components/EmAvatar.tsx
 *
 * 统一圆角彩色头像组件：
 * - 按 seed（userId / groupId）确定性分配翡翠绿、靛蓝、琥珀、玫瑰等色板
 * - 支持自定义尺寸、圆角半径与群聊标记
 */

import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { pickAvatarColor } from '../theme';

export interface EmAvatarProps {
  /** 用于生成确定性背景色的唯一键（如 userId / groupId） */
  seed: string;
  /** 显示名称，用于提取首字符 */
  name?: string;
  /** 头像尺寸（宽高相等），默认 44 */
  size?: number;
  /** 圆角半径，默认 10（圆角矩形，贴合设计稿） */
  borderRadius?: number;
  /** 是否为群聊头像 */
  isGroup?: boolean;
  /** 自定义背景色（覆盖自动配色） */
  backgroundColor?: string;
  /** 附加容器样式 */
  style?: StyleProp<ViewStyle>;
}

/** 提取头像展示文字：群聊固定显示“群”，单聊取名称首字母/首字 */
function getAvatarInitial(name: string | undefined, seed: string, isGroup?: boolean): string {
  if (isGroup) return '群';
  const raw = (name || seed || '?').trim();
  return raw ? raw.slice(0, 1).toUpperCase() : '?';
}

export default function EmAvatar({
  seed,
  name,
  size = 44,
  borderRadius = 10,
  isGroup = false,
  backgroundColor,
  style,
}: EmAvatarProps): React.ReactElement {
  const bg = backgroundColor ?? pickAvatarColor(seed || name || 'em');
  const label = getAvatarInitial(name, seed, isGroup);
  const fontSize = Math.max(12, Math.round(size * 0.4));

  return (
    <View
      style={[
        styles.box,
        { width: size, height: size, borderRadius, backgroundColor: bg },
        style,
      ]}
    >
      <Text style={[styles.text, { fontSize }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
