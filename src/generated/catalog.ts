// 由 tools/catalog/gen.mjs 根据 spec/catalog.json 生成，请勿手工修改。
// catalog version 0.1.0

import { Op, Intent } from './op';
import type { Conversation, Message, User, ContactRequest, Group, GroupMember } from './models';

/** 会话类型（一期不含聊天室） */
export enum ConversationType {
  Single = 'single',
  Group = 'group',
}

/** 选择成员时的候选来源 */
export enum CandidateSource {
  Contacts = 'contacts',
  GroupMembers = 'groupMembers',
}

/** 拍摄模式 */
export enum CaptureMode {
  Photo = 'photo',
  Video = 'video',
}

/** 系统权限 */
export enum PermissionKind {
  Camera = 'camera',
  PhotoLibrary = 'photoLibrary',
  Microphone = 'microphone',
  Location = 'location',
}

/** 连接状态 */
export enum ConnectionState {
  Connecting = 'connecting',
  Connected = 'connected',
  Disconnected = 'disconnected',
}

/** 位置，坐标使用 GCJ-02 */
export interface Location {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}

/** 选择或录制得到的本地文件 */
export interface MediaFile {
  localPath: string;
  mimeType?: string;
  fileName?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  durationMs?: number;
}

/** 名片消息内容（自定义消息 userCard） */
export interface UserCard {
  userId: string;
  nickname?: string;
  avatarUrl?: string;
}

/** auth.login 的输入 */
export interface AuthLoginInput {
  userId: string;
}

/** conversation.loadList 的输入 */
export interface ConversationLoadListInput {
  cursor?: string;
}

/** conversation.loadList 的输出 */
export interface ConversationLoadListOutput {
  items: Conversation[];
  nextCursor?: string;
}

/** conversation.delete 的输入 */
export interface ConversationDeleteInput {
  conversationId: string;
  type: ConversationType;
  deleteMessages: boolean;
}

/** conversation.markRead 的输入 */
export interface ConversationMarkReadInput {
  conversationId: string;
  type: ConversationType;
}

/** conversation.setPinned 的输入 */
export interface ConversationSetPinnedInput {
  conversationId: string;
  type: ConversationType;
  pinned: boolean;
}

/** conversation.setMuted 的输入 */
export interface ConversationSetMutedInput {
  conversationId: string;
  type: ConversationType;
  muted: boolean;
}

/** message.send 的输入 */
export interface MessageSendInput {
  message: Message;
}

/** message.send 的输出 */
export interface MessageSendOutput {
  message: Message;
}

/** message.resend 的输入 */
export interface MessageResendInput {
  messageId: string;
}

/** message.resend 的输出 */
export interface MessageResendOutput {
  message: Message;
}

/** message.loadHistory 的输入 */
export interface MessageLoadHistoryInput {
  conversationId: string;
  type: ConversationType;
  beforeMessageId?: string;
  limit: number;
}

/** message.loadHistory 的输出 */
export interface MessageLoadHistoryOutput {
  items: Message[];
}

/** message.recall 的输入 */
export interface MessageRecallInput {
  messageId: string;
}

/** message.delete 的输入 */
export interface MessageDeleteInput {
  messageId: string;
}

/** message.sendReadAck 的输入 */
export interface MessageSendReadAckInput {
  conversationId: string;
  messageId: string;
}

/** message.downloadAttachment 的输入 */
export interface MessageDownloadAttachmentInput {
  messageId: string;
}

/** message.downloadAttachment 的输出 */
export interface MessageDownloadAttachmentOutput {
  localPath: string;
}

/** contact.loadList 的输出 */
export interface ContactLoadListOutput {
  items: User[];
}

/** contact.searchUser 的输入 */
export interface ContactSearchUserInput {
  keyword: string;
}

/** contact.searchUser 的输出 */
export interface ContactSearchUserOutput {
  items: User[];
}

/** contact.sendRequest 的输入 */
export interface ContactSendRequestInput {
  userId: string;
  reason?: string;
}

/** contact.loadRequests 的输出 */
export interface ContactLoadRequestsOutput {
  items: ContactRequest[];
}

/** contact.acceptRequest 的输入 */
export interface ContactAcceptRequestInput {
  userId: string;
}

