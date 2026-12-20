/**
 * __tests__/phase2.test.tsx
 *
 * 二期全量单元测试：
 * - DataLayer 二期数据结构幂等更新（编辑、置顶、Reaction、Thread、译文）
 * - KitEngine 同一插槽多组件有序叠加渲染
 * - 5 个二期内置插件（quote / edit / pin / forward / report）与 4 个二期页面
 * - 3 个独立外部插件包（plugin.reaction / plugin.thread / plugin.translate）
 */

import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import {
  ChatPage,
  CombineDetailPage,
  ConversationType,
  createAllBuiltinPlugins,
  createBuiltinAdapter,
  DataLayer,
  EventNames,
  FlowNames,
  formatMessagePreview,
  ForwardTargetPage,
  GroupDetailPage,
  Intents,
  KitEngine,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
  PinnedMessagesPage,
  ReportMessagePage,
  SlotIds,
} from '../src/index';
import { createReactionPlugin } from '../packages/plugin-reaction/src/index';
import {
  createThreadPlugin,
  ThreadChatPage,
  ThreadListPage,
} from '../packages/plugin-thread/src/index';
import { createTranslatePlugin } from '../packages/plugin-translate/src/index';

/** 构造测试消息辅助函数 */
function makeMsg(overrides: Partial<Message> = {}): Message {
  const id = overrides.messageId ?? 'm1';
  return {
    messageId: id,
    localId: id,
    conversationId: 'peer1',
    conversationType: ConversationType.Single,
    from: 'me',
    to: 'peer1',
    type: MessageType.Text,
    text: '你好二期',
    timestamp: 1700000000000,
    localTimestamp: 1700000000000,
    status: MessageStatus.Sent,
    direction: MessageDirection.Send,
    ext: {},
    ...overrides,
  };
}

describe('二期核心数据层与多插槽叠加', () => {
  it('DataLayer 幂等维护编辑、置顶、Reaction、Thread 与译文缓存，clear() 清空全部', () => {
    const dl = new DataLayer();
    const convKey = dl.convKey(ConversationType.Group, 'g1');
    dl.upsertMessage(
      makeMsg({
        messageId: 'm1',
        conversationId: 'g1',
        conversationType: ConversationType.Group,
        text: '原文',
      }),
    );

    // 1. 编辑消息
    const edited = dl.updateMessageText('m1', '编辑后正文', 1700000001000);
    expect(edited?.text).toBe('编辑后正文');
    expect(edited?.isEdited).toBe(true);
    expect(edited?.editedAt).toBe(1700000001000);

    // 2. 置顶与取消置顶
    dl.pinMessage(convKey, {
      messageId: 'm1',
      conversationId: 'g1',
      operatorId: 'me',
      pinnedAt: 1700000002000,
    });
    expect(dl.getPinnedMessages(convKey)).toHaveLength(1);
    expect(dl.findMessageById('m1')?.isPinned).toBe(true);

    dl.unpinMessage(convKey, 'm1');
    expect(dl.getPinnedMessages(convKey)).toHaveLength(0);
    expect(dl.findMessageById('m1')?.isPinned).toBe(false);

    // 3. Reaction 增删切换
    dl.toggleMessageReaction('m1', '👍', true, 'me');
    expect(dl.findMessageById('m1')?.reactions?.[0]).toMatchObject({
      reaction: '👍',
      count: 1,
      isAddedBySelf: true,
    });
    dl.toggleMessageReaction('m1', '👍', false, 'me');
    expect(dl.findMessageById('m1')?.reactions).toEqual([]);

    // 4. 群话题写入与消息关联
    dl.upsertGroupThread({
      threadId: 'th1',
      threadName: '讨论话题',
      parentId: 'g1',
      messageId: 'm1',
      messageCount: 3,
      memberCount: 2,
      createdAt: 1700000003000,
    });
    expect(dl.getGroupThreads('g1')).toHaveLength(1);
    expect(dl.findMessageById('m1')?.threadInfo?.threadId).toBe('th1');

    // 5. 译文缓存
    dl.setMessageTranslation('m1', {
      messageId: 'm1',
      languageCode: 'en',
      translatedText: 'Edited text',
    });
    expect(dl.findMessageById('m1')?.translation?.translatedText).toBe('Edited text');

    // 6. Combine 消息预览
    expect(
      formatMessagePreview(
        makeMsg({
          type: MessageType.Combine,
          combine: { title: '聊天记录', summary: 'a: hi' },
        }),
      ),
    ).toBe('[聊天记录]');

    // 7. clear() 清空置顶与话题
    dl.clear();
    expect(dl.getPinnedMessages(convKey)).toEqual([]);
    expect(dl.getGroupThreads('g1')).toEqual([]);
  });

  it('KitEngine 同一插槽挂载多个组件时按顺序叠加渲染不互相覆盖', () => {
    const engine = new KitEngine();
    engine.registerSlot(SlotIds.messageBubbleBottom, () => <Text testID="slot-a">A</Text>);
    engine.registerSlot(SlotIds.messageBubbleBottom, () => <Text testID="slot-b">B</Text>);
    engine.registerSlot(SlotIds.messageBubbleBottom, () => <Text testID="slot-c">C</Text>);

    const view = render(<>{engine.renderSlot(SlotIds.messageBubbleBottom, makeMsg())}</>);
    expect(view.getByTestId('slot-a')).toBeTruthy();
    expect(view.getByTestId('slot-b')).toBeTruthy();
    expect(view.getByTestId('slot-c')).toBeTruthy();
  });
});

