# @emkit/react-native 深度自定义与扩展指南

`@emkit/react-native` 采用“**五档 UI 定制 + 四档行为介入 + 插件化封装**”的分层扩展架构。宿主应用无需修改 UIKit 源码，即可按需完成从主题换肤到整页替换、消息拦截与自定义插件的全链路定制。

---

## 一、自定义能力速查表

### 1.1 五档 UI 自定义（由浅入深）

| 档位 | 目标 | 核心 API | 典型场景 |
| :---: | :--- | :--- | :--- |
| **第 1 档** | 品牌换肤（主题 Token） | `setupKit(..., { theme })` / `kit.configure({ theme })` | 修改主色（默认翡翠绿 `#0E8A78`）、气泡底色、背景与文字色 |
| **第 2 档** | 切换内置交互偏好 | `kit.configure({ messageMenuStyle, conversationActionTrigger })` | 长按菜单切换气泡/底部面板、会话列表切换长按/侧滑 |
| **第 3 档** | 增删改菜单动作项 | `kit.customizeActions(ActionListIds.*, customizer)` | 加号面板隐藏通话、追加业务入口、调整消息长按菜单顺序 |
| **第 4 档** | 替换呈现组件（Presenter） | `kit.resolveActions(listId, model, defaults)` + 自绘容器 | 宿主自绘动作弹窗/面板，点击时调用 `action.perform()` 复用业务逻辑 |
| **第 5 档** | 局部插槽 / 整页替换 | `kit.registerSlot(SlotIds.*, renderer)` / `kit.registerMessageRenderer(...)` / `flow.replace(...)` | 聊天页顶部横幅、气泡上下附注、自定义位置卡片、替换整页步骤 |

### 1.2 四档行为与数据介入（Op / Intent / Flow）

| 档位 | 核心 API | 作用 |
| :---: | :--- | :--- |
| **0 档（默认）** | 不配置 | 使用 UIKit 内置 SDK 调用、默认流程与内置页面 |
| **1 档（观察）** | `kit.on(Ops.*, (input, output) => ...)` | 旁路观察任意 Op 的入参与结果（埋点、同步业务状态） |
| **2 档（拦截）** | `kit.intercept(Ops.*, async (input, next) => ...)` | 洋葱式拦截：可修改入参、改写返回值、鉴权或取消执行 |
| **3 档（替换）** | `kit.override(Ops.*, async (input, ctx) => ...)` | 完全替换 Op 实现（如接入业务搜索、高德地图、原生相册/文件选择器） |

---

## 二、第 1–2 档：主题 Token 与内置交互配置

所有配置在 `setupKit` 或 `kit.configure` 中集中注入，不散落在全局静态变量里。

### 2.1 主题令牌（`KitThemeTokens`）

默认主题为翡翠绿设计体系（`DEFAULT_THEME_TOKENS`）：

| Token 字段 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `primaryColor` | `#0E8A78` | 品牌主色（翡翠绿） |
| `dangerColor` | `#E5484D` | 危险操作与未读红点色 |
| `backgroundColor` | `#F2F5F4` | 页面浅灰绿底色 |
| `surfaceColor` | `#FFFFFF` | 卡片、导航栏、输入框白底 |
| `borderColor` | `#E4E9E7` | 分割线与细边框 |
| `textPrimary` | `#16201E` | 深绿黑主正文 |
| `textSecondary` | `#7E8C88` | 辅助说明与时间文字 |
| `bubbleSelfBg` | `#0E8A78` | 己方消息气泡背景 |
| `bubbleSelfText` | `#FFFFFF` | 己方消息文字颜色 |
| `bubblePeerBg` | `#FFFFFF` | 对方消息气泡背景 |
| `bubblePeerText` | `#16201E` | 对方消息文字颜色 |
| `bubbleRadius` | `14` | 消息气泡圆角半径（单位 `pt`） |

### 2.2 集中配置示例

