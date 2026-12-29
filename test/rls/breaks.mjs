/**
 * Proves the policy tests can fail: breaks one rule at a time in a copy of the SQL,
 * runs the tests on it, and expects them to notice.
 *
 *   npm run test:rls:breaks            about 45 seconds a break
 *   npm run test:rls:breaks -- codes   only the breaks with "codes" in the name
 *
 * The last recorded run is in supabase/tests/README.md.
 */

import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const HERE = import.meta.dirname;
const STEP_1 = "migrations/20261227000200_server_side_rules.sql";
const STEP_2 = "migrations/20261227000300_group_functions_only.sql";

const BREAKS = [
  [
    "is_subscriber is writable",
    STEP_1,
    "data_version, group_id)",
    "data_version, group_id, is_subscriber)",
  ],
  ["an upsert may not name id", STEP_1, "GRANT UPDATE (id, username", "GRANT UPDATE (username"],
  [
    "signed-out clients keep the tables",
    STEP_1,
    "REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;",
    "",
  ],
  ["stats are not cast", STEP_1, /::numeric/g, ""],
  [
    "no limit on wrong codes",
    STEP_1,
    ">= 10 THEN\n    RETURN 'rate_limited'",
    ">= 1000 THEN\n    RETURN 'rate_limited'",
  ],
  [
    "join_group returns its result",
    STEP_1,
    /public\.join_group\(code text\) RETURNS void([\s\S]*?)DO UPDATE SET result = excluded\.result;/,
    "public.join_group(code text) RETURNS text$1DO UPDATE SET result = excluded.result;\n  RETURN (SELECT result FROM app_private.group_join_results WHERE user_id = me.id);",
  ],
  [
    "progress skips the membership check",
    STEP_1,
    "me.group_id IS NULL OR me.group_id IS DISTINCT FROM p_group_id",
    "false",
  ],
  [
    "clients may call increment_group_progress",
    STEP_1,
    /REVOKE (EXECUTE ON FUNCTION public\.increment_group_progress\(.*\)\s+)FROM authenticated;/,
    "GRANT $1TO authenticated;",
  ],
  [
    "clients choose the invite code",
    STEP_1,
    "GRANT INSERT (name, created_by)",
    "GRANT INSERT (name, created_by, invite_code)",
  ],
  [
    "later functions are open to everyone",
    STEP_1,
    "ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;",
    "",
  ],
  [
    "old group names are not cleaned",
    STEP_1,
    "UPDATE public.groups SET name = cleaned.becomes",
    "UPDATE public.groups SET name = cleaned.was",
  ],
  [
    "group_id stays writable",
    STEP_2,
    "REVOKE UPDATE (group_id) ON public.profiles FROM authenticated;",
    "",
  ],
  ["every player can read groups", STEP_2, "USING (id = public.get_my_group_id())", "USING (true)"],
  [
    "long codes made between the steps are kept",
    STEP_2,
    "SET invite_code = app_private.new_invite_code();",
    "SET invite_code = app_private.new_invite_code() WHERE length(invite_code) < 12;",
  ],
  [
    "no code is replaced",
    STEP_2,
    "UPDATE public.groups SET invite_code = app_private.new_invite_code();",
    "",
  ],
  [
    "step 1 runs on top of step 2",
    STEP_1,
    "RAISE EXCEPTION 'Step 2 is already applied.",
    "RAISE NOTICE 'Step 2 is already applied.",
  ],
];

/** Runs the tests on a copy with one change, and returns the names of those that failed. */
function failuresWith([, file, from, to]) {
  const copy = mkdtempSync(path.join(tmpdir(), "rls-break-"));
  try {
    cpSync(path.join(HERE, "../../supabase"), copy, { recursive: true });
    const sql = readFileSync(path.join(copy, file), "utf8");
    const broken = sql.replace(from, to);
    if (broken === sql) throw new Error(`Nothing to break: ${from}`);
    writeFileSync(path.join(copy, file), broken);
    const { stdout } = spawnSync(
      process.execPath,
      ["--test", "--test-reporter=tap", path.join(HERE, "policies.mjs")],
      { env: { ...process.env, RLS_SQL_DIR: copy, RLS_KEEP: "1" }, encoding: "utf8" },
    );
    const failed = [...stdout.matchAll(/^\s+not ok \d+ - (.*)$/gm)].map(([, name]) => name);
    return [...new Set(failed)];
  } finally {
    rmSync(copy, { recursive: true, force: true });
  }
}

const chosen = BREAKS.filter(([name]) => name.includes(process.argv[2] ?? ""));
let missed = 0;
for (const broken of chosen) {
  const failures = failuresWith(broken);
  if (failures.length === 0) missed += 1;
  console.log(`${failures.length > 0 ? "caught" : "MISSED"}: ${broken[0]}`);
  for (const name of failures) console.log(`    ${name}`);
}
console.log(`\n${chosen.length - missed} of ${chosen.length} breaks caught.`);
process.exit(missed === 0 ? 0 : 1);
