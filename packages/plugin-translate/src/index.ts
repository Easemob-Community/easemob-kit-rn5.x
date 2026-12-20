/**
 * packages/plugin-translate/src/index.ts
 *
 * @emkit/react-native-translate 独立外部消息翻译（Translate）插件包。
 * 严格遵循 AGENTS.md 插件规范，仅通过 Kit 公开扩展点挂载，不修改 Kit 核心页面代码。
 */

import React from 'react';
import {
  ActionListIds,
  ConversationType,
  EmPlugin,
  EventNames,
  Message,
  MessageDirection,
  MessageLongPressActions,
  MessageStatus,
  MessageType,
  Ops,
  SlotIds,
} from '@emkit/react-native';
import TranslationCard from './TranslationCard';

/** 插件内部事件名：控制指定消息译文卡片的显示与收起（不污染公开的 feature.custom 事件） */
export const TRANSLATE_VISIBILITY_EVENT = 'emkit.plugin.translate.visibility';

/** 自定义翻译提供器函数签名 */
export type TranslateProviderFn = (
  text: string,
  targetLang: string,
  message: Message,
) => Promise<string>;

/** 消息翻译插件配置项 */
export interface TranslatePluginOptions {
  /** 默认目标语种代码，默认 'zh-Hans' */
  defaultTargetLang?: string;
  /** 可选自定义翻译提供器；传入后自动通过 intercept(Ops.messageTranslate) 接管翻译逻辑 */
  translateProvider?: TranslateProviderFn;
}

/** 构造兜底消息对象（当直接调用 Ops.messageTranslate 且缓存尚未命中时使用） */
function createFallbackMessage(messageId: string): Message {
  const now = Date.now();
  return {
    messageId,
    localId: messageId,
    conversationId: '',
    conversationType: ConversationType.Single,
    from: '',
    to: '',
    type: MessageType.Text,
    text: '',
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Received,
    direction: MessageDirection.Receive,
    ext: {},
  };
}

/**
 * 创建消息翻译独立外部插件（id: 'plugin.translate'）：
 * - 扩展文本消息的 ActionListIds.messageLongPress（translate 动作：已翻译则收起，未翻译则触发翻译）
 * - 若传入 translateProvider，通过 api.intercept(Ops.messageTranslate) 接管翻译逻辑
 * - 未传入 translateProvider 时默认走环信 5.x SDK 原生翻译，未开通或失败时优雅抛出 feedback 事件
 * - 挂载 SlotIds.messageBubbleBottom，在气泡下方渲染译文卡片（含收起按钮）
 */
