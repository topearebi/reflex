// #47: image media fields — the rendering-only registry system, the card model,
// the Worker allowlist and the card markup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SYSTEMS } from "../js/normalizer.js";
import { cardView } from "../js/state.js";
import { deckCapabilities } from "../js/routes.js";
import { handleMedia, isAllowedMediaType } from "../src/worker.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const KEY = "ABCDEFGHJKMNPRSTVWXYZ0123456789";
const ID = "m_" + "c".repeat(32);

class FakeBucket {
  constructor() {
    this.objects = new Map();
  }
  async put(key, value, opts) {
    const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : value;
    this.objects.set(key, { body: bytes, httpMetadata: opts?.httpMetadata, etag: "e1" });
  }
  async get(key) {
    return this.objects.get(key) || null;
  }
}

const post = (bucket, type, body = new Uint8Array([1, 2, 3])) =>
  handleMedia(
    new Request(`https://reflex.test/api/media/${ID}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": type },
      body
    }),
    bucket
  );

const imageDeck = {
  fields: [
    { id: "word", role: "writing", system: "latin-diacritic", lang: "fr" },
    { id: "picture", role: "context", system: "image" },
    { id: "english", role: "meaning", system: "plain", lang: "en" }
  ],
  defaultPair: { prompt: ["word"], target: "english" },
  speechField: "word"
};
const imageCard = { id: "c1", values: { word: "pomme", english: "apple", picture: ID }, accepts: [] };

test("#47 image is a rendering-only system in the registry", () => {
  assert.ok(SYSTEMS.image, "image system must exist");
  assert.equal(SYSTEMS.image.tolerant, null, "no tolerant grading key");
  assert.equal(SYSTEMS.image.input, undefined, "not a native input system");
});

test("#47 cardView exposes an image field's id and does not grade or speak it", () => {
  const view = cardView(imageDeck, imageCard);
  assert.equal(view.image, ID);
  assert.equal(view.speech, "pomme", "the image id is never spoken");
  assert.equal(view.answer, "apple", "the graded target is unchanged");
});

test("#47 an image field does not change the deck's capabilities", () => {
  const withImage = deckCapabilities(imageDeck);
  const withoutImage = deckCapabilities({ ...imageDeck, fields: imageDeck.fields.filter((f) => f.system !== "image") });
  assert.deepEqual(withImage, withoutImage);
});

test("#47 the Worker accepts image/* but not other media", async () => {
  const bucket = new FakeBucket();
  const res = await post(bucket, "image/png");
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.match(body.key, /^media\/[a-f0-9]{64}\/m_/);
  assert.equal(await bucket.get(body.key) !== null, true);
  assert.equal((await post(bucket, "image/webp")).status, 201, "raster images are allowed");
  assert.equal((await post(bucket, "image/svg+xml")).status, 415, "scriptable SVG is blocked");
  assert.equal((await post(bucket, "video/mp4")).status, 415);
  assert.equal(isAllowedMediaType("image/png"), true);
  assert.equal(isAllowedMediaType("audio/ogg"), true);
  assert.equal(isAllowedMediaType("image/svg+xml"), false);
  assert.equal(isAllowedMediaType("video/mp4"), false);
});

test("#47 the card markup has an image element and the CSP allows blob images", () => {
  assert.match(read("index.html"), /id="cardImage"/);
  assert.match(read("_headers"), /img-src 'self' data: blob:/);
});

test("#47 the deck editor offers an image system and an image-only file accept", () => {
  const app = read("js/app.js");
  assert.match(app, /\["image", "Image"\]/, "the system dropdown lists Image");
  assert.match(app, /isImage \? "image\/\*" : "audio\/\*"/, "the media cell accepts images");
});
