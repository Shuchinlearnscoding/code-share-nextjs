const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The app imports the website's dependency-free helpers from ../lib (see the
// @shared alias in tsconfig.json) so search and category behaviour stay in
// step with the site. Only that folder is watched, not the Next.js app.
config.watchFolders = [...(config.watchFolders || []), path.resolve(__dirname, '../lib')];

module.exports = config;
