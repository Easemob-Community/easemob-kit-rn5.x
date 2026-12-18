/**
 * __tests__/ops.test.tsx
 *
 * T1–T7 spike tests for @emkit/react-native
 *
 * Hardware back is simulated via BackHandler's built-in mock
 * (`mockPressBack`), which fires registered listeners in LIFO order.
 * We mock the BackHandler module directly (not the whole react-native
 * bundle) so the preset's TurboModule stubs are still in place.
 */

import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';

// ---------------------------------------------------------------------------
// Use react-native's own BackHandler mock (has `mockPressBack`)
// ---------------------------------------------------------------------------
jest.mock(
  'react-native/Libraries/Utilities/BackHandler',
  () => require('react-native/Libraries/Utilities/__mocks__/BackHandler'),
);

// ---------------------------------------------------------------------------
// Now import the kit and testing utilities
// ---------------------------------------------------------------------------

import {
  render,
  fireEvent,
  screen,
  waitFor,
  act,
} from '@testing-library/react-native';
import { BackHandler } from 'react-native';

// Cast to the mock type (adds mockPressBack)
const BackHandlerMock = BackHandler as typeof BackHandler & {
  mockPressBack: () => void;
};

import { KitEngine } from '../src/core/engine';
import { FakeSdk, contactSendRequest, groupMemberTap } from '../src/core/ops';
import { registerDefaultOps } from '../src/core/ops';
import {
  makeUserProfileStep,
  makeRequestComposeStep,
  makeContactAddFlow,
  registerDefaultIntents,
} from '../src/core/flows';
import EmkitStackHost from '../src/components/EmkitStackHost';
import GroupDetailPage from '../src/pages/GroupDetailPage';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Flush all pending microtasks and React state updates. */
const flushPromises = () =>
  act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });

function createKit(): KitEngine {
  const kit = new KitEngine();
  registerDefaultOps(kit);
  const flow = makeContactAddFlow(kit);
  kit.flows.register('contact.add', flow);
  registerDefaultIntents(kit);
  return kit;
}

function renderApp(kit: KitEngine) {
  return render(
    <EmkitStackHost kit={kit}>
      <GroupDetailPage kit={kit} groupId="g1" memberUserId="u1" />
    </EmkitStackHost>,
  );
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  FakeSdk.reset();
});

// ---------------------------------------------------------------------------
// T1 — 默认流程（无 UI 步骤）
// ---------------------------------------------------------------------------

test('T1: default flow — FakeSdk called once, on-listener receives output', async () => {
  const kit = createKit();
  const received: { requestId: string }[] = [];
  kit.on(contactSendRequest, (_input, output) => received.push(output));

  renderApp(kit);

  fireEvent.press(screen.getByTestId('member-btn'));
  await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));

  expect(FakeSdk.calls[0]).toEqual({ userId: 'u1', reason: undefined });
  expect(received).toHaveLength(1);
  expect(received[0]!.requestId).toMatch(/^req-/);

  // No kit pages on the stack
  expect(screen.queryByTestId('user-profile-page')).toBeNull();
  expect(screen.queryByTestId('request-compose-page')).toBeNull();
});

// ---------------------------------------------------------------------------
// T2 — 插入步骤：userProfile + requestCompose
// ---------------------------------------------------------------------------

test('T2: inserted steps — full UI flow passes reason "hi" to FakeSdk', async () => {
  const kit = createKit();

  const flow = kit.flows.get('contact.add')!;
  flow.insertBefore('send', makeUserProfileStep(kit));
  flow.insertBefore('send', makeRequestComposeStep(kit));

  renderApp(kit);

  // Start flow
  fireEvent.press(screen.getByTestId('member-btn'));
  await waitFor(() => screen.getByTestId('user-profile-page'));

  // userProfile: tap "加好友"
  fireEvent.press(screen.getByTestId('add-friend-btn'));
  await waitFor(() => screen.getByTestId('request-compose-page'));

  // requestCompose: type "hi" and send
  fireEvent.changeText(screen.getByTestId('reason-input'), 'hi');
  await flushPromises();
  fireEvent.press(screen.getByTestId('send-btn'));
  await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));

  expect(FakeSdk.calls[0]).toEqual({ userId: 'u1', reason: 'hi' });

  // Stack cleared
  expect(screen.queryByTestId('user-profile-page')).toBeNull();
  expect(screen.queryByTestId('request-compose-page')).toBeNull();
});

// ---------------------------------------------------------------------------
// T3 — 返回语义：数据保留 + 连续取消
// ---------------------------------------------------------------------------

test('T3: back preserves draft and double-back cancels flow', async () => {
  const kit = createKit();

  const flow = kit.flows.get('contact.add')!;
  flow.insertBefore('send', makeUserProfileStep(kit));
  flow.insertBefore('send', makeRequestComposeStep(kit));

  renderApp(kit);

  // Phase 1: reach requestCompose and type "draft", then back
  fireEvent.press(screen.getByTestId('member-btn'));
  await waitFor(() => screen.getByTestId('user-profile-page'));

  fireEvent.press(screen.getByTestId('add-friend-btn'));
  await waitFor(() => screen.getByTestId('request-compose-page'));

  fireEvent.changeText(screen.getByTestId('reason-input'), 'draft');
  await flushPromises();

  // Hardware back from requestCompose → back to userProfile
  await act(async () => { BackHandlerMock.mockPressBack(); });
  await waitFor(() => screen.getByTestId('user-profile-page'));
  expect(screen.queryByTestId('request-compose-page')).toBeNull();

  // Phase 2: re-enter requestCompose — initial value should be "draft"
  fireEvent.press(screen.getByTestId('add-friend-btn'));
  await waitFor(() => screen.getByTestId('request-compose-page'));

  expect(screen.getByTestId('reason-input').props.value).toBe('draft');

  // Phase 3: 连续两次系统返回 → 流程取消
  await act(async () => { BackHandlerMock.mockPressBack(); }); // RC → UP
  await waitFor(() => screen.getByTestId('user-profile-page'));

  await act(async () => { BackHandlerMock.mockPressBack(); }); // UP → cancel
  await flushPromises();

  expect(FakeSdk.calls).toHaveLength(0);
  expect(screen.queryByTestId('user-profile-page')).toBeNull();
  expect(screen.queryByTestId('request-compose-page')).toBeNull();
});

