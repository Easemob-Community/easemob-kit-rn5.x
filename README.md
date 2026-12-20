# @emkit/react-native — 环信 UIKit 5.x（React Native）

`@emkit/react-native` 是基于环信官方 `react-native-chat-sdk`（5.x）从头自研的 React Native IM 组件库（当前版本 `0.3.0`，已完成一期核心会话/单群聊/通讯录及二期消息增强与 3 个独立外部插件包），面向第三方开发者提供开箱即用的完整界面及高度可扩展的底层引擎。

---

## 一、分层边界与一期能力清单

### 1.1 分层边界（SDK → UIKit → 宿主 App）

`@emkit/react-native` 严格保持单向依赖，不内置业务 Demo 逻辑，也不发起任何业务 AppServer 请求：

```text
react-native-chat-sdk (5.x)  ──▶  @emkit/react-native (UIKit)  ──▶  宿主 App / Demo
        底层 IM 通信                  内存数据层 + 引擎 + 页面             AppServer / 账号 / Token / 业务定制
```

- **初始化分工**：宿主 App 直接用 AppKey 初始化 `ChatClient`（推送、私有化地址、日志级别等全部参数由宿主控制）；随后通过 `setupKit(engine, client, config)` 接入 UIKit。
- **外部能力回调**：Token 获取与自动续期通过 `tokenProvider` 向宿主索取；用户昵称与头像通过 `userProvider` 批量提供。
- **数据层统一维护**：所有会话、消息窗口、联系人、好友申请、群组、群成员与用户资料由 `DataLayer` 按主键幂等维护；宿主可通过 `intercept` / `override` 截断任意 SDK 操作，也可通过 `dataLayer.upsertUsers(...)` 主动补齐资料。
- **反馈与业务解耦**：UIKit 不直接弹出 Toast/Alert，而是通过 `EventNames.feedback`、`EventNames.featureUnavailable`、`EventNames.featureCustom`、`flow.*` 等事件通知宿主统一呈现。

### 1.2 一期核心能力与亮点

| 模块 | 核心能力 |
| :--- | :--- |
| **零强制第三方 UI/导航依赖** | 不强依赖 `react-native-vector-icons`、`react-native-svg` 或 `react-navigation`；内置纯 View 矢量风格导航栏 `EmNavBar` 与单色圆形线框图标（`EmBackIcon`、`EmMoreIcon`、`EmVoiceIcon`、`EmKeyboardIcon`、`EmEmojiIcon`、`EmPlusIcon`），真机与 Web 渲染一致。 |
| **会话列表（`ConversationListPage`）** | 顶部搜索框、圆角彩色头像 `EmAvatar`、置顶浅绿底高亮、未读红点、最后消息富文本预览、长按菜单（置顶/取消置顶、标为已读、删除二次确认）。 |
| **聊天页（`ChatPage`）** | 翡翠绿设计体系（主色 `#0E8A78`）、居中时间分组条（间隔 >5 分钟自动聚合）、键盘避让与手势收起、多行输入底对齐、快捷表情面板、4×2 分页加号面板 `ComposerPlusPanel`、长按消息菜单（复制/撤回/删除及后续期占位入口）。 |
| **7 类一期消息 & 微信风双进度** | 支持文字、图片、语音、视频、文件、位置、个人名片；图片/视频/文件/语音统一支持**上传与下载双进度**实时渲染（图片进度蒙层、视频三态圆环进度、文件卡片收发方差异文案+翡翠绿进度条、语音声波律动动画）。 |
| **通讯录与拼音索引（`ContactListPage`）** | 零依赖中文拼音首字母与 `A–Z / #` 分组工具（支持常用多音姓氏）；右侧竖排 `A–Z #` 侧滑索引栏（点击 + `PanResponder` 连续滑动定位 + 屏幕中央大号字母气泡提示）；内置「新的朋友」（带红点）与「我的群聊」入口。 |
| **好友与群组闭环** | 添加好友（`AddContactPage`，可 `override(Ops.contactSearchUser, ...)` 接入业务模糊搜索）、好友申请审批（`ContactRequestListPage`）、多选建群（`CreateGroupPage`）、群列表（`GroupListPage`）、群详情（`GroupDetailPage`）、群成员（`GroupMemberListPage`）、退群/解散/删好友二次确认。 |
| **二期 5 个内置增强插件（默认加载）** | 引用回复（`builtin.quote`：输入框预览条 + `ext.msgQuote` + 气泡顶引用块点击回跳高亮）、文本编辑（`builtin.edit`：己方编辑弹窗 + 「已编辑」标注）、消息置顶（`builtin.pin`：`chat.banner` 置顶横幅 + `PinnedMessagesPage`）、单条/多选/合并转发（`builtin.forward`：复选框工具栏 + 合并卡片 + `ForwardTargetPage` + `CombineDetailPage`）、消息举报（`builtin.report`：`ReportMessagePage` + 举报流程），均支持宿主 `replaces` 替换。 |
| **二期 3 个独立外部插件包（`packages/`）** | 按需安装的独立包，根包 `.tgz` 零污染：`@emkit/react-native-reaction`（快捷表情栏 + 回应胶囊 + 成员详情弹窗）、`@emkit/react-native-thread`（群消息话题入口条 + 群详情「群话题」入口 + `ThreadListPage` + `ThreadChatPage`）、`@emkit/react-native-translate`（支持 `translateProvider` 接管或默认 SDK 翻译 + 气泡下方可收起译文卡片）。 |
| **后续期入口预留** | 语音/视频通话、快捷回复、语音转文字等入口保留占位；点击时统一派发 `EventNames.featureUnavailable` 事件，由宿主统一提示（如“下期见”）。 |

