/**
 * src/kit.ts
 *
 * 默认 kit 全局单例与内置导航栈工厂。
 */

import React from 'react';
import { BuiltinStackAdapter } from './adapters/BuiltinAdapter';
import { KitEngine } from './core/engine';
import { makeContactAddFlow, registerDefaultIntents } from './core/flows';
import { registerDefaultOps } from './core/ops';
import { DataLayer } from './data/DataLayer';
import { ConversationType, Location, PageIds } from './generated/catalog';
import ChatPage from './pages/ChatPage';
import CombineDetailPage from './pages/CombineDetailPage';
import ConfirmDialogPage from './pages/ConfirmDialogPage';
import ContactListPage from './pages/ContactListPage';
import ContactRequestListPage from './pages/ContactRequestListPage';
import ConversationListPage from './pages/ConversationListPage';
import ForwardTargetPage from './pages/ForwardTargetPage';
import GroupInfoFormPage from './pages/GroupInfoFormPage';
import GroupListPage from './pages/GroupListPage';
import GroupMemberListPage from './pages/GroupMemberListPage';
import LocationExamplePage from './pages/LocationExamplePage';
import MemberSelectPage from './pages/MemberSelectPage';
import PinnedMessagesPage from './pages/PinnedMessagesPage';
import ReportMessagePage, { ReportMessageResult } from './pages/ReportMessagePage';
import RequestComposePage from './pages/RequestComposePage';
import UserProfilePage from './pages/UserProfilePage';
import type { ForwardTarget } from './core/models';

/** 全局共享 kit 单例（测试可在 beforeEach 调用 kit.reset()） */
export const kit = new KitEngine();

/** 创建全新 kit 实例与内置栈适配器（主要用于单测或独立实例场景） */
export function createKit(dataLayer?: DataLayer): {
  kit: KitEngine;
  builtinAdapter: BuiltinStackAdapter;
} {
  const engine = new KitEngine();
  const adapter = createBuiltinAdapter(engine, dataLayer);
  engine.navAdapter = adapter;
  _registerAll(engine);
  return { kit: engine, builtinAdapter: adapter };
}

/** 挂载默认测试用 ops、flows 与 intents */
export function _registerAll(engine: KitEngine): void {
  registerDefaultOps(engine);
  engine.flows.register('contact.add', makeContactAddFlow(engine));
  registerDefaultIntents(engine);
}

