/**
 * src/core/engine.ts
 *
 * Kit singleton + session table + navigation adapter layer.
 *
 * NOTE: src/core will later be extracted to a shared @emkit/core package
 * consumed by web, harmony, and other platforms.
 *
 * Naming: Flow → EmFlow to avoid colliding with Flutter's built-in `Flow`
 * widget. All six platforms use this name.
 */

import React from 'react';

// ---------------------------------------------------------------------------
// Op<I,O>
// ---------------------------------------------------------------------------

export interface EmOp<I, O> {
  readonly name: string;
  readonly __i?: I; // phantom
  readonly __o?: O; // phantom
}

export function defineOp<I, O>(name: string): EmOp<I, O> {
  return { name };
}

// ---------------------------------------------------------------------------
// StepResult / PageResult
// ---------------------------------------------------------------------------

export type StepResult<T> =
  | { type: 'ok'; value: T }
  | { type: 'back' }
  | { type: 'cancel' };

export const StepResult = {
  ok: <T>(value: T): StepResult<T> => ({ type: 'ok', value }),
  back: (): StepResult<never> => ({ type: 'back' }),
  cancel: (): StepResult<never> => ({ type: 'cancel' }),
};

/** Result of a pushed page (never carries cancel — that's a flow-level concept). */
export type PageResult<T> = { type: 'ok'; value: T } | { type: 'back' };

// ---------------------------------------------------------------------------
// Intent
// ---------------------------------------------------------------------------

export interface EmIntent<P = unknown> {
  readonly name: string;
  readonly __p?: P;
}

export function defineIntent<P>(name: string): EmIntent<P> {
  return { name };
}

export type IntentHandler<P> = (payload: P) => void | Promise<void>;

// ---------------------------------------------------------------------------
// Flow context and session
// ---------------------------------------------------------------------------

export interface FlowContext<D> {
  readonly sessionId: string;
  data: D;
}

/** Live record kept in the session table while a flow runs. */
export interface FlowSession {
  sessionId: string;
  flowName: string;
  stepIndex: number;
  data: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Flow step and EmFlow
// ---------------------------------------------------------------------------

export interface EmStep<D> {
  id: string;
  run(ctx: FlowContext<D>): Promise<StepResult<unknown>>;
}

/** Ordered, host-editable list of steps. Renamed from Flow (conflicts with Flutter). */
export class EmFlow<D = unknown> {
  private _steps: EmStep<D>[] = [];

  addStep(step: EmStep<D>): this {
    this._steps.push(step);
    return this;
  }

  private _idx(stepId: string) {
    const i = this._steps.findIndex(s => s.id === stepId);
    if (i === -1) throw new Error(`Step '${stepId}' not found`);
    return i;
  }

  insertBefore(stepId: string, step: EmStep<D>): this {
    this._steps.splice(this._idx(stepId), 0, step);
    return this;
  }

  insertAfter(stepId: string, step: EmStep<D>): this {
    this._steps.splice(this._idx(stepId) + 1, 0, step);
    return this;
  }

  replace(stepId: string, step: EmStep<D>): this {
    this._steps[this._idx(stepId)] = step;
    return this;
  }

  remove(stepId: string): this {
    this._steps.splice(this._idx(stepId), 1);
    return this;
  }

  getSteps(): ReadonlyArray<EmStep<D>> {
    return [...this._steps];
  }
}

// ---------------------------------------------------------------------------
// Navigation adapter interface
// Core logic never imports platform navigation APIs — only EmNavAdapter.
// ---------------------------------------------------------------------------

export interface EmNavAdapter {
  /**
   * Push a named page and await user result.
   * params carry typed data for the page (no function values for RN adapter).
   */
  pushPage<T>(pageId: string, params: Record<string, unknown>, sessionId: string): Promise<PageResult<T>>;

  /**
   * Pop all pages belonging to this session from the visual stack.
   * Called after flow completes, cancels, or fails.
   */
  popAllFlowPages(sessionId: string): void;
}

// ---------------------------------------------------------------------------
// Flow lifecycle events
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
// Op pipeline internals
// ---------------------------------------------------------------------------

type OpImpl<I, O> = (input: I, ctx: { data: Record<string, unknown> }) => Promise<O>;
type Interceptor<I, O> = (input: I, next: (input: I) => Promise<O>) => Promise<O>;
type Listener<I, O> = (input: I, output: O) => void;

function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// ---------------------------------------------------------------------------
// KitEngine — the global singleton
// ---------------------------------------------------------------------------

export class KitEngine {
  // --- Op registry ---
  private _impls = new Map<string, OpImpl<unknown, unknown>>();
  private _interceptors = new Map<string, Interceptor<unknown, unknown>[]>();
  private _listeners = new Map<string, Listener<unknown, unknown>[]>();

  // --- Intent registry ---
  private _intentHandlers = new Map<string, IntentHandler<unknown>>();

  // --- Flow registry ---
  private _flows = new Map<string, EmFlow>();

