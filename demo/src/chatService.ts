/**
 * src/chatService.ts
 *
 * Demo 层接入逻辑（严格遵循分层边界）：
 * - Demo 直接初始化环信 5.x SDK，并通过 setupKit 交给 @emkit/react-native
 * - 所有对 server-demo 的 HTTP 请求（登录、注册、个人资料 GET/PATCH /api/me、真模糊搜索 /api/users/search、消息举报 POST /api/messages/report）
 *   均在 Demo 层完成，并通过 tokenProvider、Ops.contactSearchUser 与 Ops.messageReport 注入给 kit
 */

import React from 'react';
import { Alert } from 'react-native';
import { ChatClient, ChatOptions } from 'react-native-chat-sdk';
import {
  BuiltinStackAdapter,
  ConversationType,
  createBuiltinAdapter,
  DataLayer,
  KitEngine,
  Location,
  Message,
  MessageType,
  Ops,
  User,
} from '@emkit/react-native';
import {
  loginKit,
  logoutKit,
  setupKit,
} from '@emkit/react-native/sdk';
import { createReactionPlugin } from '@emkit/react-native-reaction';
import { createThreadPlugin } from '@emkit/react-native-thread';
import { createTranslatePlugin } from '@emkit/react-native-translate';
import { APP_SERVER_BASE, EASEMOB_APP_KEY } from './easemobConfig';
import LocationMapBubble from './LocationMapBubble';

/** 当前登录用户在 AppServer 侧的个人资料 */
export interface DemoUserProfile {
  userId: string;
  username: string;
  nickname: string;
  avatarUrl: string;
  signature: string;
}

/** server-demo 登录响应结构 */
interface AppServerLoginResponse {
  username: string;
  easemobUserId: string;
  nickname?: string;
  avatarUrl?: string;
  signature?: string;
  appKey: string;
  token: string;
  expiresIn?: number;
  sessionToken: string;
}

/** Demo 持有的全局 emkit 引擎实例 */
export const demoKit = new KitEngine();

let _initialized = false;
let _dataLayer: DataLayer | null = null;
let _adapter: BuiltinStackAdapter | null = null;
/** 当前登录会话的 AppServer Bearer Token */
let _sessionToken: string | null = null;
/** 最近一次登录拿到的环信 token（用于首次 loginKit 复用，避免重复请求） */
let _cachedEasemobToken: { userId: string; token: string } | null = null;
/** 当前用户资料缓存 */
let _currentProfile: DemoUserProfile | null = null;

/** 解析接口错误文案 */
async function readErrorMessage(resp: Response, fallback: string): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string; message?: string };
    return data.error || data.message || fallback;
  } catch {
    return fallback;
  }
}

/** 将 Demo 侧用户资料同步写入 emkit 内存数据层，确保聊天页/会话列表/通讯录实时刷新 */
function syncProfileToDataLayer(profile: DemoUserProfile): void {
  if (!_dataLayer || !profile.userId) return;
  _dataLayer.upsertUsers([
    {
      userId: profile.userId,
      nickname: profile.nickname || profile.username || profile.userId,
      avatarUrl: profile.avatarUrl || undefined,
    },
  ]);
}

