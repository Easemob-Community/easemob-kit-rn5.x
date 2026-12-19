const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const path = require('path');

const exampleDir = __dirname;
const kitRoot = path.resolve(exampleDir, '..');

/**
 * Metro config for the spike example app.
 *
 * The kit (@emkit/react-native) is linked via file:../ so Metro needs to:
 * 1. Watch the kit root directory (watchFolders)
 * 2. Resolve react, react-native, react-native-chat-sdk to THIS example's
 *    node_modules (extraNodeModules) so only one copy is loaded even when
 *    kit's src files are processed.
 * 3. blockList prevents the kit's own node_modules copy of react-native-chat-sdk
 *    from being bundled (ensures only one Factory singleton).
 */
const config = {
  watchFolders: [kitRoot],
  resolver: {
    blockList: [
      // Prevent kit's own react-native-chat-sdk from being bundled.
      // All react-native-chat-sdk imports go through extraNodeModules instead.
      new RegExp(
        `${kitRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/node_modules/react-native-chat-sdk/.*`,
      ),
      // Also block kit's react and react-native to avoid duplicate copies.
      new RegExp(
        `${kitRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/node_modules/react/.*`,
      ),
      new RegExp(
        `${kitRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/node_modules/react-native/.*`,
      ),
    ],
    extraNodeModules: {
      'react': path.resolve(exampleDir, 'node_modules/react'),
      'react-native': path.resolve(exampleDir, 'node_modules/react-native'),
      'react-native-chat-sdk': path.resolve(exampleDir, 'node_modules/react-native-chat-sdk'),
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