```ts
import { kit } from '@emkit/react-native';

kit.configure({
  // 第 1 档：按需覆盖部分主题 Token（未填写的保持翡翠绿默认值）
  theme: {
    primaryColor: '#2563EB',
    bubbleSelfBg: '#2563EB',
    backgroundColor: '#F3F6FC',
    borderColor: '#DCE5F5',
    bubbleRadius: 14,
  },
  // 第 2 档：切换内置交互呈现偏好
  messageMenuStyle: 'sheet',              // 'popover' | 'sheet'
  conversationActionTrigger: 'longPress', // 'longPress' | 'swipe'
});
```

#### 实拍效果对比（默认主题 vs 品牌深海蓝主题）

| 默认翡翠绿主题 | 第 1 档：品牌深海蓝 `#2563EB` + 14 圆角 |
| :---: | :---: |
| <img src="images/06_chat.png" width="260" alt="默认聊天页" /> | <img src="images/custom/custom_01_theme_brand.png" width="260" alt="品牌深海蓝主题聊天页" /> |

---

## 三、第 3–4 档：菜单动作定制与自定义呈现器

`@emkit/react-native` 将菜单交互拆解为 **动作（`EmActionItem`）**、**触发（Trigger）** 与 **呈现（Presenter）** 三件事，支持分开定制。

### 3.1 第 3 档：使用 `customizeActions` 增删改动作列表

常用动作列表标识由 `ActionListIds` 统一导出：
- `ActionListIds.composerPlus`（聊天页 4×2 加号面板）
- `ActionListIds.messageLongPress`（消息长按菜单）
- `ActionListIds.conversationLongPress` / `ActionListIds.conversationSwipe`
- `ActionListIds.chatHeaderActions` / `ActionListIds.userProfileActions` / `ActionListIds.groupDetailActions` / `ActionListIds.groupMemberActions`

```ts
import { Alert } from 'react-native';
import {
  ActionListIds,
  ComposerPlusActions,
  EmActionItem,
  KitEngine,
} from '@emkit/react-native';

export function customizeComposerPlus(kit: KitEngine): void {
  kit.customizeActions<{ conversationId: string }>(
    ActionListIds.composerPlus,
    (_ctx, model, defaults): EmActionItem[] => {
      // 1. 过滤掉暂不需要的入口（例如隐藏语音/视频通话）
      const filtered = defaults.filter(
        (item) =>
          item.id !== ComposerPlusActions.callAudio &&
          item.id !== ComposerPlusActions.callVideo,
      );

      // 2. 追加宿主业务专属动作（如“发送订单卡片”）
      return [
        ...filtered,
        {
          id: 'host.sendOrder',
          label: '发订单',
          icon: '🧾',
          style: 'primary',
          placement: 'grid',
          perform: () => {
            Alert.alert('发送订单', `当前会话：${model.conversationId}`);
          },
        },
      ];
    },
  );
}
```

#### 实拍效果对比（默认加号面板 vs 定制业务按钮）

| 默认 4×2 加号面板 | 第 3 档：隐藏音视频并追加「发订单」「发合同」 |
| :---: | :---: |
| <img src="images/08_chat_plus.png" width="260" alt="默认加号面板" /> | <img src="images/custom/custom_02_plus_actions.png" width="260" alt="定制业务按钮加号面板" /> |

### 3.2 第 4 档：替换呈现器（保留 UIKit 业务逻辑）

当宿主希望完全自绘弹窗或操作栏样式时，可调用 `kit.resolveActions(listId, model, defaults)` 获取经过插件与宿主定制后的最终 `EmActionItem[]`，宿主只负责绘制 UI，点击时直接调用 `item.perform()` 即可复用 UIKit 内置业务逻辑：

```tsx
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { EmActionItem, KitEngine } from '@emkit/react-native';

export function CustomActionBar({
  kit,
  listId,
  model,
  defaults,
}: {
  kit: KitEngine;
  listId: string;
  model: unknown;
  defaults: EmActionItem[];
}) {
  const items = kit.resolveActions(listId, model, defaults);
  return (
    <View style={{ flexDirection: 'row', gap: 12, padding: 8 }}>
      {items.map((item) => (
        <TouchableOpacity
          key={item.id}
          disabled={item.style === 'disabled'}
          onPress={() => void item.perform()}
        >
          <Text style={{ color: item.style === 'destructive' ? '#E5484D' : '#16201E' }}>
            {item.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
```