/** 向 server-demo 发起标准登录并保存 sessionToken 与用户资料 */
export async function loginToAppServer(
  username: string,
  password: string,
): Promise<{ token: string; profile: DemoUserProfile }> {
  const resp = await fetch(`${APP_SERVER_BASE}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!resp.ok) {
    const msg = await readErrorMessage(resp, `登录失败（HTTP ${resp.status}）`);
    throw new Error(msg);
  }
  const data = (await resp.json()) as AppServerLoginResponse;
  _sessionToken = data.sessionToken;
  _cachedEasemobToken = { userId: data.easemobUserId, token: data.token };
  const profile: DemoUserProfile = {
    userId: data.easemobUserId,
    username: data.username,
    nickname: data.nickname || data.username,
    avatarUrl: data.avatarUrl || '',
    signature: data.signature || '',
  };
  _currentProfile = profile;
  syncProfileToDataLayer(profile);
  return { token: data.token, profile };
}

/** 注册并登录一键闭环：注册账号 → 登录获取 token → 若填写昵称则同步 PATCH /api/me */
export async function registerAndLoginAppServer(
  username: string,
  password: string,
  nickname?: string,
): Promise<{ token: string; profile: DemoUserProfile }> {
  const regResp = await fetch(`${APP_SERVER_BASE}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!regResp.ok) {
    const msg = await readErrorMessage(regResp, `注册失败（HTTP ${regResp.status}）`);
    throw new Error(msg);
  }

  const loginRes = await loginToAppServer(username, password);
  const trimmedNick = nickname?.trim();
  if (trimmedNick) {
    try {
      const updated = await updateMyProfile({ nickname: trimmedNick });
      return { token: loginRes.token, profile: updated };
    } catch {
      // 昵称写入失败不影响注册登录主流程
    }
  }
  return loginRes;
}

/** 获取当前用户最新个人资料（GET /api/me） */
export async function fetchMyProfile(): Promise<DemoUserProfile> {
  if (!_sessionToken) {
    if (_currentProfile) return _currentProfile;
    throw new Error('未登录，无法获取个人资料');
  }
  const resp = await fetch(`${APP_SERVER_BASE}/api/me`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${_sessionToken}`,
    },
  });
  if (!resp.ok) {
    const msg = await readErrorMessage(resp, `获取资料失败（HTTP ${resp.status}）`);
    throw new Error(msg);
  }
  const data = (await resp.json()) as DemoUserProfile;
  _currentProfile = data;
  syncProfileToDataLayer(data);
  return data;
}

/** 修改当前用户的昵称与个人签名（PATCH /api/me），并同步写回 emkit 数据层 */
export async function updateMyProfile(patch: {
  nickname?: string;
  signature?: string;
  avatarUrl?: string;
}): Promise<DemoUserProfile> {
  if (!_sessionToken) {
    throw new Error('未登录，无法更新个人资料');
  }
  const resp = await fetch(`${APP_SERVER_BASE}/api/me`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${_sessionToken}`,
    },
    body: JSON.stringify(patch),
  });
  if (!resp.ok) {
    const msg = await readErrorMessage(resp, `更新资料失败（HTTP ${resp.status}）`);
    throw new Error(msg);
  }
  const data = (await resp.json()) as DemoUserProfile;
  _currentProfile = data;
  syncProfileToDataLayer(data);
  return data;
}

/** 调用 server-demo /api/users/search 真模糊搜索已注册用户 */
export async function searchUsersFromAppServer(keyword: string): Promise<User[]> {
  if (!_sessionToken) {
    throw new Error('登录状态已失效，请重新登录');
  }
  const resp = await fetch(
    `${APP_SERVER_BASE}/api/users/search?q=${encodeURIComponent(keyword.trim())}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${_sessionToken}`,
      },
    },
  );
  if (!resp.ok) {
    const msg = await readErrorMessage(resp, `搜索用户失败（HTTP ${resp.status}）`);
    throw new Error(msg);
  }
  const data = (await resp.json()) as {
    users?: Array<{ userId: string; nickname?: string; avatarUrl?: string }>;
  };
  return (data.users ?? []).map((u) => ({
    userId: u.userId,
    nickname: u.nickname || u.userId,
    avatarUrl: u.avatarUrl || undefined,
  }));
}

/** server-demo 消息举报记录结构 */
export interface DemoMessageReportRecord {
  reportId: string;
  messageId: string;
  conversationId: string;
  conversationType: string;
  tag: string;
  reason: string;
  reporterId: string;
  status: string;
  createdAt: string;
}

