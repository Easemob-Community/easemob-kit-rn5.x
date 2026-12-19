/**
 * src/data/DataLayer.ts
 *
 * In-memory data layer: conversations + message windows.
 * All writes are synchronous (JS single-threaded event loop).
 *
 * Key design (per docs/data-layer.md):
 * - Conversation key: `${type}:${conversationId}`
 * - Message primary key: messageId (server id after confirmed, local UUID while sending)
 * - Sending messages: stored with localId for correlation; replaced on confirmation
 * - Subscription: snapshot pushed on every change
 * - Window size: default 20 recent messages per conversation
 */

import { Conversation, ConversationType, Message } from '../core/models';

export const DEFAULT_WINDOW_SIZE = 20;

function msgSort(a: Message, b: Message): number {
  // Sending messages go last
  if (a.status === 'sending' && b.status !== 'sending') return 1;
  if (a.status !== 'sending' && b.status === 'sending') return -1;
  // Sort by serverTime ASC, then messageId lexicographically
  const dt = a.timestamp - b.timestamp;
  if (dt !== 0) return dt;
  return a.messageId < b.messageId ? -1 : a.messageId > b.messageId ? 1 : 0;
}

function convSort(a: Conversation, b: Conversation): number {
  if ((a.pinned ?? false) !== (b.pinned ?? false)) {
    return a.pinned ? -1 : 1;
  }
  return b.timestamp - a.timestamp;
}

export class DataLayer {
  /** convKey → Conversation */
  private _convStore = new Map<string, Conversation>();

  /** convKey → sorted Message[] window */
  private _windows = new Map<string, Message[]>();

  /** Conversation-list subscribers */
  private _convSubs = new Set<(convs: Conversation[]) => void>();

  /** Per-conversation message subscribers: convKey → subscribers */
  private _msgSubs = new Map<string, Set<(msgs: Message[]) => void>>();

  /** Currently "open" conversation key (window is active) */
  private _openConvKey: string | null = null;

  // ---- helpers ----

  convKey(type: ConversationType, conversationId: string): string {
    return `${type}:${conversationId}`;
  }

  get openConvKey(): string | null {
    return this._openConvKey;
  }

  setOpenConversation(key: string | null): void {
    this._openConvKey = key;
  }

  // ---- conversation CRUD ----

  upsertConversation(conv: Conversation): void {
    const key = this.convKey(conv.type, conv.conversationId);
    const existing = this._convStore.get(key);
    this._convStore.set(key, { ...existing, ...conv });
    this._notifyConvSubs();
  }

  updateConversationUnread(type: ConversationType, conversationId: string, unreadCount: number): void {
    const key = this.convKey(type, conversationId);
    const existing = this._convStore.get(key);
    if (existing) {
      this._convStore.set(key, { ...existing, unreadCount });
      this._notifyConvSubs();
    }
  }

  getConversationList(): Conversation[] {
    return [...this._convStore.values()].sort(convSort);
  }

  // ---- message window ----

  /**
   * Reset the entire message window for a conversation (e.g. initial load).
   * Replaces the window; notifies subscribers.
   */
  setMessageWindow(convKey: string, messages: Message[]): void {
    const sorted = [...messages].sort(msgSort);
    this._windows.set(convKey, sorted);
    this._notifyMsgSubs(convKey);
  }

  /**
   * Upsert a single message into the conversation's window.
   * If a message with the same messageId exists, it is updated in place.
   */
  upsertMessage(msg: Message): void {
    const key = this.convKey(msg.conversationType, msg.conversationId);
    if (!this._windows.has(key)) this._windows.set(key, []);
    const window = this._windows.get(key)!;
    const idx = window.findIndex(m => m.messageId === msg.messageId);
    if (idx >= 0) {
      window[idx] = msg;
    } else {
      window.push(msg);
    }
    window.sort(msgSort);
    this._notifyMsgSubs(key);
  }

  /**
   * Replace the local (sending) placeholder with the confirmed server message.
   * Identified by localId (SDK's localMsgId = localTime.toString()).
   * Ensures exactly ONE entry per message after confirmation.
   */
  confirmMessage(localId: string, convKey: string, serverMsg: Message): void {
    if (!this._windows.has(convKey)) this._windows.set(convKey, []);
    const window = this._windows.get(convKey)!;

    // Remove local placeholder (matched by localId or by its temporary msgId)
    const localIdx = window.findIndex(m => m.localId === localId || m.messageId === localId);
    if (localIdx >= 0) window.splice(localIdx, 1);

    // Upsert server message
    const serverIdx = window.findIndex(m => m.messageId === serverMsg.messageId);
    if (serverIdx >= 0) {
      window[serverIdx] = serverMsg;
    } else {
      window.push(serverMsg);
    }
    window.sort(msgSort);
    this._notifyMsgSubs(convKey);
  }

  getMessageWindow(convKey: string): Message[] {
    return [...(this._windows.get(convKey) ?? [])];
  }

  // ---- subscriptions ----

  subscribeConversations(cb: (convs: Conversation[]) => void): () => void {
    cb(this.getConversationList()); // immediate snapshot
    this._convSubs.add(cb);
    return () => this._convSubs.delete(cb);
  }

  subscribeMessages(convKey: string, cb: (msgs: Message[]) => void): () => void {
    cb(this.getMessageWindow(convKey)); // immediate snapshot
    if (!this._msgSubs.has(convKey)) this._msgSubs.set(convKey, new Set());
    this._msgSubs.get(convKey)!.add(cb);
    return () => this._msgSubs.get(convKey)?.delete(cb);
  }

  // ---- clear (on logout) ----

  clear(): void {
    this._convStore.clear();
    this._windows.clear();
    this._openConvKey = null;
    this._notifyConvSubs();
  }

  // ---- private notifications ----

  private _notifyConvSubs(): void {
    const list = this.getConversationList();
    for (const cb of this._convSubs) cb(list);
  }

  private _notifyMsgSubs(convKey: string): void {
    const msgs = this.getMessageWindow(convKey);
    for (const cb of this._msgSubs.get(convKey) ?? []) cb(msgs);
  }
}
