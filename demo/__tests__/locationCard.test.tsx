/**
 * __tests__/locationCard.test.tsx
 *
 * rn-demo 位置地图卡片示范单元测试（v0.2.2）：
 * 1. 验证 beforeSend 中间件发送位置消息前自动写入 ext.thumbnailUrl（http://localhost:3000/api/mock-map?...）
 * 2. 验证 afterReceive 中间件接收位置消息后兜底补齐 ext.thumbnailUrl
 * 3. 验证全局自定义位置渲染器在 ChatPage 中渲染微信风位置地图卡片与地图缩略图
 * 4. 验证点击位置卡片触发 Ops.locationView 弹窗
 */

import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

// 仅 mock 原生环信 SDK
jest.mock('react-native-chat-sdk', () => ({
  ChatClient: { getInstance: () => ({}) },
  ChatOptions: { withAppKey: (o: unknown) => o },
}));

import {
  ChatPage,
  ConversationType,
  DataLayer,
  KitEngine,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
} from '@emkit/react-native';
import {
  buildMockMapUrl,
  registerDemoLocationExtensions,
} from '../src/chatService';

describe('rn-demo 位置地图卡片示范（beforeSend / afterReceive + 自定义渲染器）', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('beforeSend 与 afterReceive 自动写入 ext.thumbnailUrl 并渲染自定义位置地图卡片', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    // 注册 Demo 层位置地图扩展点
    registerDemoLocationExtensions(kit);

    const sampleLoc = {
      latitude: 39.9928,
      longitude: 116.4165,
      name: '环信大厦 · 3 号楼',
      address: '北京市朝阳区北苑路 28 号',
    };
    const expectedUrl = buildMockMapUrl(sampleLoc);
    expect(expectedUrl).toContain('/api/mock-map?lat=39.9928&lng=116.4165&name=');

    // 1. 验证 beforeSend 为发送方位置消息写入 ext.thumbnailUrl
    const rawOutgoing: Message = {
      messageId: 'loc-send-1',
      localId: 'loc-send-1',
      conversationId: 'peer1',
      conversationType: ConversationType.Single,
      from: 'me',
      to: 'peer1',
      type: MessageType.Location,
      location: sampleLoc,
      timestamp: 1700000000000,
      localTimestamp: 1700000000000,
      status: MessageStatus.Sent,
      direction: MessageDirection.Send,
      ext: {},
    };
    const processedSend = await kit.runBeforeSend(rawOutgoing);
    expect(processedSend?.ext.thumbnailUrl).toBe(expectedUrl);

    // 2. 验证 afterReceive 为接收方缺失缩略图的位置消息兜底写入 ext.thumbnailUrl
    const rawIncoming: Message = {
      ...rawOutgoing,
      messageId: 'loc-recv-1',
      localId: 'loc-recv-1',
      from: 'peer1',
      to: 'me',
      timestamp: 1700000001000,
      status: MessageStatus.Received,
      direction: MessageDirection.Receive,
      ext: {},
    };
    const processedRecv = await kit.runAfterReceive(rawIncoming);
    expect(processedRecv?.ext.thumbnailUrl).toBe(expectedUrl);

    // 写入数据层并渲染 ChatPage
    dl.upsertMessage(processedSend!);
    dl.upsertMessage(processedRecv!);

    const view = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
        currentUserId="me"
      />,
    );

    // 3. 校验发送方与接收方均使用自定义位置地图卡片渲染
    expect(view.getByTestId('demo-location-card-loc-send-1')).toBeTruthy();
    expect(view.getByTestId('demo-location-title-loc-send-1').props.children).toBe('环信大厦 · 3 号楼');
    expect(view.getByTestId('demo-location-addr-loc-send-1').props.children).toBe('北京市朝阳区北苑路 28 号');
    expect(view.getByTestId('demo-location-map-loc-send-1').props.source).toEqual({
      uri: expectedUrl,
    });
    expect(view.getByTestId('demo-location-card-loc-recv-1')).toBeTruthy();

    // 4. 点击位置地图卡片 -> 触发 Ops.locationView 弹窗
    fireEvent.press(view.getByTestId('msg-bubble-loc-send-1'));
    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        '位置详情',
        expect.stringContaining('环信大厦 · 3 号楼'),
      );
    });
  });
});