// ---------------------------------------------------------------------------
// T4 — 拦截：修改 reason
// ---------------------------------------------------------------------------

test('T4: intercept appends " [via demo]" to reason and receives requestId', async () => {
  const kit = createKit();

  const flow = kit.flows.get('contact.add')!;
  flow.insertBefore('send', makeUserProfileStep(kit));
  flow.insertBefore('send', makeRequestComposeStep(kit));

  let interceptedRequestId: string | null = null;
  kit.intercept(contactSendRequest, async (input, next) => {
    const modified = { ...input, reason: (input.reason ?? '') + ' [via demo]' };
    const output = await next(modified);
    interceptedRequestId = output.requestId;
    return output;
  });

  renderApp(kit);

  fireEvent.press(screen.getByTestId('member-btn'));
  await waitFor(() => screen.getByTestId('user-profile-page'));

  fireEvent.press(screen.getByTestId('add-friend-btn'));
  await waitFor(() => screen.getByTestId('request-compose-page'));

  fireEvent.changeText(screen.getByTestId('reason-input'), 'hello');
  await flushPromises();
  fireEvent.press(screen.getByTestId('send-btn'));
  await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));

  expect(FakeSdk.calls[0]).toEqual({ userId: 'u1', reason: 'hello [via demo]' });
  expect(interceptedRequestId).toMatch(/^req-/);
});

// ---------------------------------------------------------------------------
// T5 — 宿主页面替换步骤
// ---------------------------------------------------------------------------

function HostCustomPage({
  onComplete,
  onBack,
}: {
  onComplete: (v: string) => void;
  onBack: () => void;
}): React.ReactElement {
  return (
    <View testID="host-custom-page">
      <TouchableOpacity
        testID="host-complete-btn"
        onPress={() => onComplete('from host')}
      >
        <Text>完成</Text>
      </TouchableOpacity>
      <TouchableOpacity testID="host-back-btn" onPress={onBack}>
        <Text>返回</Text>
      </TouchableOpacity>
    </View>
  );
}

test('T5: host page via presentForResult — complete("from host") reaches FakeSdk', async () => {
  const kit = createKit();

  const flow = kit.flows.get('contact.add')!;
  flow.insertBefore('send', makeUserProfileStep(kit));
  // Insert requestCompose so we can replace it
  flow.insertBefore('send', makeRequestComposeStep(kit));
  // Replace it with the host page
  flow.replace('requestCompose', {
    id: 'requestCompose',
    run: async (ctx: { data: Record<string, unknown> }) => {
      const result = await kit.presentForResult<string>((complete, goBack) =>
        React.createElement(HostCustomPage, {
          onComplete: (v: string) => {
            ctx.data.reason = v;
            complete(v);
          },
          onBack: goBack,
        }),
      );
      return result;
    },
  });

  renderApp(kit);

  fireEvent.press(screen.getByTestId('member-btn'));
  await waitFor(() => screen.getByTestId('user-profile-page'));

  fireEvent.press(screen.getByTestId('add-friend-btn'));
  await waitFor(() => screen.getByTestId('host-custom-page'));

  fireEvent.press(screen.getByTestId('host-complete-btn'));
  await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));

  expect(FakeSdk.calls[0]).toEqual({ userId: 'u1', reason: 'from host' });
  expect(screen.queryByTestId('host-custom-page')).toBeNull();
});

// ---------------------------------------------------------------------------
// T6 — 替换数据操作（override）
// ---------------------------------------------------------------------------

test('T6: override op — FakeSdk not called, on-listener receives "host-1"', async () => {
  const kit = createKit();

  const received: { requestId: string }[] = [];
  kit.on(contactSendRequest, (_input, output) => received.push(output));

  kit.override(contactSendRequest, async () => ({ requestId: 'host-1' }));

  renderApp(kit);

  fireEvent.press(screen.getByTestId('member-btn'));
  await waitFor(() => expect(received).toHaveLength(1));

  expect(FakeSdk.calls).toHaveLength(0);
  expect(received[0]!.requestId).toBe('host-1');
});

// ---------------------------------------------------------------------------
// T7 — 意图改绑
// ---------------------------------------------------------------------------

test('T7: rebind intent — host handler receives payload, flow does not run', async () => {
  const kit = createKit();

  const tappedPayloads: { groupId: string; userId: string }[] = [];
  kit.intents.bind(groupMemberTap, payload => {
    tappedPayloads.push(payload);
  });

  renderApp(kit);

  fireEvent.press(screen.getByTestId('member-btn'));
  await flushPromises();

  expect(tappedPayloads).toHaveLength(1);
  expect(tappedPayloads[0]).toEqual({ groupId: 'g1', userId: 'u1' });
  expect(FakeSdk.calls).toHaveLength(0);

  expect(screen.queryByTestId('user-profile-page')).toBeNull();
  expect(screen.queryByTestId('request-compose-page')).toBeNull();
});
