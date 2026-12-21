/**
 * src/core/engine.ts
 *
 * emkit 核心引擎：
 * - 单例 + 流程会话表 + 导航适配层
 * - 操作（Op）注册、洋葱式拦截、替换、观察与事件派发
 * - 意图（Intent）与可编辑多步骤流程（EmFlow）
 * - 插件安装、所有权冲突检测、依赖校验与生命周期
 * - 动作扩展点、消息渲染器、插槽、收发消息中间件与主题配置
 */

import React from 'react';
import { EventNames } from '../generated/catalog';
import type { Message, User } from './models';
import type {
  ActionListCustomizer,
  EmActionItem,
  EmPlugin,
  EmPluginApi,
  MessageRenderer,
  PluginPageFactory,
  SlotRenderer,
} from './plugin';

// ---------------------------------------------------------------------------
// Op<I,O>
// ---------------------------------------------------------------------------

/** 带输入输出类型的命名操作 */
export interface EmOp<I, O> {
  readonly name: string;
  readonly __i?: I;
  readonly __o?: O;
}

/** 创建带类型的命名操作 */
export function defineOp<I, O>(name: string): EmOp<I, O> {
  return { name };
}

// ---------------------------------------------------------------------------
// StepResult / PageResult
// ---------------------------------------------------------------------------

/** 流程步骤执行结果：下一步 / 上一步 / 取消流程 */
export type StepResult<T> =
  | { type: 'ok'; value: T }
  | { type: 'back' }
  | { type: 'cancel' };

export const StepResult = {
  ok: <T>(value: T): StepResult<T> => ({ type: 'ok', value }),
  back: (): StepResult<never> => ({ type: 'back' }),
  cancel: (): StepResult<never> => ({ type: 'cancel' }),
};

/** 推入页面的显式返回包装（区分正常完成与系统返回） */
export type PageResult<T> = { type: 'ok'; value: T } | { type: 'back' };

// ---------------------------------------------------------------------------
// Intent
// ---------------------------------------------------------------------------

/** 页面交互发出的命名意图 */
export interface EmIntent<P = unknown> {
  readonly name: string;
  readonly __p?: P;
}

/** 创建带载荷类型的命名意图 */
export function defineIntent<P>(name: string): EmIntent<P> {
  return { name };
}

export type IntentHandler<P> = (payload: P) => void | Promise<void>;

// ---------------------------------------------------------------------------
// Flow 上下文与会话
// ---------------------------------------------------------------------------

/** 流程执行上下文，携带 sessionId 和强类型会话数据 */
export interface FlowContext<D> {
  readonly sessionId: string;
  data: D;
}

/** 流程会话表中的活跃会话记录 */
export interface FlowSession {
  sessionId: string;
  flowName: string;
  stepIndex: number;
  data: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// 流程步骤与 EmFlow（避免与 Flutter 内置 Flow 冲突，六端统一 EmFlow）
// ---------------------------------------------------------------------------

/** 流程步骤定义 */
export interface EmStep<D> {
  /** 步骤公开 id */
  id: string;
  /** 声明该步骤依赖的操作名称，setup 阶段用于完整性校验 */
  requiredOps?: string[];
  /** 执行步骤逻辑 */
  run(ctx: FlowContext<D>): Promise<StepResult<unknown>>;
}

/** 有序且可供宿主增删改替的步骤列表 */
export class EmFlow<D = unknown> {
  private _steps: EmStep<D>[] = [];

  /** 追加步骤 */
  addStep(step: EmStep<D>): this {
    this._steps.push(step);
    return this;
  }

  /** 查找步骤索引，找不到时直接报错 */
  private _idx(stepId: string): number {
    const i = this._steps.findIndex((s) => s.id === stepId);
    if (i === -1) throw new Error(`Step '${stepId}' not found`);
    return i;
  }

  /** 在指定步骤前插入 */
  insertBefore(stepId: string, step: EmStep<D>): this {
    this._steps.splice(this._idx(stepId), 0, step);
    return this;
  }

  /** 在指定步骤后插入 */
  insertAfter(stepId: string, step: EmStep<D>): this {
    this._steps.splice(this._idx(stepId) + 1, 0, step);
    return this;
  }

  /** 替换指定步骤 */
  replace(stepId: string, step: EmStep<D>): this {
    this._steps[this._idx(stepId)] = step;
    return this;
  }

