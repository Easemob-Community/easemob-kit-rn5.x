/**
 * src/components/EmkitStackHost.tsx
 *
 * Visual host for the BuiltinStackAdapter.
 * Manages an overlay stack of React elements; maps Android BackHandler to
 * the adapter's onHardwareBack callback.
 *
 * Conflict analysis with react-navigation in the host app:
 *   EmkitStackHost sits as a leaf inside the host's navigator tree. It
 *   renders absolute-positioned Views on top of its own content. The only
 *   interaction with react-navigation is BackHandler priority: RN fires
 *   listeners LIFO. Kit returns `true` (consumed) only when its stack is
 *   non-empty, so when empty the event falls through to react-navigation.
 *   Safe.
 */

import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { KitEngine } from '../core/engine';
import { BuiltinStackAdapter, BuiltinPageEntry } from '../adapters/BuiltinAdapter';

interface EmkitStackHostProps {
  kit: KitEngine;
  adapter: BuiltinStackAdapter;
  children?: React.ReactNode;
}

export default function EmkitStackHost({
  kit: _kit,
  adapter,
  children,
}: EmkitStackHostProps): React.ReactElement {
  const [stack, setStack] = useState<BuiltinPageEntry[]>([]);
  const stackRef = useRef<BuiltinPageEntry[]>([]);
  stackRef.current = stack;

  useEffect(() => {
    // Wire adapter callbacks into React state
    adapter._stackCallbacks = {
      push: (entry) => setStack(prev => [...prev, entry]),
      pop: () => setStack(prev => prev.slice(0, -1)),
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const cur = stackRef.current;
      if (cur.length > 0) {
        const top = cur[cur.length - 1]!;
        setStack(prev => prev.slice(0, -1)); // visual pop first
        top.onHardwareBack();               // then notify engine
        return true; // consumed
      }
      return false;
    });

    return () => {
      sub.remove();
      adapter._stackCallbacks = null;
    };
  }, [adapter]);

  return (
    <View style={styles.root} testID="emkit-stack-host">
      <View style={[styles.fill, { display: stack.length === 0 ? 'flex' : 'none' }]}>
        {children}
      </View>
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
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: '#fff' },
});