---

## 二、界面样式实拍展示

以下为基于 `@emkit/react-native` 搭建的真实移动端界面效果（翡翠绿 `#0E8A78` 视觉体系）：

| 登录 / 注册（宿主示范） | 添加好友（`AddContactPage`） | 通讯录（`ContactListPage`） |
| :---: | :---: | :---: |
| <img src="./docs/images/01_login.png" width="220" alt="登录与注册页" /> | <img src="./docs/images/02_add_contact.png" width="220" alt="添加好友页" /> | <img src="./docs/images/03_contacts.png" width="220" alt="通讯录与拼音索引" /> |
| 宿主账号登录与注册闭环 | 真模糊搜索用户与附言发送申请 | 中文拼音 A–Z 分组与右侧侧滑索引栏 |

| 我的群聊（`GroupListPage`） | 会话列表（`ConversationListPage`） | 单聊 / 群聊（`ChatPage`） |
| :---: | :---: | :---: |
| <img src="./docs/images/04_groups.png" width="220" alt="我的群聊列表" /> | <img src="./docs/images/05_conversations.png" width="220" alt="会话列表页" /> | <img src="./docs/images/06_chat.png" width="220" alt="聊天页" /> |
| 已加入群组列表与快捷进入群聊 | 搜索、置顶高亮、未读红点与消息预览 | 居中时间条、纯 View 导航栏与单色输入栏 |

| 群详情（`GroupDetailPage`） | 聊天加号面板（`ComposerPlusPanel`） | 富媒体与自定义卡片气泡 |
| :---: | :---: | :---: |
| <img src="./docs/images/07_group_detail.png" width="220" alt="群详情页" /> | <img src="./docs/images/08_chat_plus.png" width="220" alt="加号功能面板" /> | <img src="./docs/images/09_rich_messages.png" width="220" alt="富媒体消息气泡" /> |
| 群信息、成员管理与危险操作二次确认 | 4×2 图标卡片分页网格（含后续期入口） | 图片、视频、文件、语音及自定义地图卡片 |