/** contact.declineRequest 的输入 */
export interface ContactDeclineRequestInput {
  userId: string;
}

/** contact.remove 的输入 */
export interface ContactRemoveInput {
  userId: string;
}

/** group.loadJoined 的输入 */
export interface GroupLoadJoinedInput {
  cursor?: string;
}

/** group.loadJoined 的输出 */
export interface GroupLoadJoinedOutput {
  items: Group[];
  nextCursor?: string;
}

/** group.fetchInfo 的输入 */
export interface GroupFetchInfoInput {
  groupId: string;
}

/** group.fetchInfo 的输出 */
export interface GroupFetchInfoOutput {
  group: Group;
}

/** group.create 的输入 */
export interface GroupCreateInput {
  name: string;
  description?: string;
  memberIds: string[];
  allowMemberInvite: boolean;
}

/** group.create 的输出 */
export interface GroupCreateOutput {
  groupId: string;
}

/** group.updateInfo 的输入 */
export interface GroupUpdateInfoInput {
  groupId: string;
  name?: string;
  description?: string;
}

/** group.loadMembers 的输入 */
export interface GroupLoadMembersInput {
  groupId: string;
  cursor?: string;
}

/** group.loadMembers 的输出 */
export interface GroupLoadMembersOutput {
  items: GroupMember[];
  nextCursor?: string;
}

/** group.addMembers 的输入 */
export interface GroupAddMembersInput {
  groupId: string;
  userIds: string[];
}

/** group.removeMembers 的输入 */
export interface GroupRemoveMembersInput {
  groupId: string;
  userIds: string[];
}

/** group.leave 的输入 */
export interface GroupLeaveInput {
  groupId: string;
}

/** group.destroy 的输入 */
export interface GroupDestroyInput {
  groupId: string;
}

/** group.transferOwner 的输入 */
export interface GroupTransferOwnerInput {
  groupId: string;
  newOwnerId: string;
}

/** members.select 的输入 */
export interface MembersSelectInput {
  source: CandidateSource;
  groupId?: string;
  preselected: string[];
  excluded: string[];
  min: number;
  max: number;
}

/** members.select 的输出 */
export interface MembersSelectOutput {
  userIds: string[];
}

/** contact.pick 的输入 */
export interface ContactPickInput {
  source: CandidateSource;
  groupId?: string;
}

/** contact.pick 的输出 */
export interface ContactPickOutput {
  userId: string;
}

/** media.pickImage 的输入 */
export interface MediaPickImageInput {
  maxCount: number;
}

/** media.pickImage 的输出 */
export interface MediaPickImageOutput {
  files: MediaFile[];
}

/** media.pickVideo 的输出 */
export interface MediaPickVideoOutput {
  file: MediaFile;
}

/** media.capture 的输入 */
export interface MediaCaptureInput {
  mode: CaptureMode;
}

/** media.capture 的输出 */
export interface MediaCaptureOutput {
  file: MediaFile;
}

/** file.pick 的输出 */
export interface FilePickOutput {
  file: MediaFile;
}

/** location.pick 的输出 */
export interface LocationPickOutput {
  location: Location;
}

/** location.view 的输入 */
export interface LocationViewInput {
  location: Location;
  messageId: string;
}

/** voice.record 的输入 */
export interface VoiceRecordInput {
  maxDurationMs: number;
}

/** voice.record 的输出 */
export interface VoiceRecordOutput {
  file: MediaFile;
}

/** dialog.confirm 的输入 */
export interface DialogConfirmInput {
  title: string;
  message?: string;
  confirmText?: string;
  destructive: boolean;
}

/** dialog.confirm 的输出 */
export interface DialogConfirmOutput {
  confirmed: boolean;
}

/** contact.addFlow 的输入 */
export interface ContactAddFlowInput {
  userId: string;
}

/** contact.addFlow 的会话数据（ctx.data） */
export interface ContactAddFlowData {
  userId: string;
  reason?: string;
}

/** contact.removeFlow 的输入 */
export interface ContactRemoveFlowInput {
  userId: string;
}

/** contact.removeFlow 的会话数据（ctx.data） */
export interface ContactRemoveFlowData {
  userId: string;
}