/** 调用 server-demo POST /api/messages/report 提交业务侧消息举报 */
export async function reportMessageToAppServer(params: {
  messageId: string;
  conversationId: string;
  conversationType: string;
  tag: string;
  reason: string;
}): Promise<DemoMessageReportRecord> {
  if (!_sessionToken) {
    throw new Error('登录状态已失效，请重新登录');
  }
  const resp = await fetch(`${APP_SERVER_BASE}/api/messages/report`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${_sessionToken}`,
    },
    body: JSON.stringify({
      messageId: params.messageId,
      conversationId: params.conversationId,
      conversationType: params.conversationType,
      tag: params.tag,
      reason: params.reason,
    }),
  });
  if (!resp.ok) {
    const msg = await readErrorMessage(resp, `举报消息失败（HTTP ${resp.status}）`);
    throw new Error(msg);
  }
  return (await resp.json()) as DemoMessageReportRecord;
}

/** 查询当前登录用户已提交的消息举报记录（GET /api/messages/reports） */
export async function fetchMyMessageReports(): Promise<DemoMessageReportRecord[]> {
  if (!_sessionToken) {
    throw new Error('登录状态已失效，请重新登录');
  }
  const resp = await fetch(`${APP_SERVER_BASE}/api/messages/reports`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${_sessionToken}`,
    },
  });
  if (!resp.ok) {
    const msg = await readErrorMessage(resp, `获取举报记录失败（HTTP ${resp.status}）`);
    throw new Error(msg);
  }
  const data = (await resp.json()) as { reports?: DemoMessageReportRecord[] };
  return data.reports ?? [];
}

/** 根据位置信息生成 server-demo 模拟地图缩略图 URL */
export function buildMockMapUrl(location: Location): string {
  const encodedName = encodeURIComponent(location.name || '位置');
  return `${APP_SERVER_BASE}/api/mock-map?lat=${location.latitude}&lng=${location.longitude}&name=${encodedName}`;
}

/** 为位置消息补全 ext.thumbnailUrl（发送前与接收后共用逻辑） */
function ensureLocationThumbnailExt(message: Message): Message {
  if (message.type !== MessageType.Location || !message.location) {
    return message;
  }
  if (message.ext?.thumbnailUrl) {
    return message;
  }
  return {
    ...message,
    ext: {
      ...(message.ext ?? {}),
      thumbnailUrl: buildMockMapUrl(message.location),
    },
  };
}

/**
 * 注册 Demo 层位置地图卡片扩展点示范（对齐 ios-demo v0.2.1）：
 * 1. beforeSend 中间件：发送位置消息前自动写入 ext.thumbnailUrl
 * 2. afterReceive 中间件：接收位置消息后兜底补齐 ext.thumbnailUrl
 * 3. 全局消息渲染器：将 Location 消息渲染为自定义微信风地图卡片
 * 4. override Ops.locationView：点击位置卡片弹出位置详情
 */
export function registerDemoLocationExtensions(kit: KitEngine): void {
  kit.useBeforeSend((message) => ensureLocationThumbnailExt(message));
  kit.useAfterReceive((message) => ensureLocationThumbnailExt(message));

  kit.registerMessageRenderer(MessageType.Location, (_ctx, message) => {
    if (!message.location) return null;
    const loc = message.location;
    const thumbnailUrl = message.ext?.thumbnailUrl || buildMockMapUrl(loc);
    const fallbackAddr = `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`;
    return React.createElement(LocationMapBubble, {
      messageId: message.messageId || message.localId,
      title: loc.name || '示例位置',
      address: loc.address || fallbackAddr,
      thumbnailUrl,
    });
  });

  kit.override(Ops.locationView, async ({ location }) => {
    const detail = `${location.name || '位置'}\n${location.address || ''}\n(${location.latitude}, ${location.longitude})`;
    Alert.alert('位置详情', detail);
  });
}