| [二期] 高阶消息综合态 | [二期] 多选与批量转发 | [二期] 合并转发详情页 |
| :---: | :---: | :---: |
| <img src="./docs/images/10_phase2_chat.png" width="220" alt="二期高阶消息综合态" /> | <img src="./docs/images/11_phase2_multiselect.png" width="220" alt="二期多选模式" /> | <img src="./docs/images/12_phase2_combine_detail.png" width="220" alt="二期合并转发详情页" /> |
| 置顶横幅、引用回复、已编辑标注、表情回应胶囊、译文卡片、群话题入口与合并转发卡片 | 左侧复选框勾选态与底部逐条转发 / 合并转发 / 批量删除工具栏 | `CombineDetailPage` 完整呈现合并聊天记录子消息 |

---

## 三、环境与依赖要求

- **React**：`>= 18.2.0`
- **React Native**：`>= 0.73.0`（已在 RN 0.76.x / Hermes 环境下验证）
- **TypeScript**：`>= 5.0`（推荐）
- **环信 SDK（`peerDependencies`）**：`react-native-chat-sdk` `^5.0.0`（由宿主自行从 npm 安装，UIKit 不内联原生 SDK）
- **可选导航库**：如需使用模式 B 接入宿主路由，需宿主已安装 `@react-navigation/native` 及 `@react-navigation/native-stack`（或 `@react-navigation/stack`）

---

## 四、安装与集成方式

`@emkit/react-native` **不发布到 npm 公共仓库**，支持以下两种官方集成方式：

### 4.1 安装 `peerDependencies`（环信 5.x SDK）

```bash
npm install react-native-chat-sdk@^5.1.0
# iOS 端执行 CocoaPods 同步
cd ios && pod install && cd ..
```

### 4.2 方式一：GitHub Release `.tgz` 离线包集成（推荐）

前往本仓库 GitHub Releases 页面，下载对应 SemVer 版本（例如 `0.2.6`，Tag 不带 `v` 前缀）附带的 `emkit-react-native-0.2.6.tgz` 产物，并在宿主项目中安装：

```bash
npm install ./vendor/emkit-react-native-0.2.6.tgz
```

或在 `package.json` 中直接指定 Release 压缩包地址：

```json
{
  "dependencies": {
    "react-native-chat-sdk": "^5.1.0",
    "@emkit/react-native": "file:./vendor/emkit-react-native-0.2.6.tgz"
  }
}
```

### 4.3 方式二：本地源码路径集成（联调 / 二次开发）

将本仓库作为本地目录或 Git Submodule 引入，在宿主 `package.json` 中声明相对路径依赖：

```json
{
  "dependencies": {
    "react-native-chat-sdk": "^5.1.0",
    "@emkit/react-native": "file:../easemob-uikit-rn5.x"
  }
}
```

> **提示（Metro 打包配置）**：使用本地相对路径链接外部目录时，请在宿主项目的 `metro.config.js` 中把 `easemob-uikit-rn5.x` 加入 `watchFolders`，并在 `resolver.nodeModulesPaths` 中优先解析宿主自身的 `node_modules`，避免出现两份 `react` / `react-native` 实例。

### 4.4 两个导出入口说明

- `@emkit/react-native`：核心引擎 `KitEngine`、UI 组件与页面、导航适配器、数据层 `DataLayer`、插件协议与 Catalog 常量（**不直接导入原生 `react-native-chat-sdk`**，便于在纯 JS/Jest 单元测试环境中引用）。
- `@emkit/react-native/sdk`：原生 SDK 适配入口，导出 `setupKit`、`loginKit`、`logoutKit`、`getDataLayer`、`sdkMsgToKit` 与 `KitSdkConfig`。

---

## 五、5 分钟快速上手

下面以完整可运行的 TypeScript 代码演示：**初始化环信 5.x SDK → `setupKit` 接入 UIKit → 注入 `tokenProvider` 与 `userProvider` → `loginKit` 登录并拉取基础数据**。

