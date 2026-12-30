// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: [
      "dist/*",
      "coverage/*",
      "reports/*",
      ".stryker-tmp/*",
      "ios/*",
      "android/*",
      ".claude/**",
    ],
  },
  {
    rules: {
      // The cap on branches per function. Split the function; the gate rejects a
      // disable comment (scripts/complexity.js).
      complexity: ["error", 10],

      // Apostrophes/quotes in React Native <Text> are fine — this rule is web-only
      "react/no-unescaped-entities": "off",
    },
  },
  {
    files: ["scripts/**/*.js"],
    languageOptions: { globals: { __dirname: "readonly" } },
  },
  {
    // Jest globals for test files
    files: [
      "**/__tests__/**/*",
      "**/*.test.ts",
      "**/*.test.tsx",
      "**/*.spec.ts",
      "**/*.spec.tsx",
      "jest.setup.js",
    ],
    languageOptions: {
      globals: {
        it: "readonly",
        test: "readonly",
        expect: "readonly",
        describe: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly",
        beforeAll: "readonly",
        afterAll: "readonly",
        jest: "readonly",
      },
    },
  },
]);
