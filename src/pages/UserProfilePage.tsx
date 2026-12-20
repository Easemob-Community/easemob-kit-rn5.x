/**
 * src/pages/UserProfilePage.tsx
 *
 * 用户资料页（v0.2.0 翡翠绿设计稿对齐版）：
 * - 同时支持作为步骤页（加好友流程）和独立资料页使用
 * - 展示圆角彩色头像、昵称与用户 ID
 * - 支持「加好友 / 发消息」主操作，以及带二次确认弹窗的「删除好友」危险操作
 */

import React from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import EmAvatar from '../components/EmAvatar';
import { EM_COLORS } from '../theme';

export interface UserProfilePageProps {
  /** 目标用户 ID */
  userId: string;
  /** 可选显示昵称 */
  nickname?: string;
  /** 是否已是好友（为 true 时展示发消息与删除好友按钮） */
  isFriend?: boolean;
  /** 主操作完成回调（步骤页中代表点击“加好友”） */
  onComplete: (value: void) => void;
  /** 返回回调 */
  onBack: () => void;
  /** 可选：发起单聊回调 */
  onSendMessage?: (userId: string) => void;
  /** 可选：确认删除好友后的回调 */
  onDeleteFriend?: (userId: string) => void | Promise<void>;
}

export default function UserProfilePage({
  userId,
  nickname,
  isFriend = false,
  onComplete,
  onBack,
  onSendMessage,
  onDeleteFriend,
}: UserProfilePageProps): React.ReactElement {
  const displayName = nickname || userId;

  /** 危险操作：删除好友二次确认弹窗 */
  const handleDeleteFriend = () => {
    Alert.alert('删除好友', `确定删除好友「${displayName}」吗？删除后将无法直接接收对方消息。`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: () => {
          void onDeleteFriend?.(userId);
        },
      },
    ]);
  };

  return (
    <View style={styles.container} testID="user-profile-page">
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Text style={styles.backText}>‹ 返回</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>用户资料</Text>
      </View>

      <View style={styles.card}>
        <EmAvatar seed={userId} name={displayName} size={60} borderRadius={14} style={styles.avatar} />
        <View style={styles.info}>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.userId} testID="user-id">
            {userId}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {isFriend && onSendMessage ? (
          <TouchableOpacity
            style={styles.primaryBtn}
            testID="send-message-btn"
            onPress={() => onSendMessage(userId)}
          >
            <Text style={styles.primaryBtnText}>发消息</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.primaryBtn}
            testID="add-friend-btn"
            onPress={() => onComplete(undefined as unknown as void)}
          >
            <Text style={styles.primaryBtnText}>加好友</Text>
          </TouchableOpacity>
        )}

        {isFriend && onDeleteFriend && (
          <TouchableOpacity
            style={styles.dangerBtn}
            testID="delete-friend-btn"
            onPress={handleDeleteFriend}
          >
            <Text style={styles.dangerBtnText}>删除好友</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  backBtn: { marginRight: 12 },
  backText: { fontSize: 15, color: EM_COLORS.brand, fontWeight: '600' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: EM_COLORS.ink },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EM_COLORS.surface,
    padding: 18,
    marginTop: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: EM_COLORS.line,
  },
  avatar: { marginRight: 14 },
  info: { flex: 1 },
  name: { fontSize: 18, fontWeight: '700', color: EM_COLORS.ink },
  userId: { fontSize: 13, color: EM_COLORS.muted, marginTop: 4 },
  actions: { padding: 16, gap: 12 },
  primaryBtn: {
    backgroundColor: EM_COLORS.brand,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  dangerBtn: {
    backgroundColor: EM_COLORS.surface,
    borderWidth: 1,
    borderColor: EM_COLORS.danger,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  dangerBtnText: { color: EM_COLORS.danger, fontSize: 15, fontWeight: '600' },
});
