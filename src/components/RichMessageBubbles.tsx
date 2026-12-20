/**
 * src/components/RichMessageBubbles.tsx
 *
 * 环信 UIKit 5.x React Native 富媒体消息气泡组件集合（对齐 iOS v0.2.3 微信风格标准）：
 * 1. formatChatTimestamp：居中时间分组条格式化（HH:mm / 昨天 HH:mm / 星期X HH:mm / M月d日 HH:mm）
 * 2. VideoMessageBubble：微信风视频气泡（封面 + 右下角 M:SS 时长 + 播放/下载/上传下载进度百分比）
 * 3. FileMessageBubble：微信风文件卡片（纯白圆角卡片 + 2 行文件名 + 收发方区分文案与上传/下载进度条 + 按后缀着色文档图标）
 * 4. ImageMessageBubble：纯净圆角图片气泡（无外框，支持上传/下载进度半透明蒙层）
 * 5. VoiceMessageBubble：微信风语音条（弹性宽度 + 三道声波 1→2→3 逐级律动动画 + 秒数及上传/下载进度）
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Attachment } from '../core/models';
import { EM_COLORS } from '../theme';

// ---------------------------------------------------------------------------
// 1. 居中时间分组条格式化（对齐微信规则：> 5 分钟显示）
// ---------------------------------------------------------------------------

/** 相邻消息显示时间分组条的最小间隔（5 分钟） */
export const MESSAGE_TIME_GROUP_INTERVAL_MS = 5 * 60 * 1000;

/** 星期中文映射表 */
const WEEKDAY_LABELS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

/** 数字补零为两位字符串 */
function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * 判断相邻两条消息之间是否需要展示居中时间分组条
 * @param currentTs 当前消息时间戳（毫秒）
 * @param prevTs 上一条消息时间戳（毫秒，首条消息传 undefined）
 */
export function shouldShowTimestampDivider(currentTs: number, prevTs?: number): boolean {
  if (prevTs === undefined) return true;
  return currentTs - prevTs > MESSAGE_TIME_GROUP_INTERVAL_MS;
}

/**
 * 将毫秒时间戳格式化为微信风格聊天时间分组标签：
 * - 今天：HH:mm
 * - 昨天：昨天 HH:mm
 * - 7 天内：星期X HH:mm
 * - 更早：M月d日 HH:mm
 */
export function formatChatTimestamp(timestampMs: number, now: Date = new Date()): string {
  const target = new Date(timestampMs);
  const hhmm = `${pad2(target.getHours())}:${pad2(target.getMinutes())}`;

  // 计算当天零点与目标日期零点的自然日差
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate(),
  ).getTime();
  const dayDiff = Math.round((todayStart - targetStart) / (24 * 60 * 60 * 1000));

  if (dayDiff === 0) {
    return hhmm;
  }
  if (dayDiff === 1) {
    return `昨天 ${hhmm}`;
  }
  if (dayDiff > 1 && dayDiff < 7) {
    return `${WEEKDAY_LABELS[target.getDay()]} ${hhmm}`;
  }
  return `${target.getMonth() + 1}月${target.getDate()}日 ${hhmm}`;
}

// ---------------------------------------------------------------------------
// 2. 微信风视频三态气泡
// ---------------------------------------------------------------------------

/** 视频气泡中央浮层状态（可播放 / 待下载 / 上传中 / 下载中） */
export type VideoOverlayState = 'readyToPlay' | 'needDownload' | 'uploading' | 'downloading';

export interface VideoMessageBubbleProps {
  /** 消息 ID（用于 testID 标识） */
  messageId: string;
  /** 视频附件信息 */
  attachment?: Attachment;
  /** 当前覆盖层状态 */
  overlayState: VideoOverlayState;
  /** 上传进度百分比（0~100，仅 uploading 状态有效） */
  uploadProgress?: number;
  /** 下载进度百分比（0~100，仅 downloading 状态有效） */
  downloadProgress?: number;
}

