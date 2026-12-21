import coreWebVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = [
  ...coreWebVitals,
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      // The React Native app lints itself with its own config (mobile/.eslintrc.js).
      "mobile/**",
    ],
  },
];

export default eslintConfig;
