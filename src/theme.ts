/**
 * src/theme.ts
 *
 * 环信 UIKit 5.x React Native 设计令牌（严格对齐 design/uikit-design.html 翡翠绿视觉体系）。
 */

/** 设计稿标准色板常量 */
export const EM_COLORS = {
  /** 主品牌色：翡翠绿 */
  brand: '#0E8A78',
  /** 品牌浅底色（置顶行、搜索框/标签浅底） */
  brandSoft: '#EDF3F1',
  /** 品牌高亮浅绿底（按钮/选中态） */
  brandTint: '#D9ECE8',
  /** 页面浅灰绿背景 */
  bg: '#F2F5F4',
  /** 纯白卡片与输入面 */
  surface: '#FFFFFF',
  /** 深绿黑主正文 */
  ink: '#16201E',
  /** 辅助灰说明文字 */
  muted: '#7E8C88',
  /** 细分割线与描边 */
  line: '#E4E9E7',
  /** 未读角标与危险操作红 */
  danger: '#E5484D',
  /** 危险浅底 */
  dangerSoft: '#FDECEC',
  /** 辅助装饰色：琥珀、靛蓝、玫瑰、青蓝 */
  amber: '#C97A16',
  indigo: '#4A5BB5',
  rose: '#C2486A',
  teal: '#1B7F9E',
} as const;

/** 头像确定性调色板（保证同一用户/群聊每次渲染颜色一致） */
const AVATAR_PALETTE = [
  EM_COLORS.brand,
  EM_COLORS.indigo,
  EM_COLORS.amber,
  EM_COLORS.rose,
  EM_COLORS.teal,
  '#2E7D63',
];

/** 根据唯一标识计算确定性的彩色头像背景色 */
export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? EM_COLORS.brand;
}
