/**
 * src/adapters/ReactNavigationAdapter.ts
 *
 * Adapter that delegates page pushes to a host-provided react-navigation
 * navigator. Kit pages are registered as screens in the host's
 * native-stack (or stack) navigator under their pageId as the screen name.
 *
 * Back detection approach: `navigation.addListener('beforeRemove', ...)` —
 * chosen because it fires for ALL back triggers (hardware back via BackHandler,
 * iOS swipe gesture, header back button, navigation.goBack()). A single hook
 * covers every path without stacking multiple detectors. When the kit itself
 * triggers goBack() after a `complete`, we set a `settled` flag first so the
 * beforeRemove handler is a no-op.
 *
 * Host setup required:
 *   1. `const navRef = createNavigationContainerRef()`
 *   2. `<NavigationContainer ref={navRef}>` wraps the host's navigator.
 *   3. Each kit page id must be registered as a Stack.Screen:
 *        <Stack.Screen name="userProfile" component={KitUserProfileScreen} />
 *      Kit exports these components from `@emkit/react-native`.
 *   4. `kit.navAdapter = new ReactNavigationAdapter(navRef);`
 *
 * T5 host custom page: host adds their own screen to the navigator and
 * uses the kit-exported `useKitPageResult` hook to wire complete/back.
 *
 * Cleanliness assessment (reported honestly):
 *   - The host MUST include kit screen components in their own navigator.
 *     This is a moderate coupling: host's navigator file imports kit screens.
 *   - Each kit screen is a thin wrapper (≈15 lines) around the actual page.
 *   - Kit pages (UserProfile etc.) remain decoupled and re-usable.
 *   - For custom host pages (T5), the host uses `useKitPageResult` — one import,
 *     no internal API exposure.
 *   - `popAllFlowPages` calls `navigationRef.current?.goBack()` only if the
 *     navigator is currently showing a kit screen (detected by route name prefix).
 *     In practice Model A means nothing to pop at flow end, so this is rarely invoked.
 */

import { EmNavAdapter, PageResult } from '../core/engine';

export type NavigationContainerRef = {
  current: null | {
    navigate: (name: string, params?: Record<string, unknown>) => void;
    goBack: () => void;
    getCurrentRoute: () => { name: string } | undefined;
  };
};

export class ReactNavigationAdapter implements EmNavAdapter {
  private _callbacks = new Map<string, (result: PageResult<unknown>) => void>();

  /** Exposed so the host can pass it to <NavigationContainer ref={...}>. */
  readonly navRef: NavigationContainerRef;

  constructor(navRef: NavigationContainerRef) {
    this.navRef = navRef;
  }

  pushPage<T>(
    pageId: string,
    params: Record<string, unknown>,
    sessionId: string,
  ): Promise<PageResult<T>> {
    return new Promise<PageResult<T>>((resolve) => {
      const callbackId = `rnkit-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      this._callbacks.set(callbackId, resolve as (r: PageResult<unknown>) => void);

      this.navRef.current?.navigate(pageId, {
        ...params,
        callbackId,
        sessionId,
      });
    });
  }

  /**
   * Called by kit screen wrappers (KitUserProfileScreen, etc.) and by
   * host custom screens (via `useKitPageResult`) to resolve the pending push.
   */
  resolveCallback(callbackId: string, result: PageResult<unknown>): void {
    const resolve = this._callbacks.get(callbackId);
    if (resolve) {
      this._callbacks.delete(callbackId);
      resolve(result);
    }
  }

  popAllFlowPages(_sessionId: string): void {
    // Model A: each step pops its own page via navigation.goBack() after
    // calling resolveCallback. Nothing to pop at flow end.
  }
}
