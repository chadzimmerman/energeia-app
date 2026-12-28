/**
 * What each kind of client can reach, tested against a real Postgres.
 *
 *   npm run test:rls      needs Docker
 *
 * The stages run in order, on one database: the baseline, step 1, step 2, and the
 * rollback of both. A write that a policy blocks succeeds with no rows, so every
 * test reads the row again as the owner instead of trusting the response.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import {
  admin,
  apply,
  describeRules,
  failedChecks,
  newPlayer,
  reset,
  signedOut,
  sql,
  start,
  stop,
} from "./database.mjs";

const STEP_1 = "20261227000200_server_side_rules";
const STEP_2 = "20261227000300_group_functions_only";
const QUEST = 1;
const TABLES = [
  "bosses",
  "feedback",
  "group_quests",
  "group_story_progress",
  "groups",
  "habit_logs",
  "items_master",
  "profiles",
  "seasonal_stories",
  "user_achievements",
  "user_boss_progress",
  "user_habits",
  "user_inventory",
  "user_story_progress",
];
const CATALOGUE = ["bosses", "group_quests", "items_master", "seasonal_stories"];

let ana, ben, cleo;
let group;
let baselineRules, step1Rules;

const profileOf = async ({ id }) =>
  (await admin().from("profiles").select("*").eq("id", id).single()).data;

const rowsOf = async (table, column, value) =>
  (await admin().from(table).select("*").eq(column, value)).data;

const setProfile = ({ id }, columns) => admin().from("profiles").update(columns).eq("id", id);

/** Tries to change the player's own profile, and returns whether the change is there. */
async function canWrite(player, columns) {
  const before = await profileOf(player);
  const { error } = await player.db.from("profiles").update(columns).eq("id", player.id);
  const after = await profileOf(player);
  const written = Object.keys(columns).every((name) => after[name] === columns[name]);
  if (!written) assert.deepEqual(after, before);
  assert.equal(error === null, written);
  await setProfile(player, before);
  return written;
}

const call = async (player, name, args) => {
  const { data, error } = await player.db.rpc(name, args);
  return error ? `error ${error.code}` : data;
};

/** Joins by code the way the app does, and returns what came of it. */
const join = async (player, code) => {
  assert.equal(await call(player, "join_group", { code }), null);
  return call(player, "join_group_result");
};

/** Calls a function as the player would if clients were granted it. */
const runAs = ({ id }, statement) => {
  try {
    sql(
      `BEGIN; SELECT set_config('request.jwt.claims', '{"sub":"${id}"}', true); ${statement}; COMMIT;`,
    );
    return null;
  } catch (error) {
    return error.stderr.match(/ERROR: {2}(.*)/)[1];
  }
};

const giveNotice = async (player, quantity) => {
  const [item] = await rowsOf("items_master", "image_path", "help-wanted-scroll");
  await admin()
    .from("user_inventory")
    .insert({ user_id: player.id, item_master_id: item.id, quantity });
};

async function seed() {
  sql(`
    INSERT INTO items_master (name, type, image_path) VALUES ('Help Wanted', 'consumable', 'help-wanted-scroll');
    INSERT INTO group_quests (id, title, required_count, part_number) VALUES (1, 'The Healer', 5, 1), (2, 'Part two', 5, 2);
    INSERT INTO seasonal_stories (title) VALUES ('Lent');
    INSERT INTO bosses (name) VALUES ('Sloth');
  `);
  ana = await newPlayer("ana");
  ben = await newPlayer("ben");
  cleo = await newPlayer("cleo");
  const { data } = await admin()
    .from("groups")
    .insert({ name: "Fathers", created_by: ana.id })
    .select()
    .single();
  group = data;
  await setProfile(ana, { group_id: group.id, handle: "ana" });
  await admin()
    .from("group_story_progress")
    .insert({ group_id: group.id, quest_id: QUEST, current_count: 1 });
}

before(async () => {
  start();
  reset();
  await apply("migrations/20261227000100_baseline.sql");
  baselineRules = describeRules();
  await seed();
});

