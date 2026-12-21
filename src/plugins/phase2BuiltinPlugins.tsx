/**
 * src/plugins/phase2BuiltinPlugins.tsx
 *
 * 二期 5 个 Kit 内置插件集合（均标记 isBuiltin: true，默认加载，支持宿主 replaces 替换）：
 * - builtin.quote：消息引用回复（输入框引用预览条 + beforeSend 写 ext.msgQuote + 气泡顶引用块点击定位高亮）
 * - builtin.edit：己方文本消息编辑（编辑弹窗 + Ops.messageEdit + 「已编辑」标注）
 * - builtin.pin：消息置顶（置顶/取消置顶 + chat.banner 置顶横幅 + PinnedMessagesPage）
 * - builtin.forward：单条转发、多选模式（逐条转发/合并转发/批量删除）+ 合并转发卡片渲染器 + 流程注册
 * - builtin.report：消息举报（举报原因选择页 + message.reportFlow + Ops.messageReport）
 */

import React, { useEffect, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { EmFlow, KitEngine, StepResult } from '../core/engine';
import type { EmPlugin } from '../core/plugin';
import { DataLayer } from '../data/DataLayer';
import {
  ActionListIds,
  BuiltinPluginIds,
  ConversationType,
  EventNames,
  FlowNames,
  ForwardTarget,
  Intents,
  Message,
  MessageDirection,
  MessageForwardCombineFlowData,
  MessageForwardCombineFlowSteps,
  MessageForwardFlowData,
  MessageForwardFlowSteps,
  MessageLongPressActions,
  MessageReportFlowData,
  MessageReportFlowSteps,
  MessageType,
  Ops,
  PageIds,
  PinnedMessageInfo,
  QuoteRef,
  SlotIds,
} from '../generated/catalog';
import { formatMessagePreview } from '../pages/ConversationListPage';
import { ReportMessageResult } from '../pages/ReportMessagePage';
import { EM_COLORS } from '../theme';

/** 内部事件名：引用草稿变化 */
export const QUOTE_STATE_CHANGED_EVENT = 'emkit.builtin.quote.changed';

/** 内部事件名：打开消息编辑弹窗 */
export const EDIT_MODAL_OPEN_EVENT = 'emkit.builtin.edit.open';

/** 内部事件名：进入消息多选模式 */
export const MULTI_SELECT_ENTER_EVENT = 'emkit.builtin.forward.multiSelect';

/** 安全解析消息中的 QuoteRef（优先读 message.quote，其次解析 ext.msgQuote） */
export function resolveMessageQuote(message: Message): QuoteRef | undefined {
  if (message.quote) return message.quote;
  const raw = message.ext?.msgQuote;
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<QuoteRef> & { msgID?: string };
    const msgId = parsed.msgId || parsed.msgID;
    if (!msgId) return undefined;
    return {
      msgId: String(msgId),
      msgSender: String(parsed.msgSender ?? ''),
      msgType: (parsed.msgType as MessageType) || MessageType.Text,
      msgPreview: String(parsed.msgPreview ?? ''),
    };
  } catch {
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// 1. builtin.quote — 引用回复插件
// ---------------------------------------------------------------------------

/** 输入框上方的引用预览条组件 */
function QuoteComposerBar({
  engine,
  conversationId,
  getPendingQuote,
  clearPendingQuote,
}: {
  engine: KitEngine;
  conversationId: string;
  getPendingQuote: (convId: string) => QuoteRef | undefined;
  clearPendingQuote: (convId: string) => void;
}): React.ReactElement | null {
  const [quote, setQuote] = useState<QuoteRef | undefined>(() =>
    getPendingQuote(conversationId),
  );

  useEffect(() => {
    setQuote(getPendingQuote(conversationId));
    return engine.onKitEvent(QUOTE_STATE_CHANGED_EVENT, (payload) => {
      const p = payload as { conversationId?: string };
      if (!p.conversationId || p.conversationId === conversationId) {
        setQuote(getPendingQuote(conversationId));
      }
    });
  }, [engine, conversationId, getPendingQuote]);

  if (!quote) return null;

  return (
    <View style={styles.quoteBar} testID="quote-composer-bar">
      <View style={styles.quoteBarAccent} />
      <View style={styles.quoteBarBody}>
        <Text style={styles.quoteBarSender} numberOfLines={1}>
          回复 {quote.msgSender || '消息'}
        </Text>
        <Text style={styles.quoteBarPreview} numberOfLines={1}>
          {quote.msgPreview}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.quoteBarClose}
        testID="quote-composer-clear"
        onPress={() => clearPendingQuote(conversationId)}
      >
        <Text style={styles.quoteBarCloseText}>✕</Text>
      </TouchableOpacity>
    </View>
  );
}

/** 创建内置引用回复插件（id: 'builtin.quote'） */
export function createBuiltinQuotePlugin(engine: KitEngine): EmPlugin {
  // 按 conversationId 存储待引用消息
  const pendingQuotes = new Map<string, QuoteRef>();

  const setPendingQuote = (convId: string, ref: QuoteRef) => {
    pendingQuotes.set(convId, ref);
    engine.emitKitEvent(QUOTE_STATE_CHANGED_EVENT, { conversationId: convId });
  };

  const clearPendingQuote = (convId: string) => {
    if (pendingQuotes.delete(convId)) {
      engine.emitKitEvent(QUOTE_STATE_CHANGED_EVENT, { conversationId: convId });
    }
  };

  return {
    id: BuiltinPluginIds.quote,
    version: '0.3.2',
    isBuiltin: true,
    install(api) {
      // 1. 激活消息长按菜单中的「引用」动作
      api.customizeActions<Message>(ActionListIds.messageLongPress, (_ctx, message, defaults) =>
        defaults.map((act) => {
          if (act.id !== MessageLongPressActions.reply) return act;
          return {
            ...act,
            label: '引用',
            visible: true,
            unavailableFeatureId: undefined,
            perform: () => {
              const ref: QuoteRef = {
                msgId: message.messageId || message.localId,
                msgSender: message.from,
                msgType: message.type,
                msgPreview: formatMessagePreview(message),
              };
              setPendingQuote(message.conversationId, ref);
            },
          };
        }),
      );

      // 2. 发送前中间件：自动将待引用信息写入 message.quote 与 message.ext.msgQuote
      api.useBeforeSend((message) => {
        const pending = pendingQuotes.get(message.conversationId);
        if (!pending) return message;
        clearPendingQuote(message.conversationId);
        return {
          ...message,
          quote: pending,
          ext: {
            ...(message.ext ?? {}),
            msgQuote: JSON.stringify(pending),
          },
        };
      });

      // 3. 输入框上方插槽：展示待引用预览条
      api.registerSlot<{ conversationId: string; type: ConversationType }>(
        SlotIds.composerTop,
        (_ctx, model) => (
          <QuoteComposerBar
            engine={engine}
            conversationId={model.conversationId}
            getPendingQuote={(id) => pendingQuotes.get(id)}
            clearPendingQuote={clearPendingQuote}
          />
        ),
      );

      // 4. 气泡上方插槽：展示引用块，点击发出 message.quoteTap 滚动高亮原消息
      api.registerSlot<Message>(SlotIds.messageBubbleTop, (_ctx, message) => {
        const quote = resolveMessageQuote(message);
        if (!quote) return null;
        return (
          <TouchableOpacity
            style={styles.quoteBlock}
            testID={`msg-quote-block-${message.messageId}`}
            onPress={() =>
              void api.intents.emit(Intents.messageQuoteTap, {
                conversationId: message.conversationId,
                messageId: message.messageId,
                quotedMessageId: quote.msgId,
              })
            }
          >
            <View style={styles.quoteBlockAccent} />
            <View style={styles.quoteBlockContent}>
              <Text style={styles.quoteBlockSender} numberOfLines={1}>
                {quote.msgSender || '原消息'}
              </Text>
              <Text style={styles.quoteBlockPreview} numberOfLines={2}>
                {quote.msgPreview}
              </Text>
            </View>
          </TouchableOpacity>
        );
      });
    },
    onLogout() {
      pendingQuotes.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// 2. builtin.edit — 消息编辑插件
// ---------------------------------------------------------------------------

/** 消息编辑弹窗组件（由 composer.bottom 插槽挂载） */
function EditMessageModalHost({
  engine,
  conversationId,
}: {
  engine: KitEngine;
  conversationId: string;
}): React.ReactElement | null {
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return engine.onKitEvent(EDIT_MODAL_OPEN_EVENT, (payload) => {
      const p = payload as { message?: Message };
      if (p.message && p.message.conversationId === conversationId) {
        setEditingMsg(p.message);
        setText(p.message.text ?? '');
      }
    });
  }, [engine, conversationId]);

  if (!editingMsg) return null;

  /** 提交文本修改 */
  const handleConfirm = async () => {
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await engine.run(Ops.messageEdit, {
        messageId: editingMsg.messageId,
        text: trimmed,
      });
      setEditingMsg(null);
    } catch (err) {
      engine.emitKitEvent(EventNames.feedback, {
        kind: 'error',
        messageKey: 'message.editFailed',
        message: err instanceof Error ? err.message : '编辑消息失败',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setEditingMsg(null)}>
      <View style={styles.modalBackdrop} testID="edit-message-modal">
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>编辑消息</Text>
          <TextInput
            style={styles.modalInput}
            testID="edit-message-input"
            multiline
            value={text}
            onChangeText={setText}
            placeholder="请输入修改后的消息内容"
            placeholderTextColor={EM_COLORS.muted}
          />
          <View style={styles.modalActions}>
            <TouchableOpacity
              style={styles.modalCancelBtn}
              testID="edit-message-cancel"
              onPress={() => setEditingMsg(null)}
            >
              <Text style={styles.modalCancelText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalConfirmBtn, !text.trim() && styles.modalConfirmDisabled]}
              disabled={!text.trim() || submitting}
              testID="edit-message-confirm"
              onPress={() => void handleConfirm()}
            >
              <Text style={styles.modalConfirmText}>{submitting ? '保存中…' : '保存'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** 创建内置消息编辑插件（id: 'builtin.edit'） */
export function createBuiltinEditPlugin(engine: KitEngine): EmPlugin {
  return {
    id: BuiltinPluginIds.edit,
    version: '0.3.2',
    isBuiltin: true,
    install(api) {
      // 1. 激活己方文本消息的「编辑」动作
      api.customizeActions<Message>(ActionListIds.messageLongPress, (_ctx, message, defaults) =>
        defaults.map((act) => {
          if (act.id !== MessageLongPressActions.edit) return act;
          const canEdit =
            message.direction === MessageDirection.Send && message.type === MessageType.Text;
          return {
            ...act,
            label: '编辑',
            visible: canEdit,
            unavailableFeatureId: undefined,
            perform: () => {
              if (!canEdit) return;
              api.emitKitEvent(EDIT_MODAL_OPEN_EVENT, { message });
            },
          };
        }),
      );

      // 2. 在 composer.bottom 挂载编辑弹窗宿主
      api.registerSlot<{ conversationId: string; type: ConversationType }>(
        SlotIds.composerBottom,
        (_ctx, model) => (
          <EditMessageModalHost engine={engine} conversationId={model.conversationId} />
        ),
      );

      // 3. 在 message.status 插槽展示「已编辑」标注
      api.registerSlot<Message>(SlotIds.messageStatus, (_ctx, message) => {
        if (!message.isEdited) return null;
        return (
          <Text style={styles.editedBadge} testID={`msg-edited-${message.messageId}`}>
            已编辑
          </Text>
        );
      });
    },
  };
}

// ---------------------------------------------------------------------------
// 3. builtin.pin — 消息置顶插件
// ---------------------------------------------------------------------------

/** 聊天页顶部置顶消息横幅组件 */
function PinnedMessageBanner({
  engine,
  dataLayer,
  conversationId,
  conversationType,
}: {
  engine: KitEngine;
  dataLayer?: DataLayer;
  conversationId: string;
  conversationType: ConversationType;
}): React.ReactElement | null {
  const convKey = dataLayer?.convKey(conversationType, conversationId) ?? '';
  const [pinnedItems, setPinnedItems] = useState<PinnedMessageInfo[]>(() =>
    dataLayer ? dataLayer.getPinnedMessages(convKey) : [],
  );

  useEffect(() => {
    if (dataLayer) {
      const unsub = dataLayer.subscribePinnedMessages(convKey, setPinnedItems);
      return unsub;
    }
    // 无 dataLayer 时通过事件同步置顶列表
    return engine.onKitEvent(EventNames.messagePinnedChanged, (payload) => {
      const p = payload as {
        conversationId?: string;
        messageId?: string;
        pinned?: boolean;
        operatorId?: string;
        timestamp?: number;
      };
      if (p.conversationId !== conversationId || !p.messageId) return;
      setPinnedItems((prev) => {
        const filtered = prev.filter((x) => x.messageId !== p.messageId);
        if (p.pinned) {
          return [
            {
              messageId: p.messageId!,
              conversationId,
              operatorId: p.operatorId ?? '',
              pinnedAt: p.timestamp ?? Date.now(),
            },
            ...filtered,
          ];
        }
        return filtered;
      });
    });
  }, [engine, dataLayer, convKey, conversationId]);

  if (pinnedItems.length === 0) return null;

  const latest = pinnedItems[0]!;
  const msg = dataLayer?.findMessageById(latest.messageId);
  const preview = msg ? formatMessagePreview(msg) : `置顶消息 ${latest.messageId}`;

  return (
    <TouchableOpacity
      style={styles.pinBanner}
      testID="chat-pinned-banner"
      onPress={() =>
        void engine.intents.emit(Intents.chatPinnedBannerTap, {
          conversationId,
          type: conversationType,
        })
      }
    >
      <Text style={styles.pinBannerIcon}>📌</Text>
      <Text style={styles.pinBannerText} numberOfLines={1}>
        {preview}
      </Text>
      <Text style={styles.pinBannerCount}>{pinnedItems.length}条 ›</Text>
    </TouchableOpacity>
  );
}

/** 创建内置消息置顶插件（id: 'builtin.pin'） */
export function createBuiltinPinPlugin(engine: KitEngine, dataLayer?: DataLayer): EmPlugin {
  return {
    id: BuiltinPluginIds.pin,
    version: '0.3.2',
    isBuiltin: true,
    install(api) {
      // 1. 激活消息长按菜单中的「置顶 / 取消置顶」动作
      api.customizeActions<Message>(ActionListIds.messageLongPress, (_ctx, message, defaults) =>
        defaults.map((act) => {
          if (act.id !== MessageLongPressActions.pin) return act;
          const isPinned = Boolean(message.isPinned);
          return {
            ...act,
            label: isPinned ? '取消置顶' : '置顶',
            visible: true,
            unavailableFeatureId: undefined,
            perform: async () => {
              try {
                if (isPinned) {
                  await api.run(Ops.messageUnpin, { messageId: message.messageId });
                } else {
                  await api.run(Ops.messagePin, { messageId: message.messageId });
                }
              } catch (err) {
                api.emitKitEvent(EventNames.feedback, {
                  kind: 'error',
                  messageKey: 'message.pinFailed',
                  message: err instanceof Error ? err.message : '置顶操作失败',
                });
              }
            },
          };
        }),
      );

      // 2. 在 chat.banner 插槽挂载置顶横幅
      api.registerSlot<{ conversationId: string; type: ConversationType }>(
        SlotIds.chatBanner,
        (_ctx, model) => (
          <PinnedMessageBanner
            engine={engine}
            dataLayer={dataLayer}
            conversationId={model.conversationId}
            conversationType={model.type}
          />
        ),
      );
    },
  };
}

// ---------------------------------------------------------------------------
// 4. builtin.forward — 消息转发、多选与合并转发插件
// ---------------------------------------------------------------------------

/** 创建内置消息转发与多选插件（id: 'builtin.forward'） */
export function createBuiltinForwardPlugin(engine: KitEngine): EmPlugin {
  return {
    id: BuiltinPluginIds.forward,
    version: '0.3.2',
    isBuiltin: true,
    install(api) {
      // 1. 注册逐条转发流程：selectTarget -> forward
      const forwardFlow = new EmFlow<MessageForwardFlowData>()
        .addStep({
          id: MessageForwardFlowSteps.selectTarget,
          async run(ctx) {
            if (ctx.data.targets && ctx.data.targets.length > 0) {
              return StepResult.ok(ctx.data.targets);
            }
            const res = await engine.presentPage<ForwardTarget[]>(
              PageIds.forwardTarget,
              { messageIds: ctx.data.messageIds },
              ctx.sessionId,
            );
            if (res.type === 'back' || !res.value || res.value.length === 0) {
              return StepResult.cancel();
            }
            ctx.data.targets = res.value;
            return StepResult.ok(res.value);
          },
        })
        .addStep({
          id: MessageForwardFlowSteps.forward,
          requiredOps: [Ops.messageForward.name],
          async run(ctx) {
            await engine.run(Ops.messageForward, {
              messageIds: ctx.data.messageIds,
              targets: ctx.data.targets,
            });
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageForwardFlow, forwardFlow);

      // 2. 注册合并转发流程：selectTarget -> forwardCombine
      const combineFlow = new EmFlow<MessageForwardCombineFlowData>()
        .addStep({
          id: MessageForwardCombineFlowSteps.selectTarget,
          async run(ctx) {
            if (ctx.data.targets && ctx.data.targets.length > 0) {
              return StepResult.ok(ctx.data.targets);
            }
            const res = await engine.presentPage<ForwardTarget[]>(
              PageIds.forwardTarget,
              { messageIds: ctx.data.messageIds, combine: true },
              ctx.sessionId,
            );
            if (res.type === 'back' || !res.value || res.value.length === 0) {
              return StepResult.cancel();
            }
            ctx.data.targets = res.value;
            return StepResult.ok(res.value);
          },
        })
        .addStep({
          id: MessageForwardCombineFlowSteps.forwardCombine,
          requiredOps: [Ops.messageForwardCombine.name],
          async run(ctx) {
            await engine.run(Ops.messageForwardCombine, {
              messageIds: ctx.data.messageIds,
              targets: ctx.data.targets,
              title: ctx.data.title || '聊天记录',
              summary: ctx.data.summary || '',
            });
            return StepResult.ok(undefined);
          },
        });
      api.flows.register(FlowNames.messageForwardCombineFlow, combineFlow);

      // 3. 激活消息长按菜单中的「转发」与「多选」动作
      api.customizeActions<Message>(ActionListIds.messageLongPress, (_ctx, message, defaults) =>
        defaults.map((act) => {
          if (act.id === MessageLongPressActions.forward) {
            return {
              ...act,
              label: '转发',
              visible: true,
              unavailableFeatureId: undefined,
              perform: async () => {
                await api.runFlow(FlowNames.messageForwardFlow, {
                  messageIds: [message.messageId],
                  targets: [],
                });
              },
            };
          }
          if (act.id === MessageLongPressActions.multiSelect) {
            return {
              ...act,
              label: '多选',
              visible: true,
              unavailableFeatureId: undefined,
              perform: () => {
                api.emitKitEvent(MULTI_SELECT_ENTER_EVENT, {
                  conversationId: message.conversationId,
                  initialMessageId: message.messageId,
                });
              },
            };
          }
          return act;
        }),
      );

      // 4. 注册合并转发消息卡片渲染器（点击发出 message.combineTap 打开详情页）
      api.registerMessageRenderer(MessageType.Combine, (_ctx, message) => {
        const title = message.combine?.title || '聊天记录';
        const summary = message.combine?.summary || '点击查看合并转发消息详情';
        return (
          <TouchableOpacity
            style={styles.combineCard}
            testID={`msg-combine-${message.messageId}`}
            onPress={() =>
              void api.intents.emit(Intents.messageCombineTap, {
                messageId: message.messageId,
              })
            }
          >
            <Text style={styles.combineTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={styles.combineSummary} numberOfLines={3}>
              {summary}
            </Text>
            <View style={styles.combineFooter}>
              <Text style={styles.combineFooterText}>聊天记录</Text>
            </View>
          </TouchableOpacity>
        );
      });
    },
  };
}

// ---------------------------------------------------------------------------
// 5. builtin.report — 消息举报插件
// ---------------------------------------------------------------------------

/** 创建内置消息举报插件（id: 'builtin.report'） */
export function createBuiltinReportPlugin(engine: KitEngine): EmPlugin {
  return {
    id: BuiltinPluginIds.report,
    version: '0.3.2',
    isBuiltin: true,
    install(api) {
      // 1. 注册举报流程：fillReason -> report
      const reportFlow = new EmFlow<MessageReportFlowData>()
        .addStep({
          id: MessageReportFlowSteps.fillReason,
          async run(ctx) {
            if (ctx.data.tag) {
              return StepResult.ok({ tag: ctx.data.tag, reason: ctx.data.reason });
            }
            const res = await engine.presentPage<ReportMessageResult>(
              PageIds.reportMessage,
              { messageId: ctx.data.messageId },
              ctx.sessionId,
            );
            if (res.type === 'back' || !res.value?.tag) {
              return StepResult.cancel();
            }
            ctx.data.tag = res.value.tag;
            ctx.data.reason = res.value.reason;
            return StepResult.ok(res.value);
          },
        })
        .addStep({
          id: MessageReportFlowSteps.report,
          requiredOps: [Ops.messageReport.name],
          async run(ctx) {
            try {
              await engine.run(Ops.messageReport, {
                messageId: ctx.data.messageId,
                tag: ctx.data.tag || '其他违规',
                reason: ctx.data.reason,
              });
              api.emitKitEvent(EventNames.feedback, {
                kind: 'success',
                messageKey: 'report.success',
                message: '举报已提交，感谢您的反馈',
              });
              return StepResult.ok(undefined);
            } catch (err) {
              api.emitKitEvent(EventNames.feedback, {
                kind: 'error',
                messageKey: 'report.failed',
                message: err instanceof Error ? err.message : '举报提交失败，请稍后重试',
              });
              return StepResult.cancel();
            }
          },
        });
      api.flows.register(FlowNames.messageReportFlow, reportFlow);

      // 2. 激活消息长按菜单中的「举报」动作
      api.customizeActions<Message>(ActionListIds.messageLongPress, (_ctx, message, defaults) =>
        defaults.map((act) => {
          if (act.id !== MessageLongPressActions.report) return act;
          return {
            ...act,
            label: '举报',
            visible: true,
            unavailableFeatureId: undefined,
            perform: async () => {
              await api.runFlow(FlowNames.messageReportFlow, {
                messageId: message.messageId,
              });
            },
          };
        }),
      );
    },
  };
}

/** 一次性创建全部 5 个二期内置插件 */
export function createPhase2BuiltinPlugins(engine: KitEngine, dataLayer?: DataLayer): EmPlugin[] {
  return [
    createBuiltinQuotePlugin(engine),
    createBuiltinEditPlugin(engine),
    createBuiltinPinPlugin(engine, dataLayer),
    createBuiltinForwardPlugin(engine),
    createBuiltinReportPlugin(engine),
  ];
}

const styles = StyleSheet.create({
  // 引用预览条
  quoteBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EM_COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: EM_COLORS.line,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  quoteBarAccent: {
    width: 3,
    height: 28,
    borderRadius: 2,
    backgroundColor: EM_COLORS.brand,
    marginRight: 8,
  },
  quoteBarBody: { flex: 1 },
  quoteBarSender: { fontSize: 12, fontWeight: '600', color: EM_COLORS.brand },
  quoteBarPreview: { fontSize: 12, color: EM_COLORS.muted, marginTop: 1 },
  quoteBarClose: { padding: 6 },
  quoteBarCloseText: { fontSize: 14, color: EM_COLORS.muted },
  // 气泡上方引用块
  quoteBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(22,32,30,0.06)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 4,
    maxWidth: 240,
  },
  quoteBlockAccent: {
    width: 2.5,
    alignSelf: 'stretch',
    borderRadius: 2,
    backgroundColor: EM_COLORS.brand,
    marginRight: 6,
  },
  quoteBlockContent: { flex: 1 },
  quoteBlockSender: { fontSize: 11, fontWeight: '600', color: EM_COLORS.ink },
  quoteBlockPreview: { fontSize: 11.5, color: EM_COLORS.muted, marginTop: 1 },
  // 编辑弹窗
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 14,
    padding: 16,
  },
  modalTitle: { fontSize: 16, fontWeight: '700', color: EM_COLORS.ink, marginBottom: 12 },
  modalInput: {
    minHeight: 84,
    backgroundColor: EM_COLORS.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    padding: 10,
    fontSize: 14,
    color: EM_COLORS.ink,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 14,
    gap: 10,
  },
  modalCancelBtn: { paddingHorizontal: 14, paddingVertical: 8 },
  modalCancelText: { fontSize: 14, color: EM_COLORS.muted },
  modalConfirmBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  modalConfirmDisabled: { opacity: 0.45 },
  modalConfirmText: { fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  editedBadge: { fontSize: 10, color: EM_COLORS.muted, marginTop: 3 },
  // 置顶横幅
  pinBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EM_COLORS.brandTint,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pinBannerIcon: { fontSize: 13, marginRight: 6 },
  pinBannerText: { flex: 1, fontSize: 13, color: EM_COLORS.ink, fontWeight: '500' },
  pinBannerCount: { fontSize: 12, color: EM_COLORS.brand, fontWeight: '600', marginLeft: 8 },
  // 合并转发卡片
  combineCard: {
    width: 224,
    backgroundColor: EM_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    padding: 12,
  },
  combineTitle: { fontSize: 14.5, fontWeight: '700', color: EM_COLORS.ink, marginBottom: 4 },
  combineSummary: { fontSize: 12.5, color: EM_COLORS.muted, lineHeight: 17 },
  combineFooter: {
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: EM_COLORS.line,
  },
  combineFooterText: { fontSize: 11, color: EM_COLORS.muted },
});
