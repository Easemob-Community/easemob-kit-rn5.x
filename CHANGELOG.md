# 变更日志（CHANGELOG）

本文件记录 `@emkit/react-native` 的版本演进与重要改动。

## [0.3.3] - 2026-12-21

- **修改人**：dujiepeng
- **修改时间**：2026-12-21
- **修改版本**：`0.3.3`
- **修改内容**：
  1. **补齐真实头像（`avatarUrl`）与昵称（`nickname`）实时渲染（`src/components/EmAvatar.tsx`、`src/pages/ChatPage.tsx`、`src/pages/ConversationListPage.tsx`、`src/pages/ContactListPage.tsx`、`src/data/DataLayer.ts`、`src/core/engine.ts`、`src/sdk/SdkAdapter.ts`）**：
     - `EmAvatar` 新增可选 `avatarUrl` 属性，非空且未加载失败时渲染圆角 `<Image>`，`onError` 或为空时优雅回退彩色首字占位，URL 更新后自动重置错误状态；
     - `DataLayer` 新增 `getUsers()` 快照接口；`KitEngine` 新增 `fetchUserProfiles` 统一拉取入口并兼容 `profileProvider` 配置别名，同时为 `KitThemeTokens` 补充 `bubbleRadius`（默认 `14`）；`SdkAdapter` 在宿主未注入 `userProvider` 时自动回退环信 SDK `userManager.fetchUserInfoById`；
     - `ChatPage`、`ConversationListPage` 与 `ContactListPage` 统一订阅 `DataLayer.users`，实时渲染真实头像与昵称；进入聊天页或消息变化时自动收集缺失资料的发送者（含当前用户与单聊对端）批量拉取并写回数据层；`ChatPage` 同步接入 `kit.theme` 主题令牌；
     - `demo/src/chatService.ts`、`demo/src/MineScreen.tsx` 与 `demo/App.tsx` 在登录与保存个人资料时同步写回 `DataLayer.users`，确保聊天页、会话列表与通讯录即时刷新。
  2. **补充定制化实拍截图与文档对比表格（`docs/images/custom/`、`docs/customization.md`）**：
     - 在 iOS 模拟器上采集 4 张定制化效果实拍截图（`custom_01_theme_brand.png`、`custom_02_plus_actions.png`、`custom_03_slots.png`、`custom_04_custom_renderer.png`），均包含真实可见头像图片与中文昵称；
     - 在 `docs/customization.md` 对应章节代码下方插入 GitHub 相对路径并排对比表格。
  3. **测试与版本迭代（`__tests__/avatarProfile.test.tsx`）**：
     - 新增真实头像渲染、失败回退与 `ChatPage` / `ConversationListPage` / `ContactListPage` 资料实时同步单元测试，Kit 与 Demo 全量 `typecheck` 与 Jest 测试均通过；同步迭代根包、`KitEngine.VERSION` 与 Demo 版本号至 `0.3.3`。

## [0.3.2] - 2026-12-21

- **修改人**：dujiepeng
- **修改时间**：2026-12-21
- **修改版本**：`0.3.2`
- **修改内容**：
  1. **收敛 Kit 层消息举报分层边界（`src/sdk/SdkAdapter.ts`）**：
     - 环信 5.x 客户端 SDK 已明确不再支持消息举报，清理 `Ops.messageReport` 默认实现中动态探测 `chatManager.reportMessage` 的代码；
     - 默认实现改为明确抛出提示，指引宿主通过 `override(Ops.messageReport)` 对接自身业务 AppServer。
  2. **Demo 层接入业务侧消息举报接口（`demo/src/chatService.ts`）**：
     - 新增 `reportMessageToAppServer` 与 `fetchMyMessageReports`；
     - 在 `initDemoKit` 中通过 `demoKit.override(Ops.messageReport, ...)` 真实调用 `server-demo` 的 `POST ${APP_SERVER_BASE}/api/messages/report`（携带 `Bearer <sessionToken>`，请求体包含 `messageId`、`conversationId`、`conversationType`、`tag`、`reason`）。
  3. **E2E 验收与版本同步（`demo/__tests__/phase2.e2e.test.tsx`）**：
     - 在 `phase2.e2e.test.tsx` 中同步校验消息举报真实命中 `server-demo` `/api/messages/report` 并持久化落盘，同时补充 Kit 默认 `Ops.messageReport` 提示边界测试；
     - 同步迭代根包与 Demo 版本号至 `0.3.2`。