/** conversation.deleteFlow 的输入 */
export interface ConversationDeleteFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** conversation.deleteFlow 的会话数据（ctx.data） */
export interface ConversationDeleteFlowData {
  conversationId: string;
  type: ConversationType;
}

/** group.createFlow 的会话数据（ctx.data） */
export interface GroupCreateFlowData {
  memberIds: string[];
  name?: string;
  description?: string;
  allowMemberInvite: boolean;
  groupId?: string;
}

/** group.createFlow 的输出 */
export interface GroupCreateFlowOutput {
  groupId: string;
}

/** group.inviteFlow 的输入 */
export interface GroupInviteFlowInput {
  groupId: string;
}

/** group.inviteFlow 的会话数据（ctx.data） */
export interface GroupInviteFlowData {
  groupId: string;
  userIds: string[];
}

/** group.kickFlow 的输入 */
export interface GroupKickFlowInput {
  groupId: string;
}

/** group.kickFlow 的会话数据（ctx.data） */
export interface GroupKickFlowData {
  groupId: string;
  userIds: string[];
}

/** group.leaveFlow 的输入 */
export interface GroupLeaveFlowInput {
  groupId: string;
}

/** group.leaveFlow 的会话数据（ctx.data） */
export interface GroupLeaveFlowData {
  groupId: string;
}

/** group.destroyFlow 的输入 */
export interface GroupDestroyFlowInput {
  groupId: string;
}

/** group.destroyFlow 的会话数据（ctx.data） */
export interface GroupDestroyFlowData {
  groupId: string;
}

/** group.transferFlow 的输入 */
export interface GroupTransferFlowInput {
  groupId: string;
}

/** group.transferFlow 的会话数据（ctx.data） */
export interface GroupTransferFlowData {
  groupId: string;
  newOwnerId?: string;
}

/** message.sendImageFlow 的输入 */
export interface MessageSendImageFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendImageFlow 的会话数据（ctx.data） */
export interface MessageSendImageFlowData {
  conversationId: string;
  type: ConversationType;
  files: MediaFile[];
}

/** message.sendVideoFlow 的输入 */
export interface MessageSendVideoFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendVideoFlow 的会话数据（ctx.data） */
export interface MessageSendVideoFlowData {
  conversationId: string;
  type: ConversationType;
  file?: MediaFile;
}

/** message.sendCaptureFlow 的输入 */
export interface MessageSendCaptureFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendCaptureFlow 的会话数据（ctx.data） */
export interface MessageSendCaptureFlowData {
  conversationId: string;
  type: ConversationType;
  file?: MediaFile;
}

/** message.sendFileFlow 的输入 */
export interface MessageSendFileFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendFileFlow 的会话数据（ctx.data） */
export interface MessageSendFileFlowData {
  conversationId: string;
  type: ConversationType;
  file?: MediaFile;
}

/** message.sendLocationFlow 的输入 */
export interface MessageSendLocationFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendLocationFlow 的会话数据（ctx.data） */
export interface MessageSendLocationFlowData {
  conversationId: string;
  type: ConversationType;
  location?: Location;
}

/** message.sendCardFlow 的输入 */
export interface MessageSendCardFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendCardFlow 的会话数据（ctx.data） */
export interface MessageSendCardFlowData {
  conversationId: string;
  type: ConversationType;
  userId?: string;
}

/** message.sendVoiceFlow 的输入 */
export interface MessageSendVoiceFlowInput {
  conversationId: string;
  type: ConversationType;
}

/** message.sendVoiceFlow 的会话数据（ctx.data） */
export interface MessageSendVoiceFlowData {
  conversationId: string;
  type: ConversationType;
  file?: MediaFile;
}

/** message.recallFlow 的输入 */
export interface MessageRecallFlowInput {
  messageId: string;
}

/** message.recallFlow 的会话数据（ctx.data） */
export interface MessageRecallFlowData {
  messageId: string;
}

/** conversation.tap 的载荷 */
export interface ConversationTapPayload {
  conversationId: string;
  type: ConversationType;
}

/** conversation.longPress 的载荷 */
export interface ConversationLongPressPayload {
  conversationId: string;
  type: ConversationType;
}

/** contact.tap 的载荷 */
export interface ContactTapPayload {
  userId: string;
}

/** contactRequest.tap 的载荷 */
export interface ContactRequestTapPayload {
  userId: string;
}

