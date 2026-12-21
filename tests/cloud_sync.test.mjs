// Slice 6 (#45): optional D1 cloud sync — the Worker handler, the D1 migration
// and the client module's pull/merge/push contract.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { handleSync, keyFromRequest, hashKey } from "../src/worker.js";
import { CloudSync, generateKey, cleanKey, formatKey, MIN_KEY_LENGTH } from "../js/cloud-sync.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const KEY = "ABCDEFGHJKMNPRSTVWXYZ0123456789"; // 32 Crockford chars, valid length

/** A minimal D1-like wrapper over a real in-memory SQLite, with the migration applied. */
class FakeD1 {
  constructor() {
    this.db = new DatabaseSync(":memory:");
    this.db.exec(read("migrations/0001_sync.sql"));
    this.bound = []; // every value passed to bind(), so tests can prove the raw key never lands here
  }
  prepare(sql) {
    const db = this.db;
    const self = this;
    return {
      _args: [],
      bind(...args) {
        this._args = args;
        self.bound.push(...args);
        return this;
      },
      async first() {
        return db.prepare(sql).get(...this._args) ?? undefined;
      },
      async run() {
        const info = db.prepare(sql).run(...this._args);
        return { meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) } };
      }
    };
  }
}

const put = (db, key, body) =>
  handleSync(
    new Request("https://reflex.test/api/sync", {
      method: "PUT",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }),
    db
  );
const get = (db, key) =>
  handleSync(new Request("https://reflex.test/api/sync", { headers: { Authorization: `Bearer ${key}` } }), db);

test("#45 keyFromRequest only accepts a Bearer key of a sane length", () => {
  const req = (v) => new Request("https://x/api/sync", { headers: v ? { Authorization: v } : {} });
  assert.equal(keyFromRequest(req(`Bearer ${KEY}`)), KEY);
  assert.equal(keyFromRequest(req("bearer " + KEY)), KEY);
  assert.equal(keyFromRequest(req("")), "");
  assert.equal(keyFromRequest(req("Bearer short")), "");
  assert.equal(keyFromRequest(req(KEY)), "", "no scheme means no key");
});

test("#45 GET on an unknown key is 404; PUT then GET round-trips", async () => {
  const db = new FakeD1();
  assert.equal((await get(db, KEY)).status, 404, "nothing stored yet");
  const putRes = await put(db, KEY, { baseRev: 0, payload: { schema: 3, n: 1 } });
  assert.equal(putRes.status, 200);
  assert.equal((await putRes.json()).rev, 1);
  const getRes = await get(db, KEY);
  assert.equal(getRes.status, 200);
  const body = await getRes.json();
  assert.equal(body.rev, 1);
  assert.deepEqual(body.payload, { schema: 3, n: 1 });
});

test("#45 PUT with a stale baseRev is a 409 conflict", async () => {
  const db = new FakeD1();
  await put(db, KEY, { baseRev: 0, payload: { n: 1 } });
  const conflict = await put(db, KEY, { baseRev: 0, payload: { n: 2 } });
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).rev, 1, "the response carries the current revision");
  const ok = await put(db, KEY, { baseRev: 1, payload: { n: 3 } });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).rev, 2);
});

test("#45 the Worker stores only the key hash; the raw key never reaches the database", async () => {
  const db = new FakeD1();
  await put(db, KEY, { baseRev: 0, payload: { n: 1 } });
  assert.ok(!db.bound.includes(KEY), "the raw key must never be bound to a statement");
  const row = db.db.prepare("SELECT key_hash FROM sync").get();
  assert.equal(row.key_hash, await hashKey(KEY));
  assert.equal(row.key_hash.length, 64);
});

test("#45 a non-JSON body is 400 and an oversized payload is 413", async () => {
  const db = new FakeD1();
  const bad = await handleSync(
    new Request("https://x/api/sync", {
      method: "PUT",
      headers: { Authorization: `Bearer ${KEY}` },
      body: "not json"
    }),
    db
  );
  assert.equal(bad.status, 400);
  const huge = await put(db, KEY, { baseRev: 0, payload: { blob: "x".repeat(600 * 1024) } });
  assert.equal(huge.status, 413);
  const noKey = await handleSync(new Request("https://x/api/sync"), db);
  assert.equal(noKey.status, 400);
});

test("#45 the migration creates the sync table", () => {
  const sql = read("migrations/0001_sync.sql");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS sync/i);
  for (const col of ["key_hash", "rev", "payload", "updated_at"]) assert.ok(sql.includes(col), `sync must have ${col}`);
  assert.match(sql, /key_hash\s+TEXT PRIMARY KEY/i);
});

