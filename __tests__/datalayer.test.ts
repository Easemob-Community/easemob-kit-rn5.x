/**
 * __tests__/datalayer.test.ts
 *
 * 内存数据层单元测试：覆盖会话、消息窗口、联系人、好友申请、群组、群成员与登出清理。
 */

import { DataLayer } from '../src/data/DataLayer';
import {
  ContactRequestStatus,
  ConversationType,
  GroupMemberRole,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '../src/generated/catalog';

function makeMsg(partial: Partial<Message>): Message {
  return {
    messageId: 'm1',
    localId: 'local-1',
    conversationId: 'peer1',
    conversationType: ConversationType.Single,
    from: 'me',
    to: 'peer1',
    type: MessageType.Text,
    text: 'hello',
    timestamp: 1000,
    localTimestamp: 1000,
    status: MessageStatus.Sent,
    direction: MessageDirection.Send,
    ext: {},
    ...partial,
  };
}

describe('DataLayer', () => {
  it('会话按置顶优先、lastMessageAt 降序排列，支持未读/置顶/免打扰/删除', () => {
    const dl = new DataLayer();
    dl.upsertConversation({
      conversationId: 'u1',
      type: ConversationType.Single,
      unreadCount: 2,
      lastMessageAt: 100,
      isPinned: false,
      isMuted: false,
    });
    dl.upsertConversation({
      conversationId: 'u2',
      type: ConversationType.Single,
      unreadCount: 0,
      lastMessageAt: 200,
      isPinned: false,
      isMuted: false,
    });

    expect(dl.getConversationList().map((c) => c.conversationId)).toEqual(['u2', 'u1']);

    // 置顶 u1 后应排第一
    dl.updateConversationPinned(ConversationType.Single, 'u1', true);
    expect(dl.getConversationList().map((c) => c.conversationId)).toEqual(['u1', 'u2']);

    // 更新免打扰与未读
    dl.updateConversationMuted(ConversationType.Single, 'u1', true);
    dl.updateConversationUnread(ConversationType.Single, 'u1', 0);
    const u1 = dl.getConversation(ConversationType.Single, 'u1');
    expect(u1?.isMuted).toBe(true);
    expect(u1?.unreadCount).toBe(0);

    // 删除会话
    dl.deleteConversation(ConversationType.Single, 'u2', true);
    expect(dl.getConversationList().map((c) => c.conversationId)).toEqual(['u1']);
  });

  it('消息窗口支持 sending 占位替换（confirmMessage）且不产生重复条目', () => {
    const dl = new DataLayer();
    const key = dl.convKey(ConversationType.Single, 'peer1');

    dl.upsertMessage(
      makeMsg({
        messageId: 'local-uuid-1',
        localId: 'local-100',
        status: MessageStatus.Sending,
        timestamp: 2000,
      }),
    );
    dl.upsertMessage(
      makeMsg({
        messageId: 'srv-0',
        localId: 'local-0',
        status: MessageStatus.Sent,
        timestamp: 1500,
      }),
    );

    // sending 消息应排在最后
    expect(dl.getMessageWindow(key).map((m) => m.messageId)).toEqual(['srv-0', 'local-uuid-1']);

    // 服务端确认后替换占位
    dl.confirmMessage(
      'local-100',
      key,
      makeMsg({
        messageId: 'srv-1',
        localId: 'local-100',
        status: MessageStatus.Sent,
        timestamp: 1800,
      }),
    );
    const win = dl.getMessageWindow(key);
    expect(win).toHaveLength(2);
    expect(win.map((m) => m.messageId)).toEqual(['srv-0', 'srv-1']);

    // 按 messageId 删除
    expect(dl.removeMessageById('srv-1')).toBe(true);
    expect(dl.getMessageWindow(key).map((m) => m.messageId)).toEqual(['srv-0']);
  });

  it('联系人、好友申请、群组与群成员 CRUD 以及 clear() 清空状态', () => {
    const dl = new DataLayer();
    dl.setContacts([{ userId: 'b' }, { userId: 'a', nickname: 'Alice' }]);
    expect(dl.getContacts().map((u) => u.userId)).toEqual(['a', 'b']);

    dl.upsertContactRequest({
      userId: 'c',
      reason: '我是 C',
      timestamp: 1000,
      status: ContactRequestStatus.Pending,
    });
    dl.updateContactRequestStatus('c', ContactRequestStatus.Accepted);
    expect(dl.getContactRequests()[0]?.status).toBe(ContactRequestStatus.Accepted);

    dl.upsertGroup({ groupId: 'g1', name: '测试群', memberCount: 2 });
    dl.upsertGroupMembers('g1', [
      { groupId: 'g1', userId: 'a', role: GroupMemberRole.Owner },
      { groupId: 'g1', userId: 'b', role: GroupMemberRole.Member },
    ]);
    expect(dl.getGroup('g1')?.name).toBe('测试群');
    expect(dl.getGroupMembers('g1')).toHaveLength(2);

    // clear 后所有数据归零
    dl.clear();
    expect(dl.getConversationList()).toHaveLength(0);
    expect(dl.getContacts()).toHaveLength(0);
    expect(dl.getContactRequests()).toHaveLength(0);
    expect(dl.getGroups()).toHaveLength(0);
  });
});
