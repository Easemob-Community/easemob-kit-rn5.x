/**
 * __tests__/interactions.test.tsx
 *
 * React Native UIKit 5.x 全量真实点击与 7 类消息/附件交互测试：
 * - ConversationListPage：搜索、置顶/取消置顶、标为已读、长按菜单与删除二次确认
 * - ContactListPage：搜索过滤、新朋友/群聊/添加好友/联系人点击意图
 * - AddContactPage：模糊搜索、展开附言、发送好友申请、已申请态与返回
 * - ContactRequestListPage：同意与拒绝好友申请
 * - CreateGroupPage：群名称、搜索好友、勾选/反选好友、建群提交
 * - ChatPage：7 类消息完整渲染、发送文本、语音按住说话、表情面板、
 *   4×2 加号面板全部 9 项逐一点击（相册/拍摄/视频/文件/位置/名片/快捷回复/语音通话/视频通话）、
 *   长按消息菜单（复制/撤回/删除/转发/翻译/异常处理）
 * - UserProfilePage / GroupDetailPage / ConfirmDialogPage 危险操作二次确认与单次 pop 验证
 */

import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { KitEngine } from '../src/core/engine';
import { DataLayer } from '../src/data/DataLayer';
import {
  ComposerPlusActions,
  ContactRequestStatus,
  ConversationType,
  EventNames,
  FeatureIds,
  Intents,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
} from '../src/generated/catalog';
import {
  createAllBuiltinPlugins,
  registerPhase1CoreOpsAndFlows,
} from '../src/plugins/builtinPlugins';
import AddContactPage from '../src/pages/AddContactPage';
import ChatPage from '../src/pages/ChatPage';
import ConfirmDialogPage from '../src/pages/ConfirmDialogPage';
import ContactListPage from '../src/pages/ContactListPage';
import ContactRequestListPage from '../src/pages/ContactRequestListPage';
import ConversationListPage from '../src/pages/ConversationListPage';
import CreateGroupPage from '../src/pages/CreateGroupPage';
import GroupDetailPage from '../src/pages/GroupDetailPage';
import UserProfilePage from '../src/pages/UserProfilePage';

/** 辅助函数：构造指定类型的测试消息 */
function makeMessage(partial: Partial<Message> & { messageId: string; type: MessageType }): Message {
  return {
    localId: `loc-${partial.messageId}`,
    conversationId: 'peer1',
    conversationType: ConversationType.Single,
    from: 'peer1',
    to: 'me',
    timestamp: 1700000000000,
    localTimestamp: 1700000000000,
    status: MessageStatus.Received,
    direction: MessageDirection.Receive,
    ext: {},
    ...partial,
  };
}

