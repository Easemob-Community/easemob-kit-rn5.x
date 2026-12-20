/**
 * src/pages/ReportMessagePage.tsx
 *
 * 举报消息原因选择页：
 * - 统一使用零依赖 EmNavBar
 * - 预设常见违规分类标签，并支持补充说明文字，提交后返回 { tag, reason }
 */

import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import EmNavBar from '../components/EmNavBar';
import { EM_COLORS } from '../theme';

/** 默认举报分类标签 */
export const DEFAULT_REPORT_TAGS: readonly string[] = [
  '垃圾广告',
  '色情低俗',
  '违法违禁',
  '欺诈信息',
  '人身攻击',
  '其他违规',
];

export interface ReportMessageResult {
  /** 举报分类标签 */
  tag: string;
  /** 补充举报说明 */
  reason?: string;
}

export interface ReportMessagePageProps {
  /** 可选自定义举报标签列表 */
  tags?: readonly string[];
  /** 初始选中标签 */
  initialTag?: string;
  /** 初始补充说明 */
  initialReason?: string;
  /** 提交举报回调 */
  onComplete: (result: ReportMessageResult) => void;
  /** 返回取消回调 */
  onBack: () => void;
}

export default function ReportMessagePage({
  tags = DEFAULT_REPORT_TAGS,
  initialTag,
  initialReason = '',
  onComplete,
  onBack,
}: ReportMessagePageProps): React.ReactElement {
  const [selectedTag, setSelectedTag] = useState<string>(initialTag ?? tags[0] ?? '其他违规');
  const [reason, setReason] = useState<string>(initialReason);

  /** 提交举报分类与说明 */
  const handleSubmit = () => {
    if (!selectedTag) return;
    onComplete({
      tag: selectedTag,
      reason: reason.trim() || undefined,
    });
  };

  return (
    <View style={styles.container} testID="report-message-page">
      {/* 统一零依赖顶部导航栏 */}
      <EmNavBar title="举报消息" onBack={onBack} backTestID="report-back-btn" />

      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.sectionTitle}>请选择举报原因</Text>
        <View style={styles.tagGrid}>
          {tags.map((tag) => {
            const active = selectedTag === tag;
            return (
              <TouchableOpacity
                key={tag}
                style={[styles.tagChip, active && styles.tagChipActive]}
                testID={`report-tag-${tag}`}
                onPress={() => setSelectedTag(tag)}
              >
                <Text style={[styles.tagText, active && styles.tagTextActive]}>{tag}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>补充说明（可选）</Text>
        <TextInput
          style={styles.input}
          testID="report-reason-input"
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          placeholder="请描述具体违规情况，便于审核处理…"
          placeholderTextColor={EM_COLORS.muted}
          value={reason}
          onChangeText={setReason}
        />

        <TouchableOpacity
          style={styles.submitBtn}
          testID="report-submit-btn"
          onPress={handleSubmit}
        >
          <Text style={styles.submitBtnText}>提交举报</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  body: { padding: 16 },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: EM_COLORS.ink,
    marginBottom: 10,
    marginTop: 6,
  },
  tagGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  tagChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: EM_COLORS.surface,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
  },
  tagChipActive: {
    backgroundColor: EM_COLORS.brandTint,
    borderColor: EM_COLORS.brand,
  },
  tagText: { fontSize: 13, color: EM_COLORS.ink },
  tagTextActive: { color: EM_COLORS.brand, fontWeight: '600' },
  input: {
    minHeight: 108,
    backgroundColor: EM_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    padding: 12,
    fontSize: 14,
    color: EM_COLORS.ink,
    marginBottom: 20,
  },
  submitBtn: {
    height: 44,
    borderRadius: 10,
    backgroundColor: EM_COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
