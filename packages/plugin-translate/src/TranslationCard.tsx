/**
 * packages/plugin-translate/src/TranslationCard.tsx
 *
 * 气泡下方译文卡片：
 * - 展示目标语种标签、翻译后的文本内容以及「收起」按钮
 * - 支持通过事件或点击「收起」隐藏译文卡片（重新触发翻译时自动恢复显示）
 */

import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  EM_COLORS,
  EventNames,
  KitEngine,
  Message,
} from '@emkit/react-native';

export interface TranslationCardProps {
  /** Kit 引擎实例 */
  engine: KitEngine;
  /** 携带 translation 的消息 */
  message: Message;
}

export default function TranslationCard({
  engine,
  message,
}: TranslationCardProps): React.ReactElement | null {
  const [hidden, setHidden] = useState(false);

  // 当译文内容更新时自动展开；收到 translate.hide 事件时收起
  useEffect(() => {
    setHidden(false);
  }, [message.translation?.translatedText, message.translation?.languageCode]);

  useEffect(() => {
    return engine.onKitEvent(EventNames.featureCustom, (payload) => {
      const p = payload as { actionId?: string; messageId?: string };
      if (p.actionId === 'translate.hide' && p.messageId === message.messageId) {
        setHidden(true);
      } else if (p.actionId === 'translate.show' && p.messageId === message.messageId) {
        setHidden(false);
      }
    });
  }, [engine, message.messageId]);

  const translation = message.translation;
  if (!translation || !translation.translatedText || hidden) {
    return null;
  }

  return (
    <View style={styles.card} testID={`translation-card-${message.messageId}`}>
      <View style={styles.header}>
        <Text style={styles.langTag}>译文 · {translation.languageCode}</Text>
        <TouchableOpacity
          testID={`translation-hide-${message.messageId}`}
          onPress={() => setHidden(true)}
        >
          <Text style={styles.hideBtn}>收起</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.body} testID={`translation-text-${message.messageId}`}>
        {translation.translatedText}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 4,
    backgroundColor: EM_COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: 260,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
    gap: 12,
  },
  langTag: {
    fontSize: 11,
    fontWeight: '600',
    color: EM_COLORS.brand,
  },
  hideBtn: {
    fontSize: 11,
    color: EM_COLORS.muted,
  },
  body: {
    fontSize: 13.5,
    color: EM_COLORS.ink,
    lineHeight: 19,
  },
});
