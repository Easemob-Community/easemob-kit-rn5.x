/**
 * src/components/EmNavBar.tsx
 *
 * React Native 端零依赖统一顶部导航栏与纯 View 矢量风格图标组件：
 * - 不依赖 react-native-vector-icons / react-native-svg，真机与 Web 渲染一致
 * - 视觉对齐 iOS / Android / Flutter / 鸿蒙：深色锐利 `<` 返回箭头、居中粗体标题、右侧 `•••` 更多图标
 * - 同时提供聊天输入栏统一风格的单色圆形线框图标（语音 / 键盘 / 表情 / 加号）
 * - 支持 showHeader 开关，便于宿主接入 react-navigation 原生导航栏时无缝隐藏避免双栏
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { EM_COLORS } from '../theme';

/** 图标通用尺寸与颜色入参 */
export interface EmIconProps {
  /** 图标主色，默认深墨色 #1D2423 */
  color?: string;
  /** 图标尺寸（仅部分图标支持缩放） */
  size?: number;
}

/** 纯 View 绘制的深色锐利左返回箭头 `<` */
export function EmBackIcon({ color = EM_COLORS.ink }: EmIconProps): React.ReactElement {
  return (
    <View style={styles.backIconBox}>
      {/* 用左边与下边边框旋转 45 度形成标准尖锐左箭头 */}
      <View style={[styles.backChevron, { borderColor: color }]} />
    </View>
  );
}

/** 纯 View 绘制的三点更多图标 `•••` */
export function EmMoreIcon({ color = EM_COLORS.ink }: EmIconProps): React.ReactElement {
  return (
    <View style={styles.moreIconRow}>
      {/* 三个等距实心圆点 */}
      <View style={[styles.moreDot, { backgroundColor: color }]} />
      <View style={[styles.moreDot, { backgroundColor: color }]} />
      <View style={[styles.moreDot, { backgroundColor: color }]} />
    </View>
  );
}

/** 底部输入栏：单色圆形线框语音图标（三道声波竖条，对齐 iOS/Web/鸿蒙） */
export function EmVoiceIcon({ color = EM_COLORS.ink }: EmIconProps): React.ReactElement {
  return (
    <View style={[styles.circleIconRing, { borderColor: color }]}>
      {/* 左侧短波、中间高波、右侧短波 */}
      <View style={styles.voiceBars}>
        <View style={[styles.voiceBarShort, { backgroundColor: color }]} />
        <View style={[styles.voiceBarTall, { backgroundColor: color }]} />
        <View style={[styles.voiceBarShort, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** 底部输入栏：单色圆形线框键盘图标（语音模式切换回键盘） */
export function EmKeyboardIcon({ color = EM_COLORS.ink }: EmIconProps): React.ReactElement {
  return (
    <View style={[styles.circleIconRing, { borderColor: color }]}>
      {/* 简化的 2×3 按键点阵与底部空格条 */}
      <View style={styles.kbWrap}>
        <View style={styles.kbRow}>
          <View style={[styles.kbKey, { backgroundColor: color }]} />
          <View style={[styles.kbKey, { backgroundColor: color }]} />
          <View style={[styles.kbKey, { backgroundColor: color }]} />
        </View>
        <View style={[styles.kbSpace, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** 底部输入栏：单色圆形线框表情笑脸图标 */
export function EmEmojiIcon({ color = EM_COLORS.ink }: EmIconProps): React.ReactElement {
  return (
    <View style={[styles.circleIconRing, { borderColor: color }]}>
      {/* 双眼圆点 */}
      <View style={styles.emojiEyes}>
        <View style={[styles.emojiEye, { backgroundColor: color }]} />
        <View style={[styles.emojiEye, { backgroundColor: color }]} />
      </View>
      {/* 下半弧形微笑 */}
      <View style={[styles.emojiSmile, { borderColor: color }]} />
    </View>
  );
}

/** 底部输入栏：单色圆形线框加号 `+` 图标 */
export function EmPlusIcon({ color = EM_COLORS.ink }: EmIconProps): React.ReactElement {
  return (
    <View style={[styles.circleIconRing, { borderColor: color }]}>
      {/* 水平横线 */}
      <View style={[styles.plusH, { backgroundColor: color }]} />
      {/* 垂直竖线 */}
      <View style={[styles.plusV, { backgroundColor: color }]} />
    </View>
  );
}

/** 统一顶部导航栏入参 */
export interface EmNavBarProps {
  /** 居中主标题 */
  title: string;
  /** 返回按钮回调；不传时不显示返回箭头 */
  onBack?: () => void;
  /** 返回按钮 testID，便于自动化测试定位 */
  backTestID?: string;
  /** 右侧自定义操作区（如更多按钮） */
  right?: React.ReactNode;
  /** 是否显示内置导航栏（接入 react-navigation 原生 Header 时可置为 false） */
  showHeader?: boolean;
}

/** 统一二级页面顶部导航栏（高度 52，白底细分割线，深色 `<` 箭头 + 居中标题） */
export function EmNavBar({
  title,
  onBack,
  backTestID,
  right,
  showHeader = true,
}: EmNavBarProps): React.ReactElement | null {
  if (!showHeader) {
    return null;
  }

  return (
    <View style={styles.header}>
      {/* 左侧返回按钮槽位（固定宽度 44 保证标题严格居中） */}
      <View style={styles.sideSlotLeft}>
        {onBack ? (
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onBack}
            testID={backTestID}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="返回"
          >
            <EmBackIcon />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* 中间标题区 */}
      <View style={styles.titleWrap}>
        <Text style={styles.titleText} numberOfLines={1}>
          {title}
        </Text>
      </View>

      {/* 右侧操作槽位（与左侧等宽保证标题不偏移） */}
      <View style={styles.sideSlotRight}>{right ?? null}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: EM_COLORS.line,
  },
  sideSlotLeft: {
    width: 44,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  sideSlotRight: {
    minWidth: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  titleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  titleText: {
    fontSize: 17,
    fontWeight: '600',
    color: EM_COLORS.ink,
  },
  backIconBox: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: {
    width: 10,
    height: 10,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    transform: [{ rotate: '45deg' }, { translateX: 2 }],
  },
  moreIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    width: 32,
    height: 32,
  },
  moreDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  circleIconRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceBars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
  },
  voiceBarShort: {
    width: 2,
    height: 6,
    borderRadius: 1,
  },
  voiceBarTall: {
    width: 2,
    height: 12,
    borderRadius: 1,
  },
  kbWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.5,
  },
  kbRow: {
    flexDirection: 'row',
    gap: 2,
  },
  kbKey: {
    width: 2.5,
    height: 2.5,
    borderRadius: 0.8,
  },
  kbSpace: {
    width: 10,
    height: 2,
    borderRadius: 1,
  },
  emojiEyes: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 2,
  },
  emojiEye: {
    width: 2.5,
    height: 2.5,
    borderRadius: 1.25,
  },
  emojiSmile: {
    width: 9,
    height: 4.5,
    borderBottomWidth: 1.6,
    borderLeftWidth: 1.6,
    borderRightWidth: 1.6,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  plusH: {
    position: 'absolute',
    width: 12,
    height: 1.8,
    borderRadius: 1,
  },
  plusV: {
    position: 'absolute',
    width: 1.8,
    height: 12,
    borderRadius: 1,
  },
});

export default EmNavBar;