/** groupMember.tap 的载荷 */
export interface GroupMemberTapPayload {
  groupId: string;
  userId: string;
}

/** message.avatarTap 的载荷 */
export interface MessageAvatarTapPayload {
  conversationId: string;
  userId: string;
}

/** message.tap 的载荷 */
export interface MessageTapPayload {
  messageId: string;
}

/** message.longPress 的载荷 */
export interface MessageLongPressPayload {
  messageId: string;
}

/** chat.infoTap 的载荷 */
export interface ChatInfoTapPayload {
  conversationId: string;
  type: ConversationType;
}

/** userProfile.addContact 的载荷 */
export interface UserProfileAddContactPayload {
  userId: string;
}

/** userProfile.sendMessage 的载荷 */
export interface UserProfileSendMessagePayload {
  userId: string;
}

/** groupDetail.membersTap 的载荷 */
export interface GroupDetailMembersTapPayload {
  groupId: string;
}

/** composer.plusAction 的载荷 */
export interface ComposerPlusActionPayload {
  actionId: string;
  conversationId: string;
  type: ConversationType;
}

/** flow.completed 的载荷 */
export interface FlowCompletedPayload {
  flow: string;
  sessionId: string;
}

/** flow.cancelled 的载荷 */
export interface FlowCancelledPayload {
  flow: string;
  sessionId: string;
}

/** flow.failed 的载荷 */
export interface FlowFailedPayload {
  flow: string;
  sessionId: string;
  errorCode: string;
  errorMessage?: string;
}

/** op.started 的载荷 */
export interface OpStartedPayload {
  op: string;
}

/** op.finished 的载荷 */
export interface OpFinishedPayload {
  op: string;
  errorCode?: string;
}

/** feature.unavailable 的载荷 */
export interface FeatureUnavailablePayload {
  feature: string;
}

/** feature.custom 的载荷 */
export interface FeatureCustomPayload {
  actionId: string;
}

/** permission.denied 的载荷 */
export interface PermissionDeniedPayload {
  permission: PermissionKind;
}

/** feedback 的载荷 */
export interface FeedbackPayload {
  kind: string;
  messageKey: string;
}

/** connection.changed 的载荷 */
export interface ConnectionChangedPayload {
  state: ConnectionState;
}