describe('React Native UIKit 全量点击与 7 类消息/附件交互测试', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('ConversationListPage：搜索过滤、置顶/取消置顶、标为已读、长按菜单与删除二次确认', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    const emitted: string[] = [];
    kit.intents.bind(Intents.conversationsNewChatTap, () => {
      emitted.push('newChat');
    });
    kit.intents.bind(Intents.conversationsCreateGroupTap, () => {
      emitted.push('createGroup');
    });
    kit.intents.bind(Intents.conversationLongPress, ({ conversationId }) => {
      emitted.push(`longPress:${conversationId}`);
    });

    dl.upsertConversation({
      conversationId: 'alice',
      type: ConversationType.Single,
      unreadCount: 5,
      lastMessageAt: 2000,
      isPinned: false,
      isMuted: false,
      name: 'Alice 产品经理',
      lastMessage: makeMessage({
        messageId: 'm1',
        type: MessageType.Text,
        text: '下午三点开会',
      }),
    });
    dl.upsertConversation({
      conversationId: 'bob',
      type: ConversationType.Single,
      unreadCount: 0,
      lastMessageAt: 1000,
      isPinned: false,
      isMuted: false,
      name: 'Bob 后端开发',
      lastMessage: makeMessage({
        messageId: 'm2',
        type: MessageType.File,
        attachment: { fileName: '设计文档.pdf' },
      }),
    });

    const view = render(<ConversationListPage kit={kit} dataLayer={dl} />);

    // 1. 顶部按钮点击
    fireEvent.press(view.getByTestId('new-chat-btn'));
    fireEvent.press(view.getByTestId('create-group-btn'));
    expect(emitted).toEqual(['newChat', 'createGroup']);

    // 2. 搜索框过滤 + 清除按钮
    fireEvent.changeText(view.getByTestId('conversation-search-input'), '设计文档');
    expect(view.queryByTestId('conv-item-alice')).toBeNull();
    expect(view.getByTestId('conv-item-bob')).toBeTruthy();

    fireEvent.press(view.getByTestId('conversation-search-input-clear'));
    expect(view.getByTestId('conv-item-alice')).toBeTruthy();
    expect(view.getByTestId('conv-item-bob')).toBeTruthy();

    // 3. 长按弹出菜单 -> 点击「置顶会话」
    fireEvent(view.getByTestId('conv-item-alice'), 'longPress');
    expect(emitted).toContain('longPress:alice');
    expect(alertSpy).toHaveBeenCalledTimes(1);
    const menuButtons = alertSpy.mock.calls[0]?.[2] ?? [];
    const pinBtn = menuButtons.find((b) => b.text === '置顶会话');
    expect(pinBtn).toBeTruthy();
    act(() => {
      pinBtn?.onPress?.();
    });
    expect(view.getByText('置顶')).toBeTruthy();

    // 4. 再次长按 -> 点击「标为已读」清零未读红点
    expect(view.getByTestId('conv-unread-alice')).toBeTruthy();
    fireEvent(view.getByTestId('conv-item-alice'), 'longPress');
    const menuButtons2 = alertSpy.mock.calls[1]?.[2] ?? [];
    expect(menuButtons2.find((b) => b.text === '取消置顶')).toBeTruthy();
    const markReadBtn = menuButtons2.find((b) => b.text === '标为已读');
    act(() => {
      markReadBtn?.onPress?.();
    });
    expect(view.queryByTestId('conv-unread-alice')).toBeNull();

    // 5. 点击「删除会话」-> 二次确认 Alert -> 点击「删除」
    const deleteBtn = menuButtons2.find((b) => b.text === '删除会话');
    act(() => {
      deleteBtn?.onPress?.();
    });
    expect(alertSpy).toHaveBeenCalledTimes(3);
    expect(alertSpy.mock.calls[2]?.[0]).toBe('删除会话');
    const confirmButtons = alertSpy.mock.calls[2]?.[2] ?? [];
    const confirmDelete = confirmButtons.find((b) => b.text === '删除');
    act(() => {
      confirmDelete?.onPress?.();
    });
    expect(view.queryByTestId('conv-item-alice')).toBeNull();
  });

  it('ContactListPage 与 ContactRequestListPage：搜索、入口点击、同意与拒绝申请', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    const intentsHit: string[] = [];

    kit.intents.bind(Intents.contactsAddTap, () => {
      intentsHit.push('add');
    });
    kit.intents.bind(Intents.contactListRequestsTap, () => {
      intentsHit.push('requests');
    });
    kit.intents.bind(Intents.contactListGroupsTap, () => {
      intentsHit.push('groups');
    });
    kit.intents.bind(Intents.contactTap, ({ userId }) => {
      intentsHit.push(`contact:${userId}`);
    });

    const accepted: string[] = [];
    const declined: string[] = [];
    kit.register(Ops.contactAcceptRequest, async ({ userId }) => {
      accepted.push(userId);
      dl.updateContactRequestStatus(userId, ContactRequestStatus.Accepted);
    });
    kit.register(Ops.contactDeclineRequest, async ({ userId }) => {
      declined.push(userId);
      dl.updateContactRequestStatus(userId, ContactRequestStatus.Declined);
    });

    dl.setContacts([
      { userId: 'u_zhang', nickname: '张三' },
      { userId: 'u_li', nickname: '李四' },
    ]);
    dl.upsertContactRequest({
      userId: 'req_1',
      reason: '你好，我是前端同事，申请加好友',
      timestamp: 1000,
      status: ContactRequestStatus.Pending,
    });
    dl.upsertContactRequest({
      userId: 'req_2',
      reason: '你好，测试拒绝按钮',
      timestamp: 1001,
      status: ContactRequestStatus.Pending,
    });

    // ContactListPage 全量点击与搜索
    const contactView = render(<ContactListPage kit={kit} dataLayer={dl} />);
    fireEvent.press(contactView.getByTestId('contacts-add-btn'));
    fireEvent.press(contactView.getByTestId('contact-requests-entry'));
    fireEvent.press(contactView.getByTestId('contact-groups-entry'));
    fireEvent.changeText(contactView.getByTestId('contact-search-input'), '李四');
    expect(contactView.queryByTestId('contact-item-u_zhang')).toBeNull();
    fireEvent.press(contactView.getByTestId('contact-item-u_li'));
    expect(intentsHit).toEqual(['add', 'requests', 'groups', 'contact:u_li']);

    // ContactRequestListPage 同意 & 拒绝
    const reqView = render(<ContactRequestListPage kit={kit} dataLayer={dl} />);
    expect(reqView.getByText('你好，我是前端同事，申请加好友')).toBeTruthy();

    fireEvent.press(reqView.getByTestId('accept-req-req_1'));
    await waitFor(() => expect(accepted).toEqual(['req_1']));
    expect(reqView.getByText('已同意')).toBeTruthy();

    fireEvent.press(reqView.getByTestId('decline-req-req_2'));
    await waitFor(() => expect(declined).toEqual(['req_2']));
    expect(reqView.getByText('已拒绝')).toBeTruthy();
  });

  it('AddContactPage 与 CreateGroupPage：真模糊搜索发申请、多选/反选好友建群', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    const sentReq: Array<{ userId: string; reason?: string }> = [];
    kit.register(Ops.contactSearchUser, async ({ keyword }) => ({
      items: [
        { userId: `u_${keyword}_1`, nickname: `匹配用户1_${keyword}` },
        { userId: `u_${keyword}_2`, nickname: `匹配用户2_${keyword}` },
      ],
    }));
    kit.register(Ops.contactSendRequest, async (input) => {
      sentReq.push(input);
    });

    const onBack = jest.fn();
    const onRequestSent = jest.fn();
    const addView = render(
      <AddContactPage kit={kit} onBack={onBack} onRequestSent={onRequestSent} />,
    );

    fireEvent.changeText(addView.getByTestId('add-contact-search-input'), 'emkit');
    fireEvent.press(addView.getByTestId('add-contact-search-btn'));
    await waitFor(() => expect(addView.getByTestId('search-user-u_emkit_1')).toBeTruthy());

    fireEvent.press(addView.getByTestId('add-user-btn-u_emkit_1'));
    expect(addView.getByTestId('add-contact-reason-panel')).toBeTruthy();
    fireEvent.changeText(addView.getByTestId('add-contact-reason-input'), '自动化测试好友申请');
    fireEvent.press(addView.getByTestId('add-contact-send-btn'));
    await waitFor(() => expect(sentReq).toHaveLength(1));
    expect(sentReq[0]).toEqual({ userId: 'u_emkit_1', reason: '自动化测试好友申请' });
    expect(onRequestSent).toHaveBeenCalledWith('u_emkit_1');
    expect(addView.getByText('已申请')).toBeTruthy();

    fireEvent.press(addView.getByTestId('add-contact-back'));
    expect(onBack).toHaveBeenCalledTimes(1);

    // CreateGroupPage 勾选、反选与建群
    dl.setContacts([
      { userId: 'f1', nickname: '好友甲' },
      { userId: 'f2', nickname: '好友乙' },
      { userId: 'f3', nickname: '好友丙' },
    ]);
    const onCreated = jest.fn();
    kit.register(Ops.groupCreate, async ({ name, memberIds }) => {
      expect(name).toBe('联调项目群');
      expect(memberIds).toEqual(['f1', 'f3']);
      return { groupId: 'grp-001' };
    });

    const grpView = render(<CreateGroupPage kit={kit} dataLayer={dl} onCreated={onCreated} />);
    fireEvent.changeText(grpView.getByTestId('create-group-name-input'), '联调项目群');
    fireEvent.press(grpView.getByTestId('create-group-member-f1'));
    fireEvent.press(grpView.getByTestId('create-group-member-f2'));
    fireEvent.press(grpView.getByTestId('create-group-member-f2')); // 反选 f2
    fireEvent.press(grpView.getByTestId('create-group-member-f3'));
    expect(grpView.getByText('创建(2)')).toBeTruthy();

    fireEvent.press(grpView.getByTestId('create-group-submit'));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(onCreated).toHaveBeenCalledWith({
      groupId: 'grp-001',
      name: '联调项目群',
      memberCount: 3,
    });
  });

  it('ChatPage：7 类消息完整渲染 + 4×2 加号面板全部 9 项逐一点击 + 长按菜单 + 语音/表情', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();

    // 安装全部一期内置插件与核心流程
    kit.installPlugins(createAllBuiltinPlugins(kit));
    registerPhase1CoreOpsAndFlows(kit);

    const sentMessages: Message[] = [];
    const recalledIds: string[] = [];
    const deletedIds: string[] = [];
    const customActions: string[] = [];
    const unavailableFeatures: string[] = [];
    const feedbacks: string[] = [];
    const plusIntents: string[] = [];

    kit.register(Ops.messageSend, async ({ message }) => {
      const confirmed: Message = {
        ...message,
        messageId: `sent-${sentMessages.length + 1}`,
        status: MessageStatus.Sent,
      };
      sentMessages.push(confirmed);
      dl.upsertMessage(confirmed);
      return { message: confirmed };
    });
    kit.register(Ops.messageRecall, async ({ messageId }) => {
      recalledIds.push(messageId);
    });
    kit.register(Ops.messageDelete, async ({ messageId }) => {
      deletedIds.push(messageId);
    });
    // 名片流程的选人操作 override 为直接返回一位好友
    kit.override(Ops.contactPick, async () => ({ userId: 'card_friend_01' }));

    kit.intents.bind(Intents.composerPlusAction, ({ actionId }) => {
      plusIntents.push(actionId);
    });
    kit.onKitEvent(EventNames.featureCustom, (p) => {
      customActions.push((p as { actionId: string }).actionId);
    });
    kit.onKitEvent(EventNames.featureUnavailable, (p) => {
      unavailableFeatures.push((p as { feature: string }).feature);
    });
    kit.onKitEvent(EventNames.feedback, (p) => {
      feedbacks.push((p as { message: string }).message);
    });

    // 预置 7 类一期消息验证渲染
    const seedMsgs: Message[] = [
      makeMessage({ messageId: 't1', type: MessageType.Text, text: '你好文本消息' }),
      makeMessage({
        messageId: 'i1',
        type: MessageType.Image,
        attachment: { fileName: 'photo.jpg', localPath: '/tmp/photo.jpg' },
      }),
      makeMessage({
        messageId: 'v1',
        type: MessageType.Voice,
        attachment: { durationMs: 4200, localPath: '/tmp/a.amr' },
      }),
      makeMessage({
        messageId: 'vd1',
        type: MessageType.Video,
        attachment: { fileName: 'clip.mp4', durationMs: 8000 },
      }),
      makeMessage({
        messageId: 'f1',
        type: MessageType.File,
        attachment: { fileName: '规格书.pdf', sizeBytes: 20480 },
      }),
      makeMessage({
        messageId: 'l1',
        type: MessageType.Location,
        location: { latitude: 39.9, longitude: 116.4, name: '国贸大厦', address: '建国门外大街1号' },
      }),
      makeMessage({
        messageId: 'c1',
        type: MessageType.UserCard,
        card: { userId: 'alice', nickname: 'Alice' },
      }),
    ];
    for (const m of seedMsgs) dl.upsertMessage(m);

    const view = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
        title="Peer1"
        currentUserId="me"
      />,
    );

    // 1. 校验全部 7 类消息正确渲染
    expect(view.getByTestId('msg-text-t1')).toBeTruthy();
    expect(view.getByTestId('msg-image-i1')).toBeTruthy();
    expect(view.getByTestId('msg-voice-v1')).toBeTruthy();
    expect(view.getByTestId('msg-video-vd1')).toBeTruthy();
    expect(view.getByTestId('msg-file-f1')).toBeTruthy();
    expect(view.getByTestId('msg-location-l1')).toBeTruthy();
    expect(view.getByTestId('msg-card-c1')).toBeTruthy();

    // 2. 表情面板与文本发送
    fireEvent.press(view.getByTestId('composer-emoji-btn'));
    expect(view.getByTestId('composer-emoji-panel')).toBeTruthy();
    fireEvent.press(view.getByText('😀'));
    fireEvent.press(view.getByTestId('chat-send-btn'));
    await waitFor(() => expect(sentMessages).toHaveLength(1));
    expect(sentMessages[0]?.text).toBe('😀');

    // 3. 语音模式按住说话
    fireEvent.press(view.getByTestId('composer-voice-btn'));
    fireEvent(view.getByTestId('composer-hold-talk-btn'), 'pressIn');
    expect(view.getByText('松开发送语音…')).toBeTruthy();
    fireEvent(view.getByTestId('composer-hold-talk-btn'), 'pressOut');
    await waitFor(() => expect(customActions).toContain(Ops.voiceRecord.name));
    // 切回文本模式
    fireEvent.press(view.getByTestId('composer-voice-btn'));

    // 4. 逐项点击 4×2 加号面板的全部 9 个 item
    const page1Actions = [
      ComposerPlusActions.image,
      ComposerPlusActions.camera,
      ComposerPlusActions.video,
      ComposerPlusActions.file,
      ComposerPlusActions.location,
      ComposerPlusActions.card,
      ComposerPlusActions.quickReply,
      ComposerPlusActions.callAudio,
    ];

    for (const actionId of page1Actions) {
      fireEvent.press(view.getByTestId('composer-plus-btn'));
      expect(view.getByTestId('composer-plus-panel')).toBeTruthy();
      fireEvent.press(view.getByTestId(`plus-action-${actionId}`));
    }

    // 第 2 页：点击分页指示点切换后点击第 9 项「视频通话」
    fireEvent.press(view.getByTestId('composer-plus-btn'));
    fireEvent.press(view.getByTestId('plus-page-dot-1'));
    fireEvent.press(view.getByTestId(`plus-action-${ComposerPlusActions.callVideo}`));

    // 验证 6 项一期入口均发出了 composerPlusAction 意图
    await waitFor(() => {
      expect(plusIntents).toEqual([
        ComposerPlusActions.image,
        ComposerPlusActions.camera,
        ComposerPlusActions.video,
        ComposerPlusActions.file,
        ComposerPlusActions.location,
        ComposerPlusActions.card,
      ]);
    });

    // 验证相册/拍摄/视频/文件触发了 feature.custom
    expect(customActions).toEqual(
      expect.arrayContaining([
        Ops.mediaPickImage.name,
        Ops.mediaCapture.name,
        Ops.mediaPickVideo.name,
        Ops.filePick.name,
      ]),
    );

    // 验证位置与名片流程真实发送出 Location 与 UserCard 消息
    await waitFor(() => {
      expect(sentMessages.some((m) => m.type === MessageType.Location)).toBe(true);
      expect(sentMessages.some((m) => m.type === MessageType.UserCard)).toBe(true);
    });

    // 验证 3 项后续期入口均触发了 feature.unavailable（下期见事件）
    expect(unavailableFeatures).toEqual(
      expect.arrayContaining([
        FeatureIds.quickReply,
        FeatureIds.callAudio,
        FeatureIds.callVideo,
      ]),
    );

    // 5. 长按消息菜单：复制 / 撤回 / 删除 / 转发 / 翻译
    fireEvent(view.getByTestId('msg-bubble-t1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-copy'));
    expect(feedbacks.some((m) => m.includes('已复制'))).toBe(true);

    fireEvent(view.getByTestId('msg-bubble-t1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-recall'));
    await waitFor(() => expect(recalledIds).toEqual(['t1']));

    fireEvent(view.getByTestId('msg-bubble-t1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-delete'));
    await waitFor(() => expect(deletedIds).toEqual(['t1']));

    fireEvent(view.getByTestId('msg-bubble-t1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-forward'));
    expect(unavailableFeatures).toContain(FeatureIds.messageForward);

    fireEvent(view.getByTestId('msg-bubble-t1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-translate'));
    expect(unavailableFeatures).toContain(FeatureIds.messageTranslate);
  });

  it('UserProfilePage / GroupDetailPage / ConfirmDialogPage：危险操作二次确认与单次 pop 校验', async () => {
    const kit = new KitEngine();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    // UserProfilePage 发消息 & 删除好友二次确认
    const onSend = jest.fn();
    const onDel = jest.fn();
    const profileView = render(
      <UserProfilePage
        userId="alice"
        nickname="Alice"
        isFriend
        onComplete={jest.fn()}
        onBack={jest.fn()}
        onSendMessage={onSend}
        onDeleteFriend={onDel}
      />,
    );
    fireEvent.press(profileView.getByTestId('send-message-btn'));
    expect(onSend).toHaveBeenCalledWith('alice');

    fireEvent.press(profileView.getByTestId('delete-friend-btn'));
    expect(alertSpy).toHaveBeenCalledTimes(1);
    const delButtons = alertSpy.mock.calls[0]?.[2] ?? [];
    act(() => {
      delButtons.find((b) => b.text === '删除')?.onPress?.();
    });
    expect(onDel).toHaveBeenCalledWith('alice');

    // GroupDetailPage 解散群聊二次确认
    const destroyed: string[] = [];
    kit.register(Ops.groupDestroy, async ({ groupId }) => {
      destroyed.push(groupId);
    });
    const onExited = jest.fn();
    const groupView = render(
      <GroupDetailPage
        kit={kit}
        groupId="g1"
        groupName="测试群"
        memberUserId="me"
        isOwner
        onExited={onExited}
      />,
    );
    fireEvent.press(groupView.getByTestId('group-destroy-btn'));
    expect(alertSpy).toHaveBeenCalledTimes(2);
    const destroyButtons = alertSpy.mock.calls[1]?.[2] ?? [];
    act(() => {
      destroyButtons.find((b) => b.text === '解散')?.onPress?.();
    });
    await waitFor(() => expect(destroyed).toEqual(['g1']));
    expect(onExited).toHaveBeenCalledTimes(1);

    // ConfirmDialogPage 取消仅调用 onComplete(false)，不再重复调用 onBack()
    const onComplete = jest.fn();
    const onBack = jest.fn();
    const dialogView = render(
      <ConfirmDialogPage
        title="确认操作"
        message="是否继续"
        onComplete={onComplete}
        onBack={onBack}
      />,
    );
    fireEvent.press(dialogView.getByTestId('confirm-cancel-btn'));
    expect(onComplete).toHaveBeenCalledWith(false);
    expect(onBack).not.toHaveBeenCalled();
  });
});
