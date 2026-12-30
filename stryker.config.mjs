// Mutation testing: change the code, and see whether a test notices.
// What each number means and how to read survivors: docs/QUALITY_GATES.md.

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  testRunner: "jest",
  jest: { configFile: "jest.config.js" },
  coverageAnalysis: "perTest",
  // The rules, and the writes that carry them out. Screens and components are
  // left out: most of their mutants are style values no test should pin.
  mutate: [
    "utils/**/*.ts",
    "!utils/**/__tests__/**",
    // Lookup tables and client setup, with no logic to get wrong.
    "!utils/backgroundColors.ts",
    "!utils/resolveCharacterImage.ts",
    "!utils/resolveItemImage.ts",
    "!utils/supabase.ts",
  ],
  // Static mutants run at import, so each costs a full run and few are worth it.
  ignoreStatic: true,
  ignorePatterns: ["ios", "android", "dist", "coverage", "docs", "supabase", ".expo"],
  reporters: ["clear-text", "progress", "html", "json"],
  htmlReporter: { fileName: "reports/mutation/index.html" },
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  incrementalFile: "reports/mutation/incremental.json",
  // Low on purpose. Each worker is a full Jest process, and a run that takes
  // every core swaps a 16 GB laptop to a stop.
  concurrency: 3,
  timeoutMS: 15000,
  // The initial run is the whole Jest suite with per-test coverage. It took 4m58s
  // locally and timed out at Stryker's 5-minute default on the CI runner.
  dryRunTimeoutMinutes: 15,
  // Just under the weakest file, because a pull request that changes only that
  // file is scored on it alone. Raise it when that file improves.
  thresholds: { high: 95, low: 90, break: 88 },
  tempDirName: ".stryker-tmp",
};