/** 将毫秒时长格式化为 M:SS（至少 1 秒） */
export function formatVideoDuration(durationMs?: number): string {
  const sec = Math.max(1, Math.round((durationMs ?? 1000) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${pad2(s)}`;
}

/** 将本地文件路径规范为 React Native Image 可识别的 URI */
function normalizeImageUri(uri?: string): string | undefined {
  if (!uri) return undefined;
  if (
    uri.startsWith('http://') ||
    uri.startsWith('https://') ||
    uri.startsWith('file://') ||
    uri.startsWith('content://') ||
    uri.startsWith('data:')
  ) {
    return uri;
  }
  // 本地绝对路径补全 file:// 前缀
  if (uri.startsWith('/')) {
    return `file://${uri}`;
  }
  return uri;
}

/** 微信风格视频消息气泡：圆角封面卡片 + 右下角 M:SS 时长 + 中央圆形边框按钮（支持上传/下载双进度） */
export function VideoMessageBubble({
  messageId,
  attachment,
  overlayState,
  uploadProgress,
  downloadProgress = 0,
}: VideoMessageBubbleProps): React.ReactElement {
  const durationText = formatVideoDuration(attachment?.durationMs);
  const coverUri = normalizeImageUri(attachment?.thumbnailUrl);
  // 判定当前是否处于上传或下载进度态，并取对应进度百分比
  const isTransferring = overlayState === 'uploading' || overlayState === 'downloading';
  const rawPct = overlayState === 'uploading' ? (uploadProgress ?? 0) : downloadProgress;
  const clampedPct = Math.max(0, Math.min(100, Math.round(rawPct)));

  return (
    <View style={styles.videoCard} testID={`msg-video-${messageId}`}>
      {/* 封面缩略图，无封面时显示深色默认底板 */}
      {coverUri ? (
        <Image
          source={{ uri: coverUri }}
          style={styles.videoCover}
          resizeMode="cover"
          testID={`video-cover-${messageId}`}
        />
      ) : (
        <View style={styles.videoCoverPlaceholder} />
      )}

      {/* 底部半透明渐变遮罩与右下角时长 */}
      <View style={styles.videoBottomScrim}>
        <Text style={styles.videoDuration} testID={`video-duration-${messageId}`}>
          {durationText}
        </Text>
      </View>

      {/* 中央圆形边框按钮：播放三角 / 下载箭头 / 上传或下载百分比 */}
      <View style={styles.videoCenterWrap} pointerEvents="none">
        <View
          style={[
            styles.videoCenterCircle,
            isTransferring && styles.videoCenterCircleDownloading,
          ]}
        >
          {isTransferring ? (
            <Text style={styles.videoProgressText} testID={`video-state-progress-${messageId}`}>
              {clampedPct}%
            </Text>
          ) : overlayState === 'needDownload' ? (
            <Text style={styles.videoCenterIcon} testID={`video-state-download-${messageId}`}>
              ↓
            </Text>
          ) : (
            <Text style={styles.videoPlayIcon} testID={`video-state-play-${messageId}`}>
              ▶
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// 3. 微信风文件卡片
// ---------------------------------------------------------------------------

export interface FileMessageBubbleProps {
  /** 消息 ID */
  messageId: string;
  /** 文件附件信息 */
  attachment?: Attachment;
  /** 是否己方发送 */
  isSelf: boolean;
  /** 是否已在本地可用（接收方下载完成） */
  isDownloaded: boolean;
  /** 上传进度百分比（undefined 表示未在上传中，仅发送方有效） */
  uploadProgress?: number;
  /** 下载进度百分比（undefined 表示未在下载中，仅接收方有效） */
  downloadProgress?: number;
}

/** 格式化文件体积为人类可读文本（B / KB / M） */
export function formatFileSize(bytes?: number): string {
  const safeBytes = Math.max(0, bytes ?? 0);
  if (safeBytes >= 1024 * 1024) {
    return `${(safeBytes / (1024 * 1024)).toFixed(1)} M`;
  }
  if (safeBytes >= 1024) {
    return `${(safeBytes / 1024).toFixed(1)} KB`;
  }
  return `${Math.max(1, safeBytes)} B`;
}

/** 按文件扩展名返回图标配色与角标文字（对齐 iOS v0.2.2 色板） */
export function resolveFileBadgeMeta(fileName: string): { color: string; label: string } {
  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? fileName.slice(dotIdx + 1).toLowerCase() : '';
  switch (ext) {
    case 'mp3':
    case 'm4a':
    case 'wav':
    case 'aac':
      return { color: '#5C6B91', label: 'AUD' };
    case 'pdf':
      return { color: '#D64F4F', label: 'PDF' };
    case 'zip':
    case 'rar':
    case '7z':
    case 'tar':
    case 'gz':
      return { color: '#C97A16', label: 'ZIP' };
    case 'md':
    case 'txt':
    case 'json':
    case 'swift':
    case 'ts':
    case 'tsx':
    case 'kt':
      return { color: '#0E8A78', label: 'TXT' };
    default:
      return { color: '#4A5BB5', label: 'DOC' };
  }
}

/** 微信风格文件附件卡片：纯白圆角卡片，区分收发方文案与上传/下载进度条，右侧按后缀着色图标 */
export function FileMessageBubble({
  messageId,
  attachment,
  isSelf,
  isDownloaded,
  uploadProgress,
  downloadProgress,
}: FileMessageBubbleProps): React.ReactElement {
  const fileName = attachment?.fileName || '未知文件';
  const sizeText = formatFileSize(attachment?.sizeBytes);
  const badge = useMemo(() => resolveFileBadgeMeta(fileName), [fileName]);
  // 发送方追踪上传进度，接收方追踪下载进度
  const activeProgress = isSelf ? uploadProgress : downloadProgress;
  const isTransferring = activeProgress !== undefined;
  const clampedPct = Math.max(0, Math.min(100, Math.round(activeProgress ?? 0)));

  // 按收发方生成底部状态说明文案（对齐 iOS v0.2.3 标准）
  let metaText: string;
  if (isSelf) {
    // 发送方：上传中 xx% / 已上传
    metaText = isTransferring ? `${sizeText} · 上传中 ${clampedPct}%` : `${sizeText} · 已上传`;
  } else {
    // 接收方：下载中 xx% / 已下载 / 点击下载
    metaText = isTransferring
      ? `${sizeText} · 下载中 ${clampedPct}%`
      : isDownloaded
        ? `${sizeText} · 已下载`
        : `${sizeText} · 点击下载`;
  }

  return (
    <View style={styles.fileCard} testID={`msg-file-${messageId}`}>
      <View style={styles.fileLeft}>
        <Text
          style={styles.fileName}
          numberOfLines={2}
          ellipsizeMode="middle"
          testID={`file-name-${messageId}`}
        >
          {fileName}
        </Text>
        <Text style={styles.fileMeta} testID={`file-meta-${messageId}`}>
          {metaText}
        </Text>
        {isTransferring && (
          <View style={styles.fileProgressTrack} testID={`file-progress-bar-${messageId}`}>
            <View style={[styles.fileProgressFill, { width: `${clampedPct}%` }]} />
          </View>
        )}
      </View>

      {/* 右侧按后缀着色的文档图标方块 */}
      <View
        style={[styles.fileIconBox, { backgroundColor: badge.color }]}
        testID={`file-icon-${messageId}`}
      >
        <View style={styles.fileFoldCorner} />
        <Text style={styles.fileIconLabel}>{badge.label}</Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// 4. 纯净圆角图片气泡
// ---------------------------------------------------------------------------

export interface ImageMessageBubbleProps {
  /** 消息 ID */
  messageId: string;
  /** 图片附件信息 */
  attachment?: Attachment;
  /** 上传进度百分比（0~100，undefined 表示未在上传） */
  uploadProgress?: number;
  /** 下载进度百分比（0~100，undefined 表示未在下载） */
  downloadProgress?: number;
}

/** 计算图片气泡展示宽高，限制在合理视觉区间内 */
function computeImageSize(width?: number, height?: number): { width: number; height: number } {
  if (!width || !height || width <= 0 || height <= 0) {
    return { width: 168, height: 148 };
  }
  const maxW = 196;
  const maxH = 210;
  const minSide = 96;
  const ratio = width / height;
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  return {
    width: Math.round(Math.max(minSide, Math.min(maxW, w))),
    height: Math.round(Math.max(minSide, Math.min(maxH, h))),
  };
}

/** 纯净圆角图片气泡：去除多余气泡外框与内边距，上传或下载中展示半透明进度蒙层 */
export function ImageMessageBubble({
  messageId,
  attachment,
  uploadProgress,
  downloadProgress,
}: ImageMessageBubbleProps): React.ReactElement {
  const uri = normalizeImageUri(
    attachment?.thumbnailUrl || attachment?.remoteUrl || attachment?.localPath,
  );
  const size = useMemo(
    () => computeImageSize(attachment?.width, attachment?.height),
    [attachment?.width, attachment?.height],
  );
  // 构造上传或下载进度蒙层文案（上传优先于下载）
  const progressText =
    uploadProgress !== undefined
      ? `上传 ${Math.max(0, Math.min(100, Math.round(uploadProgress)))}%`
      : downloadProgress !== undefined
        ? `下载 ${Math.max(0, Math.min(100, Math.round(downloadProgress)))}%`
        : undefined;

  return (
    <View style={[styles.imageCard, size]} testID={`msg-image-${messageId}`}>
      {uri ? (
        <Image
          source={{ uri }}
          style={styles.imageFull}
          resizeMode="cover"
          testID={`image-content-${messageId}`}
        />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.imagePlaceholderText}>图片</Text>
        </View>
      )}
      {/* 上传或下载实时进度半透明遮罩 */}
      {progressText !== undefined && (
        <View style={styles.imageProgressOverlay} pointerEvents="none">
          <Text style={styles.imageProgressText} testID={`image-progress-${messageId}`}>
            {progressText}
          </Text>
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// 5. 微信风语音条 + 三道声波 1→2→3 逐级律动动画
// ---------------------------------------------------------------------------

export interface VoiceMessageBubbleProps {
  /** 消息 ID */
  messageId: string;
  /** 语音附件信息 */
  attachment?: Attachment;
  /** 是否己方发送 */
  isSelf: boolean;
  /** 当前是否处于播放中 */
  isPlaying: boolean;
  /** 上传进度百分比（0~100，undefined 表示未在上传） */
  uploadProgress?: number;
  /** 下载进度百分比（0~100，undefined 表示未在下载） */
  downloadProgress?: number;
}

/** 三道声波指示器：静止显示全部 3 道，播放时按 320ms 间隔执行 1→2→3 逐级律动 */
function VoiceWaveIndicator({
  messageId,
  isSelf,
  isPlaying,
}: {
  messageId: string;
  isSelf: boolean;
  isPlaying: boolean;
}): React.ReactElement {
  // step 取值 1/2/3，表示当前点亮的声波道数；静止时固定为 3
  const [step, setStep] = useState(3);

  useEffect(() => {
    if (!isPlaying) {
      setStep(3);
      return;
    }
    setStep(1);
    const timer = setInterval(() => {
      setStep((prev) => (prev % 3) + 1);
    }, 320);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const waveColor = isSelf ? '#FFFFFF' : EM_COLORS.ink;
  // 己方波纹向右收缩（由内向外：3→2→1 排布），对方波纹向左收缩（1→2→3 排布）
  const bars = [
    { level: 1, height: 6 },
    { level: 2, height: 11 },
    { level: 3, height: 16 },
  ];
  const ordered = isSelf ? [...bars].reverse() : bars;

  return (
    <View
      style={styles.waveRow}
      testID={`voice-wave-${messageId}`}
      accessibilityState={{ busy: isPlaying }}
    >
      {ordered.map((bar) => (
        <View
          key={bar.level}
          style={[
            styles.waveBar,
            {
              height: bar.height,
              backgroundColor: waveColor,
              opacity: bar.level <= step ? 1 : 0.2,
            },
          ]}
        />
      ))}
    </View>
  );
}

/** 微信风格语音条：宽度随秒数弹性伸展，点击播放展示三道声波逐级律动，支持上传/下载双进度 */
export function VoiceMessageBubble({
  messageId,
  attachment,
  isSelf,
  isPlaying,
  uploadProgress,
  downloadProgress,
}: VoiceMessageBubbleProps): React.ReactElement {
  const seconds = Math.max(1, Math.round((attachment?.durationMs ?? 1000) / 1000));
  const isBusy = uploadProgress !== undefined || downloadProgress !== undefined;
  // 按秒数弹性计算语音条宽度（84 ~ 210pt），传输进度态至少 124pt 保证文案完整展示
  const dynamicWidth = isBusy
    ? Math.max(124, Math.min(210, 72 + seconds * 6))
    : Math.min(210, Math.max(84, 72 + seconds * 6));
  const textStyle = isSelf ? styles.voiceDurationSelf : styles.voiceDurationPeer;
  // 上传中 / 下载中显示实时进度百分比，空闲显示秒数
  const labelText =
    uploadProgress !== undefined
      ? `上传中 ${Math.max(0, Math.min(100, Math.round(uploadProgress)))}%`
      : downloadProgress !== undefined
        ? `下载中 ${Math.max(0, Math.min(100, Math.round(downloadProgress)))}%`
        : `${seconds}"`;

  return (
    <View
      style={[
        styles.voiceRow,
        { width: dynamicWidth },
        isSelf ? styles.voiceRowSelf : styles.voiceRowPeer,
      ]}
      testID={`msg-voice-${messageId}`}
    >
      {isSelf ? (
        <>
          <Text style={textStyle} testID={`voice-duration-${messageId}`}>
            {labelText}
          </Text>
          <VoiceWaveIndicator messageId={messageId} isSelf={isSelf} isPlaying={isPlaying} />
        </>
      ) : (
        <>
          <VoiceWaveIndicator messageId={messageId} isSelf={isSelf} isPlaying={isPlaying} />
          <Text style={textStyle} testID={`voice-duration-${messageId}`}>
            {labelText}
          </Text>
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// 样式表
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  // --- 视频三态气泡 ---
  videoCard: {
    width: 196,
    height: 152,
    borderRadius: 12,
    backgroundColor: '#1A2220',
    overflow: 'hidden',
    position: 'relative',
  },
  videoCover: {
    width: '100%',
    height: '100%',
  },
  videoCoverPlaceholder: {
    flex: 1,
    backgroundColor: '#232F2C',
  },
  videoBottomScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 8,
    paddingVertical: 6,
    backgroundColor: 'rgba(0,0,0,0.42)',
    alignItems: 'flex-end',
  },
  videoDuration: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  videoCenterWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoCenterCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderWidth: 1.6,
    borderColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoCenterCircleDownloading: {
    borderWidth: 2.2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(14,138,120,0.72)',
  },
  videoPlayIcon: {
    color: '#FFFFFF',
    fontSize: 18,
    marginLeft: 3,
  },
  videoCenterIcon: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  videoProgressText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },

  // --- 文件卡片 ---
  fileCard: {
    width: 236,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 0.8,
    borderColor: EM_COLORS.line,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  fileLeft: {
    flex: 1,
    marginRight: 10,
  },
  fileName: {
    fontSize: 14.5,
    fontWeight: '500',
    color: EM_COLORS.ink,
    lineHeight: 19,
  },
  fileMeta: {
    fontSize: 11.5,
    color: EM_COLORS.muted,
    marginTop: 5,
  },
  fileProgressTrack: {
    height: 3.5,
    borderRadius: 2,
    backgroundColor: EM_COLORS.line,
    marginTop: 6,
    overflow: 'hidden',
  },
  fileProgressFill: {
    height: '100%',
    backgroundColor: EM_COLORS.brand,
    borderRadius: 2,
  },
  fileIconBox: {
    width: 42,
    height: 48,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  fileFoldCorner: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 10,
    height: 10,
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderBottomLeftRadius: 4,
  },
  fileIconLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  // --- 纯净圆角图片 ---
  imageCard: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#EDF3F1',
    position: 'relative',
  },
  imageFull: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EDF3F1',
  },
  imagePlaceholderText: {
    fontSize: 13,
    color: EM_COLORS.muted,
  },
  imageProgressOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageProgressText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },

  // --- 微信风语音条 ---
  voiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  voiceRowSelf: {
    justifyContent: 'flex-end',
  },
  voiceRowPeer: {
    justifyContent: 'flex-start',
  },
  voiceDurationSelf: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  voiceDurationPeer: {
    color: EM_COLORS.ink,
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 18,
  },
  waveBar: {
    width: 2.4,
    borderRadius: 1.5,
  },
});
