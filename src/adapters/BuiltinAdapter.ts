/**
 * src/adapters/BuiltinAdapter.ts
 *
 * Kit-owned stack adapter: manages an overlay stack of React elements inside
 * EmkitStackHost. Android hardware back is wired via BackHandler.
 *
 * Page registry: host (or kit itself) calls `builtinAdapter.registerPage(id, factory)`.
 * The factory receives params + PageCallbacks, returns a ReactElement.
 */

import React from 'react';
import { EmNavAdapter, PageResult } from '../core/engine';

export interface PageCallbacks<T> {
  complete: (value: T) => void;
  back: () => void;
}

export type PageFactory = <T>(
  params: Record<string, unknown>,
  callbacks: PageCallbacks<T>,
  sessionId: string,
) => React.ReactElement;

export interface BuiltinPageEntry {
  id: string;
  element: React.ReactElement;
  sessionId: string;
  /** Called by EmkitStackHost when hardware-back pops this page. */
  onHardwareBack: () => void;
}

export class BuiltinStackAdapter implements EmNavAdapter {
  private _factories = new Map<string, PageFactory>();
  /** 可选兜底页面解析器（如从 KitEngine 读取外部插件注册的页面工厂） */
  private _fallbackResolver: ((pageId: string) => PageFactory | undefined) | null = null;

  /** Stateful stack — set by EmkitStackHost when it mounts. */
  _stackCallbacks: {
    push: (entry: BuiltinPageEntry) => void;
    pop: () => void;
  } | null = null;

  registerPage(pageId: string, factory: PageFactory): void {
    this._factories.set(pageId, factory);
  }

  /** 设置兜底页面工厂解析器（外部插件通过 api.registerPage 注册的页面可自动生效） */
  setFallbackResolver(resolver: (pageId: string) => PageFactory | undefined): void {
    this._fallbackResolver = resolver;
  }

  pushPage<T>(
    pageId: string,
    params: Record<string, unknown>,
    sessionId: string,
  ): Promise<PageResult<T>> {
    const factory = this._factories.get(pageId) ?? this._fallbackResolver?.(pageId);
    if (!factory) throw new Error(`BuiltinAdapter: page '${pageId}' not registered`);

    return new Promise<PageResult<T>>((resolve) => {
      let settled = false;
      const settle = (r: PageResult<T>) => {
        if (!settled) {
          settled = true;
          resolve(r);
        }
      };

      const callbacks: PageCallbacks<T> = {
        complete: (value: T) => {
          this._stackCallbacks?.pop();
          settle({ type: 'ok', value });
        },
        back: () => {
          this._stackCallbacks?.pop();
          settle({ type: 'back' });
        },
      };

      const element = factory<T>(params, callbacks, sessionId);

      const entryId = `page-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      this._stackCallbacks?.push({
        id: entryId,
        element,
        sessionId,
        onHardwareBack: () => {
          // StackHost already removed the page visually; just settle
          settle({ type: 'back' });
        },
      });
    });
  }

  popAllFlowPages(_sessionId: string): void {
    // Model A: each step pops its own page when complete/back.
    // No-op here — if the flow is cancelled after a page is still on the stack,
    // the BackHandler path already popped it.
  }
}