describe('二期 5 个内置插件与 4 个配套页面', () => {
  it('builtin.quote：引用预览条 + beforeSend 写 ext.msgQuote + 气泡顶引用块点击回跳', async () => {
    const engine = new KitEngine();
    const dl = new DataLayer();
    engine.installPlugins(createAllBuiltinPlugins(engine, dl));

    const sent: Message[] = [];
    engine.register(Ops.messageSend, async ({ message }) => {
      const processed = await engine.runBeforeSend(message);
      const finalMsg = { ...(processed ?? message), messageId: 'm2', status: MessageStatus.Sent };
      sent.push(finalMsg);
      dl.upsertMessage(finalMsg);
      return { message: finalMsg };
    });

    dl.upsertMessage(makeMsg({ messageId: 'm1', from: 'alice', text: '原始消息内容' }));

    const view = render(
      <ChatPage
        kit={engine}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    // 长按原消息 -> 点击引用
    fireEvent(view.getByTestId('msg-bubble-m1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-reply'));

    // 输入框上方出现引用预览条
    expect(view.getByTestId('quote-composer-bar')).toBeTruthy();

    // 发送新消息，校验 beforeSend 已写入 ext.msgQuote 与 quote 字段
    fireEvent.changeText(view.getByTestId('chat-input'), '收到，回复你');
    fireEvent.press(view.getByTestId('chat-send-btn'));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]?.quote?.msgId).toBe('m1');
    expect(sent[0]?.ext.msgQuote).toContain('原始消息内容');

    // 新消息气泡上方渲染引用块，点击触发 message.quoteTap
    await waitFor(() => expect(view.getByTestId('msg-quote-block-m2')).toBeTruthy());
    fireEvent.press(view.getByTestId('msg-quote-block-m2'));
  });

  it('builtin.edit & builtin.pin：编辑己方文本并显示「已编辑」，置顶消息并展示顶部横幅与列表页', async () => {
    const engine = new KitEngine();
    const dl = new DataLayer();
    const convKey = dl.convKey(ConversationType.Group, 'g1');
    engine.installPlugins(createAllBuiltinPlugins(engine, dl));

    engine.register(Ops.messageEdit, async ({ messageId, text }) => {
      const updated = dl.updateMessageText(messageId, text, Date.now())!;
      return { message: updated };
    });
    engine.register(Ops.messagePin, async ({ messageId }) => {
      const info = { messageId, conversationId: 'g1', operatorId: 'me', pinnedAt: Date.now() };
      dl.pinMessage(convKey, info);
      return { info };
    });
    engine.register(Ops.messageUnpin, async ({ messageId }) => {
      dl.unpinMessage(convKey, messageId);
    });

    dl.upsertMessage(
      makeMsg({
        messageId: 'm1',
        conversationId: 'g1',
        conversationType: ConversationType.Group,
        text: '待编辑原文',
      }),
    );

    const view = render(
      <ChatPage
        kit={engine}
        dataLayer={dl}
        conversationId="g1"
        conversationType={ConversationType.Group}
      />,
    );

    // 1. 编辑己方文本消息
    fireEvent(view.getByTestId('msg-bubble-m1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-edit'));
    fireEvent.changeText(view.getByTestId('edit-message-input'), '已修改文案');
    fireEvent.press(view.getByTestId('edit-message-confirm'));
    await waitFor(() => expect(view.getByTestId('msg-edited-m1')).toBeTruthy());

    // 2. 置顶消息并在 chat.banner 展示置顶横幅
    fireEvent(view.getByTestId('msg-bubble-m1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-pin'));
    await waitFor(() => expect(view.getByTestId('chat-pinned-banner')).toBeTruthy());

    // 3. PinnedMessagesPage 渲染并支持取消置顶
    const pinnedView = render(
      <PinnedMessagesPage
        kit={engine}
        dataLayer={dl}
        conversationId="g1"
        conversationType={ConversationType.Group}
      />,
    );
    expect(pinnedView.getByTestId('pinned-item-m1')).toBeTruthy();
    fireEvent.press(pinnedView.getByTestId('unpin-btn-m1'));
    await waitFor(() => expect(dl.getPinnedMessages(convKey)).toHaveLength(0));
  });

  it('builtin.forward & builtin.report：多选、合并转发卡片、ForwardTargetPage、CombineDetailPage 与 ReportMessagePage', async () => {
    const engine = new KitEngine();
    const dl = new DataLayer();
    engine.navAdapter = createBuiltinAdapter(engine, dl);
    engine.installPlugins(createAllBuiltinPlugins(engine, dl));

    const reported: Array<{ messageId: string; tag: string; reason?: string }> = [];
    engine.register(Ops.messageReport, async (input) => {
      reported.push(input);
    });
    engine.register(Ops.messageDownloadCombine, async () => ({
      messages: [makeMsg({ messageId: 'orig1', from: 'alice', text: '合并内原消息' })],
    }));

    dl.upsertContact({ userId: 'bob', nickname: 'Bob' });
    dl.upsertMessage(
      makeMsg({
        messageId: 'cmb1',
        type: MessageType.Combine,
        combine: { title: '群聊记录', summary: 'alice: 你好' },
      }),
    );

    const tappedCombine: string[] = [];
    engine.intents.bind(Intents.messageCombineTap, ({ messageId }) => {
      tappedCombine.push(messageId);
    });

    const chatView = render(
      <ChatPage
        kit={engine}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    // 合并转发卡片点击触发 message.combineTap
    fireEvent.press(chatView.getByTestId('msg-combine-cmb1'));
    expect(tappedCombine).toEqual(['cmb1']);

    // 进入多选模式并展示底部多选工具栏
    fireEvent(chatView.getByTestId('msg-bubble-cmb1'), 'longPress');
    fireEvent.press(chatView.getByTestId('msg-action-multiSelect'));
    expect(chatView.getByTestId('multi-select-toolbar')).toBeTruthy();
    fireEvent.press(chatView.getByTestId('multi-cancel-btn'));

    // ForwardTargetPage 选择目标
    const pickedTargets = jest.fn();
    const targetView = render(
      <ForwardTargetPage dataLayer={dl} onComplete={pickedTargets} onBack={jest.fn()} />,
    );
    fireEvent.press(targetView.getByTestId('forward-target-bob'));
    fireEvent.press(targetView.getByTestId('forward-target-confirm-btn'));
    expect(pickedTargets).toHaveBeenCalledWith([
      { conversationId: 'bob', type: ConversationType.Single },
    ]);

    // CombineDetailPage 展示合并记录
    const detailView = render(<CombineDetailPage kit={engine} messageId="cmb1" />);
    await waitFor(() => expect(detailView.getByTestId('combine-msg-orig1')).toBeTruthy());

    // ReportMessagePage 选择原因提交 + reportFlow
    const onReportComplete = jest.fn();
    const reportView = render(
      <ReportMessagePage onComplete={onReportComplete} onBack={jest.fn()} />,
    );
    fireEvent.press(reportView.getByTestId('report-tag-垃圾广告'));
    fireEvent.changeText(reportView.getByTestId('report-reason-input'), '频繁刷屏');
    fireEvent.press(reportView.getByTestId('report-submit-btn'));
    expect(onReportComplete).toHaveBeenCalledWith({ tag: '垃圾广告', reason: '频繁刷屏' });

    await engine.runFlow(FlowNames.messageReportFlow, {
      messageId: 'cmb1',
      tag: '垃圾广告',
      reason: '频繁刷屏',
    });
    expect(reported).toEqual([{ messageId: 'cmb1', tag: '垃圾广告', reason: '频繁刷屏' }]);
  });
});

