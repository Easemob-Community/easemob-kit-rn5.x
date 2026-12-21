/**
 * src/pages/ContactListPage.tsx
 *
 * 通讯录页（v0.2.5 中文 A–Z 字母分组与侧滑索引栏升级版）：
 * - 顶部标题栏「通讯录」+「添加好友」翡翠绿按钮
 * - 顶部搜索框支持按昵称/ID 过滤好友
 * - 彩色图标固定入口：「新的朋友」（含待处理红点）与「我的群聊」
 * - 好友列表按 A–Z / # 中文拼音首字母分组渲染，基于精确行高偏移滚动（兼容 react-native-web）
 * - 右侧竖排 A–Z # 字母索引栏，支持点击与 PanResponder 连续滑动定位，翡翠绿圆底白字高亮
 * - 按住/滑动索引栏时屏幕中央弹出半透明圆形大号字母提示气泡，松手消失
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  GestureResponderEvent,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import EmAvatar from '../components/EmAvatar';
import EmSearchBar from '../components/EmSearchBar';
import { KitEngine } from '../core/engine';
import { ContactRequestStatus, User } from '../core/models';
import { DataLayer } from '../data/DataLayer';
import { Intents } from '../generated/catalog';
import { EM_COLORS } from '../theme';
import {
  groupContactsByLetter,
  INDEX_LETTERS,
} from '../utils/contactIndex';

/** 分组头固定高度（用于精确偏移量计算） */
const SECTION_HEADER_HEIGHT = 28;
/** 联系人行固定高度（用于精确偏移量计算） */
const CONTACT_ROW_HEIGHT = 64;

/** 展平后的列表行联合类型（分组头或联系人项） */
type ContactFlatRow =
  | {
      /** 行类型：字母分组头 */
      type: 'header';
      /** 分组字母（A–Z 或 #） */
      letter: string;
      /** 列表唯一键 */
      key: string;
    }
  | {
      /** 行类型：联系人条目 */
      type: 'item';
      /** 联系人用户数据 */
      user: User;
      /** 所属分组字母 */
      letter: string;
      /** 是否为当前分组最后一项（用于隐藏组尾分割线） */
      isLastInSection: boolean;
      /** 列表唯一键 */
      key: string;
    };

export interface ContactListPageProps {
  /** Kit 引擎实例 */
  kit: KitEngine;
  /** 内存数据层实例 */
  dataLayer: DataLayer;
}