after(() => {
  if (process.env.RLS_KEEP !== "1") stop();
});

// ── The app's own writes, which every stage has to allow ────────────────────

const everydayPlay = () => {
  it("keeps every write the game makes", async () => {
    const mine = { user_id: ben.id };
    const done = async (query) => {
      const { data, error } = await query;
      assert.equal(error, null);
      return data;
    };
    const profile = (columns) => done(ben.db.from("profiles").update(columns).eq("id", ben.id));

    await profile({
      username: "Ben of Nursia",
      handle: "ben_of_nursia",
      player_class: "Monk",
      character_image_path: "monk_male",
    });
    const [habit] = await done(
      ben.db
        .from("user_habits")
        .insert({ ...mine, title: "Pray", notes: "" })
        .select(),
    );
    const log = { ...mine, habit_id: habit.id, log_date: "2026-12-27", status: "green" };
    for (const notes of ["", "Again"]) {
      await done(
        ben.db.from("habit_logs").upsert({ ...log, notes }, { onConflict: "habit_id, log_date" }),
      );
    }
    await profile({
      current_health: 105,
      max_health: 105,
      base_max_health: 105,
      current_energeia: 4,
      level: 2,
      energeia_currency: 200,
    });
    await profile({ level: 1, current_energeia: 0, energeia_currency: 0, current_health: 105 });
    await profile({
      level: 1,
      base_max_health: 100,
      max_health: 100,
      current_health: 100,
      player_class: null,
      character_image_path: null,
    });
    await profile({ data_version: 1 });
    await done(
      ben.db
        .from("user_achievements")
        .upsert(
          { ...mine, achievement_id: "first_task", is_achieved: true },
          { onConflict: "user_id,achievement_id" },
        ),
    );
    const [item] = await done(ben.db.from("items_master").select("id"));
    const [held] = await done(
      ben.db
        .from("user_inventory")
        .insert({ ...mine, item_master_id: item.id, pet_name: "Rex" })
        .select(),
    );
    await done(ben.db.from("user_inventory").update({ is_equipped: true }).eq("id", held.id));
    await done(ben.db.from("user_inventory").delete().eq("id", held.id));
    const [story] = await done(ben.db.from("seasonal_stories").select("id"));
    await done(ben.db.from("user_story_progress").insert([{ ...mine, story_id: story.id }]));
    await done(
      ben.db.from("user_story_progress").update({ current_count: 1 }).eq("user_id", ben.id),
    );
    await done(ben.db.from("feedback").insert({ ...mine, type: "bug", message: "It broke" }));

    assert.equal((await rowsOf("habit_logs", "user_id", ben.id))[0].notes, "Again");
    assert.equal((await rowsOf("user_story_progress", "user_id", ben.id))[0].current_count, 1);
    assert.equal((await rowsOf("feedback", "user_id", ben.id)).length, 1);
    await done(ben.db.from("user_habits").delete().eq("id", habit.id));
    assert.deepEqual(await rowsOf("user_habits", "user_id", ben.id), []);
    await admin().from("user_story_progress").delete().eq("user_id", ben.id);
    await admin().from("feedback").delete().eq("user_id", ben.id);
  });

  it("creates a missing profile the way the app does", async () => {
    await admin().from("profiles").delete().eq("id", cleo.id);
    const starting = {
      id: cleo.id,
      current_health: 100,
      base_max_health: 100,
      max_health: 100,
      current_energeia: 0,
      energeia_currency: 0,
      level: 1,
      data_version: 1,
    };
    assert.equal((await cleo.db.from("profiles").upsert(starting)).error, null);
    // Once more over the row that is now there.
    assert.equal((await cleo.db.from("profiles").upsert(starting)).error, null);
    assert.equal((await profileOf(cleo)).data_version, 1);
  });
};

// ── Baseline: the harness can see the difference ────────────────────────────

describe("before", () => {
  it("lets clients do what the steps take away", async () => {
    assert.equal(await canWrite(ben, { is_subscriber: true }), true);
    assert.equal((await signedOut().from("groups").select("id")).data.length, 1);
  });
  everydayPlay();
});

