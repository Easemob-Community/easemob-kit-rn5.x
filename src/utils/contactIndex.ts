/**
 * src/utils/contactIndex.ts
 *
 * 通讯录中文拼音首字母与 A–Z / # 字母分组工具（纯 TS 零依赖）：
 * - 英文名称提取大写 A–Z
 * - 中文名称结合常用姓氏/多音字兜底表与 zh-CN localeCompare 23 声母分界字提取首字母
 * - 数字、符号、空白及其他字符统一归入 '#'
 */

/** 右侧索引栏完整字母表（A–Z 后接 #） */
export const INDEX_LETTERS: readonly string[] = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G',
  'H', 'I', 'J', 'K', 'L', 'M', 'N',
  'O', 'P', 'Q', 'R', 'S', 'T',
  'U', 'V', 'W', 'X', 'Y', 'Z', '#',
];

/** 单个字母分组结构 */
export interface ContactSection<T> {
  /** 分组标题（'A'–'Z' 或 '#'） */
  title: string;
  /** 该分组下已排序的联系人列表 */
  data: T[];
}

/**
 * 常用姓氏、多音姓氏与高频汉字首字母兜底表：
 * 1. 修正多音字作为姓氏时的读音（如 曾→Z、单→S、查→Z、仇→Q、区→O、解→X、朴→P、翟→Z 等）
 * 2. 保证在精简版 Hermes/JSC（缺少完整 ICU 中文排序表）下对常见姓名依然 100% 准确
 */