export default function ContactListPage({
  kit,
  dataLayer,
}: ContactListPageProps): React.ReactElement {
  /** 好友列表状态 */
  const [contacts, setContacts] = useState<User[]>(() => dataLayer.getContacts());
  /** 用户资料缓存状态（确保资料更新后通讯录实时刷新头像与昵称） */
  const [users, setUsers] = useState<Map<string, User>>(() => dataLayer.getUsers());
  /** 顶部搜索关键词 */
  const [keyword, setKeyword] = useState('');
  /** 待处理好友申请数量 */
  const [pendingCount, setPendingCount] = useState<number>(
    () =>
      dataLayer
        .getContactRequests()
        .filter((r) => r.status === ContactRequestStatus.Pending).length,
  );
  /** 当前高亮的字母索引 */
  const [activeLetter, setActiveLetter] = useState<string>('');
  /** 按住/滑动索引栏时中央气泡显示的字母（松手为 null） */
  const [floatingLetter, setFloatingLetter] = useState<string | null>(null);

  /** FlatList 实例引用（用于精确偏移滚动） */
  const flatListRef = useRef<FlatList<ContactFlatRow>>(null);
  /** 右侧索引栏容器引用（用于测量窗口坐标） */
  const indexBarRef = useRef<View>(null);
  /** 索引栏在屏幕中的几何信息（顶部 pageY 与总高度） */
  const indexBarLayoutRef = useRef<{ pageY: number; height: number }>({
    pageY: 0,
    height: 0,
  });
  /** 标记当前是否正在手指按住/拖拽索引栏 */
  const isTouchingIndexRef = useRef<boolean>(false);

  /** 订阅数据层好友、用户资料缓存与好友申请变更 */
  useEffect(() => {
    const unsubContacts = dataLayer.subscribeContacts(setContacts);
    const unsubUsers = dataLayer.subscribeUsers(setUsers);
    const unsubReqs = dataLayer.subscribeContactRequests((reqs) => {
      setPendingCount(reqs.filter((r) => r.status === ContactRequestStatus.Pending).length);
    });
    return () => {
      unsubContacts();
      unsubUsers();
      unsubReqs();
    };
  }, [dataLayer]);

  /** 将联系人列表与最新用户资料缓存合并，确保昵称与头像实时同步 */
  const mergedContacts = useMemo(() => {
    return contacts.map((c) => {
      const latest = users.get(c.userId);
      if (!latest) return c;
      return {
        ...c,
        nickname: latest.nickname || c.nickname,
        avatarUrl: latest.avatarUrl || c.avatarUrl,
      };
    });
  }, [contacts, users]);

  /** 按搜索词过滤好友列表 */
  const filteredContacts = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (!q) return mergedContacts;
    return mergedContacts.filter(
      (c) =>
        c.userId.toLowerCase().includes(q) ||
        (c.nickname ?? '').toLowerCase().includes(q),
    );
  }, [mergedContacts, keyword]);

  /** 将过滤后的好友按中文拼音首字母（A–Z / #）分组并排序 */
  const sections = useMemo(
    () => groupContactsByLetter(filteredContacts, (u) => u.nickname || u.userId),
    [filteredContacts],
  );

  /** 将分组数据展平为带精确偏移信息的 FlatList 行数组 */
  const { flatRows, sectionOffsets, sectionOrder, rowMeta } = useMemo(() => {
    // 展平后的列表项
    const rows: ContactFlatRow[] = [];
    // 各字母分组的起始偏移量映射
    const offsets: Record<string, number> = {};
    // 按顺序记录非空分组的字母与偏移量（供滚动反查高亮字母）
    const order: Array<{ letter: string; offset: number }> = [];
    // 每一行的精确偏移量与高度（供 getItemLayout 使用）
    const meta: Array<{ offset: number; length: number }> = [];

    let cursorY = 0;
    for (const section of sections) {
      // 记录该分组起始位置
      offsets[section.title] = cursorY;
      order.push({ letter: section.title, offset: cursorY });

      // 推入分组头行
      rows.push({
        type: 'header',
        letter: section.title,
        key: `header-${section.title}`,
      });
      meta.push({ offset: cursorY, length: SECTION_HEADER_HEIGHT });
      cursorY += SECTION_HEADER_HEIGHT;

      // 推入该分组下的联系人条目
      section.data.forEach((user, idx) => {
        rows.push({
          type: 'item',
          user,
          letter: section.title,
          isLastInSection: idx === section.data.length - 1,
          key: `item-${user.userId}`,
        });
        meta.push({ offset: cursorY, length: CONTACT_ROW_HEIGHT });
        cursorY += CONTACT_ROW_HEIGHT;
      });
    }

    return {
      flatRows: rows,
      sectionOffsets: offsets,
      sectionOrder: order,
      rowMeta: meta,
    };
  }, [sections]);

  /** 当分组数据变化时，自动同步默认高亮为首个非空分组字母 */
  useEffect(() => {
    if (sections.length === 0) {
      setActiveLetter('');
      return;
    }
    setActiveLetter((prev) =>
      prev && sectionOffsets[prev] !== undefined ? prev : sections[0].title,
    );
  }, [sections, sectionOffsets]);

  /** 跳转到指定字母分组并更新当前高亮状态 */
  const jumpToLetter = useCallback(
    (letter: string, showBubble: boolean) => {
      // 触摸拖拽期间显示中央提示气泡
      if (showBubble) {
        setFloatingLetter(letter);
      }
      // 目标字母存在对应分组时立即精确滚动并高亮
      const targetOffset = sectionOffsets[letter];
      if (targetOffset !== undefined) {
        setActiveLetter(letter);
        flatListRef.current?.scrollToOffset({
          offset: targetOffset,
          animated: false,
        });
      }
    },
    [sectionOffsets],
  );

  /** 使用 ref 保存最新跳转回调，避免 PanResponder 闭包陈旧 */
  const jumpToLetterRef = useRef(jumpToLetter);
  jumpToLetterRef.current = jumpToLetter;

  /** 测量索引栏在窗口中的纵向范围 */
  const measureIndexBar = useCallback(() => {
    const node = indexBarRef.current;
    if (node && typeof node.measureInWindow === 'function') {
      node.measureInWindow((_x, y, _w, h) => {
        if (typeof y === 'number' && typeof h === 'number' && h > 0) {
          indexBarLayoutRef.current = { pageY: y, height: h };
        }
      });
    }
  }, []);

  /** 索引栏布局变化时记录高度并尝试测量窗口坐标 */
  const handleIndexBarLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { height } = event.nativeEvent.layout;
      if (height > 0) {
        indexBarLayoutRef.current.height = height;
      }
      measureIndexBar();
    },
    [measureIndexBar],
  );

  /** 根据触摸点计算命中的索引字母 */
  const resolveLetterFromTouch = useCallback(
    (evt: GestureResponderEvent, moveY?: number): string => {
      const { pageY, height } = indexBarLayoutRef.current;
      // 优先使用窗口绝对坐标（拖拽跨子项时更稳定），否则回退 locationY
      const rawY =
        typeof moveY === 'number' && moveY > 0 && pageY > 0
          ? moveY - pageY
          : typeof evt.nativeEvent.pageY === 'number' && pageY > 0
            ? evt.nativeEvent.pageY - pageY
            : evt.nativeEvent.locationY;
      // 兜底有效总高度
      const safeHeight = height > 0 ? height : INDEX_LETTERS.length * 16;
      // 将相对 Y 坐标夹紧到 [0, 0.9999] 区间并映射到 27 个索引项
      const ratio = Math.max(0, Math.min(0.9999, rawY / safeHeight));
      const idx = Math.floor(ratio * INDEX_LETTERS.length);
      return INDEX_LETTERS[idx] ?? '#';
    },
    [],
  );

  /** 创建支持垂直连续滑动的右侧索引栏手势响应器 */
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // 按下即接管手势，支持单点与滑动
        onStartShouldSetPanResponder: () => true,
        // 垂直移动时保持接管手势
        onMoveShouldSetPanResponder: () => true,
        // 手指按下：测量位置、展示气泡并跳转到对应分组
        onPanResponderGrant: (evt) => {
          isTouchingIndexRef.current = true;
          measureIndexBar();
          const letter = resolveLetterFromTouch(evt, evt.nativeEvent.pageY);
          jumpToLetterRef.current(letter, true);
        },
        // 手指垂直滑动：实时更新命中字母与气泡并滚动列表
        onPanResponderMove: (evt, gestureState) => {
          const letter = resolveLetterFromTouch(evt, gestureState.moveY);
          jumpToLetterRef.current(letter, true);
        },
        // 手指松开：隐藏中央字母提示气泡
        onPanResponderRelease: () => {
          isTouchingIndexRef.current = false;
          setFloatingLetter(null);
        },
        // 手势被系统打断：同样清理气泡状态
        onPanResponderTerminate: () => {
          isTouchingIndexRef.current = false;
          setFloatingLetter(null);
        },
      }),
    [measureIndexBar, resolveLetterFromTouch],
  );

  /** 列表滚动时联动更新右侧索引栏当前高亮字母 */
  const handleListScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      // 手指操作索引栏期间不反向覆盖高亮
      if (isTouchingIndexRef.current || sectionOrder.length === 0) {
        return;
      }
      const y = event.nativeEvent.contentOffset.y;
      let current = sectionOrder[0].letter;
      // 查找当前滚动偏移量所处的最后一个分组头
      for (let i = 0; i < sectionOrder.length; i += 1) {
        if (sectionOrder[i].offset <= y + 4) {
          current = sectionOrder[i].letter;
        } else {
          break;
        }
      }
      setActiveLetter((prev) => (prev === current ? prev : current));
    },
    [sectionOrder],
  );

  /** 提供精确的每一行布局信息，保证 scrollToOffset 在各端即时准确 */
  const getItemLayout = useCallback(
    (_data: ArrayLike<ContactFlatRow> | null | undefined, index: number) => {
      const info = rowMeta[index];
      if (info) {
        return { length: info.length, offset: info.offset, index };
      }
      return { length: CONTACT_ROW_HEIGHT, offset: index * CONTACT_ROW_HEIGHT, index };
    },
    [rowMeta],
  );

  /** 当前在右侧索引栏中应高亮显示的字母 */
  const highlightedLetter = floatingLetter ?? activeLetter;

  return (
    <View style={styles.container} testID="contact-list-page">
      {/* 顶部标题栏 */}
      <View style={styles.header}>
        <Text style={styles.title}>通讯录</Text>
        <TouchableOpacity
          style={styles.addBtn}
          testID="contacts-add-btn"
          onPress={() => void kit.intents.emit(Intents.contactsAddTap, undefined)}
        >
          <Text style={styles.addBtnText}>+ 添加好友</Text>
        </TouchableOpacity>
      </View>

      {/* 顶部搜索框 */}
      <EmSearchBar
        value={keyword}
        onChangeText={setKeyword}
        placeholder="搜索联系人"
        testID="contact-search-input"
      />

      {/* 固定功能入口卡片：新的朋友 & 我的群聊 */}
      <View style={styles.entryCard}>
        <TouchableOpacity
          style={styles.entryRow}
          testID="contact-requests-entry"
          onPress={() => void kit.intents.emit(Intents.contactListRequestsTap, undefined)}
        >
          <View style={styles.entryLeft}>
            <View style={[styles.entryIcon, { backgroundColor: EM_COLORS.amber }]}>
              <Text style={styles.entryIconText}>友</Text>
            </View>
            <Text style={styles.entryText}>新的朋友</Text>
          </View>
          <View style={styles.entryRight}>
            {pendingCount > 0 && (
              <View style={styles.badge} testID="pending-requests-badge">
                <Text style={styles.badgeText}>{pendingCount > 99 ? '99+' : pendingCount}</Text>
              </View>
            )}
            <Text style={styles.chevron}>›</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.entryRow, styles.entryRowLast]}
          testID="contact-groups-entry"
          onPress={() => void kit.intents.emit(Intents.contactListGroupsTap, undefined)}
        >
          <View style={styles.entryLeft}>
            <View style={[styles.entryIcon, { backgroundColor: EM_COLORS.indigo }]}>
              <Text style={styles.entryIconText}>群</Text>
            </View>
            <Text style={styles.entryText}>我的群聊</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      </View>

      {/* 好友总览计数条 */}
      <View style={styles.countHeader}>
        <Text style={styles.countTitle}>好友 ({filteredContacts.length})</Text>
      </View>

      {/* 分组好友列表 + 右侧竖排索引栏 + 中央提示气泡容器 */}
      <View style={styles.listWrapper}>
        <FlatList
          ref={flatListRef}
          data={flatRows}
          keyExtractor={(row) => row.key}
          getItemLayout={getItemLayout}
          onScroll={handleListScroll}
          scrollEventThrottle={16}
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                {keyword.trim() ? '未找到匹配的联系人' : '暂无联系人，点击右上角添加好友'}
              </Text>
            </View>
          }
          renderItem={({ item: row }) => {
            // 渲染字母分组头
            if (row.type === 'header') {
              return (
                <View
                  style={styles.letterHeader}
                  testID={`contact-section-header-${row.letter}`}
                >
                  <Text style={styles.letterHeaderText}>{row.letter}</Text>
                </View>
              );
            }
            // 渲染联系人行
            const user = row.user;
            return (
              <TouchableOpacity
                style={[
                  styles.contactRow,
                  row.isLastInSection && styles.contactRowLast,
                ]}
                testID={`contact-item-${user.userId}`}
                onPress={() =>
                  void kit.intents.emit(Intents.contactTap, { userId: user.userId })
                }
              >
                <EmAvatar
                  seed={user.userId}
                  name={user.nickname || user.userId}
                  avatarUrl={user.avatarUrl}
                  size={40}
                  borderRadius={10}
                  style={styles.avatar}
                  testID={`contact-avatar-${user.userId}`}
                />
                <View style={styles.contactInfo}>
                  <Text style={styles.name} numberOfLines={1}>
                    {user.nickname || user.userId}
                  </Text>
                  {user.nickname && user.nickname !== user.userId ? (
                    <Text style={styles.subId} numberOfLines={1}>
                      ID: {user.userId}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          }}
        />

        {/* 右侧竖排 A–Z # 字母索引栏 */}
        {sections.length > 0 && (
          <View
            ref={indexBarRef}
            style={styles.indexBar}
            testID="contact-index-bar"
            onLayout={handleIndexBarLayout}
            {...panResponder.panHandlers}
          >
            {INDEX_LETTERS.map((letter) => {
              // 判断当前字母是否高亮以及是否存在对应分组
              const isActive = highlightedLetter === letter;
              const hasSection = sectionOffsets[letter] !== undefined;
              return (
                <TouchableOpacity
                  key={letter}
                  style={styles.indexItem}
                  testID={`contact-index-${letter}`}
                  activeOpacity={0.7}
                  onPress={() => jumpToLetter(letter, false)}
                >
                  <View
                    style={[
                      styles.indexDot,
                      isActive && styles.indexDotActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.indexText,
                        hasSection ? styles.indexTextAvailable : styles.indexTextEmpty,
                        isActive && styles.indexTextActive,
                      ]}
                    >
                      {letter}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* 按住/滑动索引栏时屏幕中央弹出的半透明圆形大号字母提示气泡 */}
        {floatingLetter !== null && (
          <View
            style={styles.bubbleOverlay}
            pointerEvents="none"
            testID="contact-index-bubble"
          >
            <View style={styles.bubbleCircle}>
              <Text style={styles.bubbleText}>{floatingLetter}</Text>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  /** 页面主容器 */
  container: { flex: 1, backgroundColor: EM_COLORS.bg },
  /** 顶部标题栏 */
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
  /** 标题文字 */
  title: { fontSize: 19, fontWeight: '700', color: EM_COLORS.ink },
  /** 添加好友翡翠绿按钮 */
  addBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: EM_COLORS.brand,
  },
  /** 添加好友按钮文字 */
  addBtnText: { fontSize: 13, color: '#FFFFFF', fontWeight: '600' },
  /** 固定功能入口卡片 */
  entryCard: {
    marginTop: 10,
    backgroundColor: EM_COLORS.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: EM_COLORS.line,
  },
  /** 单个功能入口行 */
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  /** 入口卡片末行无底分割线 */
  entryRowLast: { borderBottomWidth: 0 },
  /** 入口左侧图标与文字组 */
  entryLeft: { flexDirection: 'row', alignItems: 'center' },
  /** 入口圆角彩色图标 */
  entryIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  /** 入口图标文字 */
  entryIconText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  /** 入口标题文字 */
  entryText: { fontSize: 15, fontWeight: '600', color: EM_COLORS.ink },
  /** 入口右侧徽章与箭头组 */
  entryRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  /** 右箭头符号 */
  chevron: { fontSize: 18, color: EM_COLORS.muted },
  /** 未读好友申请红点徽章 */
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: EM_COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  /** 徽章数字 */
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  /** 好友总览计数条 */
  countHeader: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
  },
  /** 好友总览计数文字 */
  countTitle: { fontSize: 12, fontWeight: '600', color: EM_COLORS.muted },
  /** 列表与索引栏相对定位容器 */
  listWrapper: {
    flex: 1,
    position: 'relative',
  },
  /** 单个字母分组头 */
  letterHeader: {
    height: SECTION_HEADER_HEIGHT,
    paddingHorizontal: 16,
    justifyContent: 'center',
    backgroundColor: EM_COLORS.bg,
  },
  /** 分组头字母文字 */
  letterHeaderText: {
    fontSize: 12,
    fontWeight: '700',
    color: EM_COLORS.muted,
  },
  /** 空列表占位容器 */
  emptyBox: { padding: 40, alignItems: 'center' },
  /** 空列表提示文案 */
  emptyText: { color: EM_COLORS.muted, fontSize: 14 },
  /** 联系人条目行（固定高度 64，右侧为索引栏留白） */
  contactRow: {
    height: CONTACT_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 30,
    backgroundColor: EM_COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: EM_COLORS.line,
  },
  /** 分组末项移除底分割线 */
  contactRowLast: {
    borderBottomWidth: 0,
  },
  /** 联系人头像边距 */
  avatar: { marginRight: 12 },
  /** 联系人名称与 ID 容器 */
  contactInfo: { flex: 1 },
  /** 联系人昵称 */
  name: { fontSize: 15, fontWeight: '500', color: EM_COLORS.ink },
  /** 联系人辅助 ID */
  subId: { fontSize: 12, color: EM_COLORS.muted, marginTop: 2 },
  /** 右侧竖排 A–Z # 字母索引栏 */
  indexBar: {
    position: 'absolute',
    right: 2,
    top: 4,
    bottom: 4,
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  /** 单个索引项触控容器 */
  indexItem: {
    flex: 1,
    maxHeight: 18,
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** 索引字母圆形高亮底 */
  indexDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** 当前命中字母翡翠绿圆底 */
  indexDotActive: {
    backgroundColor: EM_COLORS.brand,
  },
  /** 索引字母基础字号 */
  indexText: {
    fontSize: 10,
    fontWeight: '600',
    lineHeight: 12,
  },
  /** 存在对应分组的字母颜色 */
  indexTextAvailable: {
    color: EM_COLORS.ink,
  },
  /** 无对应分组的字母颜色 */
  indexTextEmpty: {
    color: EM_COLORS.muted,
    opacity: 0.6,
  },
  /** 命中高亮字母白字 */
  indexTextActive: {
    color: '#FFFFFF',
    opacity: 1,
    fontWeight: '700',
  },
  /** 屏幕中央提示气泡定位蒙层 */
  bubbleOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  /** 半透明深色圆形提示气泡 */
  bubbleCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(22, 32, 30, 0.74)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** 气泡内大号白色字母 */
  bubbleText: {
    fontSize: 34,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