## [0.3.1] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.3.1`
- **修改内容**：
  1. **修复二期插件事件隔离与翻译收起再展开闭环**：
     - `@emkit/react-native-reaction`（`packages/plugin-reaction`）与 `@emkit/react-native-translate`（`packages/plugin-translate`）改用插件专用内部事件（`emkit.plugin.reaction.openPicker`、`emkit.plugin.translate.visibility`），不再复用公开的 `EventNames.featureCustom`，彻底消除宿主（含 Demo）误弹「需接入原生能力」弹窗问题；
     - `@emkit/react-native-translate` 在插件内同步维护译文收起态（`hiddenMessageIds`，登出时清空），点击译文卡片「收起」后再次长按该消息自动切回「翻译」且点击可直接重新展开译文。
  2. **修复举报重复提示、话题消息会话隔离与页面导航细节**：
     - `SdkAdapter.ts` 中 `Ops.messageReport` 在 RN SDK 未暴露原生 `reportMessage` 时静默降级成功，避免与 `builtin.report` 流程重复派发两次 `EventNames.feedback`；`builtin.report` 的 `report` 步骤补充异常兜底并派发错误 `feedback`；
     - `SdkAdapter.ts` 发送群话题消息（`ext._isChatThread === 'true'`）时不再将 `threadId` 当作普通会话写入主会话列表，而是同步更新所属群话题的回复计数与最新预览；
     - `ChatPage.tsx` 为引用回跳高亮定时器增加 `highlightTimerRef` 卸载清理，避免卸载后异步状态更新告警，并补充 `msg-row-<id>` `testID` 与选中高亮可访问性标记；
     - `demo/App.tsx` 中 `CombineDetailPage` 返回时优先回到原消息所属聊天页。
  3. **补充二期 8 项全链路互动 E2E 验收测试（`demo/__tests__/phase2.e2e.test.tsx`）**：
     - 结合真实本地 `server-demo`（`http://127.0.0.1:3000`）与完整 Demo 组件树（含 `EmkitStackHost`、5 个内置插件、3 个外部插件包），端到端验证引用回复、消息编辑（含失败降级）、消息置顶、多选合并转发与批量删除、消息举报、表情回应、消息翻译（含 `translateProvider` 接管与 SDK 报错降级）及群话题全部 8 项闭环；
     - 根包 `package.json` 的 Jest `moduleNameMapper` 补充 `react`、`react-native` 与 `@emkit/react-native/sdk` 单实例映射，根包（8 套件 61 用例）与 `demo/`（3 套件 6 用例）全量 `typecheck`、`test` 及 4 个包 `npm pack --dry-run` 零污染校验均通过。

## [0.3.0] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.3.0`
- **修改内容**：
  1. **核心层、数据层与 `react-native-chat-sdk` 5.1.0 二期全量适配（`src/core/`、`src/data/DataLayer.ts`、`src/sdk/SdkAdapter.ts`）**：
     - 同步 `catalog.ts` v0.2.0 契约，扩展 `models.ts` 导出 `CombineBody`、`QuoteRef`、`ReactionItem`、`PinnedMessageInfo`、`ChatThreadInfo`、`TranslationResult`、`ForwardTarget`；
     - `KitEngine.registerSlot` / `renderSlot` 升级为同一插槽多渲染器有序叠加机制，并新增 `api.registerPage` / `emitKitEvent` / `onKitEvent` / `run` / `runFlow` 公开插件扩展能力；
     - `DataLayer` 扩展消息编辑态、会话置顶消息表、Reaction 列表与增量切换、群话题表与消息话题概览、译文缓存及 `clear()` 统一清理；
     - `SdkAdapter` 支持 `COMBINE` 消息与 `[聊天记录]` 摘要、`ext.msgQuote` 解析、编辑态与译文解析；注册全部 19 个二期默认 Op（编辑、置顶、转发/合并转发/下载合并、举报、Reaction、翻译、Thread）并监听对应 SDK 事件回调幂等更新数据层与派发 `EventNames.*`。
  2. **5 个二期内置插件与 4 个配套页面（`src/plugins/phase2BuiltinPlugins.tsx`、`src/pages/`）**：
     - 默认安装 `builtin.quote`、`builtin.edit`、`builtin.pin`、`builtin.forward`、`builtin.report`（全部标记 `isBuiltin: true`，支持宿主 `replaces`）；
     - 新增 `PinnedMessagesPage`、`ForwardTargetPage`、`CombineDetailPage`、`ReportMessagePage`（统一采用零依赖 `EmNavBar`）；
     - `ChatPage` 升级长按菜单为 `ActionListIds.messageLongPress` 动态解析，支持引用回跳高亮与多选复选框/底部工具栏；`GroupDetailPage` 支持 `ActionListIds.groupDetailActions` 扩展入口。
  3. **3 个独立外部插件包（`packages/plugin-reaction`、`packages/plugin-thread`、`packages/plugin-translate`）**：
     - 新增 `@emkit/react-native-reaction`（快捷表情栏 + 气泡下方回应胶囊 + 回应成员详情弹窗）；
     - 新增 `@emkit/react-native-thread`（群消息话题入口条 + 群详情「群话题」入口 + `ThreadListPage` + `ThreadChatPage`）；
     - 新增 `@emkit/react-native-translate`（支持 `translateProvider` 接管或默认 SDK 翻译 + 未开通优雅提示 + 可收起译文卡片）；根包 `.tgz` 保持零污染。
  4. **Demo 接入、单元测试与文档（`demo/`、`__tests__/phase2.test.tsx`、`README.md`、`docs/customization.md`）**：
     - `demo/` 引入并显式注入 3 个独立插件包，绑定二期页面意图（翻译优先走 SDK，未开通时回退示例译文）；
     - 新增核心层与 3 个插件包 Jest 单元测试，根包（8 套件 61 用例）与 `demo/`（2 套件 4 用例）的 `typecheck` 与 `test` 全部通过。

