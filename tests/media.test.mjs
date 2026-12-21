// Slice 7 (#46): audio media fields — the local blob store, the card model, the
// Worker /api/media endpoint and the audio resolver.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MediaStore, newMediaId, isMediaId } from "../js/media-store.js";
import { cardView } from "../js/state.js";
import { AudioController } from "../js/audio.js";
import worker, { handleMedia, mediaIdFromPath, isAllowedMediaType } from "../src/worker.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const KEY = "ABCDEFGHJKMNPRSTVWXYZ0123456789";
const ID = "m_" + "a".repeat(32);

class MemoryStore {
  constructor() {
    this.map = new Map();
  }
  async set(id, value) {
    this.map.set(id, value);
  }
  async get(id) {
    return this.map.get(id) || null;
  }
  async delete(id) {
    this.map.delete(id);
  }
  async keys() {
    return [...this.map.keys()];
  }
}

class FakeBucket {
  constructor() {
    this.objects = new Map();
    this.puts = [];
  }
  async put(key, value, opts) {
    this.puts.push(key);
    const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : value;
    this.objects.set(key, { body: bytes, httpMetadata: opts?.httpMetadata, etag: "etag-1" });
  }
  async get(key) {
    return this.objects.get(key) || null;
  }
}

const post = (bucket, key, id, type, body) =>
  handleMedia(
    new Request(`https://reflex.test/api/media/${id}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": type },
      body
    }),
    bucket
  );
const get = (bucket, key, id) =>
  handleMedia(new Request(`https://reflex.test/api/media/${id}`, { headers: { Authorization: `Bearer ${key}` } }), bucket);

/* ---------- media store ---------- */

test("#46 newMediaId makes a valid unique id and isMediaId guards it", () => {
  const a = newMediaId();
  const b = newMediaId();
  assert.ok(isMediaId(a));
  assert.notEqual(a, b);
  assert.equal(isMediaId("nope"), false);
  assert.equal(isMediaId("m_short"), false);
  assert.equal(isMediaId("m_" + "Z".repeat(32)), false, "hex only");
});

test("#46 the media store round-trips a Blob, lists and deletes it", async () => {
  const store = new MediaStore({ store: new MemoryStore() });
  const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/ogg" });
  const id = await store.put(null, blob, { type: "audio/ogg" });
  assert.ok(isMediaId(id));
  const got = await store.get(id);
  assert.equal(got.size, 4);
  assert.equal(got.type, "audio/ogg");
  assert.deepEqual(await store.list(), [id]);
  const record = await store.getRecord(id);
  assert.equal(record.size, 4);
  await store.delete(id);
  assert.equal(await store.get(id), null);
});

test("#46 the media store rejects a bad id and a non-Blob", async () => {
  const store = new MediaStore({ store: new MemoryStore() });
  await assert.rejects(() => store.put("bad-id", new Blob([new Uint8Array([1])])), /Invalid media id/);
  await assert.rejects(() => store.put(null, "not a blob"), /Blob/);
  await assert.rejects(() => store.put(null, new Blob([])), /empty/i);
});

/* ---------- card model ---------- */

const mediaDeck = {
  fields: [
    { id: "word", role: "writing", system: "latin-diacritic", lang: "fr" },
    { id: "clip", role: "audio", system: "audio" },
    { id: "english", role: "meaning", system: "plain", lang: "en" }
  ],
  defaultPair: { prompt: ["word"], target: "english" },
  speechField: "word"
};
const mediaCard = { id: "c1", values: { word: "bonjour", english: "hello", clip: ID }, accepts: [] };

test("#46 cardView exposes a media field's id as card.media", () => {
  const view = cardView(mediaDeck, mediaCard);
  assert.equal(view.media, ID);
  assert.equal(view.speech, "bonjour", "the clip id is never spoken as text");
});

test("#46 a deck whose speechField is the media field still speaks text", () => {
  const view = cardView({ ...mediaDeck, speechField: "clip" }, mediaCard);
  assert.equal(view.media, ID);
  assert.equal(view.speech, "bonjour");
});

/* ---------- audio resolver ---------- */

test("#46 the audio controller decodes media through the resolver first", async () => {
  const calls = [];
  const fakeCtx = {
    decodeAudioData: async (buf) => ({ bytes: buf.byteLength }),
    createBufferSource: () => ({ connect() {}, start() {} }),
    destination: {}
  };
  const controller = new AudioController({ audioContext: fakeCtx, speechSynthesis: null, autoUnlock: false });
  controller.setMediaResolver(async (card) => {
    calls.push(card.media);
    return new ArrayBuffer(8);
  });
  const buffer = await controller.fetchAudio({ id: "c1", media: ID });
  assert.equal(buffer.bytes, 8);
  assert.deepEqual(calls, [ID]);
});

test("#46 with no media and no card.audio the controller resolves nothing", async () => {
  const controller = new AudioController({ speechSynthesis: null, autoUnlock: false });
  assert.equal(await controller.fetchAudio({ id: "c1" }), null);
});

/* ---------- Worker /api/media ---------- */

test("#46 POST /api/media stores the clip under the owner's prefix and GET returns it", async () => {
  const bucket = new FakeBucket();
  const body = new Uint8Array([1, 2, 3]);
  const res = await post(bucket, KEY, ID, "audio/ogg", body);
  assert.equal(res.status, 201);
  const jsonBody = await res.json();
  assert.equal(jsonBody.id, ID);
  assert.match(jsonBody.key, /^media\/[a-f0-9]{64}\/m_/);

  const readRes = await get(bucket, KEY, ID);
  assert.equal(readRes.status, 200);
  assert.equal(readRes.headers.get("Content-Type"), "audio/ogg");
  assert.match(readRes.headers.get("Cache-Control"), /private/);
  assert.equal((await readRes.arrayBuffer()).byteLength, 3);
});

test("#46 another sync key cannot read the clip", async () => {
  const bucket = new FakeBucket();
  await post(bucket, KEY, ID, "audio/ogg", new Uint8Array([1]));
  const other = await get(bucket, "ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ", ID);
  assert.equal(other.status, 404, "the object key is namespaced by the key hash");
});

test("#46 media guards: no key, bad id, wrong type, oversized", async () => {
  const bucket = new FakeBucket();
  const noKey = await handleMedia(new Request("https://x/api/media/" + ID, { method: "POST" }), bucket);
  assert.equal(noKey.status, 401);
  const badId = await post(bucket, KEY, "nope", "audio/ogg", new Uint8Array([1]));
  assert.equal(badId.status, 400);
  const wrongType = await post(bucket, KEY, ID, "application/zip", new Uint8Array([1]));
  assert.equal(wrongType.status, 415);
  const big = new Uint8Array(6 * 1024 * 1024);
  const oversized = await post(bucket, KEY, ID, "audio/ogg", big);
  assert.equal(oversized.status, 413);
  assert.equal(isAllowedMediaType("audio/webm"), true);
  assert.equal(isAllowedMediaType("image/png"), true, "images are allowed since #47");
});

test("#46 POST /api/media with no id is a 400 through the real router", async () => {
  const env = { MEDIA: new FakeBucket(), ASSETS: { fetch: () => new Response("asset", { status: 200 }) } };
  const res = await worker.fetch(
    new Request("https://x/api/media", {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "audio/ogg" },
      body: new Uint8Array([1])
    }),
    env
  );
  assert.equal(res.status, 400, "routed to the media handler, not the static fallback");
});

test("#46 media accepts a lowercase bearer scheme", async () => {
  const bucket = new FakeBucket();
  const res = await handleMedia(
    new Request(`https://x/api/media/${ID}`, {
      method: "POST",
      headers: { Authorization: `bearer ${KEY}`, "Content-Type": "audio/ogg" },
      body: new Uint8Array([1])
    }),
    bucket
  );
  assert.equal(res.status, 201);
});

test("#46 playBytes plays already-fetched bytes on the controller's context", async () => {
  let started = false;
  const fakeCtx = {
    state: "running",
    decodeAudioData: async () => ({}),
    createBufferSource: () => ({ connect() {}, start() { started = true; } }),
    destination: {}
  };
  const controller = new AudioController({ audioContext: fakeCtx, speechSynthesis: null, autoUnlock: false });
  assert.equal(await controller.playBytes(new ArrayBuffer(8)), true);
  assert.equal(started, true);
  assert.equal(await controller.playBytes(null), false);
});

test("#46 mediaIdFromPath accepts only well-formed ids", () => {
  assert.equal(mediaIdFromPath("/api/media/" + ID), ID);
  assert.equal(mediaIdFromPath("/api/media/m_ZZZZ"), "");
  assert.equal(mediaIdFromPath("/api/media/../../etc"), "");
});

/* ---------- static config ---------- */

test("#46 wrangler.jsonc binds R2 as MEDIA/reflex-media", () => {
  const cfg = read("wrangler.jsonc");
  assert.match(cfg, /"r2_buckets"\s*:\s*\[/);
  assert.match(cfg, /"binding"\s*:\s*"MEDIA"/);
  assert.match(cfg, /"bucket_name"\s*:\s*"reflex-media"/);
});

test("#46 the CSP allows local blob media and stays strict", () => {
  const headers = read("_headers");
  assert.match(headers, /media-src 'self' data: blob:/);
  assert.match(headers, /img-src 'self' data: blob:/);
  assert.ok(!headers.includes("'unsafe-inline'"));
});

test("#46 the local media store is part of the app shell", () => {
  assert.match(read("sw.js"), /"\.\/js\/media-store\.js"/);
});
