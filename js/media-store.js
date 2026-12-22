/**
 * js/media-store.js — local-first media storage (#46).
 *
 * Clips live in an IndexedDB blob store, keyed by an opaque media id. This is
 * the source of truth: a deck's `audio`-system field holds the id, the bytes
 * stay here, and the app plays them with no network. The cloud (R2) is only a
 * mirror for cross-device reach.
 *
 * localStorage is never used for media (its 5 MB quota is why this exists).
 */

const DB_NAME = "reflex_media";
const STORE = "clips";
const DB_VERSION = 1;

/** A fresh media id: `m_` + 16 random bytes as hex (32 chars). */
export function newMediaId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return "m_" + [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** True for an id this app would have produced (also enforced by the Worker). */
export function isMediaId(id) {
  return typeof id === "string" && /^m_[a-f0-9]{16,64}$/.test(id);
}

/**
 * (#87) True for a same-origin relative path a deck may reference in an `audio`
 * or `image` field, e.g. `sounds/sh.m4a` or `images/cat.png`. A media id (`m_…`)
 * is handled by the store instead, and anything with a scheme or a
 * protocol-relative `//` prefix is refused.
 *
 * A value must be a string with no control characters or backslash — `fetch()`
 * strips tabs/newlines and, for special schemes, treats `\` like `/`, so
 * `\evil.example/x` and `ht\ttps://evil.example/x` would otherwise resolve
 * cross-origin. The final `new URL` check confirms the value stays on the
 * document's own origin.
 */
export function isSameOriginMediaPath(value) {
  if (typeof value !== "string") return false;
  const v = value.trim();
  if (!v) return false;
  if (isMediaId(v)) return false;
  if (v.startsWith("//")) return false;
  if (/[\u0000-\u001f\u007f\\]/.test(v)) return false; // C0 controls, DEL, backslash
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(v)) return false; // http:, https:, data:, blob: …
  try {
    const base = "https://same-origin.invalid/";
    if (new URL(v, base).origin !== "https://same-origin.invalid") return false;
  } catch {
    return false;
  }
  return true;
}

/** IndexedDB-backed store: set/get/delete/keys over one object store. */
export class IndexedDbStore {
  constructor(indexedDBImpl) {
    this._idb = indexedDBImpl || (typeof indexedDB !== "undefined" ? indexedDB : null);
    this._db = null;
  }

  async #open() {
    if (this._db) return this._db;
    if (!this._idb) throw new Error("No IndexedDB available.");
    this._db = await new Promise((resolve, reject) => {
      const req = this._idb.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this._db;
  }

  async #tx(mode, fn) {
    const db = await this.#open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const store = tx.objectStore(STORE);
      let out;
      try {
        out = fn(store);
      } catch (err) {
        reject(err);
        return;
      }
      tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  set(id, value) {
    return this.#tx("readwrite", (s) => s.put(value, id));
  }

  get(id) {
    return this.#tx("readonly", (s) => s.get(id));
  }

  delete(id) {
    return this.#tx("readwrite", (s) => s.delete(id));
  }

  async keys() {
    const keys = await this.#tx("readonly", (s) => s.getAllKeys());
    return Array.from(keys || []);
  }
}

/**
 * The media store the app uses: validates ids, records Blob metadata, and
 * delegates bytes to a pluggable key-value store (IndexedDB in the browser,
 * an in-memory store in tests).
 */
export class MediaStore {
  constructor({ store } = {}) {
    this.store = store || new IndexedDbStore();
  }

  /** Stores a Blob under `id`; generates one when omitted. Returns the id. */
  async put(id, blob, { type = "" } = {}) {
    const key = id || newMediaId();
    if (!isMediaId(key)) throw new Error("Invalid media id.");
    if (!blob || typeof blob !== "object" || typeof blob.arrayBuffer !== "function") {
      throw new Error("Media must be a Blob.");
    }
    if (!blob.size) throw new Error("That clip is empty.");
    await this.store.set(key, {
      blob,
      type: type || blob.type || "",
      size: blob.size || 0,
      created: Date.now()
    });
    return key;
  }

  async get(id) {
    const record = await this.store.get(id);
    return record?.blob || null;
  }

  async getRecord(id) {
    return (await this.store.get(id)) || null;
  }

  async delete(id) {
    await this.store.delete(id);
  }

  async list() {
    return this.store.keys();
  }
}
