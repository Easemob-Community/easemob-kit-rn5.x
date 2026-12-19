/**
 * __tests__/ops.test.tsx — T1–T10, parameterized over both nav adapters.
 *
 * Hardware back simulation:
 *   - Builtin adapter: BackHandlerMock.mockPressBack()
 *   - React-navigation adapter: BackHandlerMock.mockPressBack() triggers
 *     react-navigation's BackHandler listener → navigation.goBack() →
 *     beforeRemove fires on the current screen → resolves step with back.
 */

import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import {
  render,
  fireEvent,
  screen,
  waitFor,
  act,
  cleanup,
} from '@testing-library/react-native';
import { BackHandler } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// ---------------------------------------------------------------------------
// Use react-native's built-in BackHandler mock (has mockPressBack)
// ---------------------------------------------------------------------------

jest.mock(
  'react-native/Libraries/Utilities/BackHandler',
  () => require('react-native/Libraries/Utilities/__mocks__/BackHandler'),
);

const BackHandlerMock = BackHandler as typeof BackHandler & {
  mockPressBack: () => void;
};

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { KitEngine } from '../src/core/engine';
import { FakeSdk, contactSendRequest, groupMemberTap } from '../src/core/ops';
import { registerDefaultOps } from '../src/core/ops';
import {
  makeUserProfileStep,
  makeRequestComposeStep,
  makeContactAddFlow,
  registerDefaultIntents,
} from '../src/core/flows';
import { BuiltinStackAdapter } from '../src/adapters/BuiltinAdapter';
import { ReactNavigationAdapter } from '../src/adapters/ReactNavigationAdapter';
import EmkitStackHost from '../src/components/EmkitStackHost';
import { KitUserProfileScreen, KitRequestComposeScreen, useKitPageResult } from '../src/components/KitScreens';
import GroupDetailPage from '../src/pages/GroupDetailPage';
import UserProfilePage from '../src/pages/UserProfilePage';
import RequestComposePage from '../src/pages/RequestComposePage';
import { createBuiltinAdapter, _registerAll } from '../src/kit';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const flushPromises = () =>
  act(async () => { await new Promise<void>(r => setTimeout(r, 0)); });

function freshKit(): KitEngine {
  const kit = new KitEngine();
  _registerAll(kit);
  return kit;
}

// ---------------------------------------------------------------------------
// Builtin adapter render helper
// ---------------------------------------------------------------------------

function renderBuiltin(kit: KitEngine, adapter: BuiltinStackAdapter) {
  return render(
    <EmkitStackHost kit={kit} adapter={adapter}>
      <GroupDetailPage kit={kit} groupId="g1" memberUserId="u1" />
    </EmkitStackHost>,
  );
}

// ---------------------------------------------------------------------------
// React-navigation adapter render helper
// ---------------------------------------------------------------------------

const Stack = createNativeStackNavigator();

function RNApp({
  kit,
  extraScreens,
}: {
  kit: KitEngine;
  extraScreens?: Array<{ name: string; component: React.ComponentType<any> }>;
}) {
  return (
    <Stack.Navigator>
      <Stack.Screen name="GroupDetail">
        {() => <GroupDetailPage kit={kit} groupId="g1" memberUserId="u1" />}
      </Stack.Screen>
      <Stack.Screen name="userProfile">
        {(props: any) => <KitUserProfileScreen {...props} kit={kit} />}
      </Stack.Screen>
      <Stack.Screen name="requestCompose">
        {(props: any) => <KitRequestComposeScreen {...props} kit={kit} />}
      </Stack.Screen>
      {extraScreens?.map(s => (
        <Stack.Screen key={s.name} name={s.name}>
          {(props: any) => <s.component {...props} kit={kit} />}
        </Stack.Screen>
      ))}
    </Stack.Navigator>
  );
}

function renderRN(
  kit: KitEngine,
  adapter: ReactNavigationAdapter,
  extraScreens?: Array<{ name: string; component: React.ComponentType<any> }>,
) {
  return render(
    <NavigationContainer ref={adapter.navRef as any}>
      <RNApp kit={kit} extraScreens={extraScreens} />
    </NavigationContainer>,
  );
}

