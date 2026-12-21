const path = require('path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  // The app imports the website's dependency-free helpers from ../lib (see the
  // @shared alias in tsconfig.json) so search and category behaviour stay in
  // step with the site. Only that folder is watched, not the Next.js app.
  watchFolders: [path.resolve(__dirname, '../lib')],
  resolver: {
    extraNodeModules: {
      '@shared': path.resolve(__dirname, '../lib'),
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
