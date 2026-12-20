/**
 * src/index.ts — @emkit/react-native 公开入口
 *
 * 说明：本入口不直接导入原生 react-native-chat-sdk，保证纯 JS/TS 单测环境可直接引用；
 * 真实 SDK 适配器请从 '@emkit/react-native/src/sdk/SdkAdapter' 导入。
 */

export {
  KitEngine,
  defineOp,
  defineIntent,
  StepResult,
  EmFlow,
  DEFAULT_THEME_TOKENS,
} from './core/engine';
export type {
  EmOp,
  EmIntent,
  EmStep,
  FlowContext,
  FlowSession,
  PageResult,
  EmNavAdapter,
  FlowCompletedEvent,
  FlowCancelledEvent,
  FlowFailedEvent,
  KitThemeTokens,
  KitConfig,
  UserProfileProvider,
} from './core/engine';

export type {
  ActionStyle,
  ActionPlacement,
  EmActionItem,
  ActionListCustomizer,
  MessageRenderer,
  SlotRenderer,
  PluginPageFactory,
  EmPluginApi,
  EmPluginRequires,
  EmPlugin,
} from './core/plugin';

export {
  createBuiltinLocationPlugin,
  createBuiltinCardPlugin,
  createBuiltinFilePlugin,
  createBuiltinMediaPlugin,
  createBuiltinVoicePlugin,
  createAllBuiltinPlugins,
  registerPhase1CoreOpsAndFlows,
} from './plugins/builtinPlugins';

export {
  createBuiltinQuotePlugin,
  createBuiltinEditPlugin,
  createBuiltinPinPlugin,
  createBuiltinForwardPlugin,
  createBuiltinReportPlugin,
  createPhase2BuiltinPlugins,
  resolveMessageQuote,
  QUOTE_STATE_CHANGED_EVENT,
  EDIT_MODAL_OPEN_EVENT,
  MULTI_SELECT_ENTER_EVENT,
} from './plugins/phase2BuiltinPlugins';

export { contactSendRequest, groupMemberTap, FakeSdk } from './core/ops';
export type { ContactAddData, FakeSdkCall } from './core/ops';

export {
  makeUserProfileStep,
  makeRequestComposeStep,
  makeContactAddFlow,
  registerDefaultIntents,
} from './core/flows';

export { kit, createKit, createBuiltinAdapter, _registerAll } from './kit';

export { BuiltinStackAdapter } from './adapters/BuiltinAdapter';
export type { PageCallbacks, PageFactory, BuiltinPageEntry } from './adapters/BuiltinAdapter';

export { ReactNavigationAdapter } from './adapters/ReactNavigationAdapter';
export type { NavigationContainerRef } from './adapters/ReactNavigationAdapter';

export { default as EmkitStackHost } from './components/EmkitStackHost';
export { default as EmAvatar } from './components/EmAvatar';
export type { EmAvatarProps } from './components/EmAvatar';
export { default as EmSearchBar } from './components/EmSearchBar';
export type { EmSearchBarProps } from './components/EmSearchBar';
export { default as ComposerPlusPanel } from './components/ComposerPlusPanel';
export type { ComposerPlusPanelProps } from './components/ComposerPlusPanel';
export {
  MESSAGE_TIME_GROUP_INTERVAL_MS,
  shouldShowTimestampDivider,
  formatChatTimestamp,
  formatVideoDuration,
  formatFileSize,
  resolveFileBadgeMeta,
  VideoMessageBubble,
  FileMessageBubble,
  ImageMessageBubble,
  VoiceMessageBubble,
} from './components/RichMessageBubbles';
export type {
  VideoOverlayState,
  VideoMessageBubbleProps,
  FileMessageBubbleProps,
  ImageMessageBubbleProps,
  VoiceMessageBubbleProps,
} from './components/RichMessageBubbles';
export { EM_COLORS, pickAvatarColor } from './theme';
export {
  KitUserProfileScreen,
  KitRequestComposeScreen,
  useKitPageResult,
  registerEmkitScreens,
} from './components/KitScreens';
export type { KitRouteParams, NavObject, StackLike } from './components/KitScreens';

// 一期核心页面组件
export {
  default as ConversationListPage,
  formatMessagePreview,
} from './pages/ConversationListPage';
export type { ConversationListPageProps } from './pages/ConversationListPage';
export {
  default as ChatPage,
  ATTACHMENT_DOWNLOAD_PROGRESS_EVENT,
  ATTACHMENT_UPLOAD_PROGRESS_EVENT,
} from './pages/ChatPage';
export type { ChatPageProps } from './pages/ChatPage';
export { default as ContactListPage } from './pages/ContactListPage';
export type { ContactListPageProps } from './pages/ContactListPage';
export { default as ContactRequestListPage } from './pages/ContactRequestListPage';
export type { ContactRequestListPageProps } from './pages/ContactRequestListPage';
export { default as AddContactPage } from './pages/AddContactPage';
export type { AddContactPageProps } from './pages/AddContactPage';
export { default as CreateGroupPage } from './pages/CreateGroupPage';
export type { CreateGroupPageProps } from './pages/CreateGroupPage';
export { default as UserProfilePage } from './pages/UserProfilePage';
export { default as RequestComposePage } from './pages/RequestComposePage';
export { default as GroupListPage } from './pages/GroupListPage';
export { default as GroupDetailPage } from './pages/GroupDetailPage';
export { default as GroupMemberListPage } from './pages/GroupMemberListPage';
export { default as MemberSelectPage } from './pages/MemberSelectPage';
export { default as GroupInfoFormPage } from './pages/GroupInfoFormPage';
export { default as LocationExamplePage } from './pages/LocationExamplePage';
export { default as ConfirmDialogPage } from './pages/ConfirmDialogPage';
export { default as PinnedMessagesPage } from './pages/PinnedMessagesPage';
export type { PinnedMessagesPageProps } from './pages/PinnedMessagesPage';
export { default as ForwardTargetPage } from './pages/ForwardTargetPage';
export type { ForwardTargetPageProps, ForwardTargetCandidate } from './pages/ForwardTargetPage';
export { default as CombineDetailPage } from './pages/CombineDetailPage';
export type { CombineDetailPageProps } from './pages/CombineDetailPage';
export { default as ReportMessagePage, DEFAULT_REPORT_TAGS } from './pages/ReportMessagePage';
export type { ReportMessagePageProps, ReportMessageResult } from './pages/ReportMessagePage';
export {
  EmNavBar,
  EmBackIcon,
  EmMoreIcon,
  EmVoiceIcon,
  EmKeyboardIcon,
  EmEmojiIcon,
  EmPlusIcon,
} from './components/EmNavBar';
export type { EmNavBarProps, EmIconProps } from './components/EmNavBar';

// 通讯录中文拼音首字母与 A–Z / # 分组工具
export {
  INDEX_LETTERS,
  getContactInitial,
  compareContactNames,
  groupContactsByLetter,
} from './utils/contactIndex';
export type { ContactSection } from './utils/contactIndex';

// 数据层
export { DataLayer, DEFAULT_WINDOW_SIZE } from './data/DataLayer';

// 定稿 Catalog 常量与类型
export * from './generated/catalog';
