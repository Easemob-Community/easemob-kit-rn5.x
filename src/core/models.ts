/**
 * src/core/models.ts
 *
 * 统一从定稿 catalog 导出 kit 层实体模型与枚举，
 * 避免各模块重复定义导致字段漂移。
 */

export {
  ConversationType,
  CandidateSource,
  CaptureMode,
  PermissionKind,
  ConnectionState,
  MessageType,
  MessageStatus,
  MessageDirection,
  GroupMemberRole,
  ContactRequestStatus,
} from '../generated/catalog';

export type {
  Conversation,
  Message,
  User,
  ContactRequest,
  Group,
  GroupMember,
  Location,
  Attachment,
  MediaFile,
  UserCard,
  CombineBody,
  QuoteRef,
  ReactionItem,
  PinnedMessageInfo,
  ChatThreadInfo,
  TranslationResult,
  ForwardTarget,
} from '../generated/catalog';
