/**
 * src/components/EmkitStackHost.tsx
 *
 * Kit-owned minimal stack host.
 *
 * Design note — why not react-navigation?
 * The spec requires the kit to control its own navigation so that the host
 * app does NOT need to configure any navigator for kit-internal screens.
 * react-navigation would force the host to register every kit screen in
 * their own navigator tree, creating a tight coupling.
 *
 * Conflict analysis with a host that uses react-navigation:
 * - EmkitStackHost sits *inside* the host's navigator tree as a leaf screen.
 * - It manages its own overlay stack (absolute-positioned Views on top of its
 *   content), so it never touches the host navigator's state.
 * - The only potential conflict is BackHandler priority: React Native fires
 *   BackHandler listeners in LIFO order. EmkitStackHost registers its listener
 *   when mounting and returns `true` (consumed) only when its stack is
 *   non-empty, so when the kit stack is empty the event falls through to
 *   react-navigation as normal. This is safe.
 * - If the host uses react-navigation v6+ with the usePreventRemove hook or
 *   custom back-button handling on the screen that contains EmkitStackHost,
 *   they should be aware that kit's BackHandler fires first.
 *
 * Lower pages in the kit stack are kept *mounted* (display:'flex'/'none' swap)
 * so that React state (e.g. text inputs) survives back-navigation without
 * needing serialization. Only the topmost page has display:'flex'.
 */

import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { KitEngine, PageEntry, StackHostDelegate } from '../core/engine';

interface EmkitStackHostProps {
  kit: KitEngine;
  children?: React.ReactNode;
}

export default function EmkitStackHost({
  kit,
  children,
}: EmkitStackHostProps): React.ReactElement {
  const [stack, setStack] = useState<PageEntry[]>([]);

  // We need a ref to always read the current stack inside the BackHandler
  // closure without stale captures.
  const stackRef = useRef<PageEntry[]>([]);
  stackRef.current = stack;

  useEffect(() => {
    // Register stack host delegate on the engine
    const delegate: StackHostDelegate = {
      pushPage: (entry: PageEntry) => {
        setStack(prev => [...prev, entry]);
      },
      popPage: () => {
        setStack(prev => prev.slice(0, -1));
      },
      currentStackSize: () => stackRef.current.length,
    };
    kit.stackHost = delegate;

    // Android hardware back
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        const current = stackRef.current;
        if (current.length > 0) {
          const top = current[current.length - 1]!;
          // Pop the page from the visual stack first
          setStack(prev => prev.slice(0, -1));
          // Then notify the engine/step that hardware back was pressed
          top.onHardwareBack();
          return true; // consumed — do NOT propagate to react-navigation
        }
        return false; // let host handle it
      }
    );

    return () => {
      subscription.remove();
      if (kit.stackHost === delegate) {
        kit.stackHost = null;
      }
    };
  }, [kit]);

  return (
    <View style={styles.root} testID="emkit-stack-host">
      {/* Base content — hidden when kit stack has pages */}
      <View
        style={[styles.fill, { display: stack.length === 0 ? 'flex' : 'none' }]}
      >
        {children}
      </View>

      {/* Kit stack pages — only topmost is visible; others stay mounted */}
      {stack.map((entry, index) => (
        <View
          key={entry.id}
          style={[
            styles.overlay,
            { display: index === stack.length - 1 ? 'flex' : 'none' },
          ]}
          testID={`kit-page-${entry.id}`}
        >
          {entry.element}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
  },
});
