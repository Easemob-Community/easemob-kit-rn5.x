/**
 * __tests__/pages.test.tsx
 *
 * React Native 一期核心页面组件与导航一键注册单测。
 */

import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { DEFAULT_THEME_TOKENS, KitEngine } from '../src/core/engine';
import { DataLayer } from '../src/data/DataLayer';
import {
  ContactRequestStatus,
  ConversationType,
  EventNames,
  FeatureIds,
  GroupMemberRole,
  Intents,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
  SlotIds,
} from '../src/generated/catalog';
import ConversationListPage from '../src/pages/ConversationListPage';
import ChatPage from '../src/pages/ChatPage';
import ContactListPage from '../src/pages/ContactListPage';
import ContactRequestListPage from '../src/pages/ContactRequestListPage';
import AddContactPage from '../src/pages/AddContactPage';
import CreateGroupPage from '../src/pages/CreateGroupPage';
import GroupListPage from '../src/pages/GroupListPage';
import GroupMemberListPage from '../src/pages/GroupMemberListPage';
import { registerEmkitScreens } from '../src/components/KitScreens';

describe('React Native 一期核心页面', () => {
  it('ConversationListPage 展示置顶/未读/摘要/插槽，点击发出 conversation.tap', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    const tapped: unknown[] = [];
    kit.intents.bind(Intents.conversationTap, (p) => {
      tapped.push(p);
    });
    kit.registerSlot(SlotIds.conversationItemTrailing, () => <Text testID="custom-slot">VIP</Text>);

    dl.upsertConversation({
      conversationId: 'alice',
      type: ConversationType.Single,
      unreadCount: 3,
      lastMessageAt: 1000,
      isPinned: true,
      isMuted: false,
      name: 'Alice',
      lastMessage: {
        messageId: 'm1',
        localId: 'l1',
        conversationId: 'alice',
        conversationType: ConversationType.Single,
        from: 'alice',
        to: 'me',
        type: MessageType.Location,
        location: { latitude: 39.9, longitude: 116.4, name: '天安门' },
        timestamp: 1000,
        localTimestamp: 1000,
        status: MessageStatus.Received,
        direction: MessageDirection.Receive,
        ext: {},
      },
    });

    const { getByTestId, getByText } = render(
      <ConversationListPage kit={kit} dataLayer={dl} />,
    );

    expect(getByText('Alice')).toBeTruthy();
    expect(getByText('置顶')).toBeTruthy();
    expect(getByText('[位置] 天安门')).toBeTruthy();
    expect(getByTestId('conv-unread-alice')).toBeTruthy();
    expect(getByTestId('custom-slot')).toBeTruthy();

    fireEvent.press(getByTestId('conv-item-alice'));
    await waitFor(() => expect(tapped).toHaveLength(1));
    expect(tapped[0]).toEqual({ conversationId: 'alice', type: ConversationType.Single });
  });

  it('ChatPage 支持发送文本、加号分页网格（含后续期 feature.unavailable 事件）与长按菜单', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    const sentMsgs: Message[] = [];
    const unavailable: string[] = [];

    kit.register(Ops.messageSend, async ({ message }) => {
      const confirmed: Message = {
        ...message,
        messageId: `srv-${sentMsgs.length + 1}`,
        status: MessageStatus.Sent,
      };
      sentMsgs.push(confirmed);
      dl.upsertMessage(confirmed);
      return { message: confirmed };
    });
    kit.onKitEvent(EventNames.featureUnavailable, (p) => {
      unavailable.push((p as { feature: string }).feature);
    });

    const { getByTestId, queryByTestId } = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="bob"
        conversationType={ConversationType.Single}
        title="Bob"
      />,
    );

    // 输入并发送文本消息
    fireEvent.changeText(getByTestId('chat-input'), '你好世界');
    fireEvent.press(getByTestId('chat-send-btn'));
    await waitFor(() => expect(sentMsgs).toHaveLength(1));
    expect(sentMsgs[0]?.text).toBe('你好世界');

    // 打开加号分页网格面板（9 项分 2 页，第 1 页 8 项，第 2 页 1 项）
    fireEvent.press(getByTestId('composer-plus-btn'));
    expect(getByTestId('composer-plus-panel')).toBeTruthy();
    expect(getByTestId('plus-panel-pager')).toBeTruthy();

    // 点击第 1 页中的后续期入口“语音通话”应触发 feature.unavailable
    fireEvent.press(getByTestId('plus-action-callAudio'));
    expect(unavailable).toContain(FeatureIds.callAudio);

    // 长按已发送消息应显示操作栏，点击转发触发 feature.unavailable
    fireEvent(getByTestId('msg-bubble-srv-1'), 'longPress');
    expect(getByTestId('message-longpress-menu')).toBeTruthy();
    fireEvent.press(getByTestId('msg-action-forward'));
    expect(unavailable).toContain(FeatureIds.messageForward);
    expect(queryByTestId('message-longpress-menu')).toBeNull();
  });

  it('ContactListPage 与 ContactRequestListPage 渲染并调用同意/拒绝 Op', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    const accepted: string[] = [];

    kit.register(Ops.contactAcceptRequest, async ({ userId }) => {
      accepted.push(userId);
      dl.updateContactRequestStatus(userId, ContactRequestStatus.Accepted);
    });

    dl.setContacts([{ userId: 'u1', nickname: '张三' }]);
    dl.upsertContactRequest({
      userId: 'u2',
      reason: '加个好友',
      timestamp: 1000,
      status: ContactRequestStatus.Pending,
    });

    const contactView = render(<ContactListPage kit={kit} dataLayer={dl} />);
    expect(contactView.getByText('张三')).toBeTruthy();
    expect(contactView.getByTestId('pending-requests-badge')).toBeTruthy();

    const reqView = render(<ContactRequestListPage kit={kit} dataLayer={dl} />);
    fireEvent.press(reqView.getByTestId('accept-req-u2'));
    await waitFor(() => expect(accepted).toEqual(['u2']));
    expect(reqView.getByText('已同意')).toBeTruthy();
  });

  it('GroupListPage、GroupMemberListPage 与 registerEmkitScreens 正常工作', () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    dl.upsertGroup({ groupId: 'g1', name: '研发群', memberCount: 2 });
    dl.upsertGroupMembers('g1', [
      { groupId: 'g1', userId: 'owner1', role: GroupMemberRole.Owner },
      { groupId: 'g1', userId: 'mem1', role: GroupMemberRole.Member },
    ]);

    const groupListView = render(<GroupListPage kit={kit} dataLayer={dl} />);
    expect(groupListView.getByText('研发群')).toBeTruthy();

    const memberView = render(
      <GroupMemberListPage kit={kit} dataLayer={dl} groupId="g1" />,
    );
    expect(memberView.getByText('owner1')).toBeTruthy();
    expect(memberView.getByText('群主')).toBeTruthy();

    // 验证 react-navigation 一键注册返回全部 14 个页面
    const FakeScreen = () => null;
    const screens = registerEmkitScreens({ Screen: FakeScreen }, kit, dl);
    expect(screens).toHaveLength(14);
  });

  it('v0.2.0 翡翠绿主题令牌、AddContactPage 真模糊搜索与 CreateGroupPage 多选建群', async () => {
    // 校验设计稿翡翠绿主题色
    expect(DEFAULT_THEME_TOKENS.primaryColor).toBe('#0E8A78');
    expect(DEFAULT_THEME_TOKENS.backgroundColor).toBe('#F2F5F4');
    expect(DEFAULT_THEME_TOKENS.dangerColor).toBe('#E5484D');

    const kit = new KitEngine();
    const dl = new DataLayer();
    const sentRequests: Array<{ userId: string; reason?: string }> = [];
    const createdGroups: Array<{ name: string; memberIds: string[] }> = [];

    // 注册真模糊搜索与发送好友申请 Op
    kit.register(Ops.contactSearchUser, async ({ keyword }) => ({
      items: [{ userId: `user_${keyword}`, nickname: `搜索用户_${keyword}` }],
    }));
    kit.register(Ops.contactSendRequest, async (input) => {
      sentRequests.push(input);
    });
    kit.register(Ops.groupCreate, async ({ name, memberIds }) => {
      createdGroups.push({ name, memberIds });
      return { groupId: 'g-new' };
    });

    // 验证 AddContactPage 搜索 + 附言发申请
    const addView = render(<AddContactPage kit={kit} />);
    fireEvent.changeText(addView.getByTestId('add-contact-search-input'), 'alice');
    fireEvent.press(addView.getByTestId('add-contact-search-btn'));
    await waitFor(() => expect(addView.getByTestId('search-user-user_alice')).toBeTruthy());

    fireEvent.press(addView.getByTestId('add-user-btn-user_alice'));
    fireEvent.changeText(addView.getByTestId('add-contact-reason-input'), '我是老同学');
    fireEvent.press(addView.getByTestId('add-contact-send-btn'));
    await waitFor(() => expect(sentRequests).toHaveLength(1));
    expect(sentRequests[0]).toEqual({ userId: 'user_alice', reason: '我是老同学' });

    // 验证 CreateGroupPage 群名称 + 多选好友建群
    dl.setContacts([
      { userId: 'f1', nickname: '好友1' },
      { userId: 'f2', nickname: '好友2' },
    ]);
    const groupView = render(<CreateGroupPage kit={kit} dataLayer={dl} />);
    fireEvent.changeText(groupView.getByTestId('create-group-name-input'), '产品讨论群');
    fireEvent.press(groupView.getByTestId('create-group-member-f1'));
    fireEvent.press(groupView.getByTestId('create-group-member-f2'));
    fireEvent.press(groupView.getByTestId('create-group-submit'));
    await waitFor(() => expect(createdGroups).toHaveLength(1));
    expect(createdGroups[0]).toEqual({ name: '产品讨论群', memberIds: ['f1', 'f2'] });
  });
});
