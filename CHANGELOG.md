# 变更日志（CHANGELOG）

本文件记录 `@emkit/react-native` 的版本演进与重要改动。

## [0.1.0] - 2026-12-20

- **修改人**：RN 端主程
- **修改内容**：
  1. **Catalog 对齐**：同步最新定稿 `spec/generated/ts/catalog.ts` 至 `src/generated/catalog.ts`，统一全部实体模型与枚举定义。
  2. **核心引擎与插件机制**：
     - 在 `KitEngine` 补齐插件安装（`installPlugins`）、所有权冲突检测、`replaces` 显式替换、`requires.plugins` 依赖校验与 `validateRequiredOps` 完整性检查；
     - 新增 `beforeSend` / `afterReceive` 全局消息中间件、动作列表定制（`customizeActions` / `resolveActions`）、消息渲染器与插槽扩展点、集中主题配置（`configure`）及 `op.started` / `op.finished` / `feature.unavailable` 事件。
  3. **内存数据层（`DataLayer`）**：扩展支持会话置顶/免打扰/删除/清空、消息窗口去重与按 ID 删除、联系人、好友申请、群组、群成员与用户资料缓存及订阅推送。
  4. **SDK 适配层（`SdkAdapter`）**：完整对接 `react-native-chat-sdk` 5.x 全部一期 33 个数据层 Op（登录/登出、会话全套、7 种一期消息发/重发/历史/撤回/删除/已读回执/附件下载、联系人与好友申请全套、群组全套）及连接/消息/联系人/群组事件监听。
  5. **一期内置插件与流程（`src/plugins/builtinPlugins.ts`）**：实现 `builtin.location`、`builtin.card`、`builtin.file`、`builtin.media`、`builtin.voice` 与一期全部标准流程。
  6. **React Native 核心页面与导航**：补齐 `ConversationListPage`、`ChatPage`、`ComposerPlusPanel`（4×2 分页网格含后续期占位入口）、`ContactListPage`、`ContactRequestListPage`、`GroupListPage`、`GroupMemberListPage`、`MemberSelectPage`、`GroupInfoFormPage`、`LocationExamplePage`、`ConfirmDialogPage`，提供 `registerEmkitScreens`（react-navigation 一键注册）与 `BuiltinStackAdapter` + `EmkitStackHost`（`BackHandler` 硬件返回适配）。
  7. **测试验证**：新增数据层、插件机制与核心页面 Jest 单元测试；扩展 `example/App.tsx` 真实 SDK 端到端测试（E1–E13）。
