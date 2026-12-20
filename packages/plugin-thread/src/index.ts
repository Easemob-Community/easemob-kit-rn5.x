/**
 * packages/plugin-thread/src/index.ts
 *
 * @emkit/react-native-thread 独立外部群话题（Thread）插件包。
 * 严格遵循 AGENTS.md 插件规范，仅通过 Kit 公开扩展点挂载，不修改 Kit 核心页面代码。
 */

import React from 'react';
import {
  ActionListIds,
  ConversationType,
  DataLayer,
  EmFlow,
  EmPlugin,
  FlowNames,
  formatMessagePreview,
  GroupDetailActionsActions,
  Intents,
  KitEngine,
  Message,
  MessageLongPressActions,
  Ops,
  PageIds,
  SlotIds,
  StepResult,
  ThreadCreateFlowData,
  ThreadCreateFlowSteps,
} from '@emkit/react-native';
import ThreadChatPage from './ThreadChatPage';
import ThreadEntryBar from './ThreadEntryBar';
import ThreadListPage from './ThreadListPage';

/** 根据原消息内容生成默认话题标题（截断至 20 字） */
function buildDefaultThreadName(message: Message): string {
  const preview = formatMessagePreview(message).trim();
  if (!preview) return '话题讨论';
  return preview.length > 20 ? `${preview.slice(0, 20)}...` : preview;
}

/**
 * 创建群话题独立外部插件（id: 'plugin.thread'）：
 * - 注册 PageIds.threadList（ThreadListPage）与 PageIds.threadChat（ThreadChatPage）
 * - 注册 FlowNames.threadCreateFlow（create -> openThread）
 * - 扩展群聊消息的 ActionListIds.messageLongPress（thread 动作：发起或进入话题）
 * - 扩展 ActionListIds.groupDetailActions（thread 动作：进入群话题列表）
 * - 挂载 SlotIds.messageBubbleBottom：当群消息带有 threadInfo 时渲染翡翠绿话题入口条
 */
export function createThreadPlugin(): EmPlugin {
  return {
    id: 'plugin.thread',
    version: '0.3.0',
    requires: {
      kitVersion: '>=0.3.0',
    },
    install(api) {
      // 1. 注册群话题列表页与话题聊天页工厂
      api.registerPage(PageIds.threadList, (params, callbacks) =>
        React.createElement(ThreadListPage, {
          kit: params.kit as KitEngine,
          dataLayer: params.dataLayer as DataLayer | undefined,
          groupId: String(params.groupId ?? ''),
          onBack: callbacks.back,
        }),
      );

      api.registerPage(PageIds.threadChat, (params, callbacks) =>
        React.createElement(ThreadChatPage, {
          kit: params.kit as KitEngine,
          dataLayer: params.dataLayer as DataLayer | undefined,
          groupId: String(params.groupId ?? ''),
          threadId: String(params.threadId ?? ''),
          messageId: params.messageId as string | undefined,
          onBack: callbacks.back,
        }),
      );

      // 2. 注册创建话题流程：create -> openThread
      const createFlow = new EmFlow<ThreadCreateFlowData>()
        .addStep({
          id: ThreadCreateFlowSteps.create,
          requiredOps: [Ops.threadCreate.name],
          async run(ctx) {
            const { thread } = await api.run(Ops.threadCreate, {
              groupId: ctx.data.groupId,
              messageId: ctx.data.messageId,
              name: ctx.data.name || '话题讨论',
            });
            ctx.data.threadId = thread.threadId;
            return StepResult.ok(thread.threadId);
          },
        })
        .addStep({
          id: ThreadCreateFlowSteps.openThread,
          async run(ctx) {
            if (ctx.data.threadId) {
              await api.intents.emit(Intents.messageThreadTap, {
                groupId: ctx.data.groupId,
                threadId: ctx.data.threadId,
                messageId: ctx.data.messageId,
              });
            }
            return StepResult.ok(ctx.data.threadId);
          },
        });
      api.flows.register(FlowNames.threadCreateFlow, createFlow);

      // 3. 扩展群聊消息的长按菜单「话题」动作（单聊自动隐藏）
      api.customizeActions<Message>(ActionListIds.messageLongPress, (_ctx, message, defaults) => {
        const isGroupMsg = message?.conversationType === ConversationType.Group;
        const hasThread = Boolean(message?.threadInfo);
        return defaults.map((act) => {
          if (act.id !== MessageLongPressActions.thread) return act;
          return {
            ...act,
            label: hasThread ? '进入话题' : '发起话题',
            visible: isGroupMsg,
            unavailableFeatureId: undefined,
            perform: async () => {
              if (!message || !isGroupMsg) return;
              if (message.threadInfo) {
                await api.intents.emit(Intents.messageThreadTap, {
                  groupId: message.threadInfo.parentId || message.conversationId,
                  threadId: message.threadInfo.threadId,
                  messageId: message.messageId,
                });
                return;
              }
              await api.runFlow(FlowNames.threadCreateFlow, {
                groupId: message.conversationId,
                messageId: message.messageId,
                name: buildDefaultThreadName(message),
              });
            },
          };
        });
      });

      // 4. 扩展群详情页「群话题」入口
      api.customizeActions<{ groupId: string }>(
        ActionListIds.groupDetailActions,
        (_ctx, model, defaults) =>
          defaults.map((act) => {
            if (act.id !== GroupDetailActionsActions.thread) return act;
            return {
              ...act,
              label: '群话题',
              visible: Boolean(model?.groupId),
              perform: async () => {
                if (!model?.groupId) return;
                await api.intents.emit(Intents.groupDetailThreadsTap, { groupId: model.groupId });
              },
            };
          }),
      );

      // 5. 挂载气泡下方插槽，群消息含 threadInfo 时渲染话题入口条
      api.registerSlot<Message>(SlotIds.messageBubbleBottom, ({ engine }, message) => {
        if (!message || message.conversationType !== ConversationType.Group || !message.threadInfo) {
          return null;
        }
        return React.createElement(ThreadEntryBar, { engine, message });
      });
    },
  };
}

export { ThreadEntryBar, ThreadListPage, ThreadChatPage };
export type { ThreadEntryBarProps } from './ThreadEntryBar';
export type { ThreadListPageProps } from './ThreadListPage';
export type { ThreadChatPageProps } from './ThreadChatPage';
