/**
 * src/core/flows.ts
 *
 * Built-in flow definitions and step library for the spike.
 */

import React from 'react';
import { Flow, KitEngine, StepResult } from './engine';
import { contactSendRequest, groupMemberTap } from './ops';
import UserProfilePage from '../pages/UserProfilePage';
import RequestComposePage from '../pages/RequestComposePage';

// ---------------------------------------------------------------------------
// Step library (available but not all enabled by default)
// ---------------------------------------------------------------------------

/**
 * userProfile step: shows userId, button "加好友" → ok.
 * Not in the default flow; host can insertBefore('send', userProfileStep).
 */
export function makeUserProfileStep(kit: KitEngine) {
  return {
    id: 'userProfile',
    run: async (ctx: { data: Record<string, unknown> }) => {
      return kit.presentForResult<void>((complete, goBack) =>
        React.createElement(UserProfilePage, {
          userId: ctx.data.userId as string,
          onComplete: complete,
          onBack: goBack,
        })
      );
    },
  };
}

/**
 * requestCompose step: text input, initial value from ctx.data.reason.
 * Saves current input back to ctx.data.reason on every change (for T3 back-restore).
 * Not in the default flow; host can insertBefore('send', requestComposeStep).
 */
export function makeRequestComposeStep(kit: KitEngine) {
  return {
    id: 'requestCompose',
    run: async (ctx: { data: Record<string, unknown> }) => {
      const result = await kit.presentForResult<string>((complete, goBack) =>
        React.createElement(RequestComposePage, {
          initialReason: (ctx.data.reason as string | undefined) ?? '',
          onComplete: (reason: string) => {
            ctx.data.reason = reason;
            complete(reason);
          },
          onBack: goBack,
          onReasonChange: (reason: string) => {
            // Save continuously so hardware-back can restore (T3)
            ctx.data.reason = reason;
          },
        })
      );
      return result;
    },
  };
}

// ---------------------------------------------------------------------------
// contact.add flow
// ---------------------------------------------------------------------------

export function makeContactAddFlow(kit: KitEngine): Flow {
  const flow = new Flow();

  // Default: single non-UI step that calls the op directly
  flow.addStep({
    id: 'send',
    run: async (ctx) => {
      await kit.run(contactSendRequest, {
        userId: ctx.data.userId as string,
        reason: ctx.data.reason as string | undefined,
      });
      return StepResult.ok(undefined);
    },
  });

  return flow;
}

// ---------------------------------------------------------------------------
// Wire default intent binding
// ---------------------------------------------------------------------------

export function registerDefaultIntents(kit: KitEngine): void {
  kit.intents.bind(groupMemberTap, async ({ groupId: _groupId, userId }) => {
    await kit.runFlow('contact.add', { userId });
  });
}