  /** 移除指定步骤 */
  remove(stepId: string): this {
    this._steps.splice(this._idx(stepId), 1);
    return this;
  }

  /** 获取当前步骤快照 */
  getSteps(): ReadonlyArray<EmStep<D>> {
    return [...this._steps];
  }
}

// ---------------------------------------------------------------------------
// 导航适配层接口（核心层不直接依赖平台导航库）
// ---------------------------------------------------------------------------

export interface EmNavAdapter {
  /** 推入命名页面并等待显式结果（ok 或 back） */
  pushPage<T>(
    pageId: string,
    params: Record<string, unknown>,
    sessionId: string,
  ): Promise<PageResult<T>>;

  /** 流程结束时弹出属于该会话的所有页面 */
  popAllFlowPages(sessionId: string): void;
}

// ---------------------------------------------------------------------------
// 流程生命周期事件
// ---------------------------------------------------------------------------

export interface FlowCompletedEvent {
  flowName: string;
  sessionId: string;
  output: unknown;
}

export interface FlowCancelledEvent {
  flowName: string;
  sessionId: string;
}

export interface FlowFailedEvent {
  flowName: string;
  sessionId: string;
  error: Error;
}

type FlowEventMap = {
  'flow.completed': FlowCompletedEvent;
  'flow.cancelled': FlowCancelledEvent;
  'flow.failed': FlowFailedEvent;
};

type FlowEventName = keyof FlowEventMap;

// ---------------------------------------------------------------------------
// 主题与集中配置
// ---------------------------------------------------------------------------

/** 主题设计令牌（可由宿主在 setup 时一次性覆盖） */
export interface KitThemeTokens {
  primaryColor: string;
  dangerColor: string;
  backgroundColor: string;
  surfaceColor: string;
  borderColor: string;
  textPrimary: string;
  textSecondary: string;
  bubbleSelfBg: string;
  bubbleSelfText: string;
  bubblePeerBg: string;
  bubblePeerText: string;
  /** 消息气泡圆角半径（默认 14） */
  bubbleRadius: number;
}

/** 默认主题令牌（翡翠绿设计体系） */
export const DEFAULT_THEME_TOKENS: KitThemeTokens = {
  primaryColor: '#0E8A78',
  dangerColor: '#E5484D',
  backgroundColor: '#F2F5F4',
  surfaceColor: '#FFFFFF',
  borderColor: '#E4E9E7',
  textPrimary: '#16201E',
  textSecondary: '#7E8C88',
  bubbleSelfBg: '#0E8A78',
  bubbleSelfText: '#FFFFFF',
  bubblePeerBg: '#FFFFFF',
  bubblePeerText: '#16201E',
  bubbleRadius: 14,
};

/** 资料提供者：宿主批量提供昵称与头像 */
export type UserProfileProvider = (
  userIds: string[],
  groupId?: string,
) => Promise<User[]>;

/** 集中注入的 UIKit 配置 */
export interface KitConfig {
  /** 主题覆盖 */
  theme?: Partial<KitThemeTokens>;
  /** 宿主资料提供者 */
  userProvider?: UserProfileProvider;
  /** 宿主资料提供者别名（兼容 profileProvider 命名） */
  profileProvider?: UserProfileProvider;
  /** 长按菜单样式偏好：气泡或底部面板 */
  messageMenuStyle?: 'popover' | 'sheet';
  /** 会话列表交互偏好：长按或侧滑 */
  conversationActionTrigger?: 'longPress' | 'swipe';
}

// ---------------------------------------------------------------------------
// Op 管道内部类型
// ---------------------------------------------------------------------------

type OpImpl<I, O> = (input: I, ctx: { data: Record<string, unknown> }) => Promise<O>;
type Interceptor<I, O> = (input: I, next: (input: I) => Promise<O>) => Promise<O>;
type Listener<I, O> = (input: I, output: O) => void;
type MessageMiddleware = (msg: Message) => Promise<Message | null> | Message | null;

/** 生成唯一会话 ID */
function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// ---------------------------------------------------------------------------
// KitEngine — 全局单例引擎
// ---------------------------------------------------------------------------

export class KitEngine {
  /** kit 版本号 */
  static readonly VERSION = '0.3.3';

