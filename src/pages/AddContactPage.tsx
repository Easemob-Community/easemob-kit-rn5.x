/**
 * src/pages/AddContactPage.tsx
 *
 * 添加好友页（v0.2.0 新增）：
 * - 调用标准操作 Ops.contactSearchUser（由宿主对接 server-demo /api/users/search 实现真模糊搜索）
 * - 展示搜索结果列表（圆角彩色头像、昵称、用户 ID），支持填写附言并调用 Ops.contactSendRequest 发起好友申请
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import EmAvatar from '../components/EmAvatar';
import { KitEngine } from '../core/engine';
import { User } from '../core/models';
import { EventNames, Ops } from '../generated/catalog';
import { EM_COLORS } from '../theme';

export interface AddContactPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 返回回调 */
  onBack?: () => void;
  /** 发送好友申请成功回调 */
  onRequestSent?: (userId: string) => void;
}

export default function AddContactPage({
  kit,
  onBack,
  onRequestSent,
}: AddContactPageProps): React.ReactElement {
  const [keyword, setKeyword] = useState('');
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [results, setResults] = useState<User[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  /** 当前正在编辑附言的目标用户 */
  const [targetUser, setTargetUser] = useState<User | null>(null);
  const [reason, setReason] = useState('你好，请求添加你为好友');
  const [sendingUserId, setSendingUserId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});

  /** 执行真实模糊搜索（通过 Ops.contactSearchUser 交由宿主或插件实现） */
  const handleSearch = async () => {
    const q = keyword.trim();
    if (!q) {
      setResults([]);
      setSearched(false);
      return;
    }
    Keyboard.dismiss();
    setSearching(true);
    setErrorMsg(null);
    try {
      if (kit.hasOp(Ops.contactSearchUser.name)) {
        const res = await kit.run(Ops.contactSearchUser, { keyword: q });
        setResults(res.items ?? []);
      } else {
        // 若宿主未注册模糊搜索实现，降级构造按精确 ID 添加的候选项
        setResults([{ userId: q, nickname: q }]);
      }
      setSearched(true);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
      setResults([]);
      setSearched(true);
    } finally {
      setSearching(false);
    }
  };

  /** 确认附言并发送好友申请 */
  const handleConfirmSend = async () => {
    if (!targetUser) return;
    const uid = targetUser.userId;
    setSendingUserId(uid);
    try {
      await kit.run(Ops.contactSendRequest, {
        userId: uid,
        reason: reason.trim() || '请求添加你为好友',
      });
      setSentIds((prev) => ({ ...prev, [uid]: true }));
      setTargetUser(null);
      kit.emitKitEvent(EventNames.feedback, {
        type: 'success',
        message: `已向 ${targetUser.nickname || uid} 发送好友申请`,
      });
      onRequestSent?.(uid);
      Alert.alert('已发送', `好友申请已发送给 ${targetUser.nickname || uid}`);
    } catch (e) {
      Alert.alert('发送失败', e instanceof Error ? e.message : String(e));
    } finally {
      setSendingUserId(null);
    }
  };

  return (
    <View style={styles.container} testID="add-contact-page">
      {/* 顶部导航栏 */}
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity onPress={onBack} style={styles.backBtn} testID="add-contact-back">
            <Text style={styles.backText}>‹ 返回</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.title}>添加好友</Text>
      </View>

      {/* 搜索栏 + 搜索按钮 */}
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          testID="add-contact-search-input"
          value={keyword}
          onChangeText={setKeyword}
          placeholder="输入用户名或昵称搜索"
          placeholderTextColor={EM_COLORS.muted}
          returnKeyType="search"
          autoCapitalize="none"
          autoCorrect={false}
          onSubmitEditing={() => void handleSearch()}
        />
        <TouchableOpacity
          style={styles.searchBtn}
          testID="add-contact-search-btn"
          disabled={searching}
          onPress={() => void handleSearch()}
        >
          <Text style={styles.searchBtnText}>{searching ? '搜索中' : '搜索'}</Text>
        </TouchableOpacity>
      </View>

      {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

      {/* 附言编辑卡片（点击某个用户的“添加”后展开） */}
      {targetUser && (
        <View style={styles.composeCard} testID="add-contact-reason-panel">
          <Text style={styles.composeTitle}>
            向 {targetUser.nickname || targetUser.userId} 发送好友申请
          </Text>
          <TextInput
            style={styles.reasonInput}
            testID="add-contact-reason-input"
            value={reason}
            onChangeText={setReason}
            placeholder="填写验证附言"
            placeholderTextColor={EM_COLORS.muted}
            multiline
          />
          <View style={styles.composeActions}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => setTargetUser(null)}
            >
              <Text style={styles.cancelBtnText}>取消</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.sendBtn}
              testID="add-contact-send-btn"
              disabled={sendingUserId === targetUser.userId}
              onPress={() => void handleConfirmSend()}
            >
              <Text style={styles.sendBtnText}>
                {sendingUserId === targetUser.userId ? '发送中…' : '发送申请'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {searching ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator color={EM_COLORS.brand} />
          <Text style={styles.loadingText}>正在搜索用户…</Text>
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.userId}
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                {searched ? '未找到匹配的用户' : '输入关键词搜索真实已注册用户'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isSent = Boolean(sentIds[item.userId]);
            return (
              <View style={styles.row} testID={`search-user-${item.userId}`}>
                <EmAvatar
                  seed={item.userId}
                  name={item.nickname || item.userId}
                  size={42}
                  borderRadius={10}
                  style={styles.avatar}
                />
                <View style={styles.info}>
                  <Text style={styles.name}>{item.nickname || item.userId}</Text>
                  <Text style={styles.subId}>ID: {item.userId}</Text>
                </View>
                {isSent ? (
                  <Text style={styles.sentLabel}>已申请</Text>
                ) : (
                  <TouchableOpacity
                    style={styles.addBtn}
                    testID={`add-user-btn-${item.userId}`}
                    onPress={() => {
                      setTargetUser(item);
                      setReason('你好，请求添加你为好友');
                    }}
                  >
                    <Text style={styles.addBtnText}>添加</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
      )}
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
  backText: { color: EM_COLORS.brand, fontSize: 15, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '700', color: EM_COLORS.ink },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: 38,
    backgroundColor: EM_COLORS.bg,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    color: EM_COLORS.ink,
  },
  searchBtn: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 10,
    backgroundColor: EM_COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  errorText: {
    color: EM_COLORS.danger,
    fontSize: 13,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  composeCard: {
    margin: 12,
    padding: 14,
    backgroundColor: EM_COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: EM_COLORS.brand,
  },
  composeTitle: { fontSize: 14, fontWeight: '600', color: EM_COLORS.ink, marginBottom: 8 },
  reasonInput: {
    minHeight: 60,
    backgroundColor: EM_COLORS.bg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: EM_COLORS.ink,
    textAlignVertical: 'top',
  },
  composeActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: EM_COLORS.bg,
  },
  cancelBtnText: { fontSize: 13, color: EM_COLORS.muted, fontWeight: '600' },
  sendBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  sendBtnText: { fontSize: 13, color: '#FFFFFF', fontWeight: '600' },
  loadingBox: { padding: 36, alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 13, color: EM_COLORS.muted },
  emptyBox: { padding: 48, alignItems: 'center' },
  emptyText: { color: EM_COLORS.muted, fontSize: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  avatar: { marginRight: 12 },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600', color: EM_COLORS.ink },
  subId: { fontSize: 12, color: EM_COLORS.muted, marginTop: 2 },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  sentLabel: { fontSize: 13, color: EM_COLORS.brand, fontWeight: '600' },
});
