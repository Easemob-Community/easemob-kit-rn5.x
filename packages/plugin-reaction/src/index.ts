/**
 * packages/plugin-reaction/src/index.ts
 *
 * @emkit/react-native-reaction 独立外部表情回应（Reaction）插件包。
 * 严格遵循 AGENTS.md 插件规范，仅通过 Kit 公开扩展点挂载，不修改 Kit 核心页面代码。
 */

import React from 'react';
import {
  ActionListIds,
  EmPlugin,
  EventNames,
  Message,
  MessageLongPressActions,
  SlotIds,
} from '@emkit/react-native';
import ReactionBar from './ReactionBar';

/** 默认快捷表情列表 */
export const DEFAULT_QUICK_EMOJIS: readonly string[] = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

/** 表情回应插件配置项 */
export interface ReactionPluginOptions {
  /** 自定义快捷表情列表，默认 ['👍', '❤️', '😂', '😮', '😢', '🙏'] */
  quickEmojis?: string[];
}

/**
 * 创建消息表情回应独立外部插件（id: 'plugin.reaction'）：
 * - 扩展 ActionListIds.messageLongPress 中的 reaction 动作，点击弹出快捷表情选择器
 * - 挂载 SlotIds.messageBubbleBottom，展示表情回应胶囊条、快捷切换与回应成员详情弹窗
 */
export function createReactionPlugin(options: ReactionPluginOptions = {}): EmPlugin {
  const quickEmojis =
    options.quickEmojis && options.quickEmojis.length > 0
      ? [...options.quickEmojis]
      : [...DEFAULT_QUICK_EMOJIS];

  return {
    id: 'plugin.reaction',
    version: '0.3.0',
    requires: {
      kitVersion: '>=0.3.0',
    },
    install(api) {
      // 1. 激活消息长按菜单中的「表情回应」动作
      api.customizeActions<Message>(ActionListIds.messageLongPress, (_ctx, message, defaults) =>
        defaults.map((act) => {
          if (act.id !== MessageLongPressActions.reaction) return act;
          return {
            ...act,
            label: '表情回应',
            visible: Boolean(message?.messageId),
            unavailableFeatureId: undefined,
            perform: () => {
              if (!message?.messageId) return;
              api.emitKitEvent(EventNames.featureCustom, {
                actionId: 'reaction.openPicker',
                messageId: message.messageId,
                conversationId: message.conversationId,
              });
            },
          };
        }),
      );

      // 2. 挂载气泡下方插槽，渲染表情回应胶囊条与快捷选择器
      api.registerSlot<Message>(SlotIds.messageBubbleBottom, ({ engine }, message) => {
        if (!message) return null;
        return React.createElement(ReactionBar, {
          engine,
          message,
          quickEmojis,
        });
      });
    },
  };
}

export { ReactionBar };
export type { ReactionBarProps } from './ReactionBar';
