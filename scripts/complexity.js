#!/usr/bin/env node
/**
 * Fails on any function over the complexity cap, whatever the code says about it.
 *
 * `npm run lint` enforces the cap too, but ESLint lets a file switch a rule off
 * with a comment, and the config can raise or ignore it. This run takes neither:
 * inline comments are inert, the cap is set here, and a tracked source file that
 * ESLint is told to skip is a failure.
 */
const { execFileSync } = require("child_process");
const path = require("path");
const { ESLint } = require("eslint");

const CAP = 10;
const ROOT = path.resolve(__dirname, "..");
const SOURCE = /\.(js|jsx|ts|tsx|mjs|cjs)$/;

const createLinter = () =>
  new ESLint({
    cwd: ROOT,
    allowInlineConfig: false,
    overrideConfig: { rules: { complexity: ["error", CAP] } },
    ruleFilter: ({ ruleId }) => ruleId === "complexity",
  });

/** One line per problem. A file ESLint could not parse or skipped counts as one. */
const describe = (results) =>
  results.flatMap(({ filePath, messages }) =>
    messages.map(({ line = 1, message }) => `${path.relative(ROOT, filePath)}:${line}  ${message}`),
  );

/** Tracked and new files, because the gate runs before a commit. */
const sourceFiles = () =>
  execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--deduplicate"], {
    cwd: ROOT,
    encoding: "utf8",
  })
    .split("\n")
    .filter((file) => SOURCE.test(file));

async function main() {
  const files = sourceFiles();
  const problems = describe(await createLinter().lintFiles(files));
  if (problems.length > 0) {
    console.error(`complexity: ${problems.length} over the cap of ${CAP}. Split the function.`);
    console.error(problems.join("\n"));
    return 1;
  }
  console.log(`complexity: ${files.length} files, no function over ${CAP}`);
  return 0;
}

module.exports = { CAP, createLinter, describe };

if (require.main === module) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`complexity: could not run (${error.message})`);
      process.exit(1);
    },
  );
}