// ── Rules that hold from step 1 on ──────────────────────────────────────────

const rulesOfStep1 = () => {
  everydayPlay();

  it("gives a signed-out client nothing", async () => {
    for (const table of TABLES) {
      const { data, error } = await signedOut().from(table).select("*");
      assert.equal(data, null, table);
      assert.equal(error.code, "42501", table);
    }
    for (const [name, args] of [
      ["delete_user"],
      ["leave_group"],
      ["create_group", { group_name: "x" }],
      ["join_group", { code: group.invite_code }],
      ["join_group_result"],
      ["get_my_group_id"],
      ["increment_group_progress", { p_group_id: group.id, p_quest_id: 1, p_amount: 1 }],
    ]) {
      assert.equal(await call({ db: signedOut() }, name, args), "error 42501", name);
    }
  });

  it("keeps account columns out of a player's reach", async () => {
    for (const columns of [
      { is_subscriber: true },
      { subscription_expires_at: "2099-01-01T00:00:00+00:00" },
      { subscription_started_at: "2020-01-01T00:00:00+00:00" },
      { created_at: "2020-01-01T00:00:00+00:00" },
      { id: cleo.id },
      { id: crypto.randomUUID() },
      { level: 2, is_subscriber: true },
    ]) {
      assert.equal(await canWrite(ben, columns), false, JSON.stringify(columns));
    }
  });

  it("does not let a new profile start ahead", async () => {
    await admin().from("profiles").delete().eq("id", cleo.id);
    for (const extra of [{ level: 50 }, { energeia_currency: 1 }, { is_subscriber: true }]) {
      const { error } = await cleo.db.from("profiles").insert({ id: cleo.id, ...extra });
      assert.ok(error, JSON.stringify(extra));
    }
    assert.equal(await profileOf(cleo), null);
    await admin().from("profiles").insert({ id: cleo.id });
  });

  it("bounds the game's numbers", async () => {
    for (const columns of [
      { level: 100 },
      { level: -1 },
      { level: null },
      { energeia_currency: 999999 },
      { energeia_currency: -1 },
      { current_energeia: 30000 },
      { current_health: -1 },
      { max_health: 50000 },
      { base_max_health: 50000 },
    ]) {
      assert.equal(await canWrite(ben, columns), false, JSON.stringify(columns));
    }
    for (const columns of [{ level: 5 }, { energeia_currency: 1000 }, { current_health: 0 }]) {
      assert.equal(await canWrite(ben, columns), true, JSON.stringify(columns));
    }
  });

  it("still scores a player who is already past a bound", async () => {
    const start = await profileOf(ben);
    await setProfile(ben, { energeia_currency: 5000000, username: "x".repeat(50) });
    assert.equal(await canWrite(ben, { level: 2, energeia_currency: 5000000 }), true);
    assert.equal(await canWrite(ben, { energeia_currency: 4999000 }), true);
    assert.equal(await canWrite(ben, { energeia_currency: 5000001 }), false);
    await setProfile(ben, start);
  });

  it("limits text", async () => {
    for (const columns of [
      { username: "x".repeat(31) },
      { username: "  " },
      { username: "Mary\u202Enomis" },
      { username: "Mary\u0007" },
      { handle: "x".repeat(61) },
      { character_image_path: "https://example.com/a.png" },
      { player_class: "monk,x.eq.1" },
    ]) {
      assert.equal(await canWrite(ben, columns), false, JSON.stringify(columns));
    }
    assert.equal(
      await canWrite(ben, { username: "\u05D0\u05D1\u05D2 \u{1F468}\u200D\u{1F469}" }),
      true,
    );

    const mine = { user_id: ben.id };
    const [item] = await rowsOf("items_master", "image_path", "help-wanted-scroll");
    for (const [table, row] of [
      ["user_habits", { ...mine, title: "x".repeat(101) }],
      ["user_habits", { ...mine, title: "Pray", notes: "x".repeat(2001) }],
      ["user_inventory", { ...mine, item_master_id: item.id, pet_name: "x".repeat(25) }],
      ["feedback", { ...mine, message: "x".repeat(4001) }],
      ["feedback", { ...mine, message: "" }],
    ]) {
      assert.equal((await ben.db.from(table).insert(row)).error?.code, "23514", table);
      assert.deepEqual(await rowsOf(table, "user_id", ben.id), [], table);
    }
  });

  it("lets older long text be scored and shortened, but not grow", async () => {
    const { data: habit } = await admin()
      .from("user_habits")
      .insert({ user_id: ben.id, title: "x".repeat(150) })
      .select()
      .single();
    const update = async (columns) =>
      (await ben.db.from("user_habits").update(columns).eq("id", habit.id)).error?.code;
    assert.equal(await update({ streak_level: 2 }), undefined);
    assert.equal(await update({ title: "x".repeat(149) }), undefined);
    assert.equal(await update({ title: "x".repeat(150) }), "23514");
    assert.equal((await rowsOf("user_habits", "id", habit.id))[0].title.length, 149);
    await admin().from("user_habits").delete().eq("id", habit.id);
  });

  it("makes the catalogue read only", async () => {
    for (const table of CATALOGUE) {
      const { data } = await ben.db.from(table).select("*");
      assert.ok(data.length > 0, table);
      assert.equal((await ben.db.from(table).delete().eq("id", data[0].id)).error.code, "42501");
      assert.equal((await ben.db.from(table).insert({})).error.code, "42501");
      assert.deepEqual((await admin().from(table).select("*")).data.length, data.length);
    }
  });

  it("keeps one player out of another's rows", async () => {
    const { data: habit } = await admin()
      .from("user_habits")
      .insert({ user_id: ana.id, title: "Fast" })
      .select()
      .single();
    assert.deepEqual((await ben.db.from("user_habits").select("*")).data, []);
    await ben.db.from("user_habits").update({ title: "Feast" }).eq("id", habit.id);
    await ben.db.from("user_habits").delete().eq("id", habit.id);
    assert.equal((await rowsOf("user_habits", "id", habit.id))[0].title, "Fast");
    assert.ok((await ben.db.from("user_habits").insert({ user_id: ana.id, title: "x" })).error);
    await ben.db.from("profiles").update({ handle: "taken" }).eq("id", ana.id);
    assert.equal((await profileOf(ana)).handle, "ana");
    assert.deepEqual((await ben.db.from("profiles").select("id")).data, [{ id: ben.id }]);
    await admin().from("user_habits").delete().eq("id", habit.id);
  });

  it("keeps other players away from a group's quest", async () => {
    const progress = () => rowsOf("group_story_progress", "group_id", group.id);
    const start = await progress();
    const table = () => ben.db.from("group_story_progress");
    assert.deepEqual((await table().select("*")).data, []);
    await table().update({ current_count: 5 }).eq("group_id", group.id);
    await table().delete().eq("group_id", group.id);
    assert.ok((await table().insert({ group_id: group.id, quest_id: QUEST })).error);
    const step = `SELECT public.increment_group_progress('${group.id}', ${QUEST}, 1)`;
    assert.equal(runAs(ben, step), "Not a member of this group");
    await call(ben, "abandon_group_quest", { quest: QUEST });
    assert.deepEqual(await progress(), start);
    // Nor can a member write the count directly.
    await ana.db.from("group_story_progress").update({ current_count: 5 }).eq("group_id", group.id);
    assert.deepEqual(await progress(), start);
  });

  it("advances a member's quest up to its goal", async () => {
    const step = (amount) =>
      runAs(ana, `SELECT public.increment_group_progress('${group.id}', ${QUEST}, ${amount})`);
    const read = async () => (await ana.db.from("group_story_progress").select("*")).data[0];
    for (const amount of [0, -1, 101, "NULL"]) assert.equal(step(amount), "Amount is out of range");
    assert.equal((await read()).current_count, 1);
    assert.equal(step(2), null);
    assert.deepEqual([(await read()).current_count, (await read()).is_completed], [3, false]);
    assert.equal(step(100), null);
    assert.deepEqual([(await read()).current_count, (await read()).is_completed], [5, true]);
    // No version of the app calls it, so a client cannot.
    const direct = { p_group_id: group.id, p_quest_id: QUEST, p_amount: 1 };
    assert.equal(await call(ana, "increment_group_progress", direct), "error 42501");
    await admin()
      .from("group_story_progress")
      .update({ current_count: 1, is_completed: false })
      .eq("group_id", group.id);
  });

  it("joins and leaves by function, once and up to four members", async () => {
    assert.equal(await join(ben, "NOPE"), "not_found");
    assert.equal(await join(ben, null), "not_found");
    assert.equal((await profileOf(ben)).group_id, null);

    const code = ` ${group.invite_code.toLowerCase()} `;
    assert.equal(await join(ben, code), "joined");
    assert.equal((await profileOf(ben)).group_id, group.id);
    assert.equal(await join(ben, code), "already_in_group");
    assert.equal((await ben.db.from("groups").select("*").eq("id", group.id)).data.length, 1);
    assert.equal((await ben.db.from("profiles").select("id")).data.length, 2);

    const others = [];
    for (const name of ["dan", "eve"]) {
      others.push(await newPlayer(`${name}-${Date.now()}`));
    }
    const results = await Promise.all([cleo, ...others].map((player) => join(player, code)));
    assert.deepEqual(results.sort(), ["full", "joined", "joined"]);
    assert.equal((await rowsOf("profiles", "group_id", group.id)).length, 4);

    for (const player of [ben, cleo, ...others]) await call(player, "leave_group");
    assert.deepEqual(
      (await rowsOf("profiles", "group_id", group.id)).map(({ id }) => id),
      [ana.id],
    );
    for (const { id } of others) await admin().auth.admin.deleteUser(id);
  });

  it("stops guessing after ten wrong codes in an hour", async () => {
    const guesser = await newPlayer(`guesser-${Date.now()}`);
    const guess = (code) => join(guesser, code);
    const failures = () =>
      sql(`SELECT count(*) FROM app_private.group_join_failures WHERE user_id = '${guesser.id}'`);
    // All at once, so none of them can slip past the count.
    await Promise.all(
      Array.from({ length: 14 }, (_, i) => call(guesser, "join_group", { code: `WRONG${i}` })),
    );
    assert.equal(failures(), "10");
    assert.equal(await guess(group.invite_code), "rate_limited");
    assert.equal((await profileOf(guesser)).group_id, null);

    sql(`UPDATE app_private.group_join_failures SET failed_at = now() - interval '61 minutes'
         WHERE user_id = '${guesser.id}'`);
    assert.equal(await guess(group.invite_code), "joined");
    assert.equal(await call(guesser, "delete_user"), null);
    assert.equal(
      sql(`SELECT count(*) FROM app_private.group_join_results WHERE user_id = '${guesser.id}'`),
      "0",
    );
  });

  it("gives nothing away when the caller makes a join fail", async () => {
    const undone = async (code) => {
      const { data, error } = await ben.db.rpc("join_group", { code }).select("pgrst_scalar::int");
      assert.equal(data, null);
      return error;
    };
    const right = await undone(group.invite_code);
    assert.ok(right);
    assert.deepEqual(await undone("WRONG"), right);
    assert.equal((await profileOf(ben)).group_id, null);
  });

  it("creates a group with a long code and its creator inside", async () => {
    const id = await call(cleo, "create_group", { group_name: "  Mothers " });
    const [created] = await rowsOf("groups", "id", id);
    assert.equal(created.name, "Mothers");
    assert.equal(created.created_by, cleo.id);
    assert.match(created.invite_code, /^[0-9A-F]{12}$/);
    assert.equal((await profileOf(cleo)).group_id, id);
    assert.equal(await call(cleo, "create_group", { group_name: "Second" }), "error 23514");
    await call(cleo, "leave_group");

    for (const group_name of ["", "x".repeat(41), "a\u202Eb"]) {
      assert.equal(await call(cleo, "create_group", { group_name }), "error 23514");
    }
    assert.equal(await call(cleo, "create_group", { group_name: null }), "error 23502");
    assert.equal((await rowsOf("groups", "created_by", cleo.id)).length, 1);

    for (let i = 0; i < 9; i++) {
      await call(cleo, "create_group", { group_name: `Group ${i}` });
      await call(cleo, "leave_group");
    }
    assert.equal(await call(cleo, "create_group", { group_name: "One more" }), "error 23514");
    await admin().from("groups").delete().eq("created_by", cleo.id);
  });

  it("starts one quest at a time, for one notice", async () => {
    const id = await call(cleo, "create_group", { group_name: "Mothers" });
    const begin = (quest) => call(cleo, "start_group_quest", { quest });
    const notices = () => rowsOf("user_inventory", "user_id", cleo.id);
    assert.equal(await begin(QUEST), "error 23514"); // no notice
    await giveNotice(cleo, 2);
    assert.equal(await begin(2), "error 23514"); // not a first part
    assert.equal((await notices())[0].quantity, 2);

    const results = await Promise.all([begin(QUEST), begin(QUEST)]);
    assert.deepEqual(results.sort(), ["error 23514", null]);
    assert.equal((await rowsOf("group_story_progress", "group_id", id)).length, 1);
    assert.equal((await notices())[0].quantity, 1);

    await call(cleo, "abandon_group_quest", { quest: QUEST });
    assert.deepEqual(await rowsOf("group_story_progress", "group_id", id), []);
    assert.equal(await begin(QUEST), null);
    assert.deepEqual(await notices(), []);

    await call(cleo, "leave_group");
    assert.equal(await begin(QUEST), "error 42501");
    await admin().from("groups").delete().eq("id", id);
  });

  it("deletes the caller's account and nothing else", async () => {
    const dora = await newPlayer(`dora-${Date.now()}`);
    const shared = await call(dora, "create_group", { group_name: "Shared" });
    const [{ invite_code: code }] = await rowsOf("groups", "id", shared);
    await join(cleo, code);
    await call(dora, "leave_group");
    const own = await call(dora, "create_group", { group_name: "Own" });
    const mine = { user_id: dora.id };
    await dora.db.from("user_habits").insert({ ...mine, title: "Pray" });
    await dora.db.from("feedback").insert({ ...mine, message: "Hello" });
    await dora.db.from("user_achievements").insert({ ...mine, achievement_id: "first_task" });
    await giveNotice(dora, 1);
    await call(dora, "start_group_quest", { quest: QUEST });
    const others = (await rowsOf("profiles", "id", ana.id))[0];

    assert.equal(await call(dora, "delete_user"), null);
    for (const table of TABLES.filter((name) => /^(user_|feedback|habit_logs)/.test(name))) {
      assert.deepEqual(await rowsOf(table, "user_id", dora.id), [], table);
    }
    assert.equal(await profileOf(dora), null);
    assert.ok((await admin().auth.admin.getUserById(dora.id)).error);
    assert.deepEqual(await rowsOf("groups", "id", own), []);
    assert.equal((await rowsOf("groups", "id", shared))[0].created_by, cleo.id);
    assert.deepEqual(await profileOf(ana), others);

    await call(cleo, "leave_group");
    await admin().from("groups").delete().eq("id", shared);
  });

  it("does not open a function made later to clients", async () => {
    sql("CREATE FUNCTION public.made_later() RETURNS integer LANGUAGE sql AS 'SELECT 1'");
    for (const role of ["anon", "authenticated"]) {
      const can = sql(`SELECT has_function_privilege('${role}', 'public.made_later()', 'EXECUTE')`);
      assert.equal(can, "f", role);
    }
    sql("DROP FUNCTION public.made_later()");
  });

  it("hides the internal schema", async () => {
    const { error } = await ben.db.schema("app_private").from("hardening_undo").select("*");
    assert.ok(error);
    assert.equal(
      sql(`SELECT has_table_privilege('authenticated', 'app_private.group_join_failures', 'SELECT')
             OR has_function_privilege('authenticated', 'app_private.lock_my_profile()', 'EXECUTE')`),
      "f",
    );
  });
};

