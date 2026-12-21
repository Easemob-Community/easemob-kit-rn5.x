/**
 * __tests__/avatarProfile.test.tsx
 *
 * 验证真实头像（avatarUrl）与昵称（nickname）的实时渲染能力：
 * 1. EmAvatar：非空 avatarUrl 渲染圆角 Image；onError 或空串时优雅回退彩色首字占位；URL 变更后重置错误态
 * 2. ChatPage：订阅 DataLayer.users 实时渲染群聊对方昵称与收发双方头像，进入页面自动批量触发 userProvider 补全缺失资料并写回数据层
 * 3. ConversationListPage / ContactListPage：订阅 DataLayer.users 实时渲染单聊与联系人真实头像与昵称
 */

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import EmAvatar from '../src/components/EmAvatar';
import { KitEngine } from '../src/core/engine';
import {
  ConversationType,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '../src/core/models';
import { DataLayer } from '../src/data/DataLayer';
import ChatPage from '../src/pages/ChatPage';
import ContactListPage from '../src/pages/ContactListPage';
import ConversationListPage from '../src/pages/ConversationListPage';

describe('真实头像（avatarUrl）与昵称（nickname）实时渲染', () => {
  test('EmAvatar 有 avatarUrl 时渲染图片，onError 时回退首字占位，更新 URL 后重新渲染图片', () => {
    const { getByTestId, queryByTestId, getByText, rerender } = render(
      <EmAvatar
        seed="alice"
        name="林小满"
        avatarUrl="https://cdn.example.com/alice.png"
        testID="test-avatar"
      />,
    );

    // 初始渲染 Image 且 source.uri 匹配
    const img = getByTestId('test-avatar-image');
    expect(img.props.source).toEqual({ uri: 'https://cdn.example.com/alice.png' });

    // 触发图片加载失败事件，优雅回退为首字占位“林”
    fireEvent(img, 'error');
    expect(queryByTestId('test-avatar-image')).toBeNull();
    expect(getByText('林')).toBeTruthy();

    // 更新为新的有效 URL，自动重置错误状态并重新渲染图片
    rerender(
      <EmAvatar
        seed="alice"
        name="林小满"
        avatarUrl="https://cdn.example.com/alice-v2.png"
        testID="test-avatar"
      />,
    );
    expect(getByTestId('test-avatar-image').props.source).toEqual({
      uri: 'https://cdn.example.com/alice-v2.png',
    });
  });

  test('ChatPage 自动批量触发 userProvider 拉取缺失资料并实时刷新群聊昵称与收发头像', async () => {
    const kit = new KitEngine();
    const dataLayer = new DataLayer();

    const fetchedBatches: string[][] = [];
    kit.configure({
      userProvider: async (userIds) => {
        fetchedBatches.push(userIds);
        return [
          {
            userId: 'peer_1',
            nickname: '陈思远',
            avatarUrl: 'https://cdn.example.com/peer_1.png',
          },
          {
            userId: 'self_1',
            nickname: '杜杰鹏',
            avatarUrl: 'https://cdn.example.com/self_1.png',
          },
        ];
      },
    });

    // 写入群聊收发两条消息（此时 DataLayer.users 尚无资料）
    dataLayer.upsertMessage({
      messageId: 'm-peer',
      localId: 'm-peer',
      conversationId: 'group_1',
      conversationType: ConversationType.Group,
      from: 'peer_1',
      to: 'group_1',
      type: MessageType.Text,
      text: '大家好，头像测试！',
      timestamp: 1700000001000,
      localTimestamp: 1700000001000,
      status: MessageStatus.Received,
      direction: MessageDirection.Receive,
      ext: {},
    });
    dataLayer.upsertMessage({
      messageId: 'm-self',
      localId: 'm-self',
      conversationId: 'group_1',
      conversationType: ConversationType.Group,
      from: 'self_1',
      to: 'group_1',
      type: MessageType.Text,
      text: '收到，实时刷新！',
      timestamp: 1700000002000,
      localTimestamp: 1700000002000,
      status: MessageStatus.Sent,
      direction: MessageDirection.Send,
      ext: {},
    });

    const { getByTestId } = render(
      <ChatPage
        kit={kit}
        dataLayer={dataLayer}
        conversationId="group_1"
        conversationType={ConversationType.Group}
        title="产品联调群"
        currentUserId="self_1"
      />,
    );

    // 等待批量拉取完成并写回数据层，验证群聊发送者名称与双方真实头像已渲染
    await waitFor(() => {
      expect(getByTestId('msg-sender-name-m-peer').props.children).toBe('陈思远');
      expect(getByTestId('msg-avatar-peer-m-peer-image').props.source).toEqual({
        uri: 'https://cdn.example.com/peer_1.png',
      });
      expect(getByTestId('msg-avatar-self-m-self-image').props.source).toEqual({
        uri: 'https://cdn.example.com/self_1.png',
      });
    });

    // 确认批量拉取包含对端与当前自己
    expect(fetchedBatches.length).toBe(1);
    expect(fetchedBatches[0]).toEqual(expect.arrayContaining(['peer_1', 'self_1']));
  });

  test('ConversationListPage 与 ContactListPage 订阅 DataLayer.users 实时渲染真实头像与昵称', () => {
    const kit = new KitEngine();
    const dataLayer = new DataLayer();

    dataLayer.upsertConversation({
      conversationId: 'u_alice',
      type: ConversationType.Single,
      unreadCount: 2,
      lastMessageAt: 1700000005000,
      isPinned: false,
      isMuted: false,
    });
    dataLayer.setContacts([{ userId: 'u_alice' }]);
    dataLayer.upsertUsers([
      {
        userId: 'u_alice',
        nickname: '林小满',
        avatarUrl: 'https://cdn.example.com/u_alice.png',
      },
    ]);

    const convScreen = render(<ConversationListPage kit={kit} dataLayer={dataLayer} />);
    expect(convScreen.getByText('林小满')).toBeTruthy();
    expect(convScreen.getByTestId('conv-avatar-u_alice-image').props.source).toEqual({
      uri: 'https://cdn.example.com/u_alice.png',
    });

    const contactScreen = render(<ContactListPage kit={kit} dataLayer={dataLayer} />);
    expect(contactScreen.getByText('林小满')).toBeTruthy();
    expect(contactScreen.getByTestId('contact-avatar-u_alice-image').props.source).toEqual({
      uri: 'https://cdn.example.com/u_alice.png',
    });
  });
});
