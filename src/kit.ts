/**
 * src/kit.ts — Default kit singleton setup.
 */

import { KitEngine } from './core/engine';
import { registerDefaultOps } from './core/ops';
import { makeContactAddFlow, registerDefaultIntents } from './core/flows';
import { BuiltinStackAdapter } from './adapters/BuiltinAdapter';
import UserProfilePage from './pages/UserProfilePage';
import RequestComposePage from './pages/RequestComposePage';

/** Shared kit singleton. Tests call kit.reset() in beforeEach. */
export const kit = new KitEngine();

/** Create and configure a fresh kit + built-in adapter for use in tests. */
export function createKit(): { kit: KitEngine; builtinAdapter: BuiltinStackAdapter } {
  const engine = new KitEngine();
  const adapter = createBuiltinAdapter(engine);
  engine.navAdapter = adapter;
  _registerAll(engine);
  return { kit: engine, builtinAdapter: adapter };
}

/** Wire up ops, flows, intents on a kit instance. */
export function _registerAll(engine: KitEngine): void {
  registerDefaultOps(engine);
  engine.flows.register('contact.add', makeContactAddFlow(engine));
  registerDefaultIntents(engine);
}

/** Create and wire a BuiltinStackAdapter with kit's default pages registered. */
export function createBuiltinAdapter(engine: KitEngine): BuiltinStackAdapter {
  const adapter = new BuiltinStackAdapter();

  adapter.registerPage('userProfile', (params, callbacks) => {
    const { userId } = params as { userId: string };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react');
    return React.createElement(UserProfilePage, {
      userId,
      onComplete: () => callbacks.complete<void>(undefined as unknown as void),
      onBack: callbacks.back,
    });
  });

  adapter.registerPage('requestCompose', (params, callbacks, sessionId) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react');
    return React.createElement(RequestComposePage, {
      // initial reason is read from live session data at render time
      initialReason: (engine.getSession(sessionId)?.data?.reason as string | undefined) ?? '',
      onComplete: (reason: string) => callbacks.complete<string>(reason),
      onBack: callbacks.back,
      onReasonChange: (reason: string) => engine.updateSessionData(sessionId, { reason }),
    });
  });

  return adapter;
}