/** 初始化环信 SDK 并接入 @emkit/react-native */
export async function initDemoKit(passwordProvider: () => string): Promise<{
  kit: KitEngine;
  dataLayer: DataLayer;
  adapter: BuiltinStackAdapter;
}> {
  if (_initialized && _dataLayer && _adapter) {
    return { kit: demoKit, dataLayer: _dataLayer, adapter: _adapter };
  }

  const client = ChatClient.getInstance();
  await client.init(
    ChatOptions.withAppKey({
      appKey: EASEMOB_APP_KEY,
      autoLoadConversations: true,
    }),
  );

  const dataLayer = setupKit(demoKit, client, {
    // 显式注入 3 个独立外部二期插件包：表情回应、群话题、消息翻译
    plugins: [
      createReactionPlugin(),
      createThreadPlugin(),
      createTranslatePlugin(),
    ],
    tokenProvider: async (userId: string) => {
      if (_cachedEasemobToken && _cachedEasemobToken.userId === userId) {
        const token = _cachedEasemobToken.token;
        _cachedEasemobToken = null;
        return { token };
      }
      // 优先使用 sessionToken 续期，无 sessionToken 时回退密码登录
      if (_sessionToken) {
        const resp = await fetch(`${APP_SERVER_BASE}/api/easemob/token`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${_sessionToken}` },
        });
        if (resp.ok) {
          const data = (await resp.json()) as { token: string };
          return { token: data.token };
        }
      }
      const res = await loginToAppServer(userId, passwordProvider());
      return { token: res.token };
    },
  });

  // 翻译插件优先走环信 SDK 原生翻译，未开通翻译服务时优雅回退示例译文方便演示
  demoKit.intercept(Ops.messageTranslate, async (input, next) => {
    try {
      return await next(input);
    } catch {
      const targetLang = input.targetLanguages[0] || 'zh-Hans';
      const orig = dataLayer.findMessageById(input.messageId);
      const sourceText = orig?.text ?? '';
      return {
        result: {
          messageId: input.messageId,
          languageCode: targetLang,
          translatedText: sourceText ? `[示例译文·${targetLang}] ${sourceText}` : '[示例译文]',
        },
      };
    }
  });

  // 宿主覆盖 contact.searchUser，对接 server-demo 真模糊搜索接口
  demoKit.override(Ops.contactSearchUser, async ({ keyword }) => {
    const items = await searchUsersFromAppServer(keyword);
    return { items };
  });

  // 宿主覆盖 message.report，真实调用 server-demo /api/messages/report 落盘业务侧举报
  demoKit.override(Ops.messageReport, async ({ messageId, tag, reason }) => {
    const orig = dataLayer.findMessageById(messageId);
    await reportMessageToAppServer({
      messageId,
      conversationId: orig?.conversationId ?? '',
      conversationType: orig?.conversationType ?? ConversationType.Single,
      tag,
      reason: reason ?? '',
    });
  });

  // 注册位置消息收发中间件与自定义地图卡片渲染器示范
  registerDemoLocationExtensions(demoKit);

  const adapter = createBuiltinAdapter(demoKit, dataLayer);
  demoKit.navAdapter = adapter;
  _dataLayer = dataLayer;
  _adapter = adapter;
  _initialized = true;

  return { kit: demoKit, dataLayer, adapter };
}

/** 通过 emkit 登录并预拉取会话、联系人与群组 */
export async function demoLogin(userId: string): Promise<void> {
  await loginKit(demoKit, userId);
  // 登录后将当前用户资料写回数据层（防止切换账号 clear() 后丢失本人昵称与头像）
  if (_currentProfile) {
    syncProfileToDataLayer(_currentProfile);
  }
  await Promise.allSettled([
    demoKit.run(Ops.conversationLoadList, {}),
    demoKit.run(Ops.contactLoadList, undefined as unknown as void),
    demoKit.run(Ops.groupLoadJoined, {}),
  ]);
}

/** 通过 emkit 登出并清理本地会话令牌 */
export async function demoLogout(): Promise<void> {
  _sessionToken = null;
  _cachedEasemobToken = null;
  _currentProfile = null;
  await logoutKit(demoKit);
}
