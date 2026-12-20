/**
 * __tests__/richBubbles.test.tsx
 *
 * 环信 UIKit 5.x RN 富媒体气泡与居中时间分组条专项测试（v0.2.2）：
 * 1. 居中时间分组条：4 种日期格式化规则 + 相邻消息 > 5 分钟才显示
 * 2. 微信风视频三态气泡：发送方播放态、接收方待下载态、点击下载百分比态、完成后切播放态
 * 3. 微信风文件卡片：按扩展名着色图标、大小格式化、点击下载显示进度条与状态切换
 * 4. 纯净圆角图片气泡：无外层多余气泡样式，正确渲染圆角图片
 * 5. 微信风语音条：弹性宽度 + 秒数（如 3"）+ 点击播放触发声波律动动画与再点停止
 */

import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import {
  formatChatTimestamp,
  formatFileSize,
  formatVideoDuration,
  resolveFileBadgeMeta,
} from '../src/components/RichMessageBubbles';
import { KitEngine } from '../src/core/engine';
import { DataLayer } from '../src/data/DataLayer';
import {
  ConversationType,
  Message,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
} from '../src/generated/catalog';
import ChatPage, {
  ATTACHMENT_DOWNLOAD_PROGRESS_EVENT,
  ATTACHMENT_UPLOAD_PROGRESS_EVENT,
} from '../src/pages/ChatPage';

/** 辅助函数：构造测试消息 */
function makeMsg(partial: Partial<Message> & { messageId: string; type: MessageType }): Message {
  return {
    localId: `loc-${partial.messageId}`,
    conversationId: 'peer1',
    conversationType: ConversationType.Single,
    from: 'peer1',
    to: 'me',
    timestamp: 1700000000000,
    localTimestamp: 1700000000000,
    status: MessageStatus.Received,
    direction: MessageDirection.Receive,
    ext: {},
    ...partial,
  };
}