---

## 四、第 5 档：局部渲染插槽与整页替换

### 4.1 全局插槽（`kit.registerSlot`）

插槽渲染器签名为 `(ctx, model, defaultRender?) => React.ReactElement | null | undefined`。返回 `null` 或 `undefined` 时自动回退到默认实现，也可以在 `defaultRender?.()` 外包裹自定义容器（遵循 `header / item / footer` 局部包裹理念，容器层的点击、安全区与交互由 UIKit 负责）。

一期已开放的 `SlotIds`：

| `SlotIds` 常量 | 位置 | `model` 入参 |
| :--- | :--- | :--- |
| `SlotIds.chatBanner` | 聊天页顶部横幅（导航栏下方） | `{ conversationId, type }` |
| `SlotIds.messageBubbleTop` | 单条消息气泡上方（如群昵称/头衔） | `Message` |
| `SlotIds.messageBubbleBottom` | 单条消息气泡下方（如表情回应/译文） | `Message` |
| `SlotIds.messageStatus` | 消息状态区（可包裹 `defaultRender`） | `Message` |
| `SlotIds.composerTop` | 底部输入框上方（如引用预览、快捷回复条） | `{ conversationId, type }` |
| `SlotIds.composerBottom` | 底部输入框下方 | `{ conversationId, type }` |
| `SlotIds.conversationItemTrailing` | 会话列表项右侧扩展区 | `Conversation` |

```tsx
import React from 'react';
import { Text, View } from 'react-native';
import { KitEngine, Message, SlotIds } from '@emkit/react-native';

export function registerCustomSlots(kit: KitEngine): void {
  // 1. 聊天页顶部安全提示横幅
  kit.registerSlot(SlotIds.chatBanner, () => (
    <View style={{ backgroundColor: '#EAF6F3', paddingHorizontal: 14, paddingVertical: 8 }}>
      <Text style={{ fontSize: 12, color: '#0E8A78' }}>
        温馨提示：请勿轻信陌生人转账要求
      </Text>
    </View>
  ));

  // 2. 消息气泡下方展示“已阅标签”或附加信息（返回 null 表示该条消息不展示）
  kit.registerSlot<Message>(SlotIds.messageBubbleBottom, (_ctx, message) => {
    if (!message.ext?.tag) return null;
    return (
      <Text style={{ fontSize: 11, color: '#7E8C88', marginTop: 2 }}>
        #{message.ext.tag}
      </Text>
    );
  });
}
```

#### 实拍效果对比（默认聊天页 vs 局部插槽定制）

| 默认聊天页 | 第 5 档：`chatBanner` 横幅 + `messageBubbleBottom` 业务标签 |
| :---: | :---: |
| <img src="images/06_chat.png" width="260" alt="默认聊天页" /> | <img src="images/custom/custom_03_slots.png" width="260" alt="局部插槽效果聊天页" /> |

### 4.2 整页替换

如需替换某个流程中的内置页面，可通过以下任意方式完成：
- **模式 A（`BuiltinStackAdapter`）**：调用 `adapter.registerPage(PageIds.locationExample, factory)` 覆盖指定页面工厂。
- **模式 B（`react-navigation`）**：在流程中使用 `flow.replace(stepId, customStep)` 指向宿主自定义 Screen，并在自定义 Screen 内调用 `useKitPageResult` 回传结果。

---

## 五、消息管道中间件 + 全局消息渲染器（位置地图卡片完整案例）

`@emkit/react-native` 提供全局消息收发中间件管道（`useBeforeSend` / `useAfterReceive`）与全局消息渲染器注册表（`registerMessageRenderer`）：
- `useBeforeSend(fn)`：在消息发往 SDK 前执行，可修改消息（如补充 `ext` 扩展字段），返回 `null` 表示取消发送。
- `useAfterReceive(fn)`：在实时接收消息（`onMessagesReceived`）及拉取历史消息（`Ops.messageLoadHistory`）后统一执行，可改写或补全字段，返回 `null` 表示过滤该消息。
- `registerMessageRenderer(messageType, renderer)`：按 `MessageType`（或自定义类型）全局注册一次，聊天页会自动去除多余的默认气泡外框（frameless），直接呈现宿主卡片。

