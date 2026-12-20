/**
 * src/LoginScreen.tsx
 *
 * 标准登录 / 注册页（严格对齐设计稿 01 & 01b 翡翠绿视觉体系）：
 * - 翡翠绿品牌标「环」+「登录 | 注册」胶囊分段切换
 * - 用户名 + 密码（带显示/隐藏切换）+ 保持登录状态勾选框
 * - 注册模式：确认密码 + 选填昵称 +「注册并登录」一键闭环
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { EM_COLORS } from '@emkit/react-native';
import {
  DemoUserProfile,
  demoLogin,
  loginToAppServer,
  registerAndLoginAppServer,
} from './chatService';

export interface LoginScreenProps {
  /** 登录或注册成功回调 */
  onAuthSuccess: (profile: DemoUserProfile, keepLoggedIn: boolean) => void;
  /** 同步最新密码给上层 passwordRef（供 token 续期回退使用） */
  onPasswordChange?: (password: string) => void;
}

export default function LoginScreen({
  onAuthSuccess,
  onPasswordChange,
}: LoginScreenProps): React.ReactElement {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('emkit_rn_a');
  const [password, setPassword] = useState('emkit-e2e-pass');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [keepLoggedIn, setKeepLoggedIn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handlePasswordChange = (val: string) => {
    setPassword(val);
    onPasswordChange?.(val);
  };

  /** 执行登录或注册并登录一键闭环 */
  const handleSubmit = async () => {
    Keyboard.dismiss();
    setErrorMsg(null);
    const trimmedUser = username.trim().toLowerCase();
    if (!trimmedUser) {
      setErrorMsg('请输入用户名');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('密码长度至少为 6 位');
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setErrorMsg('两次输入的密码不一致');
      return;
    }

    setLoading(true);
    try {
      const authRes =
        mode === 'login'
          ? await loginToAppServer(trimmedUser, password)
          : await registerAndLoginAppServer(trimmedUser, password, nickname);

      await demoLogin(authRes.profile.userId);
      onAuthSuccess(authRes.profile, keepLoggedIn);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Pressable style={styles.flex} onPress={Keyboard.dismiss}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* 翡翠绿品牌标「环」 */}
          <View style={styles.brandBlock}>
            <View style={styles.brandBadge}>
              <Text style={styles.brandGlyph}>环</Text>
            </View>
            <Text style={styles.brandTitle}>环信 IM</Text>
            <Text style={styles.brandSub}>UIKit 5.x · React Native 示例应用</Text>
          </View>

          {/* 白色表单卡片 */}
          <View style={styles.card}>
            {/* 「登录 | 注册」分段切换 */}
            <View style={styles.segment}>
              <TouchableOpacity
                style={[styles.segItem, mode === 'login' && styles.segItemActive]}
                testID="auth-tab-login"
                onPress={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
              >
                <Text style={[styles.segText, mode === 'login' && styles.segTextActive]}>
                  登录
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.segItem, mode === 'register' && styles.segItemActive]}
                testID="auth-tab-register"
                onPress={() => {
                  setMode('register');
                  setErrorMsg(null);
                }}
              >
                <Text style={[styles.segText, mode === 'register' && styles.segTextActive]}>
                  注册
                </Text>
              </TouchableOpacity>
            </View>

            {/* 用户名 */}
            <Text style={styles.fieldLabel}>用户名</Text>
            <TextInput
              style={styles.input}
              testID="auth-username-input"
              value={username}
              onChangeText={setUsername}
              placeholder="字母、数字、下划线或点号"
              placeholderTextColor={EM_COLORS.muted}
              autoCapitalize="none"
              autoCorrect={false}
            />

            {/* 密码（带显隐切换） */}
            <Text style={styles.fieldLabel}>密码</Text>
            <View style={styles.passwordRow}>
              <TextInput
                style={styles.passwordInput}
                testID="auth-password-input"
                value={password}
                onChangeText={handlePasswordChange}
                placeholder="请输入 6 位以上密码"
                placeholderTextColor={EM_COLORS.muted}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={styles.eyeBtn}
                testID="auth-password-toggle"
                onPress={() => setShowPassword((v) => !v)}
              >
                <Text style={styles.eyeText}>{showPassword ? '隐藏' : '显示'}</Text>
              </TouchableOpacity>
            </View>

            {/* 注册模式专属字段：确认密码 + 选填昵称 */}
            {mode === 'register' && (
              <>
                <Text style={styles.fieldLabel}>确认密码</Text>
                <View style={styles.passwordRow}>
                  <TextInput
                    style={styles.passwordInput}
                    testID="auth-confirm-password-input"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    placeholder="请再次输入密码"
                    placeholderTextColor={EM_COLORS.muted}
                    secureTextEntry={!showConfirmPassword}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={styles.eyeBtn}
                    testID="auth-confirm-password-toggle"
                    onPress={() => setShowConfirmPassword((v) => !v)}
                  >
                    <Text style={styles.eyeText}>{showConfirmPassword ? '隐藏' : '显示'}</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.fieldLabel}>昵称（选填）</Text>
                <TextInput
                  style={styles.input}
                  testID="auth-nickname-input"
                  value={nickname}
                  onChangeText={setNickname}
                  placeholder="展示给好友的显示名称"
                  placeholderTextColor={EM_COLORS.muted}
                />
              </>
            )}

            {/* 保持登录状态 */}
            <TouchableOpacity
              style={styles.keepRow}
              testID="auth-keep-login-toggle"
              onPress={() => setKeepLoggedIn((v) => !v)}
            >
              <View style={[styles.checkbox, keepLoggedIn && styles.checkboxChecked]}>
                {keepLoggedIn && <Text style={styles.checkMark}>✓</Text>}
              </View>
              <Text style={styles.keepText}>保持登录状态</Text>
            </TouchableOpacity>

            {/* 错误提示 */}
            {errorMsg ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText} testID="auth-error-text">{errorMsg}</Text>
              </View>
            ) : null}

            {/* 主提交按钮 */}
            <TouchableOpacity
              style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
              testID="auth-submit-btn"
              disabled={loading}
              onPress={() => void handleSubmit()}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === 'login' ? '登录' : '注册并登录'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: EM_COLORS.bg },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 32,
  },
  brandBlock: { alignItems: 'center', marginBottom: 24 },
  brandBadge: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: EM_COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandGlyph: { color: '#FFFFFF', fontSize: 30, fontWeight: '800' },
  brandTitle: { fontSize: 24, fontWeight: '700', color: EM_COLORS.ink },
  brandSub: { fontSize: 13, color: EM_COLORS.muted, marginTop: 4 },
  card: {
    backgroundColor: EM_COLORS.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: EM_COLORS.bg,
    borderRadius: 10,
    padding: 3,
    marginBottom: 18,
  },
  segItem: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  segItemActive: {
    backgroundColor: EM_COLORS.surface,
  },
  segText: { fontSize: 14, fontWeight: '600', color: EM_COLORS.muted },
  segTextActive: { color: EM_COLORS.brand },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: EM_COLORS.muted,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    height: 44,
    backgroundColor: EM_COLORS.bg,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    color: EM_COLORS.ink,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    backgroundColor: EM_COLORS.bg,
    borderWidth: 1,
    borderColor: EM_COLORS.line,
    borderRadius: 10,
    paddingLeft: 12,
    paddingRight: 8,
  },
  passwordInput: {
    flex: 1,
    fontSize: 15,
    color: EM_COLORS.ink,
    paddingVertical: 0,
  },
  eyeBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  eyeText: { fontSize: 13, color: EM_COLORS.brand, fontWeight: '600' },
  keepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    marginBottom: 14,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: EM_COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    backgroundColor: EM_COLORS.surface,
  },
  checkboxChecked: {
    backgroundColor: EM_COLORS.brand,
    borderColor: EM_COLORS.brand,
  },
  checkMark: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  keepText: { fontSize: 13, color: EM_COLORS.ink },
  errorBox: {
    backgroundColor: EM_COLORS.dangerSoft,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  errorText: { color: EM_COLORS.danger, fontSize: 13 },
  primaryBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: EM_COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnDisabled: { opacity: 0.7 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
