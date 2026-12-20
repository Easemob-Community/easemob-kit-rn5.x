/**
 * src/core/plugin.ts
 *
 * emkit 插件协议定义：
 * - 插件是一组扩展点注册的打包：{ id, version, requires?, replaces?, install(api) }
 * - 支持显式注入、所有权冲突检测、替换内置插件以及登录/登出生命周期回调
 */

import type React from 'react';
import type { EmFlow, EmIntent, EmOp, IntentHandler, KitEngine } from './engine';
import type { Message } from './models';

/** 动作样式枚举，六端统一 */
export type ActionStyle = 'default' | 'destructive' | 'primary' | 'disabled';

/** 动作呈现位置 */
export type ActionPlacement = 'menu' | 'leadingSwipe' | 'trailingSwipe' | 'grid' | 'header' | 'inline';

/** 统一动作结构（六端一致） */
export interface EmActionItem {
  /** 动作唯一标识 */
  id: string;
  /** 展示文案 */
  label: string;
  /** 图标名称或标识 */
  icon?: string;
  /** 样式类型 */
  style?: ActionStyle;
  /** 副标题 */
  subtitle?: string;
  /** 角标文案或数字 */
  badge?: string | number;
  /** 呈现位置 */
  placement?: ActionPlacement;
  /** 是否可见 */
  visible?: boolean;
  /** 是否为后续期未开放功能（点击时由 kit 发出 feature.unavailable） */
  unavailableFeatureId?: string;
  /** 执行回调 */
  perform: () => void | Promise<void>;
}

/** 菜单/动作列表定制函数：传入默认动作列表，返回最终动作列表 */
export type ActionListCustomizer<M = unknown> = (
  ctx: { engine: KitEngine; pageId?: string },
  model: M,
  defaults: EmActionItem[],
) => EmActionItem[];

/** 消息渲染器：返回 null/undefined 表示回退到默认渲染 */
export type MessageRenderer = (
  ctx: { engine: KitEngine },
  message: Message,
  defaultRender: () => React.ReactElement,
) => React.ReactElement | null | undefined;

/** 插槽渲染器：返回 null/undefined 表示使用默认实现 */
export type SlotRenderer<M = unknown> = (
  ctx: { engine: KitEngine },
  model: M,
  defaultRender?: () => React.ReactElement | null,
) => React.ReactElement | null | undefined;

/** 页面渲染工厂函数：供内置或外部插件注册命名页面 */
export type PluginPageFactory = (
  params: Record<string, unknown>,
  callbacks: { complete: (value: unknown) => void; back: () => void },
  sessionId: string,
) => React.ReactElement;

/** 插件传给 install 的受限公开 API（与宿主一致，但记录来源插件用于冲突检测） */
export interface EmPluginApi {
  /** 注册操作实现（计入所有权） */
  register<I, O>(
    op: EmOp<I, O>,
    impl: (input: I, ctx: { data: Record<string, unknown> }) => Promise<O>,
  ): void;
  /** 替换操作实现（计入所有权） */
  override<I, O>(
    op: EmOp<I, O>,
    impl: (input: I, ctx: { data: Record<string, unknown> }) => Promise<O>,
  ): void;
  /** 洋葱式拦截操作 */
  intercept<I, O>(
    op: EmOp<I, O>,
    fn: (input: I, next: (input: I) => Promise<O>) => Promise<O>,
  ): void;
  /** 观察操作输出 */
  on<I, O>(op: EmOp<I, O>, listener: (input: I, output: O) => void): void;
  /** 意图绑定与派发 */
  intents: {
    bind<P>(intent: EmIntent<P>, handler: IntentHandler<P>): void;
    emit<P>(intent: EmIntent<P>, payload: P): Promise<void>;
  };
  /** 流程注册 */
  flows: {
    register(name: string, flow: EmFlow): void;
    get(name: string): EmFlow | undefined;
  };
  /** 页面工厂注册（计入所有权，供导航适配器按 pageId 渲染） */
  registerPage(pageId: string, factory: PluginPageFactory): void;
  /** 消息渲染器全局注册（计入所有权） */
  registerMessageRenderer(messageType: string, renderer: MessageRenderer): void;
  /** 注册插槽渲染器（同一插槽支持多个插件有序叠加） */
  registerSlot<M = unknown>(slotId: string, renderer: SlotRenderer<M>): void;
  /** 定制动作列表 */
  customizeActions<M = unknown>(listId: string, customizer: ActionListCustomizer<M>): void;
  /** 注册收发中间件 */
  useBeforeSend(fn: (msg: Message) => Promise<Message | null> | Message | null): void;
  useAfterReceive(fn: (msg: Message) => Promise<Message | null> | Message | null): void;
  /** 派发与订阅 kit 事件 */
  emitKitEvent(name: string, payload?: unknown): void;
  onKitEvent(name: string, cb: (payload: unknown) => void): () => void;
  /** 执行命名操作 */
  run<I, O>(op: EmOp<I, O>, input: I): Promise<O>;
  /** 运行命名流程 */
  runFlow<D>(flowName: string, initialData: D): Promise<unknown>;
}

/** 插件依赖声明 */
export interface EmPluginRequires {
  /** 依赖的 kit 版本说明（如 '>=0.1.0'） */
  kitVersion?: string;
  /** 依赖的其他插件 id 列表 */
  plugins?: string[];
}

/** emkit 插件定义 */
export interface EmPlugin {
  /** 插件唯一标识（内置插件为 builtin.*） */
  readonly id: string;
  /** 插件版本号 */
  readonly version: string;
  /** 是否为 kit 内置插件（内置插件可被第三方插件替换而不报冲突） */
  readonly isBuiltin?: boolean;
  /** 依赖声明 */
  readonly requires?: EmPluginRequires;
  /** 显式声明替换的插件 id 列表 */
  readonly replaces?: string[];
  /** 安装入口：通过公开扩展点注册能力 */
  install(api: EmPluginApi): void;
  /** 登录成功生命周期回调 */
  onLogin?(userId: string): void | Promise<void>;
  /** 登出生命周期回调（如清理插件内部缓存） */
  onLogout?(): void | Promise<void>;
}
