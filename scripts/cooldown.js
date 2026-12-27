#!/usr/bin/env node
/**
 * Refuses dependency versions a branch adds that are under a week old.
 *
 * Most malicious package versions are found and pulled within days of
 * publishing. A lockfile already stops surprise upgrades; this makes the
 * deliberate ones wait too. It fails closed: if the registry cannot be reached,
 * so does the check.
 *
 * An urgent security fix can go in sooner. List it in .cooldown-exceptions as
 * `name@version  reason`. A line without a reason does not count.
 */
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ROOT = path.resolve(__dirname, "..");
const LOCKFILE = "package-lock.json";
const EXCEPTIONS = ".cooldown-exceptions";
const PARALLEL = 8;

/** Every `name@version` a lockfile installs. An alias counts as the real package. */
function pins(lockfile) {
  const packages = Object.entries(JSON.parse(lockfile).packages ?? {});
  return new Set(
    packages
      .filter(([key, entry]) => key.includes("node_modules/") && !entry.link && entry.version)
      .map(([key, entry]) => `${entry.name ?? key.split("node_modules/").pop()}@${entry.version}`),
  );
}

function excused(text) {
  const listed = text
    .split("\n")
    .map((line) => line.split("#")[0].trim().split(/\s+/))
    .filter(([pin, ...reason]) => pin && reason.length > 0)
    .map(([pin]) => pin);
  return new Set(listed);
}

const tooNew = (published, now) => now - published < DAYS * MS_PER_DAY;

function git(...args) {
  try {
    return execFileSync("git", args, {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * What the branch is compared against.
 *
 * COOLDOWN_BASE wins. On a push to development, origin/development is the commit
 * itself, so its parent is the base; a pull request's merge commit works the same
 * way, since its first parent is the target branch.
 */
function baseRef() {
  if (process.env.COOLDOWN_BASE) return process.env.COOLDOWN_BASE;
  const base = git("merge-base", "HEAD", "origin/development");
  return base && base !== git("rev-parse", "HEAD") ? base : git("rev-parse", "HEAD^1");
}

async function publishedAt(pin) {
  const at = pin.lastIndexOf("@");
  const [name, version] = [pin.slice(0, at), pin.slice(at + 1)];
  const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(name)}`);
  if (!response.ok) throw new Error(`${pin}: registry answered ${response.status}`);
  const time = (await response.json()).time?.[version];
  if (!time) throw new Error(`${pin}: no publish date`);
  return new Date(time).getTime();
}

async function findYoung(added, now) {
  const queue = [...added];
  const young = [];
  const worker = async () => {
    for (let pin = queue.pop(); pin; pin = queue.pop()) {
      const published = await publishedAt(pin);
      if (tooNew(published, now))
        young.push({ pin, days: Math.floor((now - published) / MS_PER_DAY) });
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return young.sort((a, b) => a.pin.localeCompare(b.pin));
}

function addedPins(base) {
  const before = pins(git("show", `${base}:${LOCKFILE}`) ?? "{}");
  const exceptionsFile = path.join(ROOT, EXCEPTIONS);
  const allowed = excused(
    fs.existsSync(exceptionsFile) ? fs.readFileSync(exceptionsFile, "utf8") : "",
  );
  const now = pins(fs.readFileSync(path.join(ROOT, LOCKFILE), "utf8"));
  return [...now].filter((pin) => !before.has(pin) && !allowed.has(pin));
}

async function main() {
  const base = baseRef();
  if (!base) throw new Error("nothing to compare against; fetch with history (fetch-depth: 0)");

  const added = addedPins(base);
  const young = await findYoung(added, Date.now());
  for (const { pin, days } of young) {
    console.error(`cooldown: ${pin} was published ${days} days ago, under the ${DAYS}-day minimum`);
  }
  if (young.length > 0) {
    console.error(`cooldown: wait, or list each in ${EXCEPTIONS} as \`name@version  reason\``);
    return 1;
  }
  console.log(`cooldown: ${added.length} new versions, all at least ${DAYS} days old`);
  return 0;
}

module.exports = { excused, pins, tooNew };

if (require.main === module) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`cooldown: could not check publish dates (${error.message})`);
      process.exit(1);
    },
  );
}
