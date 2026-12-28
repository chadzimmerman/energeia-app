/** A local Supabase to test the policies against. It never talks to a hosted project. */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const ROOT = path.resolve(import.meta.dirname, "../..");
const PROJECT = "energeia-rls";
const WORKDIR = path.join(process.env.RLS_WORKDIR ?? tmpdir(), PROJECT);
const CONTAINER = `supabase_db_${PROJECT}`;
const UNUSED_SERVICES =
  "studio,imgproxy,realtime,storage-api,edge-runtime,logflare,vector,mailpit,postgres-meta,supavisor";

const supabaseCli = (...args) =>
  execFileSync("npx", ["--yes", "supabase@3.8.0", ...args], {
    cwd: WORKDIR,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

function readStatus() {
  const lines = supabaseCli("status", "-o", "env").split("\n");
  const pairs = lines.map((line) => line.match(/^(\w+)="?(.*?)"?$/)).filter(Boolean);
  return Object.fromEntries(pairs.map(([, name, value]) => [name, value]));
}

let config;

/** Starts the local stack if needed. The first run downloads a few GB of images. */
export function start() {
  if (!existsSync(path.join(WORKDIR, "supabase"))) {
    mkdirSync(WORKDIR, { recursive: true });
    supabaseCli("init");
  }
  supabaseCli("start", "-x", UNUSED_SERVICES);
  config = readStatus();
  const { hostname } = new URL(config.API_URL);
  if (!["127.0.0.1", "localhost"].includes(hostname)) {
    throw new Error(`Refusing to run against ${hostname}: only a local database is allowed.`);
  }
}

export const stop = () => supabaseCli("stop", "--no-backup");

/** Runs SQL as the owner, and returns the rows as text. Throws on any error. */
export const sql = (text) =>
  execFileSync(
    "docker",
    // The role that migrations run as on a hosted project.
    ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1"],
    { input: text, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  ).trim();

// breaks.mjs points this at a copy it has broken on purpose.
const SQL_DIR = process.env.RLS_SQL_DIR ?? path.join(ROOT, "supabase");

const readSql = (file) => readFileSync(path.join(SQL_DIR, file), "utf8");

/** Applies one of the repo's SQL files, and waits for the API to see the change. */
export async function apply(file) {
  sql(readSql(file));
  sql("NOTIFY pgrst, 'reload schema'");
  await new Promise((resolve) => setTimeout(resolve, 1500));
}

/** Names of the checks in verify.sql that do not say ok. */
export const failedChecks = () =>
  sql(readSql("checks/verify.sql"))
    .split("\n")
    .filter((line) => /\|(FAILED|NOT YET)$/.test(line));

/** Everything the rollback has to restore, as one comparable text. */
export const describeRules = () =>
  sql(`
    SELECT tablename, policyname, cmd, roles, qual, with_check FROM pg_policies
      WHERE schemaname = 'public' ORDER BY 1, 2;
    SELECT table_name, grantee, privilege_type FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated') ORDER BY 1, 2, 3;
    SELECT table_name, column_name, grantee, privilege_type FROM information_schema.column_privileges
      WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated') ORDER BY 1, 2, 3, 4;
    SELECT p.oid::regprocedure, r, has_function_privilege(r, p.oid, 'EXECUTE'), md5(pg_get_functiondef(p.oid))
      FROM pg_proc p, unnest(ARRAY['anon', 'authenticated', 'service_role']) r
      WHERE p.pronamespace = 'public'::regnamespace ORDER BY p.oid::regprocedure::text, r;
    SELECT tgrelid::regclass, tgname FROM pg_trigger WHERE NOT tgisinternal
      AND tgrelid::regclass::text !~ '^(auth|storage|realtime|vault)[.]' ORDER BY 1, 2;
    SELECT conrelid::regclass, conname FROM pg_constraint
      WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2;
    SELECT defaclnamespace::regnamespace, defaclobjtype, a.grantee::regrole, a.privilege_type
      FROM pg_default_acl, aclexplode(defaclacl) a
      WHERE defaclrole = 'postgres'::regrole ORDER BY 1, 2, 3, 4;
    SELECT indexname FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1;
    SELECT column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'groups' AND column_name = 'invite_code';
  `);

/** Back to an empty project, with the grants Supabase gives every new object. */
export function reset() {
  sql(`
    DROP SCHEMA IF EXISTS app_private CASCADE;
    DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
    DROP SCHEMA public CASCADE;
    CREATE SCHEMA public;
    ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO PUBLIC;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    DELETE FROM auth.users;
  `);
}

const client = (key) =>
  createClient(config.API_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });

export const signedOut = () => client(config.ANON_KEY);

export const admin = () => client(config.SERVICE_ROLE_KEY);

/** A signed-in player: their id, and a client that acts as them. */
export async function newPlayer(name) {
  const account = { email: `${name}@example.com`, password: "correct horse battery" };
  const { data, error } = await admin().auth.admin.createUser({ ...account, email_confirm: true });
  if (error) throw error;
  const db = client(config.ANON_KEY);
  const signIn = await db.auth.signInWithPassword(account);
  if (signIn.error) throw signIn.error;
  return { id: data.user.id, db };
}
