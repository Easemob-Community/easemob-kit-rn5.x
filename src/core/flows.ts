/**
 * src/core/flows.ts — EmFlow definitions and step library for the spike.
 *
 * Page/step separation:
 *   - Pages only receive typed input and return typed output.
 *   - Steps map ctx.data to page params, await page result, write result
 *     back to ctx.data.
 *   - Draft writes (onReasonChange) go through kit.updateSessionData so
 *     the page touches the session via sessionId, not ctx directly.
 *     (The alternative—injecting onDraftChange as a callback—is discussed
 *     in the report: it works for the built-in adapter but function params
 *     can't be passed through react-navigation route params, so the
 *     sessionId approach is used for adapter uniformity.)
 */

import { EmFlow, EmStep, FlowContext, KitEngine, StepResult } from './engine';
import { ContactAddData, contactSendRequest, groupMemberTap } from './ops';

// ---------------------------------------------------------------------------
// Step library (available but not all in the default flow)
// ---------------------------------------------------------------------------

export function makeUserProfileStep(kit: KitEngine): EmStep<ContactAddData> {
  return {
    id: 'userProfile',
    async run(ctx: FlowContext<ContactAddData>) {
      // Page receives: userId (read-only display)
      // Page returns: void (user clicked "add friend")
      const result = await kit.presentPage<void>(
        'userProfile',
        { userId: ctx.data.userId },
        ctx.sessionId,
      );
      return result.type === 'ok' ? StepResult.ok(undefined) : StepResult.back();
    },
  };
}

export function makeRequestComposeStep(kit: KitEngine): EmStep<ContactAddData> {
  return {
    id: 'requestCompose',
    async run(ctx: FlowContext<ContactAddData>) {
      // Page reads initial reason from session via sessionId.
      // Page writes drafts to session via kit.updateSessionData(sessionId, {reason}).
      // Step writes confirmed reason from page result into ctx.data.reason.
      const result = await kit.presentPage<string>(
        'requestCompose',
        {}, // params are minimal; page reads live data via sessionId
        ctx.sessionId,
      );
      if (result.type === 'ok') {
        ctx.data.reason = result.value; // step writes page result into typed data
      }
      return result.type === 'ok' ? StepResult.ok(undefined) : StepResult.back();
    },
  };
}

// ---------------------------------------------------------------------------
// contact.add flow
// ---------------------------------------------------------------------------

export function makeContactAddFlow(kit: KitEngine): EmFlow<ContactAddData> {
  const flow = new EmFlow<ContactAddData>();
  flow.addStep({
    id: 'send',
    async run(ctx: FlowContext<ContactAddData>) {
      await kit.run(contactSendRequest, {
        userId: ctx.data.userId,
        reason: ctx.data.reason,
      });
      return StepResult.ok(undefined);
    },
  });
  return flow;
}

// ---------------------------------------------------------------------------
// Default intent bindings
// ---------------------------------------------------------------------------

export function registerDefaultIntents(kit: KitEngine): void {
  kit.intents.bind(groupMemberTap, async ({ groupId, userId }) => {
    // fire-and-forget; errors are caught inside runFlow
    await kit.runFlow<ContactAddData>('contact.add', { userId, groupId });
  });
}