export class Ops {
  static readonly authLogin = new Op<AuthLoginInput, void>('auth.login');
  static readonly authLogout = new Op<void, void>('auth.logout');
  static readonly conversationLoadList = new Op<ConversationLoadListInput, ConversationLoadListOutput>('conversation.loadList');
  static readonly conversationDelete = new Op<ConversationDeleteInput, void>('conversation.delete');
  static readonly conversationMarkRead = new Op<ConversationMarkReadInput, void>('conversation.markRead');
  static readonly conversationSetPinned = new Op<ConversationSetPinnedInput, void>('conversation.setPinned');
  static readonly conversationSetMuted = new Op<ConversationSetMutedInput, void>('conversation.setMuted');
  static readonly messageSend = new Op<MessageSendInput, MessageSendOutput>('message.send');
  static readonly messageResend = new Op<MessageResendInput, MessageResendOutput>('message.resend');
  static readonly messageLoadHistory = new Op<MessageLoadHistoryInput, MessageLoadHistoryOutput>('message.loadHistory');
  static readonly messageRecall = new Op<MessageRecallInput, void>('message.recall');
  static readonly messageDelete = new Op<MessageDeleteInput, void>('message.delete');
  static readonly messageSendReadAck = new Op<MessageSendReadAckInput, void>('message.sendReadAck');
  static readonly messageDownloadAttachment = new Op<MessageDownloadAttachmentInput, MessageDownloadAttachmentOutput>('message.downloadAttachment');
  static readonly contactLoadList = new Op<void, ContactLoadListOutput>('contact.loadList');
  static readonly contactSearchUser = new Op<ContactSearchUserInput, ContactSearchUserOutput>('contact.searchUser');
  static readonly contactSendRequest = new Op<ContactSendRequestInput, void>('contact.sendRequest');
  static readonly contactLoadRequests = new Op<void, ContactLoadRequestsOutput>('contact.loadRequests');
  static readonly contactAcceptRequest = new Op<ContactAcceptRequestInput, void>('contact.acceptRequest');
  static readonly contactDeclineRequest = new Op<ContactDeclineRequestInput, void>('contact.declineRequest');
  static readonly contactRemove = new Op<ContactRemoveInput, void>('contact.remove');
  static readonly groupLoadJoined = new Op<GroupLoadJoinedInput, GroupLoadJoinedOutput>('group.loadJoined');
  static readonly groupFetchInfo = new Op<GroupFetchInfoInput, GroupFetchInfoOutput>('group.fetchInfo');
  static readonly groupCreate = new Op<GroupCreateInput, GroupCreateOutput>('group.create');
  static readonly groupUpdateInfo = new Op<GroupUpdateInfoInput, void>('group.updateInfo');
  static readonly groupLoadMembers = new Op<GroupLoadMembersInput, GroupLoadMembersOutput>('group.loadMembers');
  static readonly groupAddMembers = new Op<GroupAddMembersInput, void>('group.addMembers');
  static readonly groupRemoveMembers = new Op<GroupRemoveMembersInput, void>('group.removeMembers');
  static readonly groupLeave = new Op<GroupLeaveInput, void>('group.leave');
  static readonly groupDestroy = new Op<GroupDestroyInput, void>('group.destroy');
  static readonly groupTransferOwner = new Op<GroupTransferOwnerInput, void>('group.transferOwner');
  static readonly membersSelect = new Op<MembersSelectInput, MembersSelectOutput>('members.select');
  static readonly contactPick = new Op<ContactPickInput, ContactPickOutput>('contact.pick');
  static readonly mediaPickImage = new Op<MediaPickImageInput, MediaPickImageOutput>('media.pickImage');
  static readonly mediaPickVideo = new Op<void, MediaPickVideoOutput>('media.pickVideo');
  static readonly mediaCapture = new Op<MediaCaptureInput, MediaCaptureOutput>('media.capture');
  static readonly filePick = new Op<void, FilePickOutput>('file.pick');
  static readonly locationPick = new Op<void, LocationPickOutput>('location.pick');
  static readonly locationView = new Op<LocationViewInput, void>('location.view');
  static readonly voiceRecord = new Op<VoiceRecordInput, VoiceRecordOutput>('voice.record');
  static readonly dialogConfirm = new Op<DialogConfirmInput, DialogConfirmOutput>('dialog.confirm');
  static readonly contactAddFlow = new Op<ContactAddFlowInput, void>('contact.addFlow');
  static readonly contactRemoveFlow = new Op<ContactRemoveFlowInput, void>('contact.removeFlow');
  static readonly conversationDeleteFlow = new Op<ConversationDeleteFlowInput, void>('conversation.deleteFlow');
  static readonly groupCreateFlow = new Op<void, GroupCreateFlowOutput>('group.createFlow');
  static readonly groupInviteFlow = new Op<GroupInviteFlowInput, void>('group.inviteFlow');
  static readonly groupKickFlow = new Op<GroupKickFlowInput, void>('group.kickFlow');
  static readonly groupLeaveFlow = new Op<GroupLeaveFlowInput, void>('group.leaveFlow');
  static readonly groupDestroyFlow = new Op<GroupDestroyFlowInput, void>('group.destroyFlow');
  static readonly groupTransferFlow = new Op<GroupTransferFlowInput, void>('group.transferFlow');
  static readonly messageSendImageFlow = new Op<MessageSendImageFlowInput, void>('message.sendImageFlow');
  static readonly messageSendVideoFlow = new Op<MessageSendVideoFlowInput, void>('message.sendVideoFlow');
  static readonly messageSendCaptureFlow = new Op<MessageSendCaptureFlowInput, void>('message.sendCaptureFlow');
  static readonly messageSendFileFlow = new Op<MessageSendFileFlowInput, void>('message.sendFileFlow');
  static readonly messageSendLocationFlow = new Op<MessageSendLocationFlowInput, void>('message.sendLocationFlow');
  static readonly messageSendCardFlow = new Op<MessageSendCardFlowInput, void>('message.sendCardFlow');
  static readonly messageSendVoiceFlow = new Op<MessageSendVoiceFlowInput, void>('message.sendVoiceFlow');
  static readonly messageRecallFlow = new Op<MessageRecallFlowInput, void>('message.recallFlow');
}