### 5.1 初始化服务模块（`src/imService.ts`）

```ts
import { ChatClient, ChatOptions } from 'react-native-chat-sdk';
import {
  BuiltinStackAdapter,
  createBuiltinAdapter,
  DataLayer,
  KitEngine,
  Ops,
  User,
} from '@emkit/react-native';
import {
  loginKit,
  logoutKit,
  setupKit,
} from '@emkit/react-native/sdk';

/** 宿主全局持有的 Kit 引擎实例（也可直接使用包导出的默认单例 kit） */
export const appKit = new KitEngine();

let dataLayerRef: DataLayer | null = null;
let stackAdapterRef: BuiltinStackAdapter | null = null;

/** 第一步：初始化环信 5.x SDK 并接入 @emkit/react-native */
export async function initImKit(): Promise<{
  kit: KitEngine;
  dataLayer: DataLayer;
  adapter: BuiltinStackAdapter;
}> {
  if (dataLayerRef && stackAdapterRef) {
    return { kit: appKit, dataLayer: dataLayerRef, adapter: stackAdapterRef };
  }

  // 1. 宿主自行初始化环信 5.x ChatClient（AppKey 与 SDK 参数由宿主全权控制）
  const client = ChatClient.getInstance();
  await client.init(
    ChatOptions.withAppKey({
      appKey: 'your-org#your-app',
      autoLoadConversations: true,
    }),
  );

  // 2. 通过 setupKit 接入 UIKit，注入 tokenProvider 与 userProvider
  const dataLayer = setupKit(appKit, client, {
    // 登录及 token 即将过期（onTokenWillExpire）时自动回调续期
    tokenProvider: async (userId: string) => {
      const resp = await fetch('https://your-app-server.example.com/api/im/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const json = (await resp.json()) as { token: string };
      return { token: json.token };
    },

    // 按需批量提供用户昵称与头像（按群维度或全局维度）
    userProvider: async (userIds: string[], groupId?: string): Promise<User[]> => {
      const resp = await fetch('https://your-app-server.example.com/api/users/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userIds, groupId }),
      });
      const json = (await resp.json()) as { users: User[] };
      return json.users;
    },

    // 可选：主题与交互偏好配置
    theme: {
      primaryColor: '#0E8A78',
    },
    messageMenuStyle: 'sheet',
    conversationActionTrigger: 'longPress',
  });

  // 3. 挂载导航适配器（此处示例为模式 A：自带极薄栈；模式 B 见下一节）
  const adapter = createBuiltinAdapter(appKit, dataLayer);
  appKit.navAdapter = adapter;

  dataLayerRef = dataLayer;
  stackAdapterRef = adapter;
  return { kit: appKit, dataLayer, adapter };
}

/** 第二步：通过可拦截的 loginKit 登录并预拉取会话、联系人与群组 */
export async function loginIm(userId: string): Promise<void> {
  await loginKit(appKit, userId);
  await Promise.allSettled([
    appKit.run(Ops.conversationLoadList, {}),
    appKit.run(Ops.contactLoadList, undefined as unknown as void),
    appKit.run(Ops.groupLoadJoined, {}),
  ]);
}

/** 第三步：登出并清空当前用户的内存数据层（宿主注册的监听不会被清空） */
export async function logoutIm(): Promise<void> {
  await logoutKit(appKit);
}
```

> **直接登录兼容**：即使宿主绕过 `loginKit` 直接调用 `ChatClient.getInstance().loginWithToken(...)`，只要事先完成了 `setupKit`，UIKit 仍会通过 SDK 的连接与数据同步回调自动同步会话与消息。

---

## 六、两种导航接入模式详解

`@emkit/react-native` 核心逻辑不耦合任何导航库，仅通过 `EmNavAdapter` 接口（`pushPage` + `popAllFlowPages`）与平台路由交互，提供以下两种开箱即用的接入模式。