describe('富媒体气泡与居中时间分组条（v0.2.2）', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('formatChatTimestamp 覆盖今天 / 昨天 / 7天内 / 更早 4 种格式', () => {
    // 固定参考时间：2026-12-20 15:30（星期日）
    const now = new Date(2026, 11, 20, 15, 30, 0);
    const todayTs = new Date(2026, 11, 20, 9, 5, 0).getTime();
    const yesterdayTs = new Date(2026, 11, 19, 21, 8, 0).getTime();
    const weekdayTs = new Date(2026, 11, 17, 14, 20, 0).getTime(); // 星期四
    const olderTs = new Date(2026, 10, 8, 8, 0, 0).getTime(); // 11月8日

    expect(formatChatTimestamp(todayTs, now)).toBe('09:05');
    expect(formatChatTimestamp(yesterdayTs, now)).toBe('昨天 21:08');
    expect(formatChatTimestamp(weekdayTs, now)).toBe('星期四 14:20');
    expect(formatChatTimestamp(olderTs, now)).toBe('11月8日 08:00');
  });

  it('ChatPage 居中时间分组条：仅首条及相邻间隔 > 5 分钟的消息显示', () => {
    const kit = new KitEngine();
    const dl = new DataLayer();
    const baseTs = new Date(2026, 11, 20, 10, 0, 0).getTime();

    dl.upsertMessage(makeMsg({ messageId: 'm1', type: MessageType.Text, text: '第一条', timestamp: baseTs }));
    // 间隔 2 分钟（不显示时间条）
    dl.upsertMessage(
      makeMsg({
        messageId: 'm2',
        type: MessageType.Text,
        text: '两分钟后',
        timestamp: baseTs + 2 * 60 * 1000,
      }),
    );
    // 间隔 6 分钟（显示时间条）
    dl.upsertMessage(
      makeMsg({
        messageId: 'm3',
        type: MessageType.Text,
        text: '八分钟后',
        timestamp: baseTs + 8 * 60 * 1000,
      }),
    );

    const view = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    expect(view.getByTestId('msg-time-divider-m1')).toBeTruthy();
    expect(view.queryByTestId('msg-time-divider-m2')).toBeNull();
    expect(view.getByTestId('msg-time-divider-m3')).toBeTruthy();
  });

  it('微信风视频三态气泡：发送方播放态，接收方 待下载 -> 下载进度% -> 播放态', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();

    let resolveDownload!: (v: { localPath: string }) => void;
    kit.register(Ops.messageDownloadAttachment, async ({ messageId }) => {
      return new Promise((resolve) => {
        resolveDownload = resolve;
        // 模拟下载过程中推送 45% 进度
        kit.emitKitEvent(ATTACHMENT_DOWNLOAD_PROGRESS_EVENT, { messageId, progress: 45 });
      });
    });

    // 发送方视频：直接可播放，时长 1:05
    dl.upsertMessage(
      makeMsg({
        messageId: 'v-self',
        type: MessageType.Video,
        direction: MessageDirection.Send,
        status: MessageStatus.Sent,
        attachment: { durationMs: 65000, thumbnailUrl: 'https://example.com/thumb.jpg' },
      }),
    );
    // 接收方视频（无 localPath）：初始待下载态，时长 0:08
    dl.upsertMessage(
      makeMsg({
        messageId: 'v-peer',
        type: MessageType.Video,
        direction: MessageDirection.Receive,
        timestamp: 1700000001000,
        attachment: { durationMs: 8000, remoteUrl: 'https://example.com/clip.mp4' },
      }),
    );

    const view = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    expect(formatVideoDuration(65000)).toBe('1:05');
    expect(view.getByTestId('video-duration-v-self').props.children).toBe('1:05');
    expect(view.getByTestId('video-state-play-v-self')).toBeTruthy();
    expect(view.getByTestId('video-duration-v-peer').props.children).toBe('0:08');
    expect(view.getByTestId('video-state-download-v-peer')).toBeTruthy();

    // 点击接收方视频气泡 -> 进入下载中并显示 45%
    fireEvent.press(view.getByTestId('msg-bubble-v-peer'));
    await waitFor(() => {
      expect(view.getByTestId('video-state-progress-v-peer')).toBeTruthy();
    });
    expect(view.getByTestId('video-state-progress-v-peer').props.children).toEqual([45, '%']);

    // 下载完成 -> 切换为播放三角
    await act(async () => {
      resolveDownload({ localPath: '/tmp/clip.mp4' });
    });
    await waitFor(() => {
      expect(view.getByTestId('video-state-play-v-peer')).toBeTruthy();
    });
  });

  it('微信风文件卡片：按后缀着色、大小格式化、点击下载显示进度条并切为已下载', async () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(20480)).toBe('20.0 KB');
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3.0 M');
    expect(resolveFileBadgeMeta('设计规范.pdf')).toEqual({ color: '#D64F4F', label: 'PDF' });
    expect(resolveFileBadgeMeta('archive.zip')).toEqual({ color: '#C97A16', label: 'ZIP' });
    expect(resolveFileBadgeMeta('demo.mp3')).toEqual({ color: '#5C6B91', label: 'AUD' });
    expect(resolveFileBadgeMeta('README.md')).toEqual({ color: '#0E8A78', label: 'TXT' });

    const kit = new KitEngine();
    const dl = new DataLayer();
    let finishFile!: (v: { localPath: string }) => void;
    kit.register(Ops.messageDownloadAttachment, async ({ messageId }) => {
      return new Promise((resolve) => {
        finishFile = resolve;
        kit.emitKitEvent(ATTACHMENT_DOWNLOAD_PROGRESS_EVENT, { messageId, progress: 68 });
      });
    });

    dl.upsertMessage(
      makeMsg({
        messageId: 'f-peer',
        type: MessageType.File,
        direction: MessageDirection.Receive,
        attachment: { fileName: '产品需求文档.pdf', sizeBytes: 20480 },
      }),
    );

    const view = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    expect(view.getByTestId('file-name-f-peer').props.children).toBe('产品需求文档.pdf');
    expect(view.getByTestId('file-meta-f-peer').props.children).toBe('20.0 KB · 点击下载');

    // 点击文件卡片 -> 进入下载中，显示进度条与 68%
    fireEvent.press(view.getByTestId('msg-bubble-f-peer'));
    await waitFor(() => {
      expect(view.getByTestId('file-progress-bar-f-peer')).toBeTruthy();
    });
    expect(view.getByTestId('file-meta-f-peer').props.children).toBe('20.0 KB · 下载中 68%');

    // 下载完成 -> 进度条消失并切为已下载
    await act(async () => {
      finishFile({ localPath: '/tmp/prd.pdf' });
    });
    await waitFor(() => {
      expect(view.queryByTestId('file-progress-bar-f-peer')).toBeNull();
    });
    expect(view.getByTestId('file-meta-f-peer').props.children).toBe('20.0 KB · 已下载');
  });

  it('纯净圆角图片气泡与微信风语音条声波律动动画播放/停止', () => {
    jest.useFakeTimers();
    const kit = new KitEngine();
    const dl = new DataLayer();

    dl.upsertMessage(
      makeMsg({
        messageId: 'img1',
        type: MessageType.Image,
        attachment: { remoteUrl: 'https://example.com/pic.png', width: 400, height: 300 },
      }),
    );
    dl.upsertMessage(
      makeMsg({
        messageId: 'voice1',
        type: MessageType.Voice,
        direction: MessageDirection.Send,
        status: MessageStatus.Sent,
        timestamp: 1700000002000,
        attachment: { durationMs: 3000, localPath: '/tmp/v.amr' },
      }),
    );

    const view = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    // 1. 纯净圆角图片正确渲染 Image
    expect(view.getByTestId('msg-image-img1')).toBeTruthy();
    expect(view.getByTestId('image-content-img1').props.source).toEqual({
      uri: 'https://example.com/pic.png',
    });

    // 2. 语音条显示 3" 且初始非播放态
    expect(view.getByTestId('voice-duration-voice1').props.children).toBe('3"');
    expect(view.getByTestId('voice-wave-voice1').props.accessibilityState).toEqual({
      busy: false,
    });

    // 点击开始播放 -> 进入律动播放态
    fireEvent.press(view.getByTestId('msg-bubble-voice1'));
    expect(view.getByTestId('voice-wave-voice1').props.accessibilityState).toEqual({
      busy: true,
    });

    // 推进 640ms（2 帧声波步进）仍在播放，再点击立刻停止
    act(() => {
      jest.advanceTimersByTime(640);
    });
    expect(view.getByTestId('voice-wave-voice1').props.accessibilityState).toEqual({
      busy: true,
    });

    fireEvent.press(view.getByTestId('msg-bubble-voice1'));
    expect(view.getByTestId('voice-wave-voice1').props.accessibilityState).toEqual({
      busy: false,
    });

    // 再次点击播放，等待 3 秒播完自动停止
    fireEvent.press(view.getByTestId('msg-bubble-voice1'));
    expect(view.getByTestId('voice-wave-voice1').props.accessibilityState).toEqual({
      busy: true,
    });
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(view.getByTestId('voice-wave-voice1').props.accessibilityState).toEqual({
      busy: false,
    });
  });

  it('底部输入栏统一图标尺寸（36×36 / 20pt）并启用多行 TextInput 与 flex-end 底对齐', () => {
    const kit = new KitEngine();
    const dl = new DataLayer();

    const view = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    // 1. 输入栏容器使用 flex-end 底对齐
    const composer = view.getByTestId('chat-composer');
    expect(composer.props.style).toMatchObject({ alignItems: 'flex-end' });

    // 2. TextInput 开启 multiline
    const input = view.getByTestId('chat-input');
    expect(input.props.multiline).toBe(true);

    // 3. 语音、emoji、加号按钮尺寸与图标字号完全一致
    const voiceBtn = view.getByTestId('composer-voice-btn');
    const emojiBtn = view.getByTestId('composer-emoji-btn');
    const plusBtn = view.getByTestId('composer-plus-btn');
    expect(voiceBtn.props.style).toMatchObject({ width: 36, height: 36 });
    expect(emojiBtn.props.style).toMatchObject({ width: 36, height: 36 });
    expect(plusBtn.props.style).toMatchObject({ width: 36, height: 36 });
  });

  it('全附件（图片、视频、文件、语音）上传与下载双进度及文件卡片收发方文案区分', async () => {
    const kit = new KitEngine();
    const dl = new DataLayer();

    // 构造 4 条发送中的附件消息 + 1 条接收方图片 + 1 条接收方语音
    dl.upsertMessage(
      makeMsg({
        messageId: 'up-file',
        localId: 'loc-up-file',
        type: MessageType.File,
        direction: MessageDirection.Send,
        status: MessageStatus.Sending,
        timestamp: 1700000010000,
        attachment: { fileName: '发出的合同.pdf', sizeBytes: 20480 },
      }),
    );
    dl.upsertMessage(
      makeMsg({
        messageId: 'up-img',
        localId: 'loc-up-img',
        type: MessageType.Image,
        direction: MessageDirection.Send,
        status: MessageStatus.Sending,
        timestamp: 1700000011000,
        attachment: { localPath: '/tmp/send.jpg', width: 300, height: 200 },
      }),
    );
    dl.upsertMessage(
      makeMsg({
        messageId: 'up-video',
        localId: 'loc-up-video',
        type: MessageType.Video,
        direction: MessageDirection.Send,
        status: MessageStatus.Sending,
        timestamp: 1700000012000,
        attachment: { durationMs: 12000, localPath: '/tmp/send.mp4' },
      }),
    );
    dl.upsertMessage(
      makeMsg({
        messageId: 'up-voice',
        localId: 'loc-up-voice',
        type: MessageType.Voice,
        direction: MessageDirection.Send,
        status: MessageStatus.Sending,
        timestamp: 1700000013000,
        attachment: { durationMs: 4000, localPath: '/tmp/send.amr' },
      }),
    );
    dl.upsertMessage(
      makeMsg({
        messageId: 'dl-img',
        type: MessageType.Image,
        direction: MessageDirection.Receive,
        status: MessageStatus.Received,
        timestamp: 1700000014000,
        attachment: { remoteUrl: 'https://example.com/recv.png', width: 300, height: 200 },
      }),
    );
    dl.upsertMessage(
      makeMsg({
        messageId: 'dl-voice',
        type: MessageType.Voice,
        direction: MessageDirection.Receive,
        status: MessageStatus.Received,
        timestamp: 1700000015000,
        attachment: { durationMs: 5000, remoteUrl: 'https://example.com/recv.amr' },
      }),
    );

    const view = render(
      <ChatPage
        kit={kit}
        dataLayer={dl}
        conversationId="peer1"
        conversationType={ConversationType.Single}
      />,
    );

    // 1. 推送 4 类附件发送上传进度 + 接收方图片/语音下载进度
    act(() => {
      kit.emitKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, {
        messageId: 'up-file',
        localId: 'loc-up-file',
        progress: 55,
      });
      kit.emitKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, {
        messageId: 'up-img',
        localId: 'loc-up-img',
        progress: 42,
      });
      kit.emitKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, {
        messageId: 'up-video',
        localId: 'loc-up-video',
        progress: 35,
      });
      kit.emitKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, {
        messageId: 'up-voice',
        localId: 'loc-up-voice',
        progress: 60,
      });
      kit.emitKitEvent(ATTACHMENT_DOWNLOAD_PROGRESS_EVENT, {
        messageId: 'dl-img',
        progress: 76,
      });
      kit.emitKitEvent(ATTACHMENT_DOWNLOAD_PROGRESS_EVENT, {
        messageId: 'dl-voice',
        progress: 80,
      });
    });

    // 校验发送方文件卡片显示「上传中 55%」与进度条
    expect(view.getByTestId('file-meta-up-file').props.children).toBe('20.0 KB · 上传中 55%');
    expect(view.getByTestId('file-progress-bar-up-file')).toBeTruthy();

    // 校验图片上传与下载双进度蒙层
    expect(view.getByTestId('image-progress-up-img').props.children).toBe('上传 42%');
    expect(view.getByTestId('image-progress-dl-img').props.children).toBe('下载 76%');

    // 校验视频上传进度百分比
    expect(view.getByTestId('video-state-progress-up-video').props.children).toEqual([35, '%']);

    // 校验语音上传与下载双进度文案
    expect(view.getByTestId('voice-duration-up-voice').props.children).toBe('上传中 60%');
    expect(view.getByTestId('voice-duration-dl-voice').props.children).toBe('下载中 80%');

    // 2. 模拟上传完成（清理进度并切为 Sent）
    act(() => {
      kit.emitKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, {
        messageId: 'up-file',
        localId: 'loc-up-file',
        progress: null,
      });
      kit.emitKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, {
        messageId: 'up-img',
        localId: 'loc-up-img',
        progress: null,
      });
      kit.emitKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, {
        messageId: 'up-video',
        localId: 'loc-up-video',
        progress: null,
      });
      kit.emitKitEvent(ATTACHMENT_UPLOAD_PROGRESS_EVENT, {
        messageId: 'up-voice',
        localId: 'loc-up-voice',
        progress: null,
      });
      dl.upsertMessage(
        makeMsg({
          messageId: 'up-file',
          localId: 'loc-up-file',
          type: MessageType.File,
          direction: MessageDirection.Send,
          status: MessageStatus.Sent,
          timestamp: 1700000010000,
          attachment: { fileName: '发出的合同.pdf', sizeBytes: 20480 },
        }),
      );
    });

    // 发送方文件卡片完成后显示「已上传」且隐藏进度条
    expect(view.getByTestId('file-meta-up-file').props.children).toBe('20.0 KB · 已上传');
    expect(view.queryByTestId('file-progress-bar-up-file')).toBeNull();
    // 图片蒙层消失、视频切回播放三角、语音恢复秒数
    expect(view.queryByTestId('image-progress-up-img')).toBeNull();
    expect(view.getByTestId('video-state-play-up-video')).toBeTruthy();
    expect(view.getByTestId('voice-duration-up-voice').props.children).toBe('4"');
  });
});
