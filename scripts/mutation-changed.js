#!/usr/bin/env node
/**
 * Mutation testing for only the files a branch changes.
 *
 * The full run takes minutes; a pull request usually touches one or two of these
 * files. Which files are worth mutating is decided once, in stryker.config.mjs.
 */
const { execFileSync, spawnSync } = require("child_process");
const path = require("path");

/** The changed files Stryker is configured to mutate. */
function mutable(changed, patterns, matches) {
  const excluded = patterns.filter((p) => p.startsWith("!")).map((p) => p.slice(1));
  const included = patterns.filter((p) => !p.startsWith("!"));
  const hits = (file, list) => list.some((pattern) => matches(file, pattern));
  return changed.filter((file) => hits(file, included) && !hits(file, excluded));
}

async function main() {
  const base = process.env.MUTATION_BASE ?? "origin/development";
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
  const changed = git("diff", "--name-only", "--diff-filter=d", `${base}...HEAD`).split("\n");

  const { default: config } = await import("../stryker.config.mjs");
  const files = mutable(changed, config.mutate, path.matchesGlob);
  if (files.length === 0) {
    console.log("mutation: this branch changes nothing that is mutation tested");
    return 0;
  }
  console.log(`mutation: ${files.join(", ")}`);
  const stryker = path.resolve(__dirname, "../node_modules/.bin/stryker");
  const args = ["run", "--mutate", files.join(",")];
  return spawnSync(stryker, args, { stdio: "inherit" }).status ?? 1;
}

module.exports = { mutable };

if (require.main === module) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`mutation: ${error.message}`);
      process.exit(1);
    },
  );
}