const COMMON_HANZI_INITIALS: Record<string, string> = {
  // A
  阿: 'A', 安: 'A', 艾: 'A', 敖: 'A', 爱: 'A',
  // B
  白: 'B', 包: 'B', 鲍: 'B', 毕: 'B', 边: 'B', 卞: 'B', 柏: 'B', 卜: 'B', 班: 'B', 薄: 'B',
  // C
  陈: 'C', 程: 'C', 曹: 'C', 蔡: 'C', 崔: 'C', 常: 'C', 柴: 'C', 车: 'C', 岑: 'C', 成: 'C',
  池: 'C', 褚: 'C', 楚: 'C', 从: 'C', 丛: 'C', 测: 'C', 产: 'C',
  // D
  杜: 'D', 邓: 'D', 董: 'D', 戴: 'D', 丁: 'D', 段: 'D', 刁: 'D', 党: 'D', 窦: 'D', 邸: 'D',
  大: 'D', 东: 'D',
  // E
  鄂: 'E', 尔: 'E', 恩: 'E', 鹅: 'E',
  // F
  冯: 'F', 傅: 'F', 范: 'F', 方: 'F', 樊: 'F', 费: 'F', 房: 'F', 付: 'F', 符: 'F', 封: 'F',
  丰: 'F', 伏: 'F',
  // G
  高: 'G', 郭: 'G', 顾: 'G', 龚: 'G', 葛: 'G', 耿: 'G', 关: 'G', 管: 'G', 甘: 'G', 古: 'G',
  谷: 'G', 桂: 'G', 巩: 'G', 宫: 'G', 盖: 'G', 苟: 'G',
  // H
  黄: 'H', 胡: 'H', 何: 'H', 韩: 'H', 郝: 'H', 侯: 'H', 贺: 'H', 洪: 'H', 华: 'H', 霍: 'H',
  花: 'H', 惠: 'H', 杭: 'H', 环: 'H', 海: 'H',
  // J
  蒋: 'J', 姜: 'J', 金: 'J', 贾: 'J', 江: 'J', 季: 'J', 纪: 'J', 焦: 'J', 靳: 'J', 简: 'J',
  景: 'J', 姬: 'J', 居: 'J', 吉: 'J', 冀: 'J', 计: 'J', 鞠: 'J',
  // K
  孔: 'K', 康: 'K', 柯: 'K', 匡: 'K', 蒯: 'K', 寇: 'K', 客: 'K', 开: 'K',
  // L
  李: 'L', 刘: 'L', 林: 'L', 罗: 'L', 梁: 'L', 吕: 'L', 廖: 'L', 陆: 'L', 雷: 'L', 黎: 'L',
  赖: 'L', 龙: 'L', 卢: 'L', 鲁: 'L', 蓝: 'L', 柳: 'L', 凌: 'L', 厉: 'L', 连: 'L', 廉: 'L',
  冷: 'L', 娄: 'L', 栾: 'L', 乐: 'L', 老: 'L', 郎: 'L',
  // M
  马: 'M', 毛: 'M', 孟: 'M', 莫: 'M', 梅: 'M', 穆: 'M', 苗: 'M', 闵: 'M', 米: 'M', 明: 'M',
  缪: 'M', 麻: 'M', 麦: 'M',
  // N
  倪: 'N', 聂: 'N', 牛: 'N', 宁: 'N', 农: 'N', 南: 'N', 钮: 'N',
  // O
  欧: 'O', 区: 'O', 偶: 'O',
  // P
  彭: 'P', 潘: 'P', 裴: 'P', 庞: 'P', 蒲: 'P', 朴: 'P', 皮: 'P', 平: 'P', 祁: 'Q', 繁: 'P',
  // Q
  邱: 'Q', 秦: 'Q', 钱: 'Q', 乔: 'Q', 齐: 'Q', 戚: 'Q', 曲: 'Q', 屈: 'Q', 瞿: 'Q', 仇: 'Q',
  全: 'Q', 权: 'Q', 群: 'Q',
  // R
  任: 'R', 阮: 'R', 饶: 'R', 容: 'R', 荣: 'R', 芮: 'R', 冉: 'R', 戎: 'R',
  // S
  苏: 'S', 孙: 'S', 宋: 'S', 沈: 'S', 石: 'S', 史: 'S', 邵: 'S', 施: 'S', 盛: 'S', 舒: 'S',
  单: 'S', 申: 'S', 尚: 'S', 司: 'S', 沙: 'S', 商: 'S', 帅: 'S', 时: 'S', 水: 'S', 桑: 'S',
  // T
  唐: 'T', 田: 'T', 谭: 'T', 汤: 'T', 陶: 'T', 滕: 'T', 涂: 'T', 童: 'T', 谈: 'T', 佟: 'T',
  铁: 'T', 屠: 'T',
  // W
  王: 'W', 吴: 'W', 魏: 'W', 汪: 'W', 万: 'W', 武: 'W', 文: 'W', 韦: 'W', 温: 'W', 卫: 'W',
  伍: 'W', 翁: 'W', 巫: 'W', 危: 'W', 闻: 'W', 邬: 'W',
  // X
  徐: 'X', 谢: 'X', 萧: 'X', 许: 'X', 薛: 'X', 夏: 'X', 熊: 'X', 肖: 'X', 向: 'X', 邢: 'X',
  项: 'X', 席: 'X', 辛: 'X', 荀: 'X', 解: 'X', 冼: 'X', 宣: 'X', 习: 'X', 小: 'X', 新: 'X',
  // Y
  杨: 'Y', 于: 'Y', 袁: 'Y', 叶: 'Y', 阎: 'Y', 余: 'Y', 姚: 'Y', 尹: 'Y', 易: 'Y', 严: 'Y',
  俞: 'Y', 岳: 'Y', 尤: 'Y', 游: 'Y', 颜: 'Y', 殷: 'Y', 喻: 'Y', 虞: 'Y', 应: 'Y', 郁: 'Y',
  晏: 'Y', 阳: 'Y', 燕: 'Y', 闫: 'Y', 研: 'Y', 运: 'Y', 员: 'Y',
  // Z
  张: 'Z', 赵: 'Z', 周: 'Z', 朱: 'Z', 郑: 'Z', 曾: 'Z', 钟: 'Z', 邹: 'Z', 章: 'Z', 詹: 'Z',
  左: 'Z', 庄: 'Z', 卓: 'Z', 祝: 'Z', 翟: 'Z', 查: 'Z', 仲: 'Z', 臧: 'Z', 甄: 'Z', 竺: 'Z',
  支: 'Z', 宗: 'Z', 助: 'Z', 智: 'Z', 中: 'Z',
};

/**
 * GB2312 / ICU 中文拼音 23 个声母分界字（不含 I、U、V），
 * 按拼音升序排列，每个分界字代表该声母的起始位置。
 */
const PINYIN_BOUNDARIES: ReadonlyArray<readonly [string, string]> = [
  ['A', '阿'],
  ['B', '八'],
  ['C', '擦'],
  ['D', '搭'],
  ['E', '蛾'],
  ['F', '发'],
  ['G', '噶'],
  ['H', '哈'],
  ['J', '击'],
  ['K', '喀'],
  ['L', '垃'],
  ['M', '妈'],
  ['N', '拿'],
  ['O', '哦'],
  ['P', '啪'],
  ['Q', '期'],
  ['R', '然'],
  ['S', '撒'],
  ['T', '塌'],
  ['W', '挖'],
  ['X', '昔'],
  ['Y', '压'],
  ['Z', '匝'],
];

/** 缓存当前运行时是否支持 zh-CN 拼音排序 */
let zhLocaleCompareSupported: boolean | null = null;

