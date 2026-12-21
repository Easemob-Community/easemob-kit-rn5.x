/**
 * src/components/EmAvatar.tsx
 *
 * 统一圆角彩色头像组件：
 * - 优先展示真实头像图片（avatarUrl 非空且未加载报错时渲染圆角 Image）
 * - 加载失败（onError）或 avatarUrl 为空时优雅回退为彩色首字占位
 * - 按 seed（userId / groupId）确定性分配翡翠绿、靛蓝、琥珀、玫瑰等色板
 * - 支持自定义尺寸、圆角半径与群聊标记
 */

import React, { useEffect, useState } from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { pickAvatarColor } from '../theme';

export interface EmAvatarProps {
  /** 用于生成确定性背景色的唯一键（如 userId / groupId） */
  seed: string;
  /** 显示名称，用于提取首字符 */
  name?: string;
  /** 真实头像图片地址（非空且未报错时优先渲染圆角 Image） */
  avatarUrl?: string;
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
  /** 可选测试标识 */
  testID?: string;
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
  avatarUrl,
  size = 44,
  borderRadius = 10,
  isGroup = false,
  backgroundColor,
  style,
  testID,
}: EmAvatarProps): React.ReactElement {
  // 规范化头像地址，过滤纯空白字符串
  const normalizedUrl = avatarUrl?.trim() || '';
  // 记录图片加载是否出错，用于触发首字占位回退
  const [imgError, setImgError] = useState(false);

  // 当 avatarUrl 变更时重置错误标记，确保更新头像后重新尝试渲染图片
  useEffect(() => {
    setImgError(false);
  }, [normalizedUrl]);

  // 确定性背景色（图片加载中或回退时作为底色）
  const bg = backgroundColor ?? pickAvatarColor(seed || name || 'em');
  // 占位首字文本
  const label = getAvatarInitial(name, seed, isGroup);
  // 按尺寸动态计算首字字号
  const fontSize = Math.max(12, Math.round(size * 0.4));
  // 判断当前是否渲染真实头像图片
  const shouldRenderImage = Boolean(normalizedUrl) && !imgError;

  return (
    <View
      testID={testID}
      style={[
        styles.box,
        { width: size, height: size, borderRadius, backgroundColor: bg },
        style,
      ]}
    >
      {shouldRenderImage ? (
        <Image
          testID={testID ? `${testID}-image` : `em-avatar-image-${seed}`}
          source={{ uri: normalizedUrl }}
          style={{ width: size, height: size, borderRadius }}
          resizeMode="cover"
          onError={() => setImgError(true)}
        />
      ) : (
        <Text style={[styles.text, { fontSize }]}>{label}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  /** 圆角头像容器（overflow: hidden 确保图片严格按圆角裁切） */
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  /** 首字占位文字样式 */
  text: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