test("#45 wrangler.jsonc binds D1 as DB", () => {
  const cfg = read("wrangler.jsonc");
  assert.match(cfg, /"binding"\s*:\s*"DB"/);
  assert.match(cfg, /"database_name"\s*:\s*"reflex-sync"/);
  assert.match(cfg, /"migrations_dir"\s*:\s*"migrations"/);
});

/* ---------- client module ---------- */

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k)
  };
}

function fakeStore() {
  const merged = [];
  return {
    merged,
    exportData: () => ({ app: "reflex", schema: 3, customDecks: {}, extraCards: {}, deletedDecks: {}, progress: {}, prefs: {} }),
    mergeData: (payload, opts) => merged.push({ payload, opts })
  };
}

test("#45 generateKey makes a valid, unique, grouped key", () => {
  const a = generateKey();
  const b = generateKey();
  assert.notEqual(a, b, "keys must be random");
  assert.match(a, /^[0-9A-Z]{4}(-[0-9A-Z]{4})+$/);
  assert.equal(cleanKey(a).length, 32);
  assert.ok(cleanKey(a).length >= MIN_KEY_LENGTH);
  assert.equal(formatKey(cleanKey(a)), a, "display round-trips through cleanKey");
});

test("#45 setKey accepts a pasted key (with or without separators) and rejects junk", () => {
  const sync = new CloudSync(fakeStore(), { storage: memStorage() });
  assert.equal(sync.setKey("abcd-efgh-jkmn-prst-vwxy-z012-3456-789a"), true);
  assert.equal(sync.configured, true);
  assert.equal(sync.config.key, "ABCDEFGHJKMNPRSTVWXYZ0123456789A");
  const other = new CloudSync(fakeStore(), { storage: memStorage() });
  assert.equal(other.setKey("too short"), false);
  assert.equal(other.configured, false);
});

test("#45 a freshly generated key pushes without a pull (no first-contact 404)", async () => {
  const store = fakeStore();
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push(opts);
    return { ok: true, status: 200, json: async () => ({ rev: 1 }) };
  };
  const sync = new CloudSync(store, { fetchImpl, storage: memStorage() });
  sync.generate();
  const rev = await sync.sync();
  assert.ok(rev != null);
  assert.deepEqual(calls.map((c) => c.method), ["PUT"], "a brand-new key skips the GET");
  assert.deepEqual(JSON.parse(calls[0].body).payload, store.exportData());
  assert.equal(sync.config.baseRev, 1);
  assert.equal(sync.config.fresh, false, "the fresh flag clears after the first push");
});

test("#45 adopting an existing key pulls and merges before pushing", async () => {
  const store = fakeStore();
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push(opts);
    if (opts.method === "GET") return { ok: true, status: 200, json: async () => ({ rev: 3, payload: { schema: 3, remote: 1 } }) };
    return { ok: true, status: 200, json: async () => ({ rev: 4 }) };
  };
  const sync = new CloudSync(store, { fetchImpl, storage: memStorage() });
  assert.equal(sync.setKey(generateKey()), true);
  await sync.sync();
  assert.deepEqual(calls.map((c) => c.method), ["GET", "PUT"]);
  assert.equal(store.merged.length, 1);
  assert.equal(store.merged[0].payload.remote, 1);
  assert.equal(sync.config.baseRev, 4);
});

test("#45 sync re-pulls, merges and retries on a 409", async () => {
  const store = fakeStore();
  let puts = 0;
  const fetchImpl = async (url, opts) => {
    if (opts.method === "GET") return { ok: true, status: 200, json: async () => ({ rev: 5, payload: { schema: 3, remote: true } }) };
    puts++;
    if (puts === 1) return { ok: false, status: 409, json: async () => ({ error: "conflict", rev: 6 }) };
    return { ok: true, status: 200, json: async () => ({ rev: 6 }) };
  };
  const sync = new CloudSync(store, { fetchImpl, storage: memStorage() });
  sync.setKey(generateKey());
  await sync.sync();
  assert.equal(puts, 2, "the push is retried after a conflict");
  assert.equal(store.merged.length, 2, "merged on the first pull and again after the conflict");
  assert.equal(sync.config.baseRev, 6);
});

test("#45 sync is a no-op when disabled and when offline", async () => {
  const store = fakeStore();
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return { ok: true, status: 200, json: async () => ({ rev: 1 }) };
  };
  const disabled = new CloudSync(store, { fetchImpl, storage: memStorage() });
  assert.equal(await disabled.sync(), null);
  assert.equal(calls, 0, "disabled sync makes no request");

  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  try {
    Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
    const offline = new CloudSync(store, { fetchImpl, storage: memStorage() });
    offline.setKey(generateKey());
    assert.equal(await offline.sync(), null);
    assert.equal(calls, 0, "offline sync makes no request");
  } finally {
    if (original) Object.defineProperty(globalThis, "navigator", original);
  }
});