// ── Each step ───────────────────────────────────────────────────────────────

describe("step 1", () => {
  before(async () => {
    await apply(`migrations/${STEP_1}.sql`);
    step1Rules = describeRules();
  });
  rulesOfStep1();

  it("passes its part of verify.sql", () => {
    assert.ok(failedChecks().every((line) => line.endsWith("|NOT YET")));
  });

  it("can be applied twice", async () => {
    await apply(`migrations/${STEP_1}.sql`);
    assert.equal(describeRules(), step1Rules);
  });

  it("still lets an older app manage its group", async () => {
    const { data: made, error } = await cleo.db
      .from("groups")
      .insert({ name: "Old", created_by: cleo.id })
      .select()
      .single();
    assert.equal(error, null);
    assert.equal(await canWrite(cleo, { group_id: made.id }), true);
    await cleo.db.from("profiles").update({ group_id: made.id }).eq("id", cleo.id);
    const row = { group_id: made.id, quest_id: QUEST, current_count: 0, is_completed: false };
    const table = () => cleo.db.from("group_story_progress");
    assert.ok((await table().insert({ ...row, current_count: 4 })).error);
    assert.equal((await table().insert(row)).error, null);
    await table().delete().eq("group_id", made.id);
    assert.deepEqual(await rowsOf("group_story_progress", "group_id", made.id), []);
    const chosen = { name: "Chosen", created_by: cleo.id, invite_code: "MINE" };
    assert.equal((await cleo.db.from("groups").insert(chosen)).error.code, "42501");
    const forged = await cleo.db.from("groups").insert({ name: "Forged", created_by: ana.id });
    assert.ok(forged.error);
    await cleo.db.from("profiles").update({ group_id: null }).eq("id", cleo.id);
    assert.equal((await profileOf(cleo)).group_id, null);
    await admin().from("groups").delete().eq("id", made.id);
  });
});