下面给出 **真实位置静态地图卡片收发双方向渲染** 的端到端完整代码（与 Demo 实际落地方式完全一致）：

### 5.1 自定义地图卡片组件（`LocationMapBubble.tsx`）

```tsx
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { EM_COLORS } from '@emkit/react-native';

export interface LocationMapBubbleProps {
  messageId: string;
  title: string;
  address: string;
  thumbnailUrl?: string;
}

/** 微信风位置静态地图卡片（发送方与接收方统一渲染） */
export default function LocationMapBubble({
  messageId,
  title,
  address,
  thumbnailUrl,
}: LocationMapBubbleProps): React.ReactElement {
  return (
    <View style={styles.card} testID={`location-card-${messageId}`}>
      <View style={styles.header}>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.address} numberOfLines={1}>
          {address}
        </Text>
      </View>

      {thumbnailUrl ? (
        <Image
          source={{ uri: thumbnailUrl }}
          style={styles.mapImage}
          resizeMode="cover"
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
  header: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8 },
  title: { fontSize: 14, fontWeight: '600', color: EM_COLORS.ink },
  address: { fontSize: 11.5, color: EM_COLORS.muted, marginTop: 2 },
  mapImage: { width: '100%', height: 110, backgroundColor: '#EDF3F1' },
  mapPlaceholder: {
    width: '100%',
    height: 110,
    backgroundColor: '#EDF3F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapPlaceholderText: { fontSize: 12, color: EM_COLORS.muted },
});
```

### 5.2 注册收发中间件 + 全局渲染器 + 点击查看详情（`locationExtensions.ts`）

```ts
import React from 'react';
import { Alert } from 'react-native';
import {
  KitEngine,
  Location,
  Message,
  MessageType,
  Ops,
} from '@emkit/react-native';
import LocationMapBubble from './LocationMapBubble';

/** 构造静态地图缩略图 URL（生产环境可替换为高德/腾讯/Mapbox 静态图服务） */
function buildStaticMapUrl(location: Location): string {
  const name = encodeURIComponent(location.name || '位置');
  return `https://your-map-server.example.com/api/static-map?lat=${location.latitude}&lng=${location.longitude}&name=${name}`;
}

/** 为位置消息统一补全 ext.thumbnailUrl（发送前写入 + 接收/历史消息兜底） */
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
      thumbnailUrl: buildStaticMapUrl(message.location),
    },
  };
}

/** 在 setupKit 之后调用，一次性完成位置消息全链路定制 */
export function registerLocationCardExtensions(kit: KitEngine): void {
  // 1. 发送前中间件：发往 SDK 前自动注入 ext.thumbnailUrl，确保对端收到即带缩略图地址
  kit.useBeforeSend((message) => ensureLocationThumbnailExt(message));

  // 2. 接收后中间件：兼容老版本/其他端发来的无 thumbnailUrl 位置消息，自动兜底补齐
  kit.useAfterReceive((message) => ensureLocationThumbnailExt(message));

  // 3. 全局消息渲染器：注册一次，收发双方聊天气泡自动切换为静态地图卡片（自动去外框）
  kit.registerMessageRenderer(MessageType.Location, (_ctx, message) => {
    if (!message.location) return null;
    const loc = message.location;
    const thumbnailUrl = message.ext?.thumbnailUrl || buildStaticMapUrl(loc);
    const fallbackAddr = `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`;

    return React.createElement(LocationMapBubble, {
      messageId: message.messageId || message.localId,
      title: loc.name || '位置',
      address: loc.address || fallbackAddr,
      thumbnailUrl,
    });
  });

  // 4. 覆盖位置点击查看操作：替代内置占位事件，打开地图详情或拉起外部导航
  kit.override(Ops.locationView, async ({ location }) => {
    Alert.alert(
      location.name || '位置详情',
      `${location.address || ''}\n(${location.latitude}, ${location.longitude})`,
    );
  });
}
```

#### 实拍效果对比（默认聊天页 vs 收发双方向自定义位置静态地图卡片）

| 默认聊天页 | 消息管道 + 全局渲染器（收发双方向位置地图卡片） |
| :---: | :---: |
| <img src="images/06_chat.png" width="260" alt="默认聊天页" /> | <img src="images/custom/custom_04_custom_renderer.png" width="260" alt="自定义位置静态地图卡片" /> |

---

## 六、Op 介入、路由改绑、流程编排与数据层写入

### 6.1 Op 四档介入（`on` / `intercept` / `override`）

```ts
import { KitEngine, Ops, User } from '@emkit/react-native';

