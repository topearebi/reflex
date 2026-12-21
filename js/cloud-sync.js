/**
 * js/cloud-sync.js — optional D1 cloud sync (#45).
 *
 * Sync = pull the server's payload for this device's sync key → merge into
 * local state → push the merged `exportData()`. Merging never deletes local
 * cards and newest-wins on progress (see `Store.mergeData`). The local copy is
 * the source of truth: sync is opt-in, off by default, and skipped cleanly
 * when offline. The GitHub sync (`js/github-sync.js`) is untouched.
 *
 * The sync key is a high-entropy code the device holds and the user can copy
 * to another device. The server stores only its SHA-256 hash.
 */

const CONFIG_KEY = "reflex_cloud_sync_cfg_v1";
const ENDPOINT = "/api/sync";
export const MIN_KEY_LENGTH = 16;

const BASE32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford (no I, L, O, U)

/** 20 random bytes → 32 Crockford base32 chars (160 bits). */
export function generateKey() {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return formatKey(out.slice(0, 32));
}

/** Cleans a pasted code: uppercase, Crockford aliases, separators removed. */
export function cleanKey(text) {
  const cleaned = String(text || "")
    .toUpperCase()
    .replace(/[\s-]+/g, "")
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0");
  if (cleaned.length < MIN_KEY_LENGTH || !/^[0-9A-Z]+$/.test(cleaned)) return "";
  return cleaned;
}

/** Groups a cleaned key into 4-char blocks for display. */
export function formatKey(cleaned) {
  const text = String(cleaned || "").toUpperCase();
  return text.replace(/(.{4})/g, "$1-").replace(/-$/, "");
}

function safeStorage() {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* blocked storage */
  }
  return null;
}

export class CloudSync {
  constructor(store, { fetchImpl, storage } = {}) {
    this.store = store;
    this.fetch = fetchImpl || (typeof fetch !== "undefined" ? fetch.bind(globalThis) : null);
    this.storage = storage || safeStorage();
    this.config = { enabled: false, key: "", baseRev: 0, lastSynced: null, fresh: false };
    try {
      const raw = this.storage?.getItem(CONFIG_KEY);
      if (raw) Object.assign(this.config, JSON.parse(raw));
    } catch {
      /* ignore a broken config */
    }
  }

  get configured() {
    return Boolean(this.config.enabled && this.config.key && this.config.key.length >= MIN_KEY_LENGTH);
  }

  /** Human-readable key for display (with dashes). */
  get displayKey() {
    return this.config.key ? formatKey(this.config.key) : "";
  }

  saveConfig(patch = {}) {
    Object.assign(this.config, patch);
    try {
      this.storage?.setItem(CONFIG_KEY, JSON.stringify(this.config));
    } catch {
      /* ignore */
    }
  }

  /** Generates a new key and enables sync. Returns the display form. */
  generate() {
    // A brand-new random key has nothing stored yet, so the first sync can skip
    // the pull (and its expected 404) and push straight away.
    this.saveConfig({ enabled: true, key: cleanKey(generateKey()), baseRev: 0, lastSynced: null, fresh: true });
    return this.displayKey;
  }

  /** Adopts an existing key (a second device). Returns true when it was valid. */
  setKey(text) {
    const key = cleanKey(text);
    if (!key) return false;
    this.saveConfig({ enabled: true, key, baseRev: 0, lastSynced: null, fresh: false });
    return true;
  }

  /** Turns sync off on this device. Server data is untouched. */
  disable() {
    this.saveConfig({ enabled: false, key: "", baseRev: 0, lastSynced: null, fresh: false });
  }

  #offline() {
    return typeof navigator !== "undefined" && navigator.onLine === false;
  }

  async #request(method, body) {
    if (!this.configured) throw new Error("Add a sync key first.");
    if (this.#offline()) throw new Error("You're offline.");
    let res;
    try {
      res = await this.fetch(ENDPOINT, {
        method,
        headers: {
          Authorization: `Bearer ${this.config.key}`,
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store"
      });
    } catch {
      throw new Error("Couldn't reach the sync server.");
    }
    return res;
  }

  async #pull() {
    const res = await this.#request("GET");
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Sync server error ${res.status}`);
    return res.json();
  }

  async #push(baseRev) {
    return this.#request("PUT", { baseRev, payload: this.store.exportData() });
  }

  /** A GET that reports whether the key is usable without changing state. */
  async testConnection() {
    const res = await this.#request("GET");
    if (res.status === 404) return { ready: true, empty: true };
    if (res.ok) {
      const body = await res.json();
      return { ready: true, empty: false, rev: body.rev };
    }
    throw new Error(res.status === 400 ? "That sync key is not valid." : `Sync server error ${res.status}`);
  }

  /**
   * Pull → merge → push; on a conflict, pull → merge → retry once.
   * Returns the new revision, or null when sync is off / offline.
   */
  async sync() {
    if (!this.configured) return null;
    if (this.#offline()) return null;

    const remote = this.config.fresh ? null : await this.#pull();
    if (remote) this.store.mergeData(remote.payload, { adoptPrefs: !this.config.lastSynced });

    let res = await this.#push(remote?.rev ?? 0);
    let rev = res.ok ? (await res.json()).rev : null;

    if (res.status === 409) {
      const again = await this.#pull();
      if (again) this.store.mergeData(again.payload);
      res = await this.#push(again?.rev ?? 0);
      if (!res.ok) throw new Error(`Sync server error ${res.status}`);
      rev = (await res.json()).rev;
    } else if (!res.ok) {
      throw new Error(`Sync server error ${res.status}`);
    }

    this.saveConfig({ baseRev: rev ?? this.config.baseRev, lastSynced: Date.now(), fresh: false });
    return this.config.lastSynced;
  }
}
