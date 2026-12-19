/**
 * src/index.ts — public API of @emkit/react-native
 */

export {
  KitEngine,
  defineOp,
  defineIntent,
  StepResult,
  EmFlow,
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
} from './core/engine';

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

export { default as EmkitStackHost } from './components/EmkitStackHost';
export {
  KitUserProfileScreen,
  KitRequestComposeScreen,
  useKitPageResult,
} from './components/KitScreens';

export { default as UserProfilePage } from './pages/UserProfilePage';
export { default as RequestComposePage } from './pages/RequestComposePage';
export { default as GroupDetailPage } from './pages/GroupDetailPage';