describe("step 2", () => {
  let oldCode;
  let between;
  before(async () => {
    const id = await call(cleo, "create_group", { group_name: "Between" });
    [between] = await rowsOf("groups", "id", id);
    // Readable by everyone signed in until step 2.
    const seen = await ben.db.from("groups").select("invite_code").eq("id", id);
    assert.deepEqual(seen.data, [{ invite_code: between.invite_code }]);
    await call(cleo, "leave_group");
    oldCode = group.invite_code;
    await apply(`migrations/${STEP_2}.sql`);
    [group] = await rowsOf("groups", "id", group.id);
  });

  it("replaces a long code made between the steps", async () => {
    assert.equal(between.invite_code.length, 12);
    const [now] = await rowsOf("groups", "id", between.id);
    assert.match(now.invite_code, /^[0-9A-F]{12}$/);
    assert.notEqual(now.invite_code, between.invite_code);
    assert.equal(await join(ben, between.invite_code), "not_found");
    sql("DELETE FROM app_private.group_join_failures");

    await admin().from("groups").update({ invite_code: between.invite_code }).eq("id", between.id);
    assert.equal(failedChecks().length, 1);
    await admin().from("groups").delete().eq("id", between.id);
  });

  it("stops step 1 from being applied on top", async () => {
    const rules = describeRules();
    await assert.rejects(apply(`migrations/${STEP_1}.sql`), /Step 2 is already applied/);
    assert.equal(describeRules(), rules);
  });

  it("replaces short invite codes", async () => {
    assert.equal(oldCode.length, 6);
    assert.match(group.invite_code, /^[0-9A-F]{12}$/);
    assert.equal(await join(ben, oldCode), "not_found");
    sql("DELETE FROM app_private.group_join_failures");
  });

  rulesOfStep1();

  it("keeps the new codes when applied again", async () => {
    await apply(`migrations/${STEP_2}.sql`);
    assert.equal((await rowsOf("groups", "id", group.id))[0].invite_code, group.invite_code);
  });

  it("passes all of verify.sql", () => assert.deepEqual(failedChecks(), []));

  it("shows a group and its code to members only", async () => {
    const visible = async ({ db }) => (await db.from("groups").select("id, invite_code")).data;
    assert.deepEqual(await visible(ana), [{ id: group.id, invite_code: group.invite_code }]);
    assert.deepEqual(await visible(ben), []);
    const byCode = await ben.db.from("groups").select("id").eq("invite_code", group.invite_code);
    assert.deepEqual(byCode.data, []);
  });

  it("changes membership only through the functions", async () => {
    assert.equal(await canWrite(ben, { group_id: group.id }), false);
    assert.equal(await canWrite(ana, { group_id: null }), false);
    const made = await ben.db.from("groups").insert({ name: "Direct", created_by: ben.id });
    assert.equal(made.error.code, "42501");
    const row = { group_id: group.id, quest_id: QUEST, current_count: 0, is_completed: false };
    const { error } = await ana.db.from("group_story_progress").insert(row);
    assert.equal(error.code, "42501");
    await ana.db.from("group_story_progress").delete().eq("group_id", group.id);
    assert.equal((await rowsOf("group_story_progress", "group_id", group.id)).length, 1);
  });
});