## [0.2.6] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.6`
- **修改内容**：
  1. **内置 Demo 迁移合并（`demo/`）**：将原独立 `rn-demo` 完整源码与测试迁移至本仓库 `demo/` 目录，统一通过 `"@emkit/react-native": "file:.."` 依赖本地源码，并同步调整 `demo/package.json` 的 `test` 脚本相对路径；根目录 `package.json` 的 `"files"` 保持仅打包 `["src", "CHANGELOG.md", "README.md"]`（不含 `demo/`），并在 `.gitignore` 忽略 `demo/node_modules/`、`demo/.env` 与 `demo/.metro-health-check*`。
  2. **根与 Demo 测试隔离与全量验证**：将根 `package.json` 的 Jest `testMatch` 收敛为 `<rootDir>/__tests__/**/*.test.{ts,tsx}`，避免根单测误扫 `demo/__tests__/`；仓库根目录（7 套件 53 用例）与 `demo/`（2 套件 4 用例，含真实 `server-demo` 联调）的 `tsc --noEmit` 与 Jest 全部通过。
  3. **完善 README Demo 与 AppServer 指引（`README.md`）**：新增「八、运行本仓库 Demo 与配套 AppServer」章节，提供 `demo/` 安装/单测/运行说明，明确关联配套服务端仓库 `https://github.com/Easemob-Community/server-demo` 及其核心能力与 3 步本地启动方式。

## [0.2.5] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.5`
- **修改内容**：
  1. **零依赖中文拼音首字母与 A–Z / # 分组工具（`src/utils/contactIndex.ts`）**：结合常用姓氏/多音字兜底表与 `zh-CN` `localeCompare` 23 个声母分界字，在 Node / Hermes / JSC / Web 环境下准确提取中文姓名、英文字母 `A`–`Z` 与 `#` 索引首字母，提供 `INDEX_LETTERS`、`getContactInitial`、`compareContactNames`、`groupContactsByLetter` 并在 `src/index.ts` 统一导出。
  2. **通讯录页字母分组与侧滑索引栏升级（`src/pages/ContactListPage.tsx`）**：保留顶部标题栏、搜索栏、「新的朋友」与「我的群聊」入口区；好友列表升级为按 `A`–`Z` / `#` 分组头展平渲染 + 固定行高精确偏移滚动（兼容 `react-native-web`），支持列表滚动自动联动高亮；右侧叠加竖排 `A–Z #` 索引栏（支持点击与 `PanResponder` 垂直连续滑动定位，当前命中字母以翡翠绿 `#0E8A78` 圆底白字高亮）；按住/滑动索引栏时屏幕中央弹出半透明圆形大号字母提示气泡，松手消失。
  3. **单元测试与验证（`__tests__/contactIndex.test.tsx`）**：补齐中文/多音姓氏/英文/数字 `#` 首字母与分组排序、以及 `ContactListPage` 分组头/索引栏/中央提示气泡交互单测；全部 7 个测试套件 53 条 Jest 用例、`easemob-uikit-rn5.x` 与 `rn-demo` `tsc --noEmit` 均通过。
  4. **中文开发者文档补全（`README.md`、`docs/customization.md`、`docs/images/`）**：补充完全自包含的集成与快速上手文档（含 9 张真实界面截图展示、两种导航接入模式详解、事件监听与排障指南）以及深度自定义与扩展指南（五档 UI 定制、四档行为介入、位置静态地图卡片收发双方向完整案例、流程编排与插件开发）。