// ---------------------------------------------------------------------------
// Host custom page (T5)
// ---------------------------------------------------------------------------

function HostCustomPageScreen({
  route,
  navigation,
  kit,
}: {
  route: any;
  navigation: any;
  kit: KitEngine;
}) {
  const { complete } = useKitPageResult<string>(kit, route, navigation);
  return (
    <View testID="host-custom-page">
      <TouchableOpacity testID="host-complete-btn" onPress={() => complete('from host')}>
        <Text>完成</Text>
      </TouchableOpacity>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Parameterized test runner
// ---------------------------------------------------------------------------

type AdapterType = 'builtin' | 'react-navigation';

function runSuite(adapterType: AdapterType) {
  describe(`adapter: ${adapterType}`, () => {
    let kit: KitEngine;
    let builtinAdapter: BuiltinStackAdapter;
    let rnAdapter: ReactNavigationAdapter;

    function setupKit() {
      kit = freshKit();
      if (adapterType === 'builtin') {
        builtinAdapter = createBuiltinAdapter(kit);
        kit.navAdapter = builtinAdapter;
      } else {
        const navRef = createNavigationContainerRef<Record<string, object | undefined>>();
        rnAdapter = new ReactNavigationAdapter(navRef as any);
        kit.navAdapter = rnAdapter;
      }
    }

    function renderApp(extraScreens?: Array<{ name: string; component: React.ComponentType<any> }>) {
      if (adapterType === 'builtin') {
        return renderBuiltin(kit, builtinAdapter);
      } else {
        return renderRN(kit, rnAdapter, extraScreens);
      }
    }

    beforeEach(() => {
      FakeSdk.reset();
      setupKit();
    });

    afterEach(() => {
      cleanup();
    });

    // ---- T1 ----------------------------------------------------------------
    test('T1: default flow — FakeSdk called once, on-listener receives output', async () => {
      const received: { requestId: string }[] = [];
      kit.on(contactSendRequest, (_i, o) => received.push(o));

      renderApp();
      fireEvent.press(screen.getByTestId('member-btn'));
      await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));

      expect(FakeSdk.calls[0]).toEqual({ userId: 'u1', reason: undefined });
      expect(received[0]!.requestId).toMatch(/^req-/);
      expect(screen.queryByTestId('user-profile-page')).toBeNull();
    });

    // ---- T2 ----------------------------------------------------------------
    test('T2: inserted steps — full UI flow passes reason "hi" to FakeSdk', async () => {
      const flow = kit.flows.get('contact.add')!;
      flow.insertBefore('send', makeUserProfileStep(kit));
      flow.insertBefore('send', makeRequestComposeStep(kit));

      renderApp();
      fireEvent.press(screen.getByTestId('member-btn'));
      await waitFor(() => screen.getByTestId('user-profile-page'));

      fireEvent.press(screen.getByTestId('add-friend-btn'));
      await waitFor(() => screen.getByTestId('request-compose-page'));

      fireEvent.changeText(screen.getByTestId('reason-input'), 'hi');
      await flushPromises();
      fireEvent.press(screen.getByTestId('send-btn'));
      await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));

      expect(FakeSdk.calls[0]).toEqual({ userId: 'u1', reason: 'hi' });
      expect(screen.queryByTestId('request-compose-page')).toBeNull();
    });

    // ---- T3 ----------------------------------------------------------------
    test('T3: back preserves draft and double-back cancels flow', async () => {
      const flow = kit.flows.get('contact.add')!;
      flow.insertBefore('send', makeUserProfileStep(kit));
      flow.insertBefore('send', makeRequestComposeStep(kit));

      renderApp();
      fireEvent.press(screen.getByTestId('member-btn'));
      await waitFor(() => screen.getByTestId('user-profile-page'));

      fireEvent.press(screen.getByTestId('add-friend-btn'));
      await waitFor(() => screen.getByTestId('request-compose-page'));

      // Type draft and hardware-back
      fireEvent.changeText(screen.getByTestId('reason-input'), 'draft');
      await flushPromises();
      await act(async () => { BackHandlerMock.mockPressBack(); });
      await waitFor(() => screen.getByTestId('user-profile-page'));
      expect(screen.queryByTestId('request-compose-page')).toBeNull();

      // Re-enter requestCompose — initial value should be "draft"
      fireEvent.press(screen.getByTestId('add-friend-btn'));
      await waitFor(() => screen.getByTestId('request-compose-page'));
      expect(screen.getByTestId('reason-input').props.value).toBe('draft');

      // Consecutive back × 2 → cancel
      await act(async () => { BackHandlerMock.mockPressBack(); });
      await waitFor(() => screen.getByTestId('user-profile-page'));
      await act(async () => { BackHandlerMock.mockPressBack(); });
      await flushPromises();

      expect(FakeSdk.calls).toHaveLength(0);
      expect(screen.queryByTestId('user-profile-page')).toBeNull();
    });

    // ---- T4 ----------------------------------------------------------------
    test('T4: intercept appends " [via demo]" and receives requestId', async () => {
      const flow = kit.flows.get('contact.add')!;
      flow.insertBefore('send', makeUserProfileStep(kit));
      flow.insertBefore('send', makeRequestComposeStep(kit));

      let interceptedId: string | null = null;
      kit.intercept(contactSendRequest, async (input, next) => {
        const out = await next({ ...input, reason: (input.reason ?? '') + ' [via demo]' });
        interceptedId = out.requestId;
        return out;
      });

      renderApp();
      fireEvent.press(screen.getByTestId('member-btn'));
      await waitFor(() => screen.getByTestId('user-profile-page'));
      fireEvent.press(screen.getByTestId('add-friend-btn'));
      await waitFor(() => screen.getByTestId('request-compose-page'));
      fireEvent.changeText(screen.getByTestId('reason-input'), 'hello');
      await flushPromises();
      fireEvent.press(screen.getByTestId('send-btn'));
      await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));

      expect(FakeSdk.calls[0]).toEqual({ userId: 'u1', reason: 'hello [via demo]' });
      expect(interceptedId).toMatch(/^req-/);
    });

    // ---- T5 ----------------------------------------------------------------
    test('T5: host page via presentPage — complete("from host") reaches FakeSdk', async () => {
      const flow = kit.flows.get('contact.add')!;
      flow.insertBefore('send', makeUserProfileStep(kit));
      flow.insertBefore('send', makeRequestComposeStep(kit));

      // Replace requestCompose with host custom page
      flow.replace('requestCompose', {
        id: 'requestCompose',
        async run(ctx) {
          const result = await kit.presentPage<string>('hostCustom', {}, ctx.sessionId);
          if (result.type === 'ok') ctx.data.reason = result.value;
          return result.type === 'ok' ? { type: 'ok', value: undefined } : { type: 'back' };
        },
      });

      if (adapterType === 'builtin') {
        // Register host custom page factory with the builtin adapter
        builtinAdapter.registerPage('hostCustom', (_params, callbacks) =>
          React.createElement(View, { testID: 'host-custom-page' },
            React.createElement(TouchableOpacity, {
              testID: 'host-complete-btn',
              onPress: () => callbacks.complete<string>('from host'),
            }, React.createElement(Text, null, '完成')),
          ),
        );
        renderApp();
      } else {
        // For RN adapter, render with extra screen
        renderApp([{ name: 'hostCustom', component: HostCustomPageScreen }]);
      }

      fireEvent.press(screen.getByTestId('member-btn'));
      await waitFor(() => screen.getByTestId('user-profile-page'));
      fireEvent.press(screen.getByTestId('add-friend-btn'));
      await waitFor(() => screen.getByTestId('host-custom-page'));
      fireEvent.press(screen.getByTestId('host-complete-btn'));
      await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));

      expect(FakeSdk.calls[0]).toEqual({ userId: 'u1', reason: 'from host' });
      expect(screen.queryByTestId('host-custom-page')).toBeNull();
    });

    // ---- T6 ----------------------------------------------------------------
    test('T6: override op — FakeSdk not called, on-listener receives "host-1"', async () => {
      const received: { requestId: string }[] = [];
      kit.on(contactSendRequest, (_i, o) => received.push(o));
      kit.override(contactSendRequest, async () => ({ requestId: 'host-1' }));

      renderApp();
      fireEvent.press(screen.getByTestId('member-btn'));
      await waitFor(() => expect(received).toHaveLength(1));

      expect(FakeSdk.calls).toHaveLength(0);
      expect(received[0]!.requestId).toBe('host-1');
    });

    // ---- T7 ----------------------------------------------------------------
    test('T7: rebind intent — host handler receives payload, flow does not run', async () => {
      const tapped: { groupId: string; userId: string }[] = [];
      kit.intents.bind(groupMemberTap, p => { tapped.push(p); });

      renderApp();
      fireEvent.press(screen.getByTestId('member-btn'));
      await flushPromises();

      expect(tapped).toHaveLength(1);
      expect(tapped[0]).toEqual({ groupId: 'g1', userId: 'u1' });
      expect(FakeSdk.calls).toHaveLength(0);
    });

    // ---- T9 ----------------------------------------------------------------
    describe('T9: flow lifecycle events', () => {
      test('T9a: flow.completed fires after T1-style flow', async () => {
        const completed: any[] = [];
        kit.onFlowEvent('flow.completed', e => completed.push(e));

        renderApp();
        fireEvent.press(screen.getByTestId('member-btn'));
        await waitFor(() => expect(completed).toHaveLength(1));

        expect(completed[0].flowName).toBe('contact.add');
        expect(completed[0].sessionId).toBeTruthy();
      });

      test('T9b: flow.cancelled fires when T3-style double-back cancels', async () => {
        const cancelled: any[] = [];
        kit.onFlowEvent('flow.cancelled', e => cancelled.push(e));

        const flow = kit.flows.get('contact.add')!;
        flow.insertBefore('send', makeUserProfileStep(kit));

        renderApp();
        fireEvent.press(screen.getByTestId('member-btn'));
        await waitFor(() => screen.getByTestId('user-profile-page'));
        await act(async () => { BackHandlerMock.mockPressBack(); }); // back from first step → cancel
        await flushPromises();

        expect(cancelled).toHaveLength(1);
        expect(cancelled[0].flowName).toBe('contact.add');
      });

      test('T9c: flow.failed fires when FakeSdk throws', async () => {
        const failed: any[] = [];
        kit.onFlowEvent('flow.failed', e => failed.push(e));
        FakeSdk.shouldFail = true;

        renderApp();
        fireEvent.press(screen.getByTestId('member-btn'));
        await waitFor(() => expect(failed).toHaveLength(1));

        expect(failed[0].error.message).toMatch(/simulated failure/);
        expect(failed[0].flowName).toBe('contact.add');
      });
    });

    // ---- T10 ---------------------------------------------------------------
    test('T10: session cleaned up after each flow', async () => {
      renderApp();

      // Run flow to completion
      fireEvent.press(screen.getByTestId('member-btn'));
      await waitFor(() => expect(FakeSdk.calls).toHaveLength(1));
      expect(kit.activeSessionCount).toBe(0);

      // Run flow to cancel (insert UI step, back immediately)
      FakeSdk.reset();
      const flow2 = kit.flows.get('contact.add')!;
      flow2.insertBefore('send', makeUserProfileStep(kit));

      fireEvent.press(screen.getByTestId('member-btn'));
      await waitFor(() => screen.getByTestId('user-profile-page'));
      await act(async () => { BackHandlerMock.mockPressBack(); });
      await flushPromises();
      expect(kit.activeSessionCount).toBe(0);
    });
  });
}

// ---------------------------------------------------------------------------
// Run suite for both adapters
// ---------------------------------------------------------------------------

runSuite('builtin');
runSuite('react-navigation');
