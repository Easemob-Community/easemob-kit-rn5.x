/**
 * src/core/models.ts — kit-layer entity types (data layer entities).
 *
 * These are kit's in-memory view types, distinct from SDK types.
 * SDK-to-kit conversions happen in src/sdk/SdkAdapter.ts.
 *
 * catalog.json version: 0.1.0
 */

export type ConversationType = 'single' | 'group';

export type MessageStatus = 'sending' | 'sent' | 'failed' | 'received';

export type MessageType =
  | 'text'
  | 'image'
  | 'voice'
  | 'video'
  | 'file'
  | 'location'
  | 'userCard'
  | 'custom'
  | 'unknown';

/** Message entity. Primary key: messageId (server id; local id while sending). */
export interface Message {
  /** Server-assigned id after confirmed; local UUID while status='sending'. */
  messageId: string;
  /** Original local id (SDK's localMsgId = localTime.toString()) — preserved as alias. */
  localId: string;
  conversationId: string;
  conversationType: ConversationType;
  type: MessageType;
  from: string;
  to: string;
  /** Body text for type='text'. */
  text?: string;
  /** Extension attributes (maps to SDK's ChatMessage.attributes). */
  ext?: Record<string, unknown>;
  /** Server timestamp (ms); localTime while sending. */
  timestamp: number;
  localTime: number;
  status: MessageStatus;
  isRead: boolean;
}

/** Conversation entity. Primary key: (type, conversationId). */
export interface Conversation {
  conversationId: string;
  type: ConversationType;
  unreadCount: number;
  lastMessage?: Message;
  /** Server timestamp of last message; 0 if no messages. */
  timestamp: number;
  pinned?: boolean;
  muted?: boolean;
  name?: string;
  avatar?: string;
}

export interface User {
  userId: string;
  name?: string;
  avatar?: string;
}

export interface ContactRequest {
  userId: string;
  reason?: string;
  timestamp: number;
}

export interface Group {
  groupId: string;
  name?: string;
  memberCount?: number;
  owner?: string;
}

export interface GroupMember {
  groupId: string;
  userId: string;
  name?: string;
  role?: string;
}