export class Intents {
  static readonly conversationTap = new Intent<ConversationTapPayload>('conversation.tap');
  static readonly conversationLongPress = new Intent<ConversationLongPressPayload>('conversation.longPress');
  static readonly contactTap = new Intent<ContactTapPayload>('contact.tap');
  static readonly contactRequestTap = new Intent<ContactRequestTapPayload>('contactRequest.tap');
  static readonly groupMemberTap = new Intent<GroupMemberTapPayload>('groupMember.tap');
  static readonly messageAvatarTap = new Intent<MessageAvatarTapPayload>('message.avatarTap');
  static readonly messageTap = new Intent<MessageTapPayload>('message.tap');
  static readonly messageLongPress = new Intent<MessageLongPressPayload>('message.longPress');
  static readonly chatInfoTap = new Intent<ChatInfoTapPayload>('chat.infoTap');
  static readonly userProfileAddContact = new Intent<UserProfileAddContactPayload>('userProfile.addContact');
  static readonly userProfileSendMessage = new Intent<UserProfileSendMessagePayload>('userProfile.sendMessage');
  static readonly groupDetailMembersTap = new Intent<GroupDetailMembersTapPayload>('groupDetail.membersTap');
  static readonly composerPlusAction = new Intent<ComposerPlusActionPayload>('composer.plusAction');
  static readonly contactsAddTap = new Intent<void>('contacts.addTap');
  static readonly conversationsCreateGroupTap = new Intent<void>('conversations.createGroupTap');
}

export class PageIds {
  /** 会话列表 */
  static readonly conversationList: string = 'conversationList';
  /** 聊天页（单聊、群聊） */
  static readonly chat: string = 'chat';
  /** 通讯录 */
  static readonly contactList: string = 'contactList';
  /** 好友申请列表 */
  static readonly contactRequestList: string = 'contactRequestList';
  /** 用户资料 */
  static readonly userProfile: string = 'userProfile';
  /** 群详情 */
  static readonly groupDetail: string = 'groupDetail';
  /** 群成员列表 */
  static readonly groupMemberList: string = 'groupMemberList';
  /** 群列表 */
  static readonly groupList: string = 'groupList';
  /** 选择成员 */
  static readonly memberSelect: string = 'memberSelect';
  /** 选择联系人（单选） */
  static readonly contactPick: string = 'contactPick';
  /** 填写好友申请附言 */
  static readonly requestCompose: string = 'requestCompose';
  /** 填写群名称和简介 */
  static readonly groupInfoForm: string = 'groupInfoForm';
  /** 示例位置页 */
  static readonly locationExample: string = 'locationExample';
  /** 按住说话浮层 */
  static readonly voiceRecorder: string = 'voiceRecorder';
  /** 确认框 */
  static readonly confirmDialog: string = 'confirmDialog';
}

export class EventNames {
  /** 另带流程输出 */
  static readonly flowCompleted: string = 'flow.completed';
  static readonly flowCancelled: string = 'flow.cancelled';
  static readonly flowFailed: string = 'flow.failed';
  /** 另带输入 */
  static readonly opStarted: string = 'op.started';
  /** 另带输出 */
  static readonly opFinished: string = 'op.finished';
  /** 后续期入口被点击 */
  static readonly featureUnavailable: string = 'feature.unavailable';
  /** kit 内置占位行为被触发，另带当前页面上下文 */
  static readonly featureCustom: string = 'feature.custom';
  static readonly permissionDenied: string = 'permission.denied';
  /** kit 不直接弹 toast，由宿主处理 */
  static readonly feedback: string = 'feedback';
  static readonly connectionChanged: string = 'connection.changed';
  /** kit 会先尝试通过 tokenProvider 续期 */
  static readonly authTokenWillExpire: string = 'auth.tokenWillExpire';
  static readonly authTokenExpired: string = 'auth.tokenExpired';
}