export function createTranslatePlugin(options: TranslatePluginOptions = {}): EmPlugin {
  const defaultTargetLang = options.defaultTargetLang?.trim() || 'zh-Hans';
  const { translateProvider } = options;
  // 缓存经过收发/长按/渲染的文本消息，便于 translateProvider 读取原文与完整消息体
  const messageCache = new Map<string, Message>();
  // 记录已收起译文的消息 ID，使长按菜单在收起后自动切回「翻译」且点击可直接重展
  const hiddenMessageIds = new Set<string>();

  const rememberMessage = (msg?: Message) => {
    if (!msg) return;
    if (msg.messageId) messageCache.set(msg.messageId, msg);
    if (msg.localId) messageCache.set(msg.localId, msg);
  };

  return {
    id: 'plugin.translate',
    version: '0.3.1',
    requires: {
      kitVersion: '>=0.3.0',
    },
    install(api) {
      // 监听译文显示/收起内部事件，与卡片内「收起」按钮保持双向同步
      api.onKitEvent(TRANSLATE_VISIBILITY_EVENT, (payload) => {
        const p = payload as { action?: 'show' | 'hide'; messageId?: string };
        if (!p.messageId) return;
        if (p.action === 'hide') {
          hiddenMessageIds.add(p.messageId);
        } else if (p.action === 'show') {
          hiddenMessageIds.delete(p.messageId);
        }
      });

      // 1. 借收发管道缓存消息实体（只读不改写）
      api.useBeforeSend((msg) => {
        rememberMessage(msg);
        return msg;
      });
      api.useAfterReceive((msg) => {
        rememberMessage(msg);
        return msg;
      });

      // 2. 若宿主提供自定义 translateProvider，通过洋葱拦截器接管 Ops.messageTranslate
      if (translateProvider) {
        api.intercept(Ops.messageTranslate, async (input) => {
          const targetLang = input.targetLanguages[0] || defaultTargetLang;
          const cached = messageCache.get(input.messageId) ?? createFallbackMessage(input.messageId);
          const translatedText = await translateProvider(cached.text ?? '', targetLang, cached);
          return {
            result: {
              messageId: input.messageId,
              languageCode: targetLang,
              translatedText,
            },
          };
        });
      }

      // 3. 扩展文本消息的长按菜单「翻译 / 隐藏译文」动作
      api.customizeActions<Message>(ActionListIds.messageLongPress, (_ctx, message, defaults) => {
        rememberMessage(message);
        const isTextMsg = message?.type === MessageType.Text;
        const hasTranslation = Boolean(message?.translation);
        const isShowing = hasTranslation && !hiddenMessageIds.has(message.messageId);
        return defaults.map((act) => {
          if (act.id !== MessageLongPressActions.translate) return act;
          return {
            ...act,
            label: isShowing ? '隐藏译文' : '翻译',
            visible: isTextMsg,
            unavailableFeatureId: undefined,
            perform: async () => {
              if (!message || !isTextMsg) return;
              if (isShowing) {
                hiddenMessageIds.add(message.messageId);
                api.emitKitEvent(TRANSLATE_VISIBILITY_EVENT, {
                  action: 'hide',
                  conversationId: message.conversationId,
                  messageId: message.messageId,
                });
                return;
              }
              // 已有译文但此前被收起时，直接重新展开，无需重复请求翻译服务
              if (hasTranslation) {
                hiddenMessageIds.delete(message.messageId);
                api.emitKitEvent(TRANSLATE_VISIBILITY_EVENT, {
                  action: 'show',
                  conversationId: message.conversationId,
                  messageId: message.messageId,
                });
                return;
              }
              try {
                await api.run(Ops.messageTranslate, {
                  messageId: message.messageId,
                  targetLanguages: [defaultTargetLang],
                });
                hiddenMessageIds.delete(message.messageId);
                api.emitKitEvent(TRANSLATE_VISIBILITY_EVENT, {
                  action: 'show',
                  conversationId: message.conversationId,
                  messageId: message.messageId,
                });
              } catch (err) {
                const rawMsg = err instanceof Error ? err.message : String(err);
                const isUnavailable =
                  rawMsg.includes('unavailable') ||
                  rawMsg.includes('未启用') ||
                  rawMsg.includes('未开通') ||
                  rawMsg.includes('not enabled');
                api.emitKitEvent(EventNames.feedback, {
                  kind: 'error',
                  messageKey: isUnavailable ? 'translation.unavailable' : 'translation.failed',
                  message: isUnavailable
                    ? '当前应用未开通消息翻译服务，暂无法翻译'
                    : `消息翻译失败：${rawMsg}`,
                });
              }
            },
          };
        });
      });

      // 4. 挂载气泡下方插槽：当消息存在 translation 时渲染译文卡片
      api.registerSlot<Message>(SlotIds.messageBubbleBottom, ({ engine }, message) => {
        if (message) rememberMessage(message);
        if (!message?.translation) return null;
        return React.createElement(TranslationCard, { engine, message });
      });
    },
    onLogout() {
      // 登出时清空消息缓存与隐藏态，防止跨账号残留
      messageCache.clear();
      hiddenMessageIds.clear();
    },
  };
}

export { TranslationCard };
export type { TranslationCardProps } from './TranslationCard';
