/**
 * __tests__/demo.e2e.test.tsx
 *
 * rn-demo 全量真实点击 + 真实 server-demo（http://localhost:3000）接口联调测试：
 * 1. LoginScreen：分段切换登录/注册、密码显隐、注册校验与真实提交注册/登录
 * 2. chatService.ts：真实请求 /api/register、/api/login、GET & PATCH /api/me、/api/users/search
 * 3. AddContactPage：接入真实 /api/users/search 真模糊搜索展示真实用户列表
 * 4. MineScreen：进入自动拉取 GET /api/me、编辑昵称/签名保存 PATCH /api/me、退出登录二次确认弹窗
 */

import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

// 仅 mock 原生环信 SDK，HTTP fetch 保持真实直连 http://localhost:3000
jest.mock('react-native-chat-sdk', () => ({
  ChatClient: {
    getInstance: () => ({
      init: jest.fn(async () => {}),
      loginWithToken: jest.fn(async () => {}),
      logout: jest.fn(async () => {}),
      addConnectionListener: jest.fn(),
      removeConnectionListener: jest.fn(),
      chatManager: {
        addMessageListener: jest.fn(),
        removeMessageListener: jest.fn(),
        getAllConversations: jest.fn(async () => []),
      },
      contactManager: {
        addContactListener: jest.fn(),
        removeContactListener: jest.fn(),
        getAllContactsFromServer: jest.fn(async () => []),
      },
      groupManager: {
        addGroupListener: jest.fn(),
        removeGroupListener: jest.fn(),
        fetchJoinedGroupsFromServer: jest.fn(async () => []),
      },
    }),
  },
  ChatOptions: {
    withAppKey: (opts: unknown) => opts,
  },
}));

import { AddContactPage, KitEngine, Ops } from '@emkit/react-native';
import * as chatService from '../src/chatService';
import LoginScreen from '../src/LoginScreen';
import MineScreen from '../src/MineScreen';

