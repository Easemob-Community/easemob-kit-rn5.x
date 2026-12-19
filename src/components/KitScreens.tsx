/**
 * src/components/KitScreens.tsx
 *
 * React-navigation screen wrappers for kit's built-in pages.
 * Host includes these in their Stack.Navigator:
 *
 *   <Stack.Screen name="userProfile"      component={KitUserProfileScreen} />
 *   <Stack.Screen name="requestCompose"   component={KitRequestComposeScreen} />
 *
 * Each wrapper uses `useKitPageResult` to wire beforeRemove → back and
 * complete → resolve + goBack, with a settled guard to prevent double-resolution.
 *
 * Host custom pages (T5) use `useKitPageResult` the same way — no internal
 * API exposure needed.
 */

import React, { useCallback, useEffect, useRef } from 'react';
import { KitEngine, PageResult } from '../core/engine';
import { ReactNavigationAdapter } from '../adapters/ReactNavigationAdapter';
import { ContactAddData } from '../core/ops';
import UserProfilePage from '../pages/UserProfilePage';
import RequestComposePage from '../pages/RequestComposePage';

// ---------------------------------------------------------------------------
// Low-level hook used by kit screens and host custom screens
// ---------------------------------------------------------------------------

interface KitRouteParams {
  callbackId: string;
  sessionId: string;
  [key: string]: unknown;
}

/** Navigation object exposed by react-navigation (minimal surface). */
interface NavObject {
  goBack(): void;
  addListener(event: 'beforeRemove', handler: () => void): () => void;
}

/**
 * Wire kit's callback mechanism into a react-navigation screen.
 * Returns `complete` and `back` helpers. The screen should:
 *   - Call `complete(value)` when the user finishes.
 *   - Call `back()` OR `navigation.goBack()` for a user-initiated back.
 *     (Both trigger beforeRemove → resolves with back.)
 */
export function useKitPageResult<T>(
  kit: KitEngine,
  route: { params: KitRouteParams },
  navigation: NavObject,
): { complete: (value: T) => void; back: () => void } {
  const adapter = kit.navAdapter as ReactNavigationAdapter;
  const { callbackId } = route.params;
  const settledRef = useRef(false);

  // beforeRemove fires for hardware back, swipe, header back, AND goBack() —
  // it is the single authoritative "this screen is leaving" signal.
  useEffect(() => {
    const unsub = navigation.addListener('beforeRemove', () => {
      if (!settledRef.current) {
        settledRef.current = true;
        adapter.resolveCallback(callbackId, { type: 'back' });
      }
    });
    return unsub;
  }, [navigation, adapter, callbackId]);

  const complete = useCallback(
    (value: T) => {
      if (!settledRef.current) {
        settledRef.current = true;
        adapter.resolveCallback(callbackId, { type: 'ok', value } as PageResult<unknown>);
        navigation.goBack(); // triggers beforeRemove, but settledRef=true → no-op there
      }
    },
    [adapter, callbackId, navigation],
  );

  const back = useCallback(() => {
    navigation.goBack(); // triggers beforeRemove → resolves back
  }, [navigation]);

  return { complete, back };
}

// ---------------------------------------------------------------------------
// Kit screen wrappers
// ---------------------------------------------------------------------------

interface ScreenProps {
  route: { params: KitRouteParams };
  navigation: NavObject;
  kit: KitEngine; // passed as initialParam from the navigator setup
}

export function KitUserProfileScreen({ route, navigation, kit }: ScreenProps): React.ReactElement {
  const { complete, back } = useKitPageResult<void>(kit, route, navigation);
  const { userId } = route.params;

  return (
    <UserProfilePage
      userId={userId as string}
      onComplete={() => complete(undefined as unknown as void)}
      onBack={back}
    />
  );
}

export function KitRequestComposeScreen({ route, navigation, kit }: ScreenProps): React.ReactElement {
  const { complete } = useKitPageResult<string>(kit, route, navigation);
  const { sessionId } = route.params;

  const session = kit.getSession(sessionId);
  const data = session?.data as ContactAddData | undefined;
  const initialReason = data?.reason ?? '';

  const handleReasonChange = useCallback(
    (reason: string) => kit.updateSessionData(sessionId, { reason }),
    [kit, sessionId],
  );

  return (
    <RequestComposePage
      initialReason={initialReason}
      onComplete={complete}
      onBack={() => navigation.goBack()}
      onReasonChange={handleReasonChange}
    />
  );
}
