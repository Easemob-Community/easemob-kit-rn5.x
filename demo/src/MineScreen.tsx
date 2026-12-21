/**
 * src/MineScreen.tsx
 *
 * 「我的」Tab 页面（v0.2.0 翡翠绿设计稿对齐版）：
 * - 展示当前用户圆角彩色头像、昵称、ID 与个人签名
 * - 支持编辑昵称与个人签名（对接 server-demo GET/PATCH /api/me）
 * - 退出登录配备 Alert 二次确认弹窗
 */

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { EM_COLORS, EmAvatar, KitEngine } from '@emkit/react-native';
import {
  DemoUserProfile,
  fetchMyProfile,
  updateMyProfile,
} from './chatService';
import { EASEMOB_APP_KEY } from './easemobConfig';

export interface MineScreenProps {
  /** 当前用户资料 */
  profile: DemoUserProfile;
  /** 资料刷新/更新后回调 */
  onProfileChange: (profile: DemoUserProfile) => void;
  /** 确认退出登录回调 */
  onConfirmLogout: () => void | Promise<void>;
}

export default function MineScreen({
  profile,
  onProfileChange,
  onConfirmLogout,
}: MineScreenProps): React.ReactElement {
  const [editing, setEditing] = useState(false);
  const [nickname, setNickname] = useState(profile.nickname);
  const [signature, setSignature] = useState(profile.signature);
  const [saving, setSaving] = useState(false);

  // 进入「我的」页时同步拉取一次 GET /api/me 保持与服务端一致
  useEffect(() => {
    void fetchMyProfile()
      .then((latest) => {
        onProfileChange(latest);
        setNickname(latest.nickname);
        setSignature(latest.signature);
      })
      .catch(() => {});
  }, [onProfileChange]);

  /** 保存昵称与个人签名到 server-demo（PATCH /api/me） */
  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      const updated = await updateMyProfile({
        nickname: nickname.trim() || profile.username,
        signature: signature.trim(),
      });
      onProfileChange(updated);
      setEditing(false);
      Alert.alert('已保存', '个人资料已更新');
    } catch (e) {
      Alert.alert('保存失败', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  /** 退出登录二次确认弹窗 */
  const handleLogoutPress = () => {
    Alert.alert('退出登录', '确定要退出当前账号吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '退出登录',
        style: 'destructive',
        onPress: () => {
          void onConfirmLogout();
        },
      },
    ]);
  };

  return (
    <View style={styles.container} testID="mine-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>我的</Text>
        {!editing && (
          <TouchableOpacity
            style={styles.editBtn}
            testID="mine-edit-btn"
            onPress={() => {
              setNickname(profile.nickname);
              setSignature(profile.signature);
              setEditing(true);
            }}
          >
            <Text style={styles.editBtnText}>编辑资料</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* 个人资料名片 */}
        <View style={styles.profileCard}>
          <EmAvatar
            seed={profile.userId}
            name={profile.nickname || profile.userId}
            avatarUrl={profile.avatarUrl || undefined}
            size={64}
            borderRadius={16}
            backgroundColor={EM_COLORS.brand}
            style={styles.avatar}
          />
          <View style={styles.profileInfo}>
            <Text style={styles.nickname}>{profile.nickname || profile.userId}</Text>
            <Text style={styles.userId}>ID: {profile.userId}</Text>
            <Text style={styles.signature} numberOfLines={2}>
              {profile.signature || '这个人很懒，还没有填写个人签名'}
            </Text>
          </View>
        </View>

        {/* 编辑昵称与个人签名表单 */}
        {editing && (
          <View style={styles.editCard} testID="mine-edit-form">
            <Text style={styles.formTitle}>编辑个人资料</Text>

            <Text style={styles.label}>昵称</Text>
            <TextInput
              style={styles.input}
              testID="mine-nickname-input"
              value={nickname}
              onChangeText={setNickname}
              placeholder="请输入昵称"
              placeholderTextColor={EM_COLORS.muted}
            />

            <Text style={styles.label}>个人签名</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              testID="mine-signature-input"
              value={signature}
              onChangeText={setSignature}
              placeholder="写一句个性签名吧"
              placeholderTextColor={EM_COLORS.muted}
              multiline
            />

            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setEditing(false)}
                disabled={saving}
              >
                <Text style={styles.cancelBtnText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.saveBtn}
                testID="mine-save-btn"
                disabled={saving}
                onPress={() => void handleSaveProfile()}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>保存</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 应用信息卡片 */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>AppKey</Text>
            <Text style={styles.infoValue}>{EASEMOB_APP_KEY}</Text>
          </View>
          <View style={[styles.infoRow, styles.infoRowLast]}>
            <Text style={styles.infoLabel}>UIKit 版本</Text>
            <Text style={styles.infoValue}>@emkit/react-native {KitEngine.VERSION}</Text>
          </View>
        </View>

        {/* 退出登录危险按钮（带二次确认） */}
        <TouchableOpacity
          style={styles.logoutBtn}
          testID="mine-logout-btn"
          onPress={handleLogoutPress}
        >
          <Text style={styles.logoutBtnText}>退出登录</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  headerTitle: { fontSize: 19, fontWeight: '700', color: EM_COLORS.ink },
  editBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brandSoft,
  },
  editBtnText: { fontSize: 13, color: EM_COLORS.brand, fontWeight: '600' },
  scrollContent: { padding: 14, gap: 14 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: EM_COLORS.surface,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
  },
  avatar: { marginRight: 14 },
  profileInfo: { flex: 1 },
  nickname: { fontSize: 19, fontWeight: '700', color: EM_COLORS.ink },
  userId: { fontSize: 12, color: EM_COLORS.muted, marginTop: 3 },
  signature: { fontSize: 13, color: EM_COLORS.ink, marginTop: 6, lineHeight: 18 },
  editCard: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: EM_COLORS.brand,
  },
  formTitle: { fontSize: 15, fontWeight: '700', color: EM_COLORS.ink, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '600', color: EM_COLORS.muted, marginBottom: 6, marginTop: 8 },
  input: {
    backgroundColor: EM_COLORS.bg,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: EM_COLORS.ink,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: EM_COLORS.bg,
  },
  cancelBtnText: { fontSize: 13, color: EM_COLORS.muted, fontWeight: '600' },
  saveBtn: {
    paddingHorizontal: 20,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  saveBtnText: { fontSize: 13, color: '#FFFFFF', fontWeight: '600' },
  infoCard: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    paddingHorizontal: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  infoRowLast: { borderBottomWidth: 0 },
  infoLabel: { fontSize: 14, color: EM_COLORS.muted },
  infoValue: { fontSize: 14, color: EM_COLORS.ink, fontWeight: '500' },
  logoutBtn: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EM_COLORS.danger,
    paddingVertical: 14,
    alignItems: 'center',
  },
  logoutBtnText: { color: EM_COLORS.danger, fontSize: 15, fontWeight: '700' },
});
