module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // A falsy string or number left of && renders as a bare text node,
    // which React Native rejects outside <Text>.
    'react/jsx-no-leaked-render': ['error', { validStrategies: ['ternary', 'coerce'] }],
  },
  ignorePatterns: ['ios/Pods/**', 'ios/build/**', 'node_modules/**', 'coverage/**', 'vendor/**'],
  overrides: [
    {
      files: ['jest.setup.js', 'jest.config.js', 'babel.config.js', 'metro.config.js', '.eslintrc.js'],
      env: { jest: true, node: true },
    },
  ],
};
