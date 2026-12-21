/**
 * src/worker.js — the Reflex Worker (#45, phase 2 of the Cloudflare move).
 *
 * Only /api/sync reaches this script; every other path is served as a static
 * asset by the assets binding (wrangler routes /api/* to the Worker). Optional,
 * local-first cloud sync: a device holds a high-entropy sync key, and the
 * Worker stores only its SHA-256 hash plus an opaque payload — the client's
 * `store.exportData()` blob, which the server never reads.
 *
 * The local copy stays the source of truth. Sync is opt-in, and the app never
 * needs the Worker to load or drill.
 */

const MAX_PAYLOAD_BYTES = 512 * 1024;
const MIN_KEY_LENGTH = 16;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });

/** The sync key from `Authorization: Bearer <key>`, or "" when absent/too short. */
export function keyFromRequest(request) {
  const header = request.headers.get("Authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  const key = (match ? match[1] : "").trim();
  return key.length >= MIN_KEY_LENGTH ? key : "";
}

/** SHA-256(key) as lowercase hex. The raw key is never stored or logged. */
export async function hashKey(key) {
  const data = new TextEncoder().encode(key);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Handles one /api/sync request against a D1-like database. Exported so tests
 * can call it directly with a fake or a real SQLite-backed `db`.
 *   GET  -> { rev, payload } | 404 unknown
 *   PUT  -> { rev } | 409 conflict | 400/413 on a bad body
 */
export async function handleSync(request, db, { now = () => Date.now() } = {}) {
  const key = keyFromRequest(request);
  if (!key) return json({ error: "missing sync key" }, 400);
  const keyHash = await hashKey(key);

  if (request.method === "GET") {
    const row = await db.prepare("SELECT rev, payload, updated_at FROM sync WHERE key_hash = ?").bind(keyHash).first();
    if (!row) return json({ error: "unknown" }, 404);
    return json({ rev: row.rev, payload: JSON.parse(row.payload), updatedAt: row.updated_at });
  }

  if (request.method !== "PUT") return json({ error: "method not allowed" }, 405);

  const text = await request.text();
  if (text.length > MAX_PAYLOAD_BYTES) return json({ error: "payload too large" }, 413);
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  const baseRev = body?.baseRev;
  const payload = body?.payload;
  if (!Number.isInteger(baseRev) || baseRev < 0 || !payload || typeof payload !== "object") {
    return json({ error: "invalid body" }, 400);
  }
  const payloadText = JSON.stringify(payload);
  if (payloadText.length > MAX_PAYLOAD_BYTES) return json({ error: "payload too large" }, 413);

  const result = await db
    .prepare(
      `INSERT INTO sync (key_hash, rev, payload, updated_at)
       VALUES (?, 1, ?, ?)
       ON CONFLICT(key_hash) DO UPDATE SET
         payload = excluded.payload,
         rev = sync.rev + 1,
         updated_at = excluded.updated_at
       WHERE sync.rev = ?`
    )
    .bind(keyHash, payloadText, now(), baseRev)
    .run();

  const changes = result?.meta?.changes ?? 0;
  const row = await db.prepare("SELECT rev FROM sync WHERE key_hash = ?").bind(keyHash).first();
  if (changes === 0) {
    if (!row) return json({ error: "store failed" }, 500);
    return json({ error: "conflict", rev: row.rev }, 409);
  }
  return json({ rev: row?.rev ?? baseRev + 1 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/sync") return handleSync(request, env.DB);
    return env.ASSETS.fetch(request);
  }
};
