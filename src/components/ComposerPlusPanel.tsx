/**
 * src/components/ComposerPlusPanel.tsx
 *
 * 聊天输入框加号面板：
 * - 默认每行 4 个、每页 2 行（每页 8 个），超出自动分页并显示页码指示器
 * - 默认展示全部一期入口（相册、拍摄、视频、文件、位置、名片）与后续期入口（快捷回复、语音通话、视频通话）
 * - 点击后续期入口时，发出 feature.unavailable 事件交由宿主提示
 * - 支持通过 ActionListIds.composerPlus 定制动作列表
 */

import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { KitEngine } from '../core/engine';
import type { EmActionItem } from '../core/plugin';
import { EM_COLORS } from '../theme';
import {
  ActionListIds,
  ComposerPlusActions,
  ConversationType,
  FeatureIds,
  FlowNames,
  Intents,
} from '../generated/catalog';

export interface ComposerPlusPanelProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 当前会话 ID */
  conversationId: string;
  /** 当前会话类型 */
  conversationType: ConversationType;
  /** 每行图标数量，默认 4 */
  columns?: number;
  /** 每页行数，默认 2 */
  rows?: number;
  /** 点击某项后的回调（例如收起面板） */
  onActionTriggered?: (actionId: string) => void;
}

/** 构造一期 + 后续期默认的加号动作列表 */
function buildDefaultPlusActions(
  kit: KitEngine,
  conversationId: string,
  conversationType: ConversationType,
  onActionTriggered?: (actionId: string) => void,
): EmActionItem[] {
  const triggerFlow = async (actionId: string, flowName: string) => {
    onActionTriggered?.(actionId);
    await kit.intents.emit(Intents.composerPlusAction, {
      actionId,
      conversationId,
      type: conversationType,
    });
    if (kit.flows.get(flowName)) {
      await kit.runFlow(flowName, { conversationId, type: conversationType });
    }
  };

  const triggerUnavailable = (actionId: string, featureId: string) => {
    onActionTriggered?.(actionId);
    kit.emitFeatureUnavailable(featureId);
  };

  return [
    {
      id: ComposerPlusActions.image,
      label: '相册',
      icon: '🖼',
      placement: 'grid',
      perform: () => triggerFlow(ComposerPlusActions.image, FlowNames.messageSendImageFlow),
    },
    {
      id: ComposerPlusActions.camera,
      label: '拍摄',
      icon: '📷',
      placement: 'grid',
      perform: () => triggerFlow(ComposerPlusActions.camera, FlowNames.messageSendCaptureFlow),
    },
    {
      id: ComposerPlusActions.video,
      label: '视频',
      icon: '🎬',
      placement: 'grid',
      perform: () => triggerFlow(ComposerPlusActions.video, FlowNames.messageSendVideoFlow),
    },
    {
      id: ComposerPlusActions.file,
      label: '文件',
      icon: '📎',
      placement: 'grid',
      perform: () => triggerFlow(ComposerPlusActions.file, FlowNames.messageSendFileFlow),
    },
    {
      id: ComposerPlusActions.location,
      label: '位置',
      icon: '📍',
      placement: 'grid',
      perform: () => triggerFlow(ComposerPlusActions.location, FlowNames.messageSendLocationFlow),
    },
    {
      id: ComposerPlusActions.card,
      label: '名片',
      icon: '🪪',
      placement: 'grid',
      perform: () => triggerFlow(ComposerPlusActions.card, FlowNames.messageSendCardFlow),
    },
    {
      id: ComposerPlusActions.quickReply,
      label: '快捷回复',
      icon: '⚡',
      placement: 'grid',
      unavailableFeatureId: FeatureIds.quickReply,
      perform: () => triggerUnavailable(ComposerPlusActions.quickReply, FeatureIds.quickReply),
    },
    {
      id: ComposerPlusActions.callAudio,
      label: '语音通话',
      icon: '📞',
      placement: 'grid',
      unavailableFeatureId: FeatureIds.callAudio,
      perform: () => triggerUnavailable(ComposerPlusActions.callAudio, FeatureIds.callAudio),
    },
    {
      id: ComposerPlusActions.callVideo,
      label: '视频通话',
      icon: '📹',
      placement: 'grid',
      unavailableFeatureId: FeatureIds.callVideo,
      perform: () => triggerUnavailable(ComposerPlusActions.callVideo, FeatureIds.callVideo),
    },
  ];
}

export default function ComposerPlusPanel({
  kit,
  conversationId,
  conversationType,
  columns = 4,
  rows = 2,
  onActionTriggered,
}: ComposerPlusPanelProps): React.ReactElement {
  const [pageIndex, setPageIndex] = useState(0);
  const pageSize = Math.max(1, columns * rows);

  // 通过引擎解析最终动作列表（允许插件或宿主定制）
  const actions = useMemo(() => {
    const defaults = buildDefaultPlusActions(
      kit,
      conversationId,
      conversationType,
      onActionTriggered,
    );
    return kit.resolveActions(
      ActionListIds.composerPlus,
      { conversationId, type: conversationType },
      defaults,
    );
  }, [kit, conversationId, conversationType, onActionTriggered]);

  // 按每页 pageSize 个切分页面
  const pages = useMemo(() => {
    const result: EmActionItem[][] = [];
    for (let i = 0; i < actions.length; i += pageSize) {
      result.push(actions.slice(i, i + pageSize));
    }
    return result.length > 0 ? result : [[]];
  }, [actions, pageSize]);

  const safePageIndex = Math.min(pageIndex, pages.length - 1);
  const currentItems = pages[safePageIndex] ?? [];

  return (
    <View style={styles.container} testID="composer-plus-panel">
      <View style={styles.grid}>
        {currentItems.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[styles.cell, { width: `${100 / columns}%` }]}
            testID={`plus-action-${item.id}`}
            disabled={item.style === 'disabled'}
            onPress={() => {
              void item.perform();
            }}
          >
            <View style={styles.iconBox}>
              <Text style={styles.iconText}>{item.icon ?? '•'}</Text>
            </View>
            <Text style={styles.label} numberOfLines={1}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {pages.length > 1 && (
        <View style={styles.pager} testID="plus-panel-pager">
          {pages.map((_, idx) => (
            <TouchableOpacity
              key={idx}
              testID={`plus-page-dot-${idx}`}
              style={[styles.dot, idx === safePageIndex && styles.dotActive]}
              onPress={() => setPageIndex(idx)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: EM_COLORS.bg,
    borderTopWidth: 1,
    borderTopColor: EM_COLORS.line,
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    alignItems: 'center',
    paddingVertical: 9,
  },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: EM_COLORS.surface,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  iconText: {
    fontSize: 23,
  },
  label: {
    fontSize: 12,
    color: EM_COLORS.ink,
    fontWeight: '500',
  },
  pager: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 8,
    gap: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#C5D1CE',
  },
  dotActive: {
    width: 16,
    backgroundColor: EM_COLORS.brand,
  },
});