/** 检测当前 JS 引擎的 localeCompare 是否支持 zh-CN 拼音序 */
function supportsZhPinyinCompare(): boolean {
  // 命中缓存直接返回
  if (zhLocaleCompareSupported !== null) {
    return zhLocaleCompareSupported;
  }
  try {
    // 验证典型汉字是否按拼音序排列（阿 < 八 < 擦 且 李 < 张）
    zhLocaleCompareSupported =
      '阿'.localeCompare('八', 'zh-CN') < 0 &&
      '八'.localeCompare('擦', 'zh-CN') < 0 &&
      '李'.localeCompare('张', 'zh-CN') < 0;
  } catch {
    // 异常环境降级为不支持
    zhLocaleCompareSupported = false;
  }
  return zhLocaleCompareSupported;
}

/**
 * 提取单个联系人名称的索引首字母：
 * - 英文字母 a-z / A-Z 返回对应大写 'A'–'Z'
 * - 中文汉字优先查常用姓氏/多音字兜底表，其次用 zh-CN localeCompare 声母分界字判定
 * - 其余字符（数字、符号、Emoji、空字符串等）返回 '#'
 */
export function getContactInitial(name: string): string {
  // 去除首尾空白
  const trimmed = (name ?? '').trim();
  // 空名称直接归入 '#'
  if (!trimmed) {
    return '#';
  }

  // 取首个可见字符（兼容代理对）
  const firstChar = Array.from(trimmed)[0] ?? '';

  // 1. ASCII 英文字母直接转为大写
  if (/^[A-Za-z]$/.test(firstChar)) {
    return firstChar.toUpperCase();
  }

  // 2. 命中常用姓氏与多音字兜底表直接返回
  const mapped = COMMON_HANZI_INITIALS[firstChar];
  if (mapped) {
    return mapped;
  }

  // 3. 其余 CJK 统一汉字使用 zh-CN localeCompare 与 23 个声母分界字倒序比对
  if (/^[\u4e00-\u9fff]$/.test(firstChar) && supportsZhPinyinCompare()) {
    // 从 Z 向 A 倒序查找第一个 <= firstChar 的分界字
    for (let i = PINYIN_BOUNDARIES.length - 1; i >= 0; i -= 1) {
      const [letter, boundaryChar] = PINYIN_BOUNDARIES[i];
      if (firstChar.localeCompare(boundaryChar, 'zh-CN') >= 0) {
        return letter;
      }
    }
    // 排在 '阿' 之前的生僻汉字归入 'A'
    return 'A';
  }

  // 4. 数字、标点、Emoji 或其他非中英文字符归入 '#'
  return '#';
}

/** 比较两个联系人名称的展示顺序（优先中文拼音序，忽略英文大小写） */
export function compareContactNames(a: string, b: string): number {
  // 规范化输入字符串
  const left = (a ?? '').trim();
  const right = (b ?? '').trim();
  // 支持 zh-CN 拼音排序时直接使用 localeCompare
  if (supportsZhPinyinCompare()) {
    return left.localeCompare(right, 'zh-CN', { sensitivity: 'base' });
  }
  // 降级按小写字典序比较
  const lowerLeft = left.toLowerCase();
  const lowerRight = right.toLowerCase();
  if (lowerLeft < lowerRight) return -1;
  if (lowerLeft > lowerRight) return 1;
  return 0;
}

/**
 * 将联系人列表按 A–Z 与 # 分组并排序：
 * - 返回仅包含非空分组的数组，顺序严格为 A–Z 在前、# 在后
 * - 每个分组内部按名称拼音/字母升序排列
 */
export function groupContactsByLetter<T>(
  items: readonly T[],
  getName: (item: T) => string,
): ContactSection<T>[] {
  // 使用 Map 收集每个首字母对应的联系人桶
  const buckets = new Map<string, T[]>();

  // 遍历所有联系人归入对应字母桶
  for (const item of items) {
    const initial = getContactInitial(getName(item));
    const bucket = buckets.get(initial);
    if (bucket) {
      bucket.push(item);
    } else {
      buckets.set(initial, [item]);
    }
  }

  // 按 INDEX_LETTERS（A–Z 后接 #）顺序输出非空分组
  const sections: ContactSection<T>[] = [];
  for (const letter of INDEX_LETTERS) {
    const bucket = buckets.get(letter);
    if (bucket && bucket.length > 0) {
      // 复制并排序当前分组内的联系人
      const sorted = [...bucket].sort((a, b) =>
        compareContactNames(getName(a), getName(b)),
      );
      sections.push({
        title: letter,
        data: sorted,
      });
    }
  }

  return sections;
}