## [0.2.4] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.4`
- **修改内容**：
  1. **零依赖统一顶部导航栏与纯 View 矢量图标（`EmNavBar.tsx`）**：新增 `EmNavBar` 及 `EmBackIcon`、`EmMoreIcon`、`EmVoiceIcon`、`EmKeyboardIcon`、`EmEmojiIcon`、`EmPlusIcon`，不依赖第三方图标库即可在真机与 Web 上呈现与 iOS / Android / Flutter / 鸿蒙一致的深色 `<` 返回箭头、`•••` 更多图标和单色圆形线框输入栏图标。
  2. **全二级页面导航栏视觉对齐**：替换 `ChatPage`、`AddContactPage`、`GroupDetailPage`、`GroupListPage`、`UserProfilePage`、`RequestComposePage`、`ContactRequestListPage`、`GroupMemberListPage` 中的绿色文字「‹ 返回 / 详情」；聊天页移除多余的「单聊/群聊」副标题，支持 `showHeader` 开关方便宿主接入 `react-navigation` 原生导航栏时隐藏内部顶栏。

## [0.2.3] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.3`
- **修改内容**：
  1. **统一底部输入栏图标尺寸与多行底对齐（`ChatPage.tsx`）**：统一语音、表情、加号三个按钮容器为 `36×36`（图标视觉字号统一为 `20pt`），输入栏容器切换为 `alignItems: 'flex-end'`，为 `TextInput` 启用 `multiline`，多行输入增高时底部所有操作按钮稳稳底对齐。
  2. **文件卡片区分收发方文案（`RichMessageBubbles.tsx`）**：发送方显示「`上传中 xx%` / `已上传`」，接收方显示「`点击下载` / `下载中 xx%` / `已下载`」，上传与下载过程均展示翡翠绿进度条。
  3. **全附件消息上传与下载双进度（`SdkAdapter.ts`、`ChatPage.tsx`、`RichMessageBubbles.tsx`）**：在 `Ops.messageSend` 与 `Ops.messageResend` 回调中透传 `onProgress` 实时派发 `attachment.upload.progress` 事件并在结束/失败时清理；`ChatPage` 订阅 `attachment.upload.progress` 与 `attachment.download.progress`，对图片（半透明进度蒙层）、视频（圆形进度百分比）、文件（状态文案+进度条）、语音（弹性宽度进度文案）统一渲染上传与下载双进度。
  4. **测试与验证（`__tests__/richBubbles.test.tsx`）**：新增输入栏多行底对齐、文件卡片收发方文案区分及 4 类附件双进度单元测试，完成 `easemob-uikit-rn5.x` 与 `rn-demo` 全量 `tsc --noEmit` 与 Jest 回归验证。

## [0.2.2] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.2`
- **修改内容**：
  1. **居中时间分组条（`ChatPage.tsx` & `RichMessageBubbles.tsx`）**：移除气泡下的冗余已发送提示/重复时间戳，改为相邻消息间隔超过 5 分钟显示居中时间标签（`HH:mm` / `昨天 HH:mm` / `星期X HH:mm` / `M月d日 HH:mm`）。
  2. **微信风视频三态气泡（`VideoMessageBubble`）**：圆角封面卡片 + 底部暗色遮罩与右下角 `M:SS` 时长 + 中央圆形边框按钮（发送方/已下载显示播放三角，接收方未下载显示下载箭头，点击下载显示下载进度百分比，完成后自动切换播放态）。
  3. **微信风文件卡片（`FileMessageBubble`）**：纯白圆角卡片，左侧 2 行文件名 + 格式化体积（`B`/`KB`/`M`）+ 下载状态与翡翠绿进度条，右侧按扩展名着色的文档图标（音频/PDF/压缩包/文本代码/通用文档）。
  4. **纯净圆角图片气泡（`ImageMessageBubble`）**：去除多余气泡外框与内边距，干净圆角图片展示；同步为宿主自定义消息渲染器去除冗余外框。
  5. **微信风语音条与声波律动动画（`VoiceMessageBubble`）**：按秒数弹性计算宽度 + 三道声波指示（点击播放触发 `1→2→3` 逐级律动动画，播完或再次点击自动停止）+ 秒数显示（如 `3"`）。
  6. **SDK 附件下载进度与历史消息中间件（`SdkAdapter.ts`）**：`Ops.messageDownloadAttachment` 透传 `onProgress` 派发 `attachment.download.progress` 事件；`Ops.messageLoadHistory` 接入 `afterReceive` 中间件。
  7. **新增富媒体气泡专项单测（`__tests__/richBubbles.test.tsx`）**：全部 6 个测试套件 45 条 Jest 用例与 `tsc --noEmit` 通过。

