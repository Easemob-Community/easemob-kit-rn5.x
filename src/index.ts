/**
 * src/index.ts — public API of @emkit/react-native
 */

export { KitEngine, defineOp, defineIntent, StepResult, Flow, CancelledError } from './core/engine';
export type {
  Op,
  Intent,
  Step,
  FlowContext,
  StepResult as StepResultType,
  PageEntry,
  StackHostDelegate,
} from './core/engine';

export { contactSendRequest, groupMemberTap, FakeSdk } from './core/ops';
export type { FakeSdkCall } from './core/ops';

export { makeUserProfileStep, makeRequestComposeStep, makeContactAddFlow, registerDefaultIntents } from './core/flows';

export { createKit } from './kit';

export { default as EmkitStackHost } from './components/EmkitStackHost';
export { default as UserProfilePage } from './pages/UserProfilePage';
export { default as RequestComposePage } from './pages/RequestComposePage';
export { default as GroupDetailPage } from './pages/GroupDetailPage';
