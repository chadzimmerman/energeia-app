#!/usr/bin/env node
/**
 * Fails when a package that ships has a license nobody has agreed to.
 *
 * Read from the lockfile, so it needs no network and no install. Development
 * tools are left out: they are never distributed with the app.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

// Permissive licenses, plus MPL-2.0, which asks only that changes to its own
// files be shared. GPL and AGPL are absent on purpose: they would reach the app.
const ALLOWED = new Set([
  "0BSD",
  "Apache-2.0",
  "BlueOak-1.0.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "CC-BY-4.0",
  "CC0-1.0",
  "ISC",
  "MIT",
  "MPL-2.0",
  "Python-2.0",
  "Unlicense",
]);

// The lockfile has no license for these. Checked by hand.
const CHECKED_BY_HAND = {
  exit: "MIT, in its LICENSE-MIT file",
};

/** Reads "(MIT OR GPL-2.0)" as either will do, and "MIT AND ISC" as both must. */
const isAllowed = (license) =>
  license
    .replace(/[()]/g, "")
    .split(" OR ")
    .some((option) => option.split(" AND ").every((id) => ALLOWED.has(id.trim())));

function problems(lockfile) {
  return Object.entries(lockfile.packages)
    .filter(([key, entry]) => key.includes("node_modules/") && !entry.dev)
    .map(([key, entry]) => ({ name: key.split("node_modules/").pop(), license: entry.license }))
    .filter(({ name, license }) => !(license ? isAllowed(license) : CHECKED_BY_HAND[name]))
    .map(({ name, license }) => `${name}: ${license ?? "no license listed"}`);
}

module.exports = { isAllowed, problems };

if (require.main === module) {
  const found = problems(JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8")));
  if (found.length > 0) {
    console.error(`licenses: not on the allowed list:\n${found.join("\n")}`);
    process.exit(1);
  }
  console.log("licenses: every shipped package is on the allowed list");
}
