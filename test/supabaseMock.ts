/**
 * A chainable stand-in for the Supabase client.
 *
 * Built once rather than per test file. Without it every screen test rebuilds
 * `.select().eq().eq().single()` by hand, and those hand-rolled chains are where
 * screen suites rot: they encode the exact call shape, so any harmless
 * refactor of a query breaks a dozen unrelated tests.
 *
 * This mock resolves on the *table*, not on the call shape. A test says what
 * rows a table holds; how the code reaches them is the code's business.
 *
 *   setSession("user-1");
 *   setTable("profiles", [{ id: "user-1", level: 3 }]);
 *   setTableError("user_inventory", new Error("offline"));
 *
 *   expect(writesTo("profiles")).toEqual([{ level: 4 }]);
 */

import { supabase } from "@/utils/supabase";

type Row = Record<string, unknown>;

type Write = { op: "update" | "upsert" | "insert" | "delete"; payload?: Row };

/** Every builder call in one query, in order: `["eq", "user_id", "user-1"]`. */
type Query = [method: string, ...args: unknown[]][];

/** Rows a table holds, or a function that picks them for one query. */
type Rows = Row[] | ((query: Query) => Row[]);

let tables: Record<string, Rows> = {};
let writeErrors: Record<string, Error> = {};
let queries: Record<string, Query[]> = {};
let errors: Record<string, Error> = {};
let writes: Record<string, Write[]> = {};
let sessionUserId: string | null = null;
let rpcResults: Record<string, { data: unknown; error: Error | null }> = {};
let calls: [name: string, args?: Row][] = [];

/**
 * Rows a table returns for any read.
 *
 * Pass a function only when one flow reads the same table twice and needs two
 * different answers.
 */
export const setTable = (table: string, rows: Rows) => {
  tables[table] = rows;
};

/** Makes every read of a table reject, simulating an offline or denied query. */
export const setTableError = (table: string, error: Error) => {
  errors[table] = error;
};

/** Makes writes to a table fail while its reads still work. */
export const setWriteError = (table: string, error: Error) => {
  writeErrors[table] = error;
};

/**
 * Every query sent to a table, in order.
 *
 * For the filters that matter: that a write was scoped to one user or one row.
 * Prefer writesTo for what was written.
 */
export const queriesTo = (table: string): Query[] => queries[table] ?? [];

/** The signed-in user, or null for a signed-out client. */
export const setSession = (userId: string | null) => {
  sessionUserId = userId;
};

/** Payloads written to a table, in order. */
export const writesTo = (table: string): Write[] => writes[table] ?? [];

/** What a database function returns. One that is not set returns null. */
export const setRpc = (name: string, data: unknown) => {
  rpcResults[name] = { data, error: null };
};

/** Makes a database function fail. */
export const setRpcError = (name: string, error: Error) => {
  rpcResults[name] = { data: null, error };
};

/** Every database function called, with its arguments, in order. */
export const rpcCalls = () => calls;

/** Clears all rows, errors, writes and the session. Call in beforeEach. */
export const resetSupabaseMock = () => {
  tables = {};
  errors = {};
  writeErrors = {};
  writes = {};
  queries = {};
  sessionUserId = null;
  rpcResults = {};
  calls = [];
};

const recordWrite = (table: string, write: Write) => {
  (writes[table] ??= []).push(write);
};

/**
 * One builder per `.from(table)` call.
 *
 * Every filter method returns the same object, so any chain length works, and
 * the object is thenable so a chain can be awaited at any point. `.single()`
 * narrows to the first row the way PostgREST does.
 */
const builder = (table: string) => {
  let single = false;
  const query: Query = [];
  (queries[table] ??= []).push(query);

  const isWrite = () => ["insert", "update", "upsert", "delete"].includes(query[0]?.[0]);

  const result = () => {
    const error = errors[table] ?? (isWrite() ? writeErrors[table] : undefined);
    if (error) return { data: null, error };
    const held = tables[table] ?? [];
    const rows = typeof held === "function" ? held(query) : held;
    return { data: single ? (rows[0] ?? null) : rows, error: null };
  };

  const steps: Record<string, unknown> = {
    // Reads. All no-ops that keep the chain going, because this mock resolves
    // on the table rather than on which filters were applied.
    select: () => chain,
    eq: () => chain,
    neq: () => chain,
    in: () => chain,
    gt: () => chain,
    gte: () => chain,
    lt: () => chain,
    lte: () => chain,
    like: () => chain,
    ilike: () => chain,
    is: () => chain,
    or: () => chain,
    not: () => chain,
    order: () => chain,
    limit: () => chain,
    range: () => chain,

    single: () => {
      single = true;
      return chain;
    },
    maybeSingle: () => {
      single = true;
      return chain;
    },

    // Writes. Recorded, then the chain continues so `.eq(...)` still resolves.
    update: (payload: Row) => {
      recordWrite(table, { op: "update", payload });
      return chain;
    },
    upsert: (payload: Row) => {
      recordWrite(table, { op: "upsert", payload });
      return chain;
    },
    insert: (payload: Row) => {
      recordWrite(table, { op: "insert", payload });
      return chain;
    },
    delete: () => {
      recordWrite(table, { op: "delete" });
      return chain;
    },

    // Awaiting the chain at any point resolves it, matching PostgREST.
    then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
      Promise.resolve(result()).then(resolve, reject),
  };

  // Records each call on its way through, except the await itself.
  const chain: unknown = new Proxy(steps, {
    get: (target, method: string) => {
      const step = target[method] as (...args: unknown[]) => unknown;
      if (method === "then" || typeof step !== "function") return step;
      return (...args: unknown[]) => {
        query.push([method, ...args]);
        return step(...args);
      };
    },
  });

  return chain;
};

/** Wires the mocked client up to this state. Call once in beforeEach. */
export const installSupabaseMock = () => {
  resetSupabaseMock();

  (supabase.from as jest.Mock).mockImplementation((table: string) => builder(table));

  (supabase as unknown as Record<string, jest.Mock>).rpc = jest.fn(
    async (name: string, args?: Row) => {
      calls.push(args ? [name, args] : [name]);
      return rpcResults[name] ?? { data: null, error: null };
    },
  );

  const auth = supabase.auth as unknown as Record<string, jest.Mock>;
  auth.getSession = jest.fn(async () => ({
    data: { session: sessionUserId ? { user: { id: sessionUserId } } : null },
    error: null,
  }));
  auth.getUser = jest.fn(async () => ({
    data: { user: sessionUserId ? { id: sessionUserId } : null },
    error: null,
  }));
  auth.signOut = jest.fn(async () => ({ error: null }));
  auth.onAuthStateChange = jest.fn(() => ({
    data: { subscription: { unsubscribe: jest.fn() } },
  }));
};
