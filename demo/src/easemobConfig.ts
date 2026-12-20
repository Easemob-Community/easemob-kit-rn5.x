/**
 * src/easemobConfig.ts
 *
 * Demo 层配置：
 * - AppKey 为客户端公开标识，直接由 Demo 初始化环信 SDK 时传入（kit 不持有 AppKey）
 * - AppServer 地址指向本地 server-demo（Android 模拟器使用 10.0.2.2，iOS 使用 localhost）
 */

import { Platform } from 'react-native';

export const EASEMOB_APP_KEY = 'easemob-demo#support-ngi';

export const APP_SERVER_BASE =
  Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000';