export class FeatureIds {
  /** 转发 */
  static readonly messageForward: string = 'message.forward';
  /** 多选 */
  static readonly messageMultiSelect: string = 'message.multiSelect';
  /** 表情回应 */
  static readonly messageReaction: string = 'message.reaction';
  /** 翻译 */
  static readonly messageTranslate: string = 'message.translate';
  /** 消息置顶 */
  static readonly messagePin: string = 'message.pin';
  /** 编辑 */
  static readonly messageEdit: string = 'message.edit';
  /** 举报 */
  static readonly messageReport: string = 'message.report';
  /** 话题 */
  static readonly messageThread: string = 'message.thread';
  /** 快捷回复 */
  static readonly quickReply: string = 'quickReply';
  /** 语音通话 */
  static readonly callAudio: string = 'call.audio';
  /** 视频通话 */
  static readonly callVideo: string = 'call.video';
}

export class SlotIds {
  /** 气泡上方 */
  static readonly messageBubbleTop: string = 'message.bubbleTop';
  /** 气泡下方（如表情回应） */
  static readonly messageBubbleBottom: string = 'message.bubbleBottom';
  /** 消息状态区域 */
  static readonly messageStatus: string = 'message.status';
  /** 输入框上方（如引用预览） */
  static readonly composerTop: string = 'composer.top';
  /** 输入框下方 */
  static readonly composerBottom: string = 'composer.bottom';
  /** 会话列表项右侧 */
  static readonly conversationItemTrailing: string = 'conversation.itemTrailing';
  /** 聊天页顶部横幅 */
  static readonly chatBanner: string = 'chat.banner';
}

export class ActionListIds {
  /** 加号面板，网格分页，默认每行 4 个、每页 2 行 */
  static readonly composerPlus: string = 'composer.plus';
  /** 消息长按菜单 */
  static readonly messageLongPress: string = 'message.longPress';
  /** 会话长按菜单 */
  static readonly conversationLongPress: string = 'conversation.longPress';
  /** 会话侧滑（移动端） */
  static readonly conversationSwipe: string = 'conversation.swipe';
  /** 聊天页标题栏 */
  static readonly chatHeaderActions: string = 'chat.headerActions';
  /** 用户资料页操作 */
  static readonly userProfileActions: string = 'userProfile.actions';
  /** 群详情页操作 */
  static readonly groupDetailActions: string = 'groupDetail.actions';
}

export class MessageTypeIds {
  /** 文字 */
  static readonly text: string = 'text';
  /** 图片 */
  static readonly image: string = 'image';
  /** 语音 */
  static readonly voice: string = 'voice';
  /** 视频 */
  static readonly video: string = 'video';
  /** 文件 */
  static readonly file: string = 'file';
  /** 位置，消息体为 latitude、longitude、address、buildingName，扩展字段 coordType = gcj02，可选 thumbnailUrl */
  static readonly location: string = 'location';
  /** 名片 */
  static readonly userCard: string = 'userCard';
}

export class BuiltinPluginIds {
  /** 示例位置页、默认位置气泡、location.view 提示；可被地图插件替换 */
  static readonly location: string = 'builtin.location';
  /** 名片消息的选择、发送和气泡 */
  static readonly card: string = 'builtin.card';
  /** 文件消息的选择、发送、气泡和打开 */
  static readonly file: string = 'builtin.file';
  /** 图片、视频、拍摄的选择、发送和气泡 */
  static readonly media: string = 'builtin.media';
  /** 录音、发送、语音气泡和播放 */
  static readonly voice: string = 'builtin.voice';
}

export class ContactAddFlowSteps {
  static readonly compose: string = 'compose';
  static readonly send: string = 'send';
}

export class ContactRemoveFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly remove: string = 'remove';
}

export class ConversationDeleteFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly delete: string = 'delete';
}

export class GroupCreateFlowSteps {
  static readonly selectMembers: string = 'selectMembers';
  static readonly fillInfo: string = 'fillInfo';
  static readonly create: string = 'create';
  static readonly openChat: string = 'openChat';
}

export class GroupInviteFlowSteps {
  static readonly selectMembers: string = 'selectMembers';
  static readonly add: string = 'add';
}

export class GroupKickFlowSteps {
  static readonly selectMembers: string = 'selectMembers';
  static readonly confirm: string = 'confirm';
  static readonly remove: string = 'remove';
}

export class GroupLeaveFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly leave: string = 'leave';
  static readonly exitToList: string = 'exitToList';
}