### 6.1 模式 A：零第三方导航库（`EmkitStackHost` + `BuiltinStackAdapter`）

适用于**不引入 `react-navigation`** 或希望将 IM 作为局部子模块快速嵌入的项目：

- `createBuiltinAdapter(kit, dataLayer)` 自动注册全部一期内置流程页（`userProfile`、`requestCompose`、`memberSelect`、`contactPick`、`groupInfoForm`、`locationExample`、`confirmDialog` 等）。
- `<EmkitStackHost kit={kit} adapter={adapter}>` 作为根容器包裹业务界面，以绝对定位层管理 kit 内部流程栈，并自动接管 Android 硬件返回键 `BackHandler`（仅当内部栈非空时消费返回事件，栈空时自动透传给宿主）。
- 所有二级页面默认渲染统一纯 View 顶部导航栏 `EmNavBar`（52pt 高度、深色 `<` 返回箭头、居中粗体标题、右侧 `•••` 更多图标）。

```tsx
import React, { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native';
import {
  BuiltinStackAdapter,
  ChatPage,
  ConversationListPage,
  ConversationType,
  DataLayer,
  EmkitStackHost,
  Intents,
} from '@emkit/react-native';
import { appKit, initImKit, loginIm } from './src/imService';

export default function App() {
  const [ctx, setCtx] = useState<{ dataLayer: DataLayer; adapter: BuiltinStackAdapter } | null>(null);
  const [activeChat, setActiveChat] = useState<{
    conversationId: string;
    type: ConversationType;
  } | null>(null);

  useEffect(() => {
    void initImKit().then(async ({ dataLayer, adapter }) => {
      // 绑定会话点击意图 → 打开聊天页
      appKit.intents.bind(Intents.conversationTap, ({ conversationId, type }) => {
        setActiveChat({ conversationId, type });
      });

      await loginIm('alice');
      setCtx({ dataLayer, adapter });
    });
  }, []);

  if (!ctx) return null;

  return (
    <SafeAreaView style={{ flex: 1 }}>
      {/* EmkitStackHost 自动承载位置选择、确认弹窗、选人等流程页及 Android 硬件返回 */}
      <EmkitStackHost kit={appKit} adapter={ctx.adapter}>
        {activeChat ? (
          <ChatPage
            kit={appKit}
            dataLayer={ctx.dataLayer}
            conversationId={activeChat.conversationId}
            conversationType={activeChat.type}
            currentUserId="alice"
            onBack={() => setActiveChat(null)}
          />
        ) : (
          <ConversationListPage kit={appKit} dataLayer={ctx.dataLayer} />
        )}
      </EmkitStackHost>
    </SafeAreaView>
  );
}
```

### 6.2 模式 B：接入 `react-navigation`（主流宿主推荐）

适用于已使用 `@react-navigation/native` + `@react-navigation/native-stack`（或 `@react-navigation/stack`）的宿主应用。该模式下，所有 UIKit 页面都成为宿主原生的 Stack Screen，完整保留 iOS 侧滑返回、转场动画、深度链接与路由埋点：

1. 使用 `createNavigationContainerRef()` 创建导航引用，并绑定 `appKit.navAdapter = new ReactNavigationAdapter(navRef)`。
2. 在 `<Stack.Navigator>` 中调用 `registerEmkitScreens(Stack, appKit, dataLayer)` **一次性注册全部 UIKit 页面**（后续 UIKit 新增页面时宿主无需修改路由表）。
3. **避免双导航栏**：
   - 若使用 UIKit 内置 `EmNavBar`（推荐，六端视觉统一）：在 `<Stack.Navigator screenOptions={{ headerShown: false }}>` 关闭原生导航栏。
   - 若希望使用 `react-navigation` 的原生 Header：向页面组件（如 `ChatPage`）传入 `showHeader={false}` 隐藏 `EmNavBar`，即可无缝避免双顶部栏。
