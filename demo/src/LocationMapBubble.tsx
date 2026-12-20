/**
 * src/LocationMapBubble.tsx
 *
 * rn-demo 自定义位置消息地图卡片气泡（对齐 ios-demo v0.2.1）：
 * - 纯白圆角卡片，宽 230
 * - 顶部显示位置名称与详细地址
 * - 下方 110 高展示 ext.thumbnailUrl 对应的 server-demo 地图缩略图 PNG
 */

import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { EM_COLORS } from '@emkit/react-native';

export interface LocationMapBubbleProps {
  /** 消息 ID（用于 testID 标识） */
  messageId: string;
  /** 位置名称 */
  title: string;
  /** 详细地址或经纬度描述 */
  address: string;
  /** 地图缩略图 URL（来自 ext.thumbnailUrl） */
  thumbnailUrl?: string;
}

/** 微信风格位置地图卡片组件（发送方与接收方统一渲染） */
export default function LocationMapBubble({
  messageId,
  title,
  address,
  thumbnailUrl,
}: LocationMapBubbleProps): React.ReactElement {
  return (
    <View style={styles.card} testID={`demo-location-card-${messageId}`}>
      {/* 顶部标题与地址区域 */}
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1} testID={`demo-location-title-${messageId}`}>
          {title}
        </Text>
        <Text style={styles.address} numberOfLines={1} testID={`demo-location-addr-${messageId}`}>
          {address}
        </Text>
      </View>

      {/* 底部地图预览图 */}
      {thumbnailUrl ? (
        <Image
          source={{ uri: thumbnailUrl }}
          style={styles.mapImage}
          resizeMode="cover"
          testID={`demo-location-map-${messageId}`}
        />
      ) : (
        <View style={styles.mapPlaceholder}>
          <Text style={styles.mapPlaceholderText}>地图加载中…</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 230,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 0.8,
    borderColor: EM_COLORS.line,
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: EM_COLORS.ink,
  },
  address: {
    fontSize: 11.5,
    color: EM_COLORS.muted,
    marginTop: 2,
  },
  mapImage: {
    width: '100%',
    height: 110,
    backgroundColor: '#EDF3F1',
  },
  mapPlaceholder: {
    width: '100%',
    height: 110,
    backgroundColor: '#EDF3F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPlaceholderText: {
    fontSize: 12,
    color: EM_COLORS.muted,
  },
});
