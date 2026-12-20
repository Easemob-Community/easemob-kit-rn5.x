# 变更日志（CHANGELOG）

本文件记录 `rn-demo` 的版本演进与重要改动。

## [0.2.2] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.2`
- **修改内容**：
  1. **位置地图卡片示范（`src/LocationMapBubble.tsx` & `src/chatService.ts`）**：
     - 在 `initDemoKit` 中通过 `useBeforeSend` / `useAfterReceive` 自动为位置消息补齐 `ext.thumbnailUrl`（`${APP_SERVER_BASE}/api/mock-map?lat=...&lng=...&name=...`，iOS 端默认为 `http://localhost:3000/api/mock-map?...`）；
     - 注册 `MessageType.Location` 全局自定义渲染器 `LocationMapBubble`，实现收发双方统一的微信风位置地图卡片（标题 + 地址 + 地图缩略图）；
     - 通过 `override(Ops.locationView)` 点击位置卡片弹出位置详情。
  2. **同步接入 `@emkit/react-native` `0.2.2`**：获得居中时间分组条、微信风视频三态气泡、文件卡片、纯净圆角图片与语音声波律动动画。
  3. **新增位置地图卡片单测与 `npm test` 脚本（`__tests__/locationCard.test.tsx`）**：与真实 `server-demo` 联调测试全部通过，`tsc --noEmit` 0 错误。

## [0.2.1] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.1`
- **修改内容**：
  1. **修复 `App.tsx` 页面栈遮挡与自定义能力无提示问题**：
     - 将「新的朋友」「我的群聊」「群成员」页面纳入 `OverlayPage` 统一管理，修复从「我的群聊」点击进入群聊时页面被 `EmkitStackHost` 遮挡无法显示的问题；
     - 补充监听 `EventNames.featureCustom`，点击相册/拍摄/视频/文件/录音等未 override 原生选择器入口时弹出明确提示弹窗。
  2. **优化 `LoginScreen` 与 `MineScreen`**：
     - 为确认密码显隐切换与错误提示补充 `testID`，便于自动化交互测试；
     - `MineScreen` 动态读取 `KitEngine.VERSION` 展示当前 UIKit 版本号。
  3. **新增真实 `server-demo` 端到端联调测试（`__tests__/demo.e2e.test.tsx`）**：真实直连 `http://localhost:3000` 验证 `LoginScreen` 注册/登录校验与提交、`chatService.ts` 全套 HTTP 接口（`/api/register`、`/api/login`、`GET/PATCH /api/me`、`/api/users/search`）、`AddContactPage` 真模糊搜索及 `MineScreen` 编辑资料与退出登录二次确认，全部通过。

## [0.2.0] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.0`
- **修改内容**：
  1. **标准登录 / 注册页（`src/LoginScreen.tsx`，对齐设计稿 `01` & `01b`）**：
     - 翡翠绿品牌标「环」+「登录 | 注册」分段切换 + 用户名 + 密码（带显示/隐藏切换）+ 保持登录状态勾选框；
     - 注册模式支持确认密码校验与选填昵称，实现「注册并登录」一键闭环（对接 `server-demo` `/api/register`、`/api/login` 与 `PATCH /api/me`）。
  2. **三 Tab 主框架与「我的」页（`App.tsx` / `src/MineScreen.tsx`）**：
     - 升级底部导航为「消息」「通讯录」「我的」三 Tab（翡翠绿选中态 + 实时未读红点与好友申请红点）；
     - 新增「我的」页，展示头像/昵称/ID/个人签名，支持编辑昵称与个人签名（对接 `GET/PATCH /api/me`）以及带二次确认弹窗的退出登录。
  3. **真模糊搜索与全流程接入（`src/chatService.ts`）**：
     - 通过 `demoKit.override(Ops.contactSearchUser, ...)` 对接 `server-demo` `/api/users/search` 真模糊搜索；
     - 接通 `AddContactPage`、`CreateGroupPage`、`UserProfilePage`、`GroupDetailPage` 与危险操作二次确认交互。

## [0.1.0] - 2026-12-20

- **修改人**：RN 端主程
- **修改内容**：
  1. 通过本地路径依赖 `file:../easemob-uikit-rn5.x` 集成 `@emkit/react-native` 0.1.0。
  2. 在 `src/chatService.ts` 对接 `server-demo` 登录/自动注册获取 token，严格按分层边界在 Demo 层初始化环信 5.x SDK 并通过 `setupKit` / `loginKit` 注入 `@emkit/react-native`。
  3. 在 `App.tsx` 接入 `EmkitStackHost`、`ConversationListPage`、`ContactListPage`、`ChatPage` 等一期核心页面，并监听 `feature.unavailable` 事件统一提示“下期见”。
  4. 新增 `tsconfig.json` 与 `typecheck` 脚本，验证 TypeScript 检查通过。
