// A gate that cannot fail is worse than none, so each one is shown something it
// has to reject.
const { execFileSync } = require("child_process");
const path = require("path");
const { CAP } = require("../complexity");
const { excused, pins, tooNew } = require("../cooldown");
const { selectChecks } = require("../gate");
const { isAllowed, problems } = require("../licenses");
const { mutable } = require("../mutation-changed");

/** A function with `branches` ifs, so its complexity is one more than that. */
const branchy = (branches, prefix = "") =>
  `${prefix}export function f(x) {\n${"  if (x) x += 1;\n".repeat(branches)}  return x;\n}\n`;

// ESLint loads its config with import(), which Jest's sandbox does not support,
// so it runs in a Node process of its own.
const LINT = `
  const { createLinter, describe } = require("./scripts/complexity");
  createLinter()
    .lintText(process.argv[1], { filePath: "utils/example.ts" })
    .then((results) => console.log(JSON.stringify(describe(results))));
`;
const complexityProblems = (code) =>
  JSON.parse(
    execFileSync(process.execPath, ["-e", LINT, code], {
      cwd: path.resolve(__dirname, "../.."),
      encoding: "utf8",
    }),
  );

describe("complexity", () => {
  it("allows a function at the cap and rejects one over it", () => {
    expect(complexityProblems(branchy(CAP - 1))).toEqual([]);
    expect(complexityProblems(branchy(CAP))).toEqual([
      expect.stringMatching(/^utils\/example\.ts:1 .*complexity of 11/),
    ]);
  });

  it.each([
    "/* eslint-disable */\n",
    "/* eslint-disable complexity */\n",
    "/* eslint complexity: off */\n",
    "// eslint-disable-next-line complexity\n",
  ])("is not switched off by %j", (comment) => {
    expect(complexityProblems(branchy(CAP, comment))).toHaveLength(1);
  });

  it("reports a file it could not parse", () => {
    expect(complexityProblems("export function {")).toHaveLength(1);
  });
});

describe("cooldown", () => {
  it("reads every installed version, seeing through nesting and aliases", () => {
    const lockfile = {
      packages: {
        "": { version: "1.0.0" },
        "node_modules/a": { version: "1.0.0" },
        "node_modules/a/node_modules/@scope/b": { version: "2.0.0" },
        "node_modules/alias": { name: "real", version: "3.0.0" },
        "node_modules/local": { link: true, version: "4.0.0" },
      },
    };
    expect(pins(JSON.stringify(lockfile))).toEqual(
      new Set(["a@1.0.0", "@scope/b@2.0.0", "real@3.0.0"]),
    );
  });

  it("holds a version back for seven full days", () => {
    const now = Date.UTC(2026, 0, 8);
    expect(tooNew(Date.UTC(2026, 0, 2), now)).toBe(true);
    expect(tooNew(Date.UTC(2026, 0, 1), now)).toBe(false);
  });

  it("accepts an exception only with a reason", () => {
    const text = "# comment\na@1.0.0  fixes GHSA-1\nb@1.0.0\nc@1.0.0 # not a reason\n";
    expect(excused(text)).toEqual(new Set(["a@1.0.0"]));
  });
});

describe("licenses", () => {
  it.each([
    ["MIT", true],
    ["GPL-3.0", false],
    ["(MIT OR GPL-3.0)", true],
    ["MIT AND Apache-2.0", true],
    ["MIT AND GPL-3.0", false],
  ])("judges %s as allowed: %s", (license, allowed) => {
    expect(isAllowed(license)).toBe(allowed);
  });

  it("checks what ships, and leaves development tools out", () => {
    const packages = {
      "": { license: "GPL-3.0" },
      "node_modules/ships": { license: "GPL-3.0" },
      "node_modules/unlisted": {},
      "node_modules/tool": { license: "GPL-3.0", dev: true },
    };
    expect(problems({ packages })).toEqual(["ships: GPL-3.0", "unlisted: no license listed"]);
  });
});

describe("gate", () => {
  const names = (args) => selectChecks(args).map((check) => check.name);

  it("runs everything unless told otherwise", () => {
    expect(names([])).toEqual(expect.arrayContaining(["lint", "test", "audit", "cooldown"]));
    expect(names(["test", "lint"])).toEqual(["lint", "test"]);
  });

  it("leaves out only the network checks when fast", () => {
    const skipped = names([]).filter((name) => !names(["--fast"]).includes(name));
    expect(skipped).toEqual(["audit", "cooldown"]);
  });

  // A typo in a workflow must not pass by checking nothing.
  it("refuses a check it does not know", () => {
    expect(() => selectChecks(["lnit"])).toThrow("no such check: lnit");
  });
});

describe("mutation:changed", () => {
  it("keeps the changed files that are mutation tested", () => {
    const changed = ["utils/a.ts", "utils/table.ts", "utils/__tests__/a.test.ts", "app/x.tsx"];
    const patterns = ["utils/**/*.ts", "!utils/**/__tests__/**", "!utils/table.ts"];
    expect(mutable(changed, patterns, path.matchesGlob)).toEqual(["utils/a.ts"]);
  });
});