## [0.2.1] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.1`
- **修改内容**：
  1. **修复 `ConfirmDialogPage` 取消按钮双重弹出导航栈问题**：取消按钮仅调用 `onComplete(false)`，移除多余的 `onBack()`，避免在 `BuiltinStackAdapter` / `ReactNavigationAdapter` 中连续 pop 两层页面。
  2. **修复 `ChatPage` 长按撤回与删除消息异常未捕获问题**：为 `handleRecall` / `handleDelete` 补充 `try/catch` 并在失败时发出 `EventNames.feedback` 错误反馈，避免触发 Unhandled Promise Rejection。
  3. **补齐 `ConversationListPage` 长按菜单本地数据层回退**：在未注册 `Ops.conversationSetPinned` / `Ops.conversationMarkRead` 时降级更新 `DataLayer` 置顶与未读数状态，与删除会话行为保持一致。
  4. **新增全量点击与 7 类消息/附件交互测试（`__tests__/interactions.test.tsx`）**：覆盖会话列表搜索/置顶/标已读/删除二次确认、通讯录与好友申请同意/拒绝、添加好友搜索与附言、多选好友建群、聊天页 7 类消息渲染、4×2 加号面板全部 9 项点击（含下期见事件与位置/名片发送闭环）、长按消息菜单及危险操作二次确认；全部 40 项 Jest 用例与 `tsc --noEmit` 通过。

## [0.2.0] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.0`
- **修改内容**：
  1. **设计稿翡翠绿视觉体系全面对齐**：
     - 升级 `DEFAULT_THEME_TOKENS` 并新增 `src/theme.ts`（`EM_COLORS`），统一主色翡翠绿 `#0E8A78`、浅灰绿背景 `#F2F5F4`、纯白卡片 `#FFFFFF`、深绿黑正文 `#16201E`、辅助灰 `#7E8C88`、分割线 `#E4E9E7`、未读红 `#E5484D`。
     - 新增公共视觉组件 `EmAvatar`（确定性圆角彩色头像）与 `EmSearchBar`（统一顶部搜索栏）。
  2. **聊天页与加号面板升级（`ChatPage` / `ComposerPlusPanel`）**：
     - 接入 `KeyboardAvoidingView` 键盘避让，支持点击空白与拖拽列表自动收起键盘和底部面板；
     - 补齐左右圆角彩色头像、己方翡翠绿微直角气泡与对方白底细边框微直角气泡；
     - 长按消息菜单补充「复制 / 撤回 / 删除 / 转发占位 / 翻译占位」完整动作；
     - 底部输入栏升级为语音按住说话切换 + 输入框 + 快捷表情面板 + 动态「`+` / 发送」按钮，重绘 4×2 白底图标卡片加号面板。
  3. **会话列表、通讯录、真搜索加好友与多选建群**：
     - `ConversationListPage` 新增顶部搜索框、圆角彩色头像、时间与置顶浅绿底、长按菜单（置顶/标已读/删除二次确认弹窗）；
     - `ContactListPage` 新增顶部搜索框与「新的朋友」（带红点）、「我的群聊」彩色图标入口；
     - 新增 `AddContactPage`（对接 `Ops.contactSearchUser` 真模糊搜索 + 附言发申请）与 `CreateGroupPage`（群名称 + 勾选好友多选建群）；
     - `ContactRequestListPage` 展示完整附言与直接可点的「同意 / 拒绝」按钮；`UserProfilePage` 与 `GroupDetailPage` 补齐删好友/退群/解散二次确认弹窗。
  4. **单测验证**：补充 v0.2.0 主题、真模糊搜索加好友与多选建群单测，全部 35 项 Jest 用例与 `tsc --noEmit`、`npm pack --dry-run` 通过。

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
