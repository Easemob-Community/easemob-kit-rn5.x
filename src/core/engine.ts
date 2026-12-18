/**
 * src/core/engine.ts
 *
 * Core op/intent/flow engine for @emkit/react-native.
 * NOTE: This src/core directory will later be extracted into a shared
 * @emkit/core package (used by web, harmony, etc.). Keeping it here
 * for the spike to avoid premature abstraction.
 */

import React from 'react';

// ---------------------------------------------------------------------------
// Op<I, O> — a typed operation key
// ---------------------------------------------------------------------------

export interface Op<I, O> {
  readonly name: string;
  // phantom types only — never actually set at runtime
  readonly __i?: I;
  readonly __o?: O;
}

export function defineOp<I, O>(name: string): Op<I, O> {
  return { name };
}

// ---------------------------------------------------------------------------
// StepResult<T>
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

export class CancelledError extends Error {
  constructor() {
    super('Operation cancelled');
    this.name = 'CancelledError';
  }
}

// ---------------------------------------------------------------------------
// Flow — ordered list of steps, mutable by host
// ---------------------------------------------------------------------------

export interface FlowContext<C = unknown> {
  data: {
    extra?: C;
    [key: string]: unknown;
  };
}

export interface Step<C = unknown> {
  id: string;
  run: (ctx: FlowContext<C>) => Promise<StepResult<unknown>>;
}

export class Flow<C = unknown> {
  private _steps: Step<C>[] = [];

  addStep(step: Step<C>): this {
    this._steps.push(step);
    return this;
  }

  private _indexOf(stepId: string): number {
    const idx = this._steps.findIndex(s => s.id === stepId);
    if (idx === -1) throw new Error(`Step '${stepId}' not found`);
    return idx;
  }

  insertBefore(stepId: string, step: Step<C>): this {
    this._steps.splice(this._indexOf(stepId), 0, step);
    return this;
  }

  insertAfter(stepId: string, step: Step<C>): this {
    this._steps.splice(this._indexOf(stepId) + 1, 0, step);
    return this;
  }

  replace(stepId: string, step: Step<C>): this {
    this._steps[this._indexOf(stepId)] = step;
    return this;
  }

  remove(stepId: string): this {
    this._steps.splice(this._indexOf(stepId), 1);
    return this;
  }

  getSteps(): ReadonlyArray<Step<C>> {
    return [...this._steps];
  }
}

// ---------------------------------------------------------------------------
// Intent
// ---------------------------------------------------------------------------

export interface Intent<P = unknown> {
  readonly name: string;
  readonly __p?: P;
}

export function defineIntent<P>(name: string): Intent<P> {
  return { name };
}

export type IntentHandler<P> = (payload: P) => void | Promise<void>;

// ---------------------------------------------------------------------------
// Internal types for op pipeline
// ---------------------------------------------------------------------------

type OpImpl<I, O> = (input: I, ctx: { data: Record<string, unknown> }) => Promise<O>;
type Interceptor<I, O> = (input: I, next: (input: I) => Promise<O>) => Promise<O>;
type Listener<I, O> = (input: I, output: O) => void;

// ---------------------------------------------------------------------------
// Page stack delegate — set by EmkitStackHost
// ---------------------------------------------------------------------------

export interface PageEntry {
  id: string;
  element: React.ReactElement;
  /** Called by the StackHost when hardware-back or OS gesture removes this page. */
  onHardwareBack: () => void;
}

export interface StackHostDelegate {
  pushPage: (entry: PageEntry) => void;
  popPage: () => void;
  currentStackSize: () => number;
}

// ---------------------------------------------------------------------------
// KitEngine
// ---------------------------------------------------------------------------

export class KitEngine {
  private impls = new Map<string, OpImpl<unknown, unknown>>();
  private interceptors = new Map<string, Interceptor<unknown, unknown>[]>();
  private listeners = new Map<string, Listener<unknown, unknown>[]>();
  private intentHandlers = new Map<string, IntentHandler<unknown>>();
  private flowDefs = new Map<string, Flow>();
  private _pageIdCounter = 0;

  /** Set by EmkitStackHost on mount. */
  stackHost: StackHostDelegate | null = null;

  // ---- Op API ----

  register<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void {
    this.impls.set(op.name, impl as OpImpl<unknown, unknown>);
  }