  // --- Session table ---
  private _sessions = new Map<string, FlowSession>();

  // --- Flow event listeners ---
  private _flowListeners: { [K in FlowEventName]?: Array<(e: FlowEventMap[K]) => void> } = {};

  // --- Navigation adapter (set by host / test setup) ---
  navAdapter: EmNavAdapter | null = null;

  // ---- Op API ----

  register<I, O>(op: EmOp<I, O>, impl: OpImpl<I, O>): void {
    this._impls.set(op.name, impl as OpImpl<unknown, unknown>);
  }

  intercept<I, O>(op: EmOp<I, O>, fn: Interceptor<I, O>): void {
    const list = this._interceptors.get(op.name) ?? [];
    list.push(fn as Interceptor<unknown, unknown>);
    this._interceptors.set(op.name, list);
  }

  override<I, O>(op: EmOp<I, O>, impl: OpImpl<I, O>): void {
    this._impls.set(op.name, impl as OpImpl<unknown, unknown>);
  }

  on<I, O>(op: EmOp<I, O>, listener: Listener<I, O>): void {
    const list = this._listeners.get(op.name) ?? [];
    list.push(listener as Listener<unknown, unknown>);
    this._listeners.set(op.name, list);
  }

  async run<I, O>(op: EmOp<I, O>, input: I): Promise<O> {
    const impl = this._impls.get(op.name);
    if (!impl) throw new Error(`No implementation for op '${op.name}'`);

    const ctx = { data: {} as Record<string, unknown> };
    const chain = this._buildChain(op.name, impl);
    const output = (await chain(input)) as O;

    for (const l of this._listeners.get(op.name) ?? []) l(input, output);
    return output;
  }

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

  // ---- Session API (readable by pages/adapters) ----

  getSession(sessionId: string): FlowSession | undefined {
    return this._sessions.get(sessionId);
  }

  updateSessionData(sessionId: string, patch: Record<string, unknown>): void {
    const s = this._sessions.get(sessionId);
    if (s) Object.assign(s.data, patch);
  }

  get activeSessionCount(): number {
    return this._sessions.size;
  }

  // ---- presentPage ----

  presentPage<T>(
    pageId: string,
    params: Record<string, unknown>,
    sessionId: string
  ): Promise<PageResult<T>> {
    if (!this.navAdapter) throw new Error('No navAdapter set on kit');
    return this.navAdapter.pushPage<T>(pageId, params, sessionId);
  }

  // ---- Flow runner ----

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
      // Don't re-throw — flow.failed is emitted and callers (intents.emit) don't await result
      return StepResult.cancel();
    }
  }

  private _endSession(
    sessionId: string,
    outcome: 'complete' | 'cancel' | 'fail',
    flowName: string,
    output?: unknown,
    error?: Error
  ): void {
    this._sessions.delete(sessionId);
    this.navAdapter?.popAllFlowPages(sessionId);

    if (outcome === 'complete') {
      this._emitFlowEvent('flow.completed', { flowName, sessionId, output });
    } else if (outcome === 'cancel') {
      this._emitFlowEvent('flow.cancelled', { flowName, sessionId });
    } else {
      this._emitFlowEvent('flow.failed', { flowName, sessionId, error: error! });
    }
  }

  // ---- Flow event API ----

  onFlowEvent<K extends FlowEventName>(name: K, listener: (e: FlowEventMap[K]) => void): void {
    if (!this._flowListeners[name]) this._flowListeners[name] = [] as never;
    (this._flowListeners[name] as Array<(e: FlowEventMap[K]) => void>).push(listener);
  }

  private _emitFlowEvent<K extends FlowEventName>(name: K, event: FlowEventMap[K]): void {
    for (const l of this._flowListeners[name] ?? []) l(event as never);
  }

  // ---- Generic kit event API (connection.changed, auth.tokenWillExpire, …) ----

  private _kitEventListeners = new Map<string, Set<(payload: unknown) => void>>();

  /**
   * Emit a named kit event to all registered listeners.
   * Called by the SDK adapter when connection state changes etc.
   */
  emitKitEvent(name: string, payload: unknown = {}): void {
    for (const cb of this._kitEventListeners.get(name) ?? []) {
      cb(payload);
    }
  }

  /**
   * Subscribe to a named kit event. Returns an unsubscribe function.
   */
  onKitEvent(name: string, cb: (payload: unknown) => void): () => void {
    if (!this._kitEventListeners.has(name)) {
      this._kitEventListeners.set(name, new Set());
    }
    this._kitEventListeners.get(name)!.add(cb);
    return () => this._kitEventListeners.get(name)?.delete(cb);
  }

  // ---- Reset (for tests) ----

  reset(): void {
    this._impls.clear();
    this._interceptors.clear();
    this._listeners.clear();
    this._intentHandlers.clear();
    this._flows.clear();
    this._sessions.clear();
    this._flowListeners = {};
    this._kitEventListeners.clear();
    this.navAdapter = null;
  }
}
