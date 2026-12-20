/**
 * __tests__/contactIndex.test.tsx
 *
 * 通讯录中文拼音首字母分组工具（src/utils/contactIndex.ts）与
 * ContactListPage 分组头/右侧索引栏/中央提示气泡单元测试。
 */

import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import {
  ContactListPage,
  DataLayer,
  getContactInitial,
  groupContactsByLetter,
  INDEX_LETTERS,
  KitEngine,
} from '../src';

describe('contactIndex 中文拼音首字母与 A–Z / # 分组工具', () => {
  it('INDEX_LETTERS 应包含完整的 26 个大写字母与末尾 #', () => {
    // 校验总长度与首尾字符
    expect(INDEX_LETTERS).toHaveLength(27);
    expect(INDEX_LETTERS[0]).toBe('A');
    expect(INDEX_LETTERS[25]).toBe('Z');
    expect(INDEX_LETTERS[26]).toBe('#');
  });

  it('准确识别中文姓名首字母（含指定验收姓名与多音姓氏）', () => {
    // 核心验收中文姓名样本
    expect(getContactInitial('阿花')).toBe('A');
    expect(getContactInitial('陈小明')).toBe('C');
    expect(getContactInitial('杜杰')).toBe('D');
    expect(getContactInitial('林知夏')).toBe('L');
    expect(getContactInitial('苏婉清')).toBe('S');
    expect(getContactInitial('王芳')).toBe('W');
    expect(getContactInitial('张伟')).toBe('Z');
    expect(getContactInitial('赵敏')).toBe('Z');

    // 多音姓氏样本
    expect(getContactInitial('曾小贤')).toBe('Z');
    expect(getContactInitial('单田芳')).toBe('S');
    expect(getContactInitial('仇志强')).toBe('Q');
    expect(getContactInitial('区明')).toBe('O');
    expect(getContactInitial('朴树')).toBe('P');
  });

  it('未命中常用姓氏表的普通汉字应通过 zh-CN localeCompare 声母分界字准确归类', () => {
    // 测试不在常用姓氏兜底表中的常见汉字
    expect(getContactInitial('碧螺春')).toBe('B');
    expect(getContactInitial('翠花')).toBe('C');
    expect(getContactInitial('稻香')).toBe('D');
    expect(getContactInitial('翡翠')).toBe('F');
    expect(getContactInitial('桂花')).toBe('G');
    expect(getContactInitial('荷花')).toBe('H');
    expect(getContactInitial('菊花')).toBe('J');
    expect(getContactInitial('牡丹')).toBe('M');
    expect(getContactInitial('桃花')).toBe('T');
    expect(getContactInitial('樱花')).toBe('Y');
    expect(getContactInitial('紫罗兰')).toBe('Z');
  });

  it('英文名称取大写 A–Z，数字/符号/空白/Emoji 归入 #', () => {
    // 英文大小写与前导空格
    expect(getContactInitial('alice')).toBe('A');
    expect(getContactInitial('  Bob')).toBe('B');
    expect(getContactInitial('zoe')).toBe('Z');

    // 数字、下划线、符号、空串、Emoji 统一归入 #
    expect(getContactInitial('10086')).toBe('#');
    expect(getContactInitial('_bot')).toBe('#');
    expect(getContactInitial('@admin')).toBe('#');
    expect(getContactInitial('')).toBe('#');
    expect(getContactInitial('   ')).toBe('#');
    expect(getContactInitial('🔥火')).toBe('#');
  });

  it('groupContactsByLetter 按 A–Z 在前、# 在后有序分组，且组内升序排列', () => {
    // 构造混合中文、英文与数字的乱序联系人
    const raw = [
      { id: '1', name: '赵敏' },
      { id: '2', name: '10086客服' },
      { id: '3', name: '张伟' },
      { id: '4', name: 'bob' },
      { id: '5', name: '阿花' },
      { id: '6', name: '陈小明' },
      { id: '7', name: '杜杰' },
      { id: '8', name: '林知夏' },
      { id: '9', name: '苏婉清' },
      { id: '10', name: '王芳' },
      { id: '11', name: 'Alice' },
      { id: '12', name: '#置顶测试' },
    ];

    const sections = groupContactsByLetter(raw, (item) => item.name);

    // 校验分组顺序严格遵循 A–Z 后接 #
    expect(sections.map((s) => s.title)).toEqual([
      'A',
      'B',
      'C',
      'D',
      'L',
      'S',
      'W',
      'Z',
      '#',
    ]);

    // 校验 A 组包含 Alice 与 阿花
    const groupA = sections.find((s) => s.title === 'A');
    expect(groupA?.data.map((d) => d.name).sort()).toEqual(['Alice', '阿花'].sort());

    // 校验 Z 组同时包含 张伟 与 赵敏 且按拼音有序（zhang < zhao）
    const groupZ = sections.find((s) => s.title === 'Z');
    expect(groupZ?.data.map((d) => d.name)).toEqual(['张伟', '赵敏']);

    // 校验 # 组包含数字与符号项
    const groupHash = sections.find((s) => s.title === '#');
    expect(groupHash?.data).toHaveLength(2);
  });
});