  intercept<I, O>(op: Op<I, O>, fn: Interceptor<I, O>): void {
    const list = this.interceptors.get(op.name) ?? [];
    // Later registrations wrap outer: push to end, build chain in reverse
    list.push(fn as Interceptor<unknown, unknown>);
    this.interceptors.set(op.name, list);
  }

  override<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void {
    this.impls.set(op.name, impl as OpImpl<unknown, unknown>);
  }

  on<I, O>(op: Op<I, O>, listener: Listener<I, O>): void {
    const list = this.listeners.get(op.name) ?? [];
    list.push(listener as Listener<unknown, unknown>);
    this.listeners.set(op.name, list);
  }

  async run<I, O>(op: Op<I, O>, input: I): Promise<O> {
    const impl = this.impls.get(op.name);
    if (!impl) throw new Error(`No implementation for op '${op.name}'`);

    const ctx = { data: {} as Record<string, unknown> };

    // Build onion chain: later interceptors wrap outer
    const interceptorList = this.interceptors.get(op.name) ?? [];
    let chain: (i: unknown) => Promise<unknown> = async (i) => impl(i, ctx);
    for (let j = interceptorList.length - 1; j >= 0; j--) {
      const interceptor = interceptorList[j];
      const inner = chain;
      chain = (i: unknown) =>
        (interceptor as Interceptor<unknown, unknown>)(i, inner as (i: unknown) => Promise<unknown>);
    }

    const output = (await chain(input)) as O;

    for (const listener of this.listeners.get(op.name) ?? []) {
      listener(input, output);
    }

    return output;
  }

  // ---- Intent API ----

  readonly intents = {
    bind: <P>(intent: Intent<P>, handler: IntentHandler<P>): void => {
      this.intentHandlers.set(intent.name, handler as IntentHandler<unknown>);
    },
    emit: async <P>(intent: Intent<P>, payload: P): Promise<void> => {
      const handler = this.intentHandlers.get(intent.name);
      if (handler) await handler(payload);
    },
  };

  // ---- Flow API ----

  readonly flows = {
    register: (name: string, flow: Flow): void => {
      this.flowDefs.set(name, flow);
    },
    get: (name: string): Flow | undefined => this.flowDefs.get(name),
  };

  async runFlow<C = unknown>(
    flowName: string,
    initialData: Record<string, unknown> = {}
  ): Promise<StepResult<unknown>> {
    const flow = this.flowDefs.get(flowName);
    if (!flow) throw new Error(`Flow '${flowName}' not found`);

    const ctx: FlowContext<C> = { data: { ...initialData } };
    const steps = [...flow.getSteps()];
    let i = 0;

    while (i < steps.length) {
      const step = steps[i]!;
      const result = await step.run(ctx);

      if (result.type === 'ok') {
        i++;
      } else if (result.type === 'back') {
        if (i === 0) return StepResult.cancel();
        i--;
      } else {
        return StepResult.cancel();
      }
    }

    return StepResult.ok(ctx.data);
  }

  // ---- presentForResult ----

  /**
   * Push a host-supplied (or kit-supplied) page onto the kit stack and wait
   * for the user to complete or dismiss it.
   *
   * @param renderPage  Receives `complete(value)` and `goBack()` callbacks.
   *                    The page should call one of them when it finishes.
   *                    It may also call `goBack(currentDraft)` to pass a draft
   *                    value back (the second arg is optional string stored in ctx).
   */
  presentForResult<T>(
    renderPage: (
      complete: (value: T) => void,
      goBack: () => void
    ) => React.ReactElement
  ): Promise<StepResult<T>> {
    return new Promise<StepResult<T>>((resolve) => {
      let settled = false;
      const settle = (result: StepResult<T>) => {
        if (!settled) {
          settled = true;
          resolve(result);
        }
      };

      const element = renderPage(
        (value: T) => {
          this.stackHost?.popPage();
          settle(StepResult.ok(value));
        },
        () => {
          this.stackHost?.popPage();
          settle(StepResult.back() as StepResult<T>);
        }
      );

      const id = `page-${++this._pageIdCounter}`;
      this.stackHost?.pushPage({
        id,
        element,
        onHardwareBack: () => {
          // StackHost already removed us from the visual stack
          settle(StepResult.back() as StepResult<T>);
        },
      });
    });
  }

  reset(): void {
    this.impls.clear();
    this.interceptors.clear();
    this.listeners.clear();
    this.intentHandlers.clear();
    this.flowDefs.clear();
    this._pageIdCounter = 0;
    this.stackHost = null;
  }
}