  // --- Op 注册表 ---
  private _impls = new Map<string, OpImpl<unknown, unknown>>();
  private _interceptors = new Map<string, Interceptor<unknown, unknown>[]>();
  private _listeners = new Map<string, Listener<unknown, unknown>[]>();

  // --- 所有权追踪（用于插件冲突检测） ---
  private _opOwners = new Map<string, { pluginId: string; isBuiltin: boolean }>();
  private _rendererOwners = new Map<string, { pluginId: string; isBuiltin: boolean }>();
  private _pageOwners = new Map<string, { pluginId: string; isBuiltin: boolean }>();

  // --- 已安装插件列表 ---
  private _plugins: EmPlugin[] = [];

  // --- 意图注册表 ---
  private _intentHandlers = new Map<string, IntentHandler<unknown>>();

  // --- 流程注册表 ---
  private _flows = new Map<string, EmFlow>();

  // --- 流程会话表 ---
  private _sessions = new Map<string, FlowSession>();

  // --- 流程事件监听 ---
  private _flowListeners: { [K in FlowEventName]?: Array<(e: FlowEventMap[K]) => void> } = {};

  // --- 通用 kit 事件监听 ---
  private _kitEventListeners = new Map<string, Set<(payload: unknown) => void>>();

  // --- 动作列表定制器 ---
  private _actionCustomizers = new Map<string, ActionListCustomizer<unknown>[]>();

  // --- 消息渲染器 ---
  private _messageRenderers = new Map<string, MessageRenderer>();

  // --- 插件页面工厂 ---
  private _pageFactories = new Map<string, PluginPageFactory>();

  // --- 插槽渲染器（同一插槽支持多个插件按注册顺序叠加渲染，互不覆盖） ---
  private _slots = new Map<string, SlotRenderer<unknown>[]>();

  // --- 消息收发中间件 ---
  private _beforeSendMiddlewares: MessageMiddleware[] = [];
  private _afterReceiveMiddlewares: MessageMiddleware[] = [];

  // --- 集中配置与主题 ---
  private _config: KitConfig = {};
  private _theme: KitThemeTokens = { ...DEFAULT_THEME_TOKENS };

  // --- 导航适配层 ---
  navAdapter: EmNavAdapter | null = null;

  // ---- 配置与主题 ----

  /** 一次性注入配置（可在单页覆盖） */
  configure(config: KitConfig): void {
    this._config = { ...this._config, ...config };
    if (config.theme) {
      this._theme = { ...DEFAULT_THEME_TOKENS, ...config.theme };
    }
  }

  /** 获取当前配置 */
  get config(): Readonly<KitConfig> {
    return this._config;
  }

  /** 获取当前主题令牌 */
  get theme(): Readonly<KitThemeTokens> {
    return this._theme;
  }

