/**
 * jest.setup.ts — global test setup
 * Mocks native deps needed by @react-navigation/native-stack.
 *
 * Note: jest.mock factories cannot reference out-of-scope variables
 * (they're hoisted before imports). Use require() inside factories.
 */

// react-native-screens: mock all components as passthrough
jest.mock('react-native-screens', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const React = require('react');
  const passthrough = ({ children }: { children: unknown }) => children as never;
  return {
    enableScreens: jest.fn(),
    enableFreeze: jest.fn(),
    screensEnabled: () => true,
    freezeEnabled: () => false,
    shouldUseActivityState: () => false,
    Screen: passthrough,
    NativeScreen: passthrough,
    InnerScreen: passthrough,
    ScreenContext: React.createContext({}),
    ScreenContainer: passthrough,
    NativeScreenContainer: passthrough,
    NativeScreenNavigationContainer: passthrough,
    ScreenStack: passthrough,
    ScreenStackHeaderConfig: passthrough,
    ScreenStackHeaderSubview: passthrough,
    ScreenStackHeaderLeftView: passthrough,
    ScreenStackHeaderCenterView: passthrough,
    ScreenStackHeaderRightView: passthrough,
    ScreenStackHeaderBackButtonImage: passthrough,
    ScreenStackHeaderSearchBarView: passthrough,
    FullWindowOverlay: passthrough,
    GHContext: React.createContext({}),
    NativeScreensModule: { isNativeStackAvailable: false },
    NativeSearchBar: passthrough,
    NativeSearchBarCommands: {},
    SearchBar: passthrough,
    StackPresentationTypes: {},
  };
});

// react-native-safe-area-context: return zero insets
jest.mock('react-native-safe-area-context', () => {
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  const passthrough = ({ children }: { children: unknown }) => children as never;
  return {
    SafeAreaProvider: passthrough,
    SafeAreaConsumer: ({ children }: { children: (i: typeof inset) => unknown }) =>
      children(inset) as never,
    SafeAreaView: passthrough,
    useSafeAreaInsets: () => inset,
    useSafeAreaFrame: () => frame,
    SafeAreaInsetsContext: {
      Consumer: ({ children }: { children: (i: typeof inset) => unknown }) => children(inset) as never,
    },
    SafeAreaFrameContext: {
      Consumer: ({ children }: { children: (f: typeof frame) => unknown }) => children(frame) as never,
    },
    initialWindowMetrics: { frame, insets: inset },
  };
});