export function setupOpHooks(kit: KitEngine): void {
  // 1. on：观察建群结果（不改变行为）
  kit.on(Ops.groupCreate, (input, output) => {
    console.log('建群成功:', input.name, 'groupId=', output.groupId);
  });

  // 2. intercept：洋葱式拦截（后注册的在最外层），可在发消息前做敏感词审核或加扩展字段
  kit.intercept(Ops.messageSend, async (input, next) => {
    if (input.message.text?.includes('违禁词')) {
      throw new Error('消息包含敏感内容，已取消发送');
    }
    // 调用 next 继续执行内层拦截器与真实 SDK 发送
    const output = await next(input);
    return output;
  });

  // 3. override：完全替换实现（例如对接业务服务器的用户模糊搜索）
  kit.override(Ops.contactSearchUser, async ({ keyword }) => {
    const resp = await fetch(`https://your-app-server.example.com/api/users/search?q=${encodeURIComponent(keyword)}`);
    const json = (await resp.json()) as { users: User[] };
    return { items: json.users };
  });
}
```

### 6.2 路由改绑（`kit.intents.bind`）

UIKit 内置页面不写死页面跳转，仅发出命名意图（`Intents.*`）。宿主随时可用 `kit.intents.bind` 接管任意点击跳转：

```ts
import { Intents, KitEngine } from '@emkit/react-native';

export function bindCustomRoutes(kit: KitEngine, openUserDetail: (uid: string) => void): void {
  kit.intents.bind(Intents.contactTap, ({ userId }) => {
    openUserDetail(userId);
  });
}
```

### 6.3 多步骤流程编排（`insertBefore` / `insertAfter` / `replace` / `remove`）

所有多步骤业务（建群、拉人、踢人、删好友、发位置、发名片等）都声明为 `EmFlow`，每个步骤拥有公开且稳定的步骤 ID（如 `GroupCreateFlowSteps.selectMembers`、`fillInfo`、`create`、`openChat`）。找不到步骤 ID 时会直接抛错，不静默跳过。

```ts
import {
  FlowNames,
  GroupCreateFlowData,
  GroupCreateFlowSteps,
  KitEngine,
  StepResult,
} from '@emkit/react-native';

export function customizeGroupCreateFlow(kit: KitEngine): void {
  const flow = kit.flows.get(FlowNames.groupCreateFlow);
  if (!flow) return;

  // 在 create 步骤之前插入业务风控/实名校验步骤
  flow.insertBefore(GroupCreateFlowSteps.create, {
    id: 'host.verifyGroupQuota',
    async run(ctx) {
      const data = ctx.data as GroupCreateFlowData;
      if (data.memberIds.length > 50) {
        return StepResult.cancel();
      }
      return StepResult.ok(true);
    },
  });

  // 也可以按需调用：
  // flow.insertAfter(GroupCreateFlowSteps.create, syncBusinessServerStep);
  // flow.replace(GroupCreateFlowSteps.fillInfo, customGroupInfoStep);
  // flow.remove(GroupCreateFlowSteps.openChat);
}
```

### 6.4 宿主自定义页面接入流程（`presentPage` + `useKitPageResult`）

在流程步骤中通过 `kit.presentPage<T>(pageId, params, ctx.sessionId)` 推入宿主自定义页面；在 `react-navigation` 模式下，宿主页面只需调用 `useKitPageResult<T>(kit, route, navigation)` 即可自动接管正常返回（`complete(value)`）与所有系统返回手势/按键（`back()`）：

```tsx
import React from 'react';
import { Button, View } from 'react-native';
import { KitEngine, KitRouteParams, NavObject, useKitPageResult } from '@emkit/react-native';