  /**
   * 批量拉取用户资料：
   * 优先调用宿主注入的 userProvider / profileProvider，未配置时返回空数组。
   */
  async fetchUserProfiles(userIds: string[], groupId?: string): Promise<User[]> {
    const provider = this._config.userProvider ?? this._config.profileProvider;
    const uniqueIds = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))];
    if (!provider || uniqueIds.length === 0) {
      return [];
    }
    return provider(uniqueIds, groupId);
  }

  // ---- Op API ----

  /** 注册操作实现 */
  register<I, O>(op: EmOp<I, O>, impl: OpImpl<I, O>): void {
    this._impls.set(op.name, impl as OpImpl<unknown, unknown>);
  }

  /** 洋葱式拦截操作 */
  intercept<I, O>(op: EmOp<I, O>, fn: Interceptor<I, O>): void {
    const list = this._interceptors.get(op.name) ?? [];
    list.push(fn as Interceptor<unknown, unknown>);
    this._interceptors.set(op.name, list);
  }

  /** 替换操作实现 */
  override<I, O>(op: EmOp<I, O>, impl: OpImpl<I, O>): void {
    this._impls.set(op.name, impl as OpImpl<unknown, unknown>);
  }

  /** 观察操作结果 */
  on<I, O>(op: EmOp<I, O>, listener: Listener<I, O>): void {
    const list = this._listeners.get(op.name) ?? [];
    list.push(listener as Listener<unknown, unknown>);
    this._listeners.set(op.name, list);
  }

  /** 检查某个操作是否已注册 */
  hasOp(opName: string): boolean {
    return this._impls.has(opName);
  }

  /** 执行命名操作，依次触发 op.started、拦截器链、监听与 op.finished */
  async run<I, O>(op: EmOp<I, O>, input: I): Promise<O> {
    const impl = this._impls.get(op.name);
    if (!impl) throw new Error(`No implementation for op '${op.name}'`);

    this.emitKitEvent(EventNames.opStarted, { op: op.name, input });
    try {
      const chain = this._buildChain(op.name, impl);
      const output = (await chain(input)) as O;

      for (const l of this._listeners.get(op.name) ?? []) l(input, output);
      this.emitKitEvent(EventNames.opFinished, { op: op.name, output });
      return output;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.emitKitEvent(EventNames.opFinished, {
        op: op.name,
        errorCode: errorMessage,
      });
      throw err;
    }
  }

  /** 构建洋葱拦截链：后注册的拦截器在最外层（与规范一致） */
  private _buildChain(opName: string, impl: OpImpl<unknown, unknown>) {
    const interceptors = this._interceptors.get(opName) ?? [];
    let chain: (i: unknown) => Promise<unknown> = async (i) => impl(i, { data: {} });
    for (let j = interceptors.length - 1; j >= 0; j--) {
      const inter = interceptors[j]!;
      const inner = chain;
      chain = (i) => inter(i, inner as (i: unknown) => Promise<unknown>);
    }
    return chain;
  }

  // ---- 插件管理 ----

  /**
   * 显式安装一组插件：
   * 1. 检查依赖声明（requires.plugins）
   * 2. 检查所有权冲突（两个非内置插件注册/替换同一 Op 或消息渲染器时直接报错）
   * 3. 允许替换内置插件或通过 replaces 显式声明替换
   */
  installPlugins(plugins: EmPlugin[]): void {
    const installedIds = new Set(this._plugins.map((p) => p.id));

    for (const plugin of plugins) {
      // 检查是否重复安装同一插件
      if (installedIds.has(plugin.id)) {
        throw new Error(`插件 '${plugin.id}' 已安装，请勿重复注入`);
      }

      // 校验依赖插件是否已就绪
      for (const depId of plugin.requires?.plugins ?? []) {
        if (!installedIds.has(depId)) {
          throw new Error(`插件 '${plugin.id}' 依赖未安装的插件 '${depId}'`);
        }
      }

      const replacesSet = new Set(plugin.replaces ?? []);
      const isBuiltin = Boolean(plugin.isBuiltin);

      // 构造带所有权追踪的受限 API
      const claimOpOwner = (opName: string) => {
        const existing = this._opOwners.get(opName);
        if (existing && !existing.isBuiltin && !replacesSet.has(existing.pluginId)) {
          throw new Error(
            `插件冲突：操作 '${opName}' 已被插件 '${existing.pluginId}' 拥有，插件 '${plugin.id}' 试图覆盖。如需替换请在插件中声明 replaces: ['${existing.pluginId}']`,
          );
        }
        this._opOwners.set(opName, { pluginId: plugin.id, isBuiltin });
      };

      const claimRendererOwner = (msgType: string) => {
        const existing = this._rendererOwners.get(msgType);
        if (existing && !existing.isBuiltin && !replacesSet.has(existing.pluginId)) {
          throw new Error(
            `插件冲突：消息渲染器 '${msgType}' 已被插件 '${existing.pluginId}' 拥有，插件 '${plugin.id}' 试图覆盖`,
          );
        }
        this._rendererOwners.set(msgType, { pluginId: plugin.id, isBuiltin });
      };

      const claimPageOwner = (pageId: string) => {
        const existing = this._pageOwners.get(pageId);
        if (existing && !existing.isBuiltin && !replacesSet.has(existing.pluginId)) {
          throw new Error(
            `插件冲突：页面 '${pageId}' 已被插件 '${existing.pluginId}' 拥有，插件 '${plugin.id}' 试图覆盖`,
          );
        }
        this._pageOwners.set(pageId, { pluginId: plugin.id, isBuiltin });
      };

      const api: EmPluginApi = {
        register: (op, impl) => {
          claimOpOwner(op.name);
          this.register(op, impl);
        },
        override: (op, impl) => {
          claimOpOwner(op.name);
          this.override(op, impl);
        },
        intercept: (op, fn) => this.intercept(op, fn),
        on: (op, listener) => this.on(op, listener),
        intents: {
          bind: (intent, handler) => this.intents.bind(intent, handler),
          emit: (intent, payload) => this.intents.emit(intent, payload),
        },
        flows: {
          register: (name, flow) => this.flows.register(name, flow),
          get: (name) => this.flows.get(name),
        },
        registerPage: (pageId, factory) => {
          claimPageOwner(pageId);
          this.registerPage(pageId, factory);
        },
        registerMessageRenderer: (messageType, renderer) => {
          claimRendererOwner(messageType);
          this.registerMessageRenderer(messageType, renderer);
        },
        registerSlot: (slotId, renderer) => this.registerSlot(slotId, renderer),
        customizeActions: (listId, customizer) => this.customizeActions(listId, customizer),
        useBeforeSend: (fn) => this.useBeforeSend(fn),
        useAfterReceive: (fn) => this.useAfterReceive(fn),
        emitKitEvent: (name, payload) => this.emitKitEvent(name, payload),
        onKitEvent: (name, cb) => this.onKitEvent(name, cb),
        run: (op, input) => this.run(op, input),
        runFlow: (flowName, initialData) => this.runFlow(flowName, initialData),
      };

      plugin.install(api);
      this._plugins.push(plugin);
      installedIds.add(plugin.id);
    }
  }

  /** 获取已安装插件只读列表 */
  getInstalledPlugins(): ReadonlyArray<EmPlugin> {
    return [...this._plugins];
  }

  /** 通知所有插件登录成功 */
  async notifyPluginLogin(userId: string): Promise<void> {
    for (const plugin of this._plugins) {
      if (plugin.onLogin) {
        await plugin.onLogin(userId);
      }
    }
  }

  /** 通知所有插件登出 */
  async notifyPluginLogout(): Promise<void> {
    for (const plugin of this._plugins) {
      if (plugin.onLogout) {
        await plugin.onLogout();
      }
    }
  }

  /**
   * 校验所有已注册流程步骤声明的 requiredOps 是否均已注册；
   * 缺失时直接报错，避免延迟到运行时才暴露。
   */
  validateRequiredOps(): void {
    const missing: string[] = [];
    for (const [flowName, flow] of this._flows.entries()) {
      for (const step of flow.getSteps()) {
        for (const opName of step.requiredOps ?? []) {
          if (!this._impls.has(opName)) {
            missing.push(`${flowName}.${step.id} -> ${opName}`);
          }
        }
      }
    }
    if (missing.length > 0) {
      throw new Error(`存在未注册的流程依赖操作：${missing.join(', ')}`);
    }
  }

  // ---- 动作列表、消息渲染器与插槽扩展点 ----

  /** 注册动作列表定制函数（后注册的后执行） */
  customizeActions<M = unknown>(listId: string, customizer: ActionListCustomizer<M>): void {
    const list = this._actionCustomizers.get(listId) ?? [];
    list.push(customizer as ActionListCustomizer<unknown>);
    this._actionCustomizers.set(listId, list);
  }

  /** 解析最终动作列表（过滤掉 visible === false 的项） */
  resolveActions<M = unknown>(
    listId: string,
    model: M,
    defaults: EmActionItem[],
    pageId?: string,
  ): EmActionItem[] {
    let items = [...defaults];
    for (const fn of this._actionCustomizers.get(listId) ?? []) {
      items = fn({ engine: this, pageId }, model, items);
    }
    return items.filter((item) => item.visible !== false);
  }

  /** 全局注册消息渲染器 */
  registerMessageRenderer(messageType: string, renderer: MessageRenderer): void {
    this._messageRenderers.set(messageType, renderer);
  }

  /** 获取指定消息类型的自定义渲染器 */
  getMessageRenderer(messageType: string): MessageRenderer | undefined {
    return this._messageRenderers.get(messageType);
  }

  /** 全局注册页面工厂（供内置或外部插件扩展命名页面） */
  registerPage(pageId: string, factory: PluginPageFactory): void {
    this._pageFactories.set(pageId, factory);
  }

  /** 获取指定页面 ID 注册的页面工厂 */
  getPageFactory(pageId: string): PluginPageFactory | undefined {
    return this._pageFactories.get(pageId);
  }

  /** 注册全局插槽渲染器（同一插槽允许多个插件依次挂载，按注册顺序叠加渲染） */
  registerSlot<M = unknown>(slotId: string, renderer: SlotRenderer<M>): void {
    const list = this._slots.get(slotId) ?? [];
    list.push(renderer as SlotRenderer<unknown>);
    this._slots.set(slotId, list);
  }

  /** 渲染指定插槽，支持多渲染器有序叠加；全部返回空时回退到默认渲染 */
  renderSlot<M = unknown>(
    slotId: string,
    model: M,
    defaultRender?: () => React.ReactElement | null,
  ): React.ReactElement | null {
    const renderers = this._slots.get(slotId);
    if (!renderers || renderers.length === 0) {
      return defaultRender ? defaultRender() : null;
    }
    // 收集所有返回非空元素的渲染器输出
    const elements: React.ReactElement[] = [];
    for (let i = 0; i < renderers.length; i++) {
      const fn = renderers[i]!;
      const el = fn({ engine: this }, model, defaultRender);
      if (el !== null && el !== undefined) {
        elements.push(React.cloneElement(el, { key: el.key ?? `${slotId}-${i}` }));
      }
    }
    if (elements.length === 0) {
      return defaultRender ? defaultRender() : null;
    }
    if (elements.length === 1) {
      return elements[0]!;
    }
    return React.createElement(React.Fragment, null, ...elements);
  }

  // ---- 消息收发中间件管道 ----

  /** 添加发送前中间件（返回 null 表示取消发送） */
  useBeforeSend(fn: MessageMiddleware): void {
    this._beforeSendMiddlewares.push(fn);
  }

  /** 添加接收后中间件（返回 null 表示过滤该消息） */
  useAfterReceive(fn: MessageMiddleware): void {
    this._afterReceiveMiddlewares.push(fn);
  }

  /** 执行发送前中间件管道 */
  async runBeforeSend(message: Message): Promise<Message | null> {
    let current: Message | null = message;
    for (const fn of this._beforeSendMiddlewares) {
      if (!current) return null;
      current = await fn(current);
    }
    return current;
  }

  /** 执行接收后中间件管道 */
  async runAfterReceive(message: Message): Promise<Message | null> {
    let current: Message | null = message;
    for (const fn of this._afterReceiveMiddlewares) {
      if (!current) return null;
      current = await fn(current);
    }
    return current;
  }

  // ---- Intent API ----

  readonly intents = {
    bind: <P>(intent: EmIntent<P>, handler: IntentHandler<P>): void => {
      this._intentHandlers.set(intent.name, handler as IntentHandler<unknown>);
    },
    emit: async <P>(intent: EmIntent<P>, payload: P): Promise<void> => {
      const h = this._intentHandlers.get(intent.name);
      if (h) await h(payload);
    },
  };

  // ---- Flow API ----

  readonly flows = {
    register: (name: string, flow: EmFlow): void => {
      this._flows.set(name, flow);
    },
    get: (name: string): EmFlow | undefined => this._flows.get(name),
  };

  // ---- Session API ----

  /** 获取当前流程会话 */
  getSession(sessionId: string): FlowSession | undefined {
    return this._sessions.get(sessionId);
  }

  /** 增量写入流程会话数据（用于返回时保留草稿） */
  updateSessionData(sessionId: string, patch: Record<string, unknown>): void {
    const s = this._sessions.get(sessionId);
    if (s) Object.assign(s.data, patch);
  }

  /** 当前活跃流程会话数量 */
  get activeSessionCount(): number {
    return this._sessions.size;
  }

  // ---- presentPage ----

  /** 通过导航适配层推入命名页面并等待结果 */
  presentPage<T>(
    pageId: string,
    params: Record<string, unknown>,
    sessionId: string,
  ): Promise<PageResult<T>> {
    if (!this.navAdapter) throw new Error('No navAdapter set on kit');
    return this.navAdapter.pushPage<T>(pageId, params, sessionId);
  }

  // ---- Flow 执行器 ----

  /** 运行指定流程，返回最终 StepResult，同时发出流程结束事件 */
  async runFlow<D>(flowName: string, initialData: D): Promise<StepResult<unknown>> {
    const flow = this._flows.get(flowName);
    if (!flow) throw new Error(`Flow '${flowName}' not found`);

    const sessionId = uid();
    const session: FlowSession = {
      sessionId,
      flowName,
      stepIndex: 0,
      data: { ...(initialData as Record<string, unknown>) },
    };
    this._sessions.set(sessionId, session);

    const ctx: FlowContext<D> = { sessionId, data: session.data as D };
    const steps = [...flow.getSteps()];

    try {
      let i = 0;
      while (i < steps.length) {
        session.stepIndex = i;
        const step = steps[i]!;
        const result = await step.run(ctx);

        if (result.type === 'ok') {
          i++;
        } else if (result.type === 'back') {
          if (i === 0) {
            this._endSession(sessionId, 'cancel', flowName);
            return StepResult.cancel();
          }
          i--;
        } else {
          this._endSession(sessionId, 'cancel', flowName);
          return StepResult.cancel();
        }
      }

      const output = { ...session.data };
      this._endSession(sessionId, 'complete', flowName, output);
      return StepResult.ok(output);
    } catch (err) {
      this._endSession(sessionId, 'fail', flowName, undefined, err as Error);
      return StepResult.cancel();
    }
  }

  private _endSession(
    sessionId: string,
    outcome: 'complete' | 'cancel' | 'fail',
    flowName: string,
    output?: unknown,
    error?: Error,
  ): void {
    this._sessions.delete(sessionId);
    this.navAdapter?.popAllFlowPages(sessionId);

    if (outcome === 'complete') {
      this._emitFlowEvent('flow.completed', { flowName, sessionId, output });
      this.emitKitEvent(EventNames.flowCompleted, { flow: flowName, sessionId, output });
    } else if (outcome === 'cancel') {
      this._emitFlowEvent('flow.cancelled', { flowName, sessionId });
      this.emitKitEvent(EventNames.flowCancelled, { flow: flowName, sessionId });
    } else {
      const err = error ?? new Error('Unknown flow error');
      this._emitFlowEvent('flow.failed', { flowName, sessionId, error: err });
      this.emitKitEvent(EventNames.flowFailed, {
        flow: flowName,
        sessionId,
        errorCode: err.name || 'FLOW_ERROR',
        errorMessage: err.message,
      });
    }
  }

  // ---- Flow 事件 API ----

  onFlowEvent<K extends FlowEventName>(name: K, listener: (e: FlowEventMap[K]) => void): void {
    if (!this._flowListeners[name]) this._flowListeners[name] = [] as never;
    (this._flowListeners[name] as Array<(e: FlowEventMap[K]) => void>).push(listener);
  }

  private _emitFlowEvent<K extends FlowEventName>(name: K, event: FlowEventMap[K]): void {
    for (const l of this._flowListeners[name] ?? []) l(event as never);
  }

  // ---- 通用 kit 事件 API ----

  /** 发出命名 kit 事件（如 connection.changed、feature.unavailable、feedback 等） */
  emitKitEvent(name: string, payload: unknown = {}): void {
    for (const cb of this._kitEventListeners.get(name) ?? []) {
      cb(payload);
    }
  }

  /** 订阅命名 kit 事件，返回取消订阅函数（登出时不清空宿主监听） */
  onKitEvent(name: string, cb: (payload: unknown) => void): () => void {
    if (!this._kitEventListeners.has(name)) {
      this._kitEventListeners.set(name, new Set());
    }
    this._kitEventListeners.get(name)!.add(cb);
    return () => this._kitEventListeners.get(name)?.delete(cb);
  }

  /** 快捷发出“后续期功能暂未开放”事件 */
  emitFeatureUnavailable(feature: string): void {
    this.emitKitEvent(EventNames.featureUnavailable, { feature });
  }

  // ---- 重置（仅测试用） ----

  reset(): void {
    this._impls.clear();
    this._interceptors.clear();
    this._listeners.clear();
    this._opOwners.clear();
    this._rendererOwners.clear();
    this._pageOwners.clear();
    this._plugins = [];
    this._intentHandlers.clear();
    this._flows.clear();
    this._sessions.clear();
    this._flowListeners = {};
    this._kitEventListeners.clear();
    this._actionCustomizers.clear();
    this._messageRenderers.clear();
    this._pageFactories.clear();
    this._slots.clear();
    this._beforeSendMiddlewares = [];
    this._afterReceiveMiddlewares = [];
    this._config = {};
    this._theme = { ...DEFAULT_THEME_TOKENS };
    this.navAdapter = null;
  }
}