4. 返回检测由 `useKitPageResult` 统一通过 `navigation.addListener('beforeRemove', ...)` 捕获，单点覆盖硬件返回键、iOS 侧滑手势、标题栏返回按钮与 `navigation.goBack()`。

```tsx
import React, { useEffect, useState } from 'react';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  ChatPage,
  ConversationListPage,
  ConversationType,
  DataLayer,
  Intents,
  PageIds,
  ReactNavigationAdapter,
  registerEmkitScreens,
} from '@emkit/react-native';
import { appKit, initImKit, loginIm } from './src/imService';

const Stack = createNativeStackNavigator();
const navRef = createNavigationContainerRef<Record<string, object | undefined>>();

export default function App() {
  const [dataLayer, setDataLayer] = useState<DataLayer | null>(null);

  useEffect(() => {
    void initImKit().then(async ({ dataLayer: dl }) => {
      // 切换为 ReactNavigationAdapter
      appKit.navAdapter = new ReactNavigationAdapter(navRef as never);

      // 将意图绑定到宿主导航跳转
      appKit.intents.bind(Intents.conversationTap, ({ conversationId, type }) => {
        navRef.current?.navigate(PageIds.chat as never, { conversationId, type } as never);
      });

      await loginIm('alice');
      setDataLayer(dl);
    });
  }, []);

  if (!dataLayer) return null;

  return (
    <NavigationContainer ref={navRef}>
      {/* 推荐：使用 UIKit 统一 EmNavBar，关闭原生 Header 避免双栏 */}
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home">
          {() => <ConversationListPage kit={appKit} dataLayer={dataLayer} />}
        </Stack.Screen>

        {/* 一行代码注册全部 emkit 一期页面（chat / userProfile / memberSelect / locationExample 等） */}
        {registerEmkitScreens(Stack, appKit, dataLayer)}

        {/* 如果某页面希望改用 react-navigation 原生 Header，可单独声明并传 showHeader={false} */}
        <Stack.Screen
          name="CustomNativeHeaderChat"
          options={{ headerShown: true, title: '聊天' }}
        >
          {({ route, navigation }: any) => (
            <ChatPage
              kit={appKit}
              dataLayer={dataLayer}
              conversationId={route.params.conversationId}
              conversationType={route.params.type ?? ConversationType.Single}
              showHeader={false}
              onBack={() => navigation.goBack()}
            />
          )}
        </Stack.Screen>
      </Stack.Navigator>
    </NavigationContainer>
  );
}
```

---

## 七、事件监听与宿主反馈

UIKit 不直接弹窗，宿主通过 `kit.onKitEvent(eventName, cb)` 与 `kit.onFlowEvent(...)` 订阅所有反馈、后续期占位、流程结果及附件传输进度事件。**登出时 UIKit 不会清空宿主注册的监听**，请宿主按组件生命周期自行调用返回的取消订阅函数。