describe('ContactListPage 分组头与右侧 A–Z # 侧滑索引栏交互', () => {
  it('按字母分组渲染联系人，支持点击索引与按住显示/松手隐藏中央提示气泡', () => {
    // 准备引擎与数据层
    const kit = new KitEngine();
    const dl = new DataLayer();
    dl.setContacts([
      { userId: 'u_zhao', nickname: '赵敏' },
      { userId: 'u_ahua', nickname: '阿花' },
      { userId: 'u_chen', nickname: '陈小明' },
      { userId: 'u_num', nickname: '10086' },
    ]);

    const view = render(<ContactListPage kit={kit} dataLayer={dl} />);

    // 验证分组头按需渲染
    expect(view.getByTestId('contact-section-header-A')).toBeTruthy();
    expect(view.getByTestId('contact-section-header-C')).toBeTruthy();
    expect(view.getByTestId('contact-section-header-Z')).toBeTruthy();
    expect(view.getByTestId('contact-section-header-#')).toBeTruthy();

    // 验证右侧索引栏存在且未按住时不显示中央提示气泡
    const indexBar = view.getByTestId('contact-index-bar');
    expect(indexBar).toBeTruthy();
    expect(view.queryByTestId('contact-index-bubble')).toBeNull();

    // 点击索引栏中的 Z 字母项不抛出异常
    fireEvent.press(view.getByTestId('contact-index-Z'));

    // 模拟索引栏布局与 PanResponder 按住/滑动/释放交互
    fireEvent(indexBar, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 22, height: 270 } },
    });
    // 构造兼容 RN PanResponder TouchHistoryMath 的模拟触摸事件
    const makeResponderEvent = (locationY: number) => ({
      nativeEvent: { locationY, pageY: 0, touches: [], changedTouches: [] },
      touchHistory: {
        touchBank: [
          {
            touchActive: true,
            currentPageX: 10,
            currentPageY: locationY,
            previousPageX: 10,
            previousPageY: locationY,
            currentTimeStamp: 100,
            previousTimeStamp: 90,
            startPageX: 10,
            startPageY: locationY,
            startTimeStamp: 90,
          },
        ],
        numberActiveTouches: 1,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: 100,
      },
    });

    // 按在底部附近（对应 '#'）
    fireEvent(indexBar, 'responderGrant', makeResponderEvent(265));
    // 按住时中央提示气泡应显示 '#'
    expect(view.getByTestId('contact-index-bubble')).toBeTruthy();

    // 垂直滑动到顶部附近（对应 'A'），气泡保持可见
    fireEvent(indexBar, 'responderMove', makeResponderEvent(5));
    expect(view.getByTestId('contact-index-bubble')).toBeTruthy();

    // 松手后中央提示气泡应消失
    fireEvent(indexBar, 'responderRelease', makeResponderEvent(5));
    expect(view.queryByTestId('contact-index-bubble')).toBeNull();
  });
});
