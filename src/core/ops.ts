/**
 * src/core/ops.ts
 *
 * Op definitions, FakeSdk, and default op implementations for the spike.
 */

import { defineOp, defineIntent, KitEngine } from './engine';

// ---------------------------------------------------------------------------
// Fake SDK (stands in for real Easemob SDK — never imported in production)
// ---------------------------------------------------------------------------

export interface FakeSdkCall {
  userId: string;
  reason?: string;
}

export const FakeSdk = {
  calls: [] as FakeSdkCall[],
  nextId: 1,

  async sendFriendRequest(userId: string, reason?: string): Promise<string> {
    FakeSdk.calls.push({ userId, reason });
    return `req-${FakeSdk.nextId++}`;
  },

  reset() {
    FakeSdk.calls = [];
    FakeSdk.nextId = 1;
  },
};

// ---------------------------------------------------------------------------
// Op definitions
// ---------------------------------------------------------------------------

export const contactSendRequest = defineOp<
  { userId: string; reason?: string },
  { requestId: string }
>('contact.sendRequest');

// ---------------------------------------------------------------------------
// Intent definitions
// ---------------------------------------------------------------------------

export const groupMemberTap = defineIntent<{ groupId: string; userId: string }>(
  'groupMember.tap'
);

// ---------------------------------------------------------------------------
// Register default implementations on a kit engine
// ---------------------------------------------------------------------------

export function registerDefaultOps(kit: KitEngine): void {
  kit.register(contactSendRequest, async ({ userId, reason }) => {
    const requestId = await FakeSdk.sendFriendRequest(userId, reason);
    return { requestId };
  });
}