describe('rn-demo 全量交互与真实 server-demo (http://localhost:3000) 联调', () => {
  const uniqueSuffix = Date.now().toString(36);
  const testUser = `rn_e2e_${uniqueSuffix}`;
  const testPass = 'pass123456';
  let latestProfile: chatService.DemoUserProfile | null = null;

  beforeAll(() => {
    // 注册/登录成功后避免触发未初始化的原生 SDK loginKit，专注验证真实 HTTP + UI 闭环
    jest.spyOn(chatService, 'demoLogin').mockResolvedValue(undefined);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  it('LoginScreen：分段切换、密码显隐、注册校验与真实注册并登录闭环', async () => {
    const onAuthSuccess = jest.fn();
    const view = render(<LoginScreen onAuthSuccess={onAuthSuccess} />);

    // 1. 密码显隐切换
    expect(view.getByTestId('auth-password-input').props.secureTextEntry).toBe(true);
    fireEvent.press(view.getByTestId('auth-password-toggle'));
    expect(view.getByTestId('auth-password-input').props.secureTextEntry).toBe(false);
    fireEvent.press(view.getByTestId('auth-password-toggle'));
    expect(view.getByTestId('auth-password-input').props.secureTextEntry).toBe(true);

    // 2. 分段切换到注册模式
    fireEvent.press(view.getByTestId('auth-tab-register'));
    expect(view.getByTestId('auth-confirm-password-input')).toBeTruthy();
    expect(view.getByTestId('auth-nickname-input')).toBeTruthy();

    // 确认密码显隐切换
    expect(view.getByTestId('auth-confirm-password-input').props.secureTextEntry).toBe(true);
    fireEvent.press(view.getByTestId('auth-confirm-password-toggle'));
    expect(view.getByTestId('auth-confirm-password-input').props.secureTextEntry).toBe(false);

    // 3. 表单校验：空用户名
    fireEvent.changeText(view.getByTestId('auth-username-input'), '   ');
    fireEvent.press(view.getByTestId('auth-submit-btn'));
    expect(view.getByTestId('auth-error-text').props.children).toBe('请输入用户名');

    // 表单校验：密码少于 6 位
    fireEvent.changeText(view.getByTestId('auth-username-input'), testUser);
    fireEvent.changeText(view.getByTestId('auth-password-input'), '123');
    fireEvent.press(view.getByTestId('auth-submit-btn'));
    expect(view.getByTestId('auth-error-text').props.children).toBe('密码长度至少为 6 位');

    // 表单校验：两次密码不一致
    fireEvent.changeText(view.getByTestId('auth-password-input'), testPass);
    fireEvent.changeText(view.getByTestId('auth-confirm-password-input'), 'mismatch999');
    fireEvent.press(view.getByTestId('auth-submit-btn'));
    expect(view.getByTestId('auth-error-text').props.children).toBe('两次输入的密码不一致');

    // 4. 填写一致密码与昵称，真实提交注册并登录
    fireEvent.changeText(view.getByTestId('auth-confirm-password-input'), testPass);
    fireEvent.changeText(view.getByTestId('auth-nickname-input'), '初始昵称RN');
    fireEvent.press(view.getByTestId('auth-submit-btn'));

    await waitFor(() => expect(onAuthSuccess).toHaveBeenCalledTimes(1), { timeout: 10000 });
    const [profile, keep] = onAuthSuccess.mock.calls[0] as [chatService.DemoUserProfile, boolean];
    expect(profile.userId).toBe(testUser);
    expect(profile.nickname).toBe('初始昵称RN');
    expect(keep).toBe(true);
    latestProfile = profile;

    // 5. 切回登录模式并真实登录
    fireEvent.press(view.getByTestId('auth-tab-login'));
    fireEvent.press(view.getByTestId('auth-keep-login-toggle'));
    fireEvent.press(view.getByTestId('auth-submit-btn'));
    await waitFor(() => expect(onAuthSuccess).toHaveBeenCalledTimes(2), { timeout: 10000 });
    expect(onAuthSuccess.mock.calls[1]?.[1]).toBe(false);
  });

  it('chatService.ts + AddContactPage：真实联调 GET/PATCH /api/me 与 /api/users/search', async () => {
    // 1. GET /api/me
    const me1 = await chatService.fetchMyProfile();
    expect(me1.userId).toBe(testUser);
    expect(me1.nickname).toBe('初始昵称RN');

    // 2. PATCH /api/me
    const patched = await chatService.updateMyProfile({
      nickname: '接口更新昵称',
      signature: '接口更新签名',
    });
    expect(patched.nickname).toBe('接口更新昵称');
    expect(patched.signature).toBe('接口更新签名');
    latestProfile = patched;

    // 3. GET /api/users/search 真实模糊搜索
    const found = await chatService.searchUsersFromAppServer('emkit');
    expect(found.length).toBeGreaterThan(0);

    // 4. AddContactPage 绑定真实 searchUsersFromAppServer 进行 UI 真模糊搜索
    const kit = new KitEngine();
    kit.register(Ops.contactSearchUser, async ({ keyword }) => ({
      items: await chatService.searchUsersFromAppServer(keyword),
    }));
    const addView = render(<AddContactPage kit={kit} />);
    fireEvent.changeText(addView.getByTestId('add-contact-search-input'), 'emkit');
    fireEvent.press(addView.getByTestId('add-contact-search-btn'));

    const firstTarget = found[0]!;
    await waitFor(
      () => expect(addView.getByTestId(`search-user-${firstTarget.userId}`)).toBeTruthy(),
      { timeout: 10000 },
    );
  });

  it('MineScreen：编辑昵称/签名保存（真实 PATCH /api/me）与退出登录二次确认弹窗', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onProfileChange = jest.fn();
    const onConfirmLogout = jest.fn();

    const initial = latestProfile ?? {
      userId: testUser,
      username: testUser,
      nickname: '接口更新昵称',
      avatarUrl: '',
      signature: '接口更新签名',
    };

    const view = render(
      <MineScreen
        profile={initial}
        onProfileChange={onProfileChange}
        onConfirmLogout={onConfirmLogout}
      />,
    );

    // 等待进入页面时自动 GET /api/me 完成
    await waitFor(() => expect(onProfileChange).toHaveBeenCalled(), { timeout: 10000 });

    // 1. 点击编辑资料，修改昵称与签名并保存
    fireEvent.press(view.getByTestId('mine-edit-btn'));
    expect(view.getByTestId('mine-edit-form')).toBeTruthy();

    fireEvent.changeText(view.getByTestId('mine-nickname-input'), '我的页新昵称');
    fireEvent.changeText(view.getByTestId('mine-signature-input'), '我的页新签名');
    fireEvent.press(view.getByTestId('mine-save-btn'));

    await waitFor(
      () =>
        expect(onProfileChange).toHaveBeenCalledWith(
          expect.objectContaining({
            nickname: '我的页新昵称',
            signature: '我的页新签名',
          }),
        ),
      { timeout: 10000 },
    );
    expect(alertSpy).toHaveBeenCalledWith('已保存', '个人资料已更新');

    // 二次 GET /api/me 确认持久化成功
    const verified = await chatService.fetchMyProfile();
    expect(verified.nickname).toBe('我的页新昵称');
    expect(verified.signature).toBe('我的页新签名');

    // 2. 点击退出登录 -> 弹出二次确认 Alert -> 点击确认退出
    fireEvent.press(view.getByTestId('mine-logout-btn'));
    const logoutCall = alertSpy.mock.calls.find((c) => c[0] === '退出登录');
    expect(logoutCall).toBeTruthy();
    const logoutButtons = logoutCall?.[2] ?? [];
    act(() => {
      logoutButtons.find((b) => b.text === '退出登录')?.onPress?.();
    });
    expect(onConfirmLogout).toHaveBeenCalledTimes(1);
  });
});
