/**
 * src/pages/LocationExamplePage.tsx
 *
 * 内置示例位置选择页（builtin.location 插件默认页面，可被第三方地图插件替换）。
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { Location } from '../core/models';

export interface LocationExamplePageProps {
  onComplete: (location: Location) => void;
  onBack: () => void;
}

const SAMPLE_LOCATIONS: Location[] = [
  {
    latitude: 39.908722,
    longitude: 116.397499,
    name: '天安门广场',
    address: '北京市东城区东长安街',
  },
  {
    latitude: 31.239702,
    longitude: 121.499763,
    name: '东方明珠广播电视塔',
    address: '上海市浦东新区世纪大道1号',
  },
];

export default function LocationExamplePage({
  onComplete,
  onBack,
}: LocationExamplePageProps): React.ReactElement {
  return (
    <View style={styles.container} testID="location-example-page">
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.link}>取消</Text>
        </TouchableOpacity>
        <Text style={styles.title}>选择示例位置</Text>
        <View style={{ width: 32 }} />
      </View>

      {SAMPLE_LOCATIONS.map((loc, idx) => (
        <TouchableOpacity
          key={loc.name}
          style={styles.row}
          testID={`sample-location-${idx}`}
          onPress={() => onComplete(loc)}
        >
          <Text style={styles.name}>{loc.name}</Text>
          <Text style={styles.addr}>{loc.address}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E8E9EC',
  },
  title: { fontSize: 16, fontWeight: '700', color: '#1A1A1A' },
  link: { fontSize: 14, color: '#1677FF' },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F3F5',
  },
  name: { fontSize: 15, fontWeight: '600', color: '#1A1A1A' },
  addr: { fontSize: 13, color: '#7A8089', marginTop: 4 },
});
