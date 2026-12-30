#!/usr/bin/env node
/**
 * The checks CI runs, runnable on a laptop.
 *
 *   npm run gate               everything
 *   npm run gate -- --fast     without the ones that need the network
 *   npm run gate -- lint test  just those
 *
 * Every check runs even after one fails, so one run shows all there is to fix.
 */
const { execFileSync, spawnSync } = require("child_process");

const CHECKS = [
  { name: "format", script: "format:check" },
  { name: "lint", script: "lint" },
  { name: "typecheck", script: "typecheck" },
  { name: "complexity", script: "complexity" },
  { name: "licenses", script: "licenses" },
  { name: "test", script: "test:coverage" },
  { name: "audit", script: "audit", needsNetwork: true },
  { name: "cooldown", script: "cooldown", needsNetwork: true },
];

function selectChecks(args) {
  const names = args.filter((arg) => arg !== "--fast");
  const unknown = names.filter((name) => !CHECKS.some((check) => check.name === name));
  if (unknown.length > 0) throw new Error(`no such check: ${unknown.join(", ")}`);
  if (names.length > 0) return CHECKS.filter((check) => names.includes(check.name));
  return CHECKS.filter((check) => !(args.includes("--fast") && check.needsNetwork));
}

function run({ name, script }) {
  console.log(`\n── gate: ${name} ──`);
  const start = Date.now();
  const passed = spawnSync("npm", ["run", "--silent", script], { stdio: "inherit" }).status === 0;
  return { name, passed, seconds: Math.round((Date.now() - start) / 1000) };
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

function main(args) {
  const results = selectChecks(args).map(run);
  const isDirty = git("status", "--porcelain") !== "";
  const commit = `${git("rev-parse", "--short", "HEAD")}${isDirty ? " plus uncommitted changes" : ""}`;

  console.log(`\nGate at ${commit}:`);
  for (const { name, passed, seconds } of results) {
    console.log(`- ${name}: ${passed ? "passed" : "FAILED"} (${seconds}s)`);
  }
  return results.every((result) => result.passed) ? 0 : 1;
}

module.exports = { CHECKS, selectChecks };

if (require.main === module) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (error) {
    console.error(`gate: ${error.message}`);
    process.exit(2);
  }
}