describe("rollback", () => {
  it("of step 2 leaves step 1", async () => {
    await apply(`rollback/${STEP_2}.down.sql`);
    assert.equal(describeRules(), step1Rules);
  });

  it("of step 1 leaves the baseline", async () => {
    await apply(`rollback/${STEP_1}.down.sql`);
    assert.equal(describeRules(), baselineRules);
  });

  describe("then", () => everydayPlay());

  it("can be followed by both steps again", async () => {
    await apply(`migrations/${STEP_1}.sql`);
    await apply(`migrations/${STEP_2}.sql`);
    assert.deepEqual(failedChecks(), []);
  });
});

// ── A database that differs from the baseline ───────────────────────────────

describe("with fractional stats and names from before the rules", () => {
  const STATS =
    "level current_health max_health base_max_health current_energeia energeia_currency";
  const names = { long: "x".repeat(60), hidden: "Desert\u202E Fathers", blank: "\u202E" };
  const ids = {};
  const nameOf = async (key) => (await rowsOf("groups", "id", ids[key]))[0].name;

  before(async () => {
    await apply(`rollback/${STEP_2}.down.sql`);
    await apply(`rollback/${STEP_1}.down.sql`);
    for (const stat of STATS.split(" ")) {
      sql(`ALTER TABLE profiles ALTER COLUMN ${stat} TYPE double precision`);
    }
    for (const [key, name] of Object.entries(names)) {
      const row = { name, created_by: ana.id, invite_code: `OLD${key}`.slice(0, 6) };
      const { data, error } = await admin().from("groups").insert(row).select().single();
      assert.equal(error, null);
      ids[key] = data.id;
    }
    await apply(`migrations/${STEP_1}.sql`);
    await apply(`migrations/${STEP_2}.sql`);
  });

  everydayPlay();

  it("bounds them the same way", async () => {
    for (const columns of [
      { level: 100 },
      { energeia_currency: 1000.5 },
      { current_health: -0.5 },
    ]) {
      assert.equal(await canWrite(ben, columns), false, JSON.stringify(columns));
    }
    assert.equal(await canWrite(ben, { current_health: 97.5 }), true);
    for (const value of ["NaN", "Infinity", "-Infinity"]) {
      const { error } = await ben.db
        .from("profiles")
        .update({ energeia_currency: value })
        .eq("id", ben.id);
      assert.equal(error.code, "23514", value);
    }
  });

  it("cleans the names, and passes all of verify.sql", async () => {
    assert.equal(await nameOf("long"), "x".repeat(40));
    assert.equal(await nameOf("hidden"), "Desert Fathers");
    assert.equal(await nameOf("blank"), "Group");
    assert.deepEqual(failedChecks(), []);
  });

  it("gives the names back on rollback", async () => {
    await apply(`rollback/${STEP_2}.down.sql`);
    await apply(`rollback/${STEP_1}.down.sql`);
    for (const key of Object.keys(names)) assert.equal(await nameOf(key), names[key]);
  });
});