export function HostGroupVerifyScreen({
  kit,
  route,
  navigation,
}: {
  kit: KitEngine;
  route: { params: KitRouteParams };
  navigation: NavObject;
}) {
  const { complete, back } = useKitPageResult<boolean>(kit, route, navigation);

  return (
    <View style={{ flex: 1, justifyContent: 'center', gap: 12, padding: 24 }}>
      <Button title="校验通过，继续建群" onPress={() => complete(true)} />
      <Button title="返回上一步" onPress={back} />
    </View>
  );
}
```

### 6.5 主动写入内存数据层（`dataLayer.upsertUsers`）

当业务层从自有接口获取到最新用户昵称或头像时，可直接向 `DataLayer` 幂等写入，所有订阅了用户资料的会话列表、聊天页与通讯录将实时刷新：

```ts
import { getDataLayer } from '@emkit/react-native/sdk';
import { KitEngine } from '@emkit/react-native';

export function syncProfilesToDataLayer(kit: KitEngine): void {
  const dataLayer = getDataLayer(kit);
  dataLayer.upsertUsers([
    {
      userId: 'bob',
      nickname: '张三（产品经理）',
      avatarUrl: 'https://cdn.example.com/avatars/bob.png',
    },
  ]);
}
```

---

## 七、插件开发与冲突治理（`EmPlugin`）

`@emkit/react-native` 将新功能（如高德地图、第三方媒体选择器、翻译、表情回应）封装为标准插件 `EmPlugin`，通过 `setupKit(engine, client, { plugins: [...] })` **显式注入**，不做运行时自动扫描。

### 7.1 加载顺序与所有权冲突规则

1. **加载顺序**：`kit 内置插件（BuiltinPluginIds.*）` → `宿主传入的 plugins（按数组顺序）` → `宿主在 setupKit 之后直接注册的 intercept / override / customizeActions`（宿主配置永远优先级最高）。
2. **所有权校验**：每个 `Op` 和 `MessageRenderer` 只能有一个所有者（`register` 和 `override` 均计入所有权）：
   - 第三方插件替换**内置插件**（如 `BuiltinPluginIds.location`）属于正常场景，**不会报冲突**。
   - 两个非内置插件注册或覆盖同一个 Op / 消息渲染器时，`setupKit` 阶段会**立即抛错并指出冲突双方**；如需显式替换，请在后加载插件中声明 `replaces: ['<被替换插件id>']`。
3. **依赖与完整性检查**：
   - 插件可通过 `requires: { kitVersion: '>=0.2.0', plugins: ['other.plugin'] }` 声明依赖，缺失时在安装阶段直接报错。
   - 全部插件安装完成后可调用 `kit.validateRequiredOps()` 提前校验所有流程步骤的 `requiredOps` 是否齐全。

### 7.2 编写自定义地图插件替换内置位置插件

```ts
import {
  BuiltinPluginIds,
  EmPlugin,
  Location,
  Ops,
} from '@emkit/react-native';

export interface AMapPluginOptions {
  apiKey: string;
  pickLocation: () => Promise<Location>;
  openLocationDetail: (location: Location) => Promise<void>;
}