```ts
import { Alert } from 'react-native';
import {
  ATTACHMENT_DOWNLOAD_PROGRESS_EVENT,
  ATTACHMENT_UPLOAD_PROGRESS_EVENT,
  EventNames,
} from '@emkit/react-native';
import { appKit } from './src/imService';

// 1. 后续期功能入口被点击（如转发、翻译、音视频通话）→ 宿主统一提示“下期见”
const unsubUnavailable = appKit.onKitEvent(EventNames.featureUnavailable, (payload) => {
  const { feature } = payload as { feature?: string };
  Alert.alert('下期见', `功能「${feature ?? ''}」暂未开放，敬请期待。`);
});

// 2. 需宿主接入原生能力（相册/拍摄/视频/文件/录音/地图详情）的默认占位事件
const unsubCustom = appKit.onKitEvent(EventNames.featureCustom, (payload) => {
  const { actionId } = payload as { actionId?: string };
  Alert.alert('提示', `请通过 override 接入「${actionId ?? ''}」的原生实现。`);
});

// 3. 通用提示反馈（如复制成功、撤回/删除失败等）
const unsubFeedback = appKit.onKitEvent(EventNames.feedback, (payload) => {
  const { message } = payload as { message?: string };
  if (message) Alert.alert('提示', message);
});

// 4. 流程生命周期事件（flow.completed / flow.cancelled / flow.failed）
appKit.onFlowEvent('flow.completed', ({ flowName, sessionId, output }) => {
  console.log('[Flow 完成]', flowName, sessionId, output);
});
appKit.onFlowEvent('flow.cancelled', ({ flowName, sessionId }) => {
  console.log('[Flow 取消]', flowName, sessionId);
});
appKit.onFlowEvent('flow.failed', ({ flowName, error }) => {
  console.warn('[Flow 失败]', flowName, error.message);
});

// 5. 附件上传 / 下载实时进度事件（ChatPage 内部已自动订阅，宿主亦可旁路监听）
const unsubUpload = appKit.onKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, (payload) => {
  const { messageId, localId, progress } = payload as {
    messageId?: string;
    localId?: string;
    progress?: number | null; // 0~100；上传完成或失败时为 null
  };
  console.log('[附件上传进度]', messageId ?? localId, progress);
});

const unsubDownload = appKit.onKitEvent(ATTACHMENT_DOWNLOAD_PROGRESS_EVENT, (payload) => {
  const { messageId, progress } = payload as {
    messageId?: string;
    progress?: number; // 0~100
  };
  console.log('[附件下载进度]', messageId, progress);
});

// 卸载时按需取消订阅
// unsubUnavailable(); unsubCustom(); unsubFeedback(); unsubUpload(); unsubDownload();
```

---

## 八、运行本仓库 Demo 与配套 AppServer

本仓库的 `demo/` 目录内置了完整的 React Native 集成示范工程（原 `rn-demo`），直接通过 `"@emkit/react-native": "file:.."` 依赖当前仓库源码，用于展示与验证账号登录/注册、Token 自动续期、资料同步、用户模糊搜索、7 类消息及自定义位置地图卡片的完整接入方式。

> **说明**：根 `package.json` 的 `"files"` 字段仅包含 `["src", "CHANGELOG.md", "README.md"]`，`demo/` 不会被打入发布的 `.tgz` 产物中。

### 8.1 配套服务端：AppServer（`server-demo`）

`@emkit/react-native` 严格遵守分层边界，不直接请求业务服务端。Demo 的账号注册/登录、Token 签发等业务能力由配套开源服务端仓库提供：