describe('二期 3 个独立外部插件包（reaction / thread / translate）', () => {
  it('@emkit/react-native-reaction：快捷表情栏、胶囊计数高亮、点击切换与详情弹窗', async () => {
    const engine = new KitEngine();
    const dl = new DataLayer();
    engine.installPlugins([...createAllBuiltinPlugins(engine, dl), createReactionPlugin()]);

    engine.register(Ops.messageReactionAdd, async ({ messageId, reaction }) => {
      dl.toggleMessageReaction(messageId, reaction, true, 'me');
    });
    engine.register(Ops.messageReactionRemove, async ({ messageId, reaction }) => {
      dl.toggleMessageReaction(messageId, reaction, false, 'me');
    });
    engine.register(Ops.messageReactionDetail, async () => ({
      userIds: ['me', 'alice'],
    }));

    dl.upsertMessage(makeMsg({ messageId: 'r1', text: '点个赞' }));

    const view = render(
      <ChatPage
        kit={engine}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    // 长按 -> 表情回应 -> 展开快捷表情栏 -> 点赞
    fireEvent(view.getByTestId('msg-bubble-r1'), 'longPress');
    fireEvent.press(view.getByTestId('msg-action-reaction'));
    await waitFor(() => expect(view.getByTestId('reaction-picker-r1')).toBeTruthy());
    fireEvent.press(view.getByTestId('reaction-pick-r1-👍'));

    // 气泡下方出现 👍 胶囊
    await waitFor(() => expect(view.getByTestId('reaction-chip-r1-👍')).toBeTruthy());

    // 长按胶囊查看回应成员详情
    fireEvent(view.getByTestId('reaction-chip-r1-👍'), 'longPress');
    await waitFor(() => expect(view.getByTestId('reaction-detail-modal')).toBeTruthy());
    fireEvent.press(view.getByTestId('reaction-detail-close'));

    // 再次点击胶囊取消点赞
    fireEvent.press(view.getByTestId('reaction-chip-r1-👍'));
    await waitFor(() => expect(dl.findMessageById('r1')?.reactions).toEqual([]));
  });

  it('@emkit/react-native-thread：群消息话题入口条、群详情群话题入口、列表页与话题聊天页', async () => {
    const engine = new KitEngine();
    const dl = new DataLayer();
    engine.installPlugins([...createAllBuiltinPlugins(engine, dl), createThreadPlugin()]);

    engine.register(Ops.threadCreate, async ({ groupId, messageId, name }) => {
      const thread = {
        threadId: 'th-new',
        threadName: name,
        parentId: groupId,
        messageId,
        messageCount: 0,
        memberCount: 1,
        createdAt: Date.now(),
      };
      dl.upsertGroupThread(thread);
      return { thread };
    });
    engine.register(Ops.threadLoadList, async ({ groupId }) => ({
      items: dl.getGroupThreads(groupId),
    }));
    engine.register(Ops.threadFetchDetail, async ({ threadId }) => ({
      thread: {
        threadId,
        threadName: '架构评审',
        parentId: 'g1',
        messageId: 'gm1',
        messageCount: 2,
        memberCount: 3,
        createdAt: Date.now(),
      },
    }));
    engine.register(Ops.messageSend, async ({ message }) => ({
      message: { ...message, messageId: 'tm1', status: MessageStatus.Sent },
    }));

    dl.upsertMessage(
      makeMsg({
        messageId: 'gm1',
        conversationId: 'g1',
        conversationType: ConversationType.Group,
        text: '大家评审一下方案',
        threadInfo: {
          threadId: 'th1',
          threadName: '架构评审',
          parentId: 'g1',
          messageId: 'gm1',
          messageCount: 2,
          memberCount: 3,
          createdAt: Date.now(),
          lastMessagePreview: '同意方案',
          lastMessageFrom: 'bob',
        },
      }),
    );

    const openedThreads: string[] = [];
    engine.intents.bind(Intents.messageThreadTap, ({ threadId }) => {
      openedThreads.push(threadId);
    });
    const openedGroupThreads: string[] = [];
    engine.intents.bind(Intents.groupDetailThreadsTap, ({ groupId }) => {
      openedGroupThreads.push(groupId);
    });

    // 1. 群消息下方渲染话题入口条，点击发出 message.threadTap
    const chatView = render(
      <ChatPage
        kit={engine}
        dataLayer={dl}
        conversationId="g1"
        conversationType={ConversationType.Group}
      />,
    );
    fireEvent.press(chatView.getByTestId('thread-entry-gm1'));
    expect(openedThreads).toEqual(['th1']);

    // 2. 群详情页显示「群话题」入口
    const groupView = render(
      <GroupDetailPage kit={engine} groupId="g1" memberUserId="me" groupName="研发群" />,
    );
    fireEvent.press(groupView.getByTestId('group-detail-action-thread'));
    expect(openedGroupThreads).toEqual(['g1']);

    // 3. ThreadListPage 与 ThreadChatPage 正常渲染与发送
    dl.upsertGroupThread({
      threadId: 'th1',
      threadName: '架构评审',
      parentId: 'g1',
      messageId: 'gm1',
      messageCount: 2,
      memberCount: 3,
      createdAt: Date.now(),
    });
    const listView = render(<ThreadListPage kit={engine} dataLayer={dl} groupId="g1" />);
    expect(listView.getByTestId('thread-item-th1')).toBeTruthy();

    const threadChatView = render(
      <ThreadChatPage kit={engine} groupId="g1" threadId="th1" />,
    );
    fireEvent.changeText(threadChatView.getByTestId('thread-chat-input'), '我也赞成');
    fireEvent.press(threadChatView.getByTestId('thread-chat-send-btn'));
    await waitFor(() => expect(threadChatView.getByTestId('thread-msg-tm1')).toBeTruthy());
  });

  it('@emkit/react-native-translate：支持 translateProvider 接管、气泡译文卡片收起与未开通优雅提示', async () => {
    // 场景 A：自定义 translateProvider 接管
    const engineA = new KitEngine();
    const dlA = new DataLayer();
    engineA.register(Ops.messageTranslate, async () => {
      throw new Error('should be intercepted');
    });
    engineA.on(Ops.messageTranslate, (_input, output) => {
      dlA.setMessageTranslation(output.result.messageId, output.result);
    });
    engineA.installPlugins([
      ...createAllBuiltinPlugins(engineA, dlA),
      createTranslatePlugin({
        defaultTargetLang: 'en',
        translateProvider: async (text, lang) => `[${lang}] ${text}`,
      }),
    ]);

    dlA.upsertMessage(makeMsg({ messageId: 'tr1', text: '早上好' }));

    const viewA = render(
      <ChatPage
        kit={engineA}
        dataLayer={dlA}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    fireEvent(viewA.getByTestId('msg-bubble-tr1'), 'longPress');
    fireEvent.press(viewA.getByTestId('msg-action-translate'));
    await waitFor(() => expect(viewA.getByTestId('translation-card-tr1')).toBeTruthy());
    expect(viewA.getByTestId('translation-text-tr1').props.children).toBe('[en] 早上好');

    // 点击「收起」隐藏译文卡片
    fireEvent.press(viewA.getByTestId('translation-hide-tr1'));
    await waitFor(() => expect(viewA.queryByTestId('translation-card-tr1')).toBeNull());

    // 场景 B：未传 translateProvider 且 SDK 未开通翻译服务时优雅发出 feedback 事件
    const engineB = new KitEngine();
    const dlB = new DataLayer();
    engineB.register(Ops.messageTranslate, async () => {
      throw new Error('translation service unavailable');
    });
    engineB.installPlugins([...createAllBuiltinPlugins(engineB, dlB), createTranslatePlugin()]);
    const feedbacks: string[] = [];
    engineB.onKitEvent(EventNames.feedback, (p) => {
      feedbacks.push(String((p as { message?: string }).message ?? ''));
    });

    dlB.upsertMessage(makeMsg({ messageId: 'tr2', text: 'Hello' }));
    const viewB = render(
      <ChatPage
        kit={engineB}
        dataLayer={dlB}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );
    fireEvent(viewB.getByTestId('msg-bubble-tr2'), 'longPress');
    fireEvent.press(viewB.getByTestId('msg-action-translate'));
    await waitFor(() =>
      expect(feedbacks.some((m) => m.includes('未开通消息翻译服务'))).toBe(true),
    );
  });
});