export class GroupDestroyFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly destroy: string = 'destroy';
  static readonly exitToList: string = 'exitToList';
}

export class GroupTransferFlowSteps {
  static readonly selectMember: string = 'selectMember';
  static readonly confirm: string = 'confirm';
  static readonly transfer: string = 'transfer';
}

export class MessageSendImageFlowSteps {
  static readonly pick: string = 'pick';
  static readonly send: string = 'send';
}

export class MessageSendVideoFlowSteps {
  static readonly pick: string = 'pick';
  static readonly send: string = 'send';
}

export class MessageSendCaptureFlowSteps {
  static readonly capture: string = 'capture';
  static readonly send: string = 'send';
}

export class MessageSendFileFlowSteps {
  static readonly pick: string = 'pick';
  static readonly send: string = 'send';
}

export class MessageSendLocationFlowSteps {
  static readonly pick: string = 'pick';
  static readonly send: string = 'send';
}

export class MessageSendCardFlowSteps {
  static readonly pick: string = 'pick';
  static readonly confirm: string = 'confirm';
  static readonly send: string = 'send';
}

export class MessageSendVoiceFlowSteps {
  static readonly record: string = 'record';
  static readonly send: string = 'send';
}

export class MessageRecallFlowSteps {
  static readonly confirm: string = 'confirm';
  static readonly recall: string = 'recall';
}

export class ComposerPlusActions {
  /** 相册 */
  static readonly image: string = 'image';
  /** 拍摄 */
  static readonly camera: string = 'camera';
  /** 视频 */
  static readonly video: string = 'video';
  /** 文件 */
  static readonly file: string = 'file';
  /** 位置 */
  static readonly location: string = 'location';
  /** 名片 */
  static readonly card: string = 'card';
  /** 快捷回复 */
  static readonly quickReply: string = 'quickReply';
  /** 语音通话 */
  static readonly callAudio: string = 'callAudio';
  /** 视频通话 */
  static readonly callVideo: string = 'callVideo';
}

export class MessageLongPressActions {
  /** 复制 */
  static readonly copy: string = 'copy';
  /** 引用 */
  static readonly reply: string = 'reply';
  /** 撤回 */
  static readonly recall: string = 'recall';
  /** 删除 */
  static readonly delete: string = 'delete';
  /** 转发 */
  static readonly forward: string = 'forward';
  /** 多选 */
  static readonly multiSelect: string = 'multiSelect';
  /** 表情回应 */
  static readonly reaction: string = 'reaction';
  /** 翻译 */
  static readonly translate: string = 'translate';
  /** 置顶 */
  static readonly pin: string = 'pin';
  /** 编辑 */
  static readonly edit: string = 'edit';
  /** 举报 */
  static readonly report: string = 'report';
  /** 话题 */
  static readonly thread: string = 'thread';
}

export class ConversationLongPressActions {
  /** 置顶 */
  static readonly pin: string = 'pin';
  /** 免打扰 */
  static readonly mute: string = 'mute';
  /** 标为已读 */
  static readonly markRead: string = 'markRead';
  /** 删除 */
  static readonly delete: string = 'delete';
}

export class ConversationSwipeActions {
  /** 置顶 */
  static readonly pin: string = 'pin';
  /** 免打扰 */
  static readonly mute: string = 'mute';
  /** 删除 */
  static readonly delete: string = 'delete';
}

export class ChatHeaderActionsActions {
  /** 语音通话 */
  static readonly callAudio: string = 'callAudio';
  /** 视频通话 */
  static readonly callVideo: string = 'callVideo';
}

export class UserProfileActionsActions {
  /** 发消息 */
  static readonly sendMessage: string = 'sendMessage';
  /** 加好友 */
  static readonly addContact: string = 'addContact';
  /** 删除好友 */
  static readonly removeContact: string = 'removeContact';
}

export class GroupDetailActionsActions {
  /** 邀请成员 */
  static readonly invite: string = 'invite';
  /** 移除成员 */
  static readonly kick: string = 'kick';
  /** 转让群主 */
  static readonly transfer: string = 'transfer';
  /** 话题 */
  static readonly thread: string = 'thread';
  /** 退出群聊 */
  static readonly leave: string = 'leave';
  /** 解散群聊 */
  static readonly destroy: string = 'destroy';
}
