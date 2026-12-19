/**
 * src/core/ops.ts — Op definitions, FakeSdk, ContactAddData, default impls.
 */

import { defineOp, defineIntent, KitEngine, EmOp } from './engine';

// ---------------------------------------------------------------------------
// Typed flow data
// ---------------------------------------------------------------------------

export interface ContactAddData {
  userId: string;
  groupId?: string;
  reason?: string;
  requestId?: string;
  extra?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// FakeSdk
// ---------------------------------------------------------------------------

export interface FakeSdkCall {
  userId: string;
  reason?: string;
}

export const FakeSdk = {
  calls: [] as FakeSdkCall[],
  nextId: 1,
  shouldFail: false,

  async sendFriendRequest(userId: string, reason?: string): Promise<string> {
    if (FakeSdk.shouldFail) throw new Error('FakeSdk: simulated failure');
    FakeSdk.calls.push({ userId, reason });
    return `req-${FakeSdk.nextId++}`;
  },

  reset() {
    FakeSdk.calls = [];
    FakeSdk.nextId = 1;
    FakeSdk.shouldFail = false;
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
// Register default op implementations on a kit engine
// ---------------------------------------------------------------------------

export function registerDefaultOps(kit: KitEngine): void {
  kit.register(contactSendRequest, async ({ userId, reason }) => {
    const requestId = await FakeSdk.sendFriendRequest(userId, reason);
    return { requestId };
  });
}