- **仓库地址**：[`https://github.com/Easemob-Community/server-demo`](https://github.com/Easemob-Community/server-demo)
- **提供的核心能力**：
  - 业务账号注册与登录（`POST /api/register`、`POST /api/login`），自动在环信侧创建对应 IM 用户并返回 JWT；
  - 环信 User Token 签发与续期（`POST /api/im/token`），供 Demo 的 `tokenProvider` 调用；
  - 用户资料查询与修改（`GET /api/me`、`PATCH /api/me`、`POST /api/users/batch`），供 Demo 的 `userProvider` 与「我的」页面使用；
  - 业务侧用户模糊搜索（`GET /api/users/search`），供 Demo 通过 `override(Ops.contactSearchUser, ...)` 接入「添加好友」；
  - 位置消息静态地图缩略图（`GET /api/mock-map`），供 Demo 位置地图卡片扩展点示范使用。

**3 步本地启动 AppServer**：

```bash
# 1. 克隆配套服务端仓库并安装依赖（需 Node.js >= 20）
git clone https://github.com/Easemob-Community/server-demo.git
cd server-demo && npm install

# 2. 复制环境变量模板并填写环信控制台的 AppKey / Client ID / Client Secret 等配置
cp .env.example .env

# 3. 启动本地服务（默认监听 http://localhost:3000）
npm run dev
```

> **提示**：请勿将包含 `EASEMOB_CLIENT_ID` / `EASEMOB_CLIENT_SECRET` 的 `.env` 提交到代码仓库，也不要在任何客户端代码中硬编码服务端密钥。

### 8.2 安装、验证与运行 `demo/`

1. **检查 Demo 配置**：确认 [`demo/src/easemobConfig.ts`](./demo/src/easemobConfig.ts) 中的 `EASEMOB_APP_KEY` 与 `server-demo` 保持一致；`APP_SERVER_BASE` 默认在 iOS / 本地单测指向 `http://localhost:3000`，在 Android 模拟器指向 `http://10.0.2.2:3000`。
2. **安装依赖并运行类型检查与单测**：

```bash
# 先确保仓库根目录依赖已安装（Demo 单测复用根目录 Jest 环境）
npm install

# 安装 Demo 依赖
npm --prefix demo install

# 运行类型检查与联调测试（demo.e2e.test.tsx 会直连本地 http://localhost:3000）
npm --prefix demo run typecheck
npm --prefix demo test
```

3. **启动 Metro 与模拟器 / 真机运行**：

```bash
cd demo
npm start          # 启动 Metro 开发服务器
npm run ios        # 启动 iOS 模拟器（需宿主已配置完整 ios/ 原生工程）
npm run android    # 启动 Android 模拟器（需宿主已配置完整 android/ 原生工程）
```

---

## 九、常见问题排障

| 问题现象 | 原因与解决方法 |
| :--- | :--- |
| **页面顶部出现两个返回导航栏** | 宿主同时启用了 `react-navigation` 原生 Header 和 UIKit 内置 `EmNavBar`。请在 `<Stack.Navigator screenOptions={{ headerShown: false }}>` 关闭原生 Header，或在对应 UIKit 页面传入 `showHeader={false}`。 |
| **点击「相册 / 拍摄 / 视频 / 文件 / 语音」弹出「需接入原生能力」** | UIKit 零强制原生媒体库依赖，一期默认提供占位实现并发出 `EventNames.featureCustom`。请通过 `kit.override(Ops.mediaPickImage, ...)`、`kit.override(Ops.filePick, ...)`、`kit.override(Ops.voiceRecord, ...)` 接入宿主选用的 RN 原生库（如 `react-native-image-picker`、`react-native-document-picker`）。 |
| **点击「添加好友」搜索报错或无结果** | 环信 IM SDK 不提供全局用户模糊搜索。请通过 `kit.override(Ops.contactSearchUser, async ({ keyword }) => ({ items }))` 对接业务 AppServer 搜索接口。 |
| **Jest 单测报错提示加载原生 `react-native-chat-sdk` 失败** | 单测请从 `@emkit/react-native` 主入口导入引擎与组件（不依赖原生模块），不要在无原生 Mock 的单测中直接导入 `@emkit/react-native/sdk`。 |
| **Android 按硬件返回键直接退出 App 而不是关闭弹窗/流程页** | 模式 A 下请确认根视图被 `<EmkitStackHost kit={kit} adapter={adapter}>` 包裹；模式 B 下请确认已将页面通过 `registerEmkitScreens` 注册进 `Stack.Navigator` 且自定义页面使用了 `useKitPageResult`。 |
| **切换账号后仍看到上一个用户的会话/联系人** | 请通过 `logoutKit(kit)` 退出或通过 `loginKit(kit, nextUserId)` 切换账号，UIKit 会自动调用 `dataLayer.clear()` 清空旧账号内存数据。 |

---

## 十、文档导航

- [深度自定义与扩展指南（docs/customization.md）](./docs/customization.md)：涵盖五档 UI 定制、四档 Op 行为介入、消息管道中间件、全局消息渲染器（含真实位置静态地图卡片收发双方向完整示例）、路由改绑、流程编排与插件开发。
- [版本变更日志（CHANGELOG.md）](./CHANGELOG.md)：记录每个版本的功能演进与接口变更。
