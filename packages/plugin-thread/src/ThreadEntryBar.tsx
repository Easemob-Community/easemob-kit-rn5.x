/**
 * packages/plugin-thread/src/ThreadEntryBar.tsx
 *
 * 群消息气泡下方话题入口条：
 * - 当群消息关联有 threadInfo 时展示翡翠绿主题入口条
 * - 展示话题标题、消息数量与最新回复预览，点击发出 message.threadTap 意图进入话题聊天页
 */

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  EM_COLORS,
  Intents,
  KitEngine,
  Message,
} from '@emkit/react-native';

export interface ThreadEntryBarProps {
  /** Kit 引擎实例 */
  engine: KitEngine;
  /** 携带 threadInfo 的群消息 */
  message: Message;
}

export default function ThreadEntryBar({
  engine,
  message,
}: ThreadEntryBarProps): React.ReactElement | null {
  const thread = message.threadInfo;
  if (!thread) return null;

  return (
    <TouchableOpacity
      style={styles.bar}
      testID={`thread-entry-${message.messageId}`}
      onPress={() =>
        void engine.intents.emit(Intents.messageThreadTap, {
          groupId: thread.parentId || message.conversationId,
          threadId: thread.threadId,
          messageId: message.messageId,
        })
      }
    >
      <View style={styles.topRow}>
        <Text style={styles.title} numberOfLines={1}>
          # {thread.threadName || '话题讨论'}
        </Text>
        <Text style={styles.count}>{thread.messageCount} 条回复 ›</Text>
      </View>
      {thread.lastMessagePreview ? (
        <Text style={styles.preview} numberOfLines={1}>
          {thread.lastMessageFrom ? `${thread.lastMessageFrom}: ` : ''}
          {thread.lastMessagePreview}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginTop: 4,
    backgroundColor: EM_COLORS.brandTint,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(14,138,120,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 180,
    maxWidth: 250,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: EM_COLORS.brand,
  },
  count: {
    fontSize: 11.5,
    color: EM_COLORS.brand,
    fontWeight: '600',
  },
  preview: {
    fontSize: 11.5,
    color: EM_COLORS.muted,
    marginTop: 2,
  },
});