/** 创建并向 BuiltinStackAdapter 注册全部一期内置页面 */
export function createBuiltinAdapter(
  engine: KitEngine,
  dataLayer: DataLayer = new DataLayer(),
): BuiltinStackAdapter {
  const adapter = new BuiltinStackAdapter();

  adapter.registerPage(PageIds.userProfile, (params, callbacks) => {
    const { userId } = params as { userId: string };
    return React.createElement(UserProfilePage, {
      userId,
      onComplete: () => callbacks.complete(undefined as never),
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.requestCompose, (_params, callbacks, sessionId) => {
    return React.createElement(RequestComposePage, {
      initialReason: (engine.getSession(sessionId)?.data?.reason as string | undefined) ?? '',
      onComplete: (reason: string) => callbacks.complete(reason as never),
      onBack: callbacks.back,
      onReasonChange: (reason: string) => engine.updateSessionData(sessionId, { reason }),
    });
  });

  adapter.registerPage(PageIds.conversationList, () => {
    return React.createElement(ConversationListPage, {
      kit: engine,
      dataLayer,
    });
  });

  adapter.registerPage(PageIds.chat, (params, callbacks) => {
    return React.createElement(ChatPage, {
      kit: engine,
      dataLayer,
      conversationId: String(params.conversationId ?? ''),
      conversationType: (params.type as ConversationType) ?? ConversationType.Single,
      title: params.title as string | undefined,
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.contactList, () => {
    return React.createElement(ContactListPage, {
      kit: engine,
      dataLayer,
    });
  });

  adapter.registerPage(PageIds.contactRequestList, (_params, callbacks) => {
    return React.createElement(ContactRequestListPage, {
      kit: engine,
      dataLayer,
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.groupList, (_params, callbacks) => {
    return React.createElement(GroupListPage, {
      kit: engine,
      dataLayer,
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.groupMemberList, (params, callbacks) => {
    return React.createElement(GroupMemberListPage, {
      kit: engine,
      dataLayer,
      groupId: String(params.groupId ?? ''),
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.memberSelect, (params, callbacks) => {
    const candidates = dataLayer.getContacts().map((u) => u.userId);
    return React.createElement(MemberSelectPage, {
      candidates,
      preselected: (params.preselected as string[]) ?? [],
      max: (params.max as number) ?? 200,
      onComplete: (ids: string[]) => callbacks.complete(ids as never),
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.contactPick, (_params, callbacks) => {
    const candidates = dataLayer.getContacts().map((u) => u.userId);
    return React.createElement(MemberSelectPage, {
      candidates,
      max: 1,
      onComplete: (ids: string[]) => {
        if (ids[0]) callbacks.complete(ids[0] as never);
        else callbacks.back();
      },
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.groupInfoForm, (params, callbacks) => {
    return React.createElement(GroupInfoFormPage, {
      initialName: params.initialName as string | undefined,
      initialDescription: params.initialDescription as string | undefined,
      onComplete: (val: { name: string; description?: string }) =>
        callbacks.complete(val as never),
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.locationExample, (_params, callbacks) => {
    return React.createElement(LocationExamplePage, {
      onComplete: (loc: Location) => callbacks.complete(loc as never),
      onBack: callbacks.back,
    });
  });

  adapter.registerPage(PageIds.confirmDialog, (params, callbacks) => {
    return React.createElement(ConfirmDialogPage, {
      title: String(params.title ?? '确认'),
      message: params.message as string | undefined,
      confirmText: params.confirmText as string | undefined,
      destructive: Boolean(params.destructive),
      onComplete: (confirmed: boolean) => callbacks.complete(confirmed as never),
      onBack: callbacks.back,
    });
  });

  // 二期内置页面：置顶消息列表页
  adapter.registerPage(PageIds.pinnedMessages, (params, callbacks) => {
    return React.createElement(PinnedMessagesPage, {
      kit: engine,
      dataLayer,
      conversationId: String(params.conversationId ?? ''),
      conversationType: (params.type as ConversationType) ?? ConversationType.Group,
      onBack: callbacks.back,
    });
  });

  // 二期内置页面：转发目标选择页
  adapter.registerPage(PageIds.forwardTarget, (_params, callbacks) => {
    return React.createElement(ForwardTargetPage, {
      dataLayer,
      onComplete: (targets: ForwardTarget[]) => callbacks.complete(targets as never),
      onBack: callbacks.back,
    });
  });

  // 二期内置页面：合并转发聊天记录详情页
  adapter.registerPage(PageIds.combineDetail, (params, callbacks) => {
    return React.createElement(CombineDetailPage, {
      kit: engine,
      messageId: String(params.messageId ?? ''),
      title: params.title as string | undefined,
      onBack: callbacks.back,
    });
  });

  // 二期内置页面：举报消息原因选择页
  adapter.registerPage(PageIds.reportMessage, (_params, callbacks) => {
    return React.createElement(ReportMessagePage, {
      onComplete: (res: ReportMessageResult) => callbacks.complete(res as never),
      onBack: callbacks.back,
    });
  });

  // 允许外部插件（如 plugin.thread）通过 api.registerPage 注册的页面自动被 BuiltinStackAdapter 渲染
  adapter.setFallbackResolver((pageId) => {
    const factory = engine.getPageFactory(pageId);
    if (!factory) return undefined;
    return (params, callbacks, sessionId) =>
      factory(
        { ...params, kit: engine, dataLayer },
        callbacks as { complete: (v: unknown) => void; back: () => void },
        sessionId,
      );
  });

  return adapter;
}
