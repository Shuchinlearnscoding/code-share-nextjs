const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      // A falsy string or number left of && renders as a bare text node,
      // which React Native rejects outside <Text>.
      'react/jsx-no-leaked-render': ['error', { validStrategies: ['ternary', 'coerce'] }],
    },
  },
  {
    ignores: ['dist/**', '.expo/**', 'node_modules/**'],
  },
]);