/** 工厂函数：将高德地图选点与查看封装为标准 emkit 插件 */
export function createAMapPlugin(options: AMapPluginOptions): EmPlugin {
  return {
    id: 'com.example.emkit.amap',
    version: '1.0.0',
    // 显式声明替换内置位置插件（内置插件默认允许替换，写明 replaces 更具可读性）
    replaces: [BuiltinPluginIds.location],
    requires: {
      kitVersion: '>=0.2.0',
    },
    install(api) {
      // 替换位置选择操作（计入所有权）
      api.override(Ops.locationPick, async () => {
        const location = await options.pickLocation();
        return { location };
      });

      // 替换位置详情查看操作
      api.override(Ops.locationView, async ({ location }) => {
        await options.openLocationDetail(location);
      });
    },
    onLogin(userId) {
      console.log(`[AMapPlugin] 初始化用户 ${userId} 地图会话，key=${options.apiKey}`);
    },
    onLogout() {
      console.log('[AMapPlugin] 清理地图插件缓存');
    },
  };
}
```

在 `setupKit` 时显式注入插件：

```ts
import { ChatClient } from 'react-native-chat-sdk';
import { KitEngine } from '@emkit/react-native';
import { setupKit } from '@emkit/react-native/sdk';
import { createAMapPlugin } from './amapPlugin';

const engine = new KitEngine();
const dataLayer = setupKit(engine, ChatClient.getInstance(), {
  tokenProvider: async (userId) => ({ token: await fetchToken(userId) }),
  plugins: [
    createAMapPlugin({
      apiKey: 'your-amap-key',
      pickLocation: async () => ({
        latitude: 39.908722,
        longitude: 116.397499,
        name: '天安门广场',
        address: '北京市东城区东长安街',
      }),
      openLocationDetail: async (loc) => {
        console.log('打开高德地图查看:', loc);
      },
    }),
  ],
});

// 可选：在启动阶段校验所有流程依赖的 Op 均已就绪
engine.validateRequiredOps();
```

---

## 八、二期内置插件与 3 个独立外部插件包接入（v0.3.0）

### 8.1 二期 5 个内置插件（默认随 `setupKit` 自动加载）

以下 5 个二期能力均以 `isBuiltin: true` 插件形态默认安装，宿主可通过 `replaces: [BuiltinPluginIds.*]` 自由替换：

- `builtin.quote`：引用回复（`composer.top` 预览条 + `beforeSend` 写 `ext.msgQuote` + `message.bubbleTop` 引用块点击回跳高亮）
- `builtin.edit`：己方文本消息编辑（编辑弹窗 + `Ops.messageEdit` + `message.status`「已编辑」标注）
- `builtin.pin`：消息置顶（`chat.banner` 置顶横幅 + `PinnedMessagesPage`）
- `builtin.forward`：单条转发、多选工具栏（逐条转发 / 合并转发 / 批量删除）+ 合并转发卡片渲染器 + `ForwardTargetPage` + `CombineDetailPage`
- `builtin.report`：消息举报（`ReportMessagePage` + `message.reportFlow`）

### 8.2 显式注入 3 个独立外部插件包

`packages/` 下提供 3 个独立插件包，仅在宿主显式安装并传入 `plugins` 时才生效，不污染根包体积：

```ts
import { ChatClient } from 'react-native-chat-sdk';
import { KitEngine, Ops } from '@emkit/react-native';
import { setupKit } from '@emkit/react-native/sdk';
import { createReactionPlugin } from '@emkit/react-native-reaction';
import { createThreadPlugin } from '@emkit/react-native-thread';
import { createTranslatePlugin } from '@emkit/react-native-translate';

const engine = new KitEngine();
const dataLayer = setupKit(engine, ChatClient.getInstance(), {
  tokenProvider: async (userId) => ({ token: await fetchToken(userId) }),
  plugins: [
    createReactionPlugin({ quickEmojis: ['👍', '❤️', '😂', '😮', '😢', '🙏'] }),
    createThreadPlugin(),
    createTranslatePlugin({
      defaultTargetLang: 'zh-Hans',
      // 可选：传入自定义翻译服务；不传时默认调用环信 5.x SDK 原生翻译
      // translateProvider: async (text, targetLang) => myTranslateApi(text, targetLang),
    }),
  ],
});
```

> 提示：同一插槽（如 `SlotIds.messageBubbleBottom`）支持多个插件按注册顺序叠加渲染，表情回应胶囊、话题入口条与译文卡片可同时共存而不互相覆盖。
