// Slice 5 (#44): the Cloudflare Workers static host — config, ignore list,
// headers, CSP and the inline-free index.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("#45 wrangler.jsonc serves the repo as static assets plus an /api Worker", () => {
  const cfg = read("wrangler.jsonc");
  assert.match(cfg, /"directory"\s*:\s*"\.\/"/);
  assert.match(cfg, /"not_found_handling"\s*:\s*"404-page"/);
  assert.match(cfg, /"compatibility_date"\s*:\s*"\d{4}-\d{2}-\d{2}"/);
  assert.match(cfg, /"main"\s*:\s*"src\/worker\.js"/, "the Worker script handles /api/sync");
  assert.match(cfg, /"run_worker_first"\s*:\s*\[\s*"\/api\/\*"\s*\]/, "only /api/* invokes the Worker");
});

test("#44 .assetsignore keeps every non-app path off the web", () => {
  const lines = read(".assetsignore").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  const privatePaths = [".git", ".gitignore", ".wrangler", "node_modules", ".env*", ".impeccable", ".aistudio", "metadata.json", "tests", "specs", "docs", "src", "migrations", "server.js", "package.json", "package-lock.json", "wrangler.jsonc", "AGENTS.md", "CLAUDE.md", "README.md", "PRODUCT.md", "DESIGN_NOTES.md", "CHANGELOG.md", "theme.config.json", "themes.lock.json", "CNAME"];
  for (const p of privatePaths) {
    assert.ok(lines.includes(p), `.assetsignore must exclude ${p}`);
  }
  for (const app of ["index.html", "css", "js", "data", "vendor", "assets", "manifest.webmanifest", "sw.js", "404.html"]) {
    assert.ok(!lines.includes(app), `.assetsignore must not exclude the app path ${app}`);
  }
});

test("#44 _headers sets a strict CSP, HSTS and the other security headers", () => {
  const headers = read("_headers");
  assert.match(headers, /^\/\*/m, "the header rules apply to the whole origin");
  const directives = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:", "media-src 'self' data: blob:", "font-src 'self'", "connect-src 'self' https://api.github.com", "manifest-src 'self'", "worker-src 'self'", "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'"];
  for (const d of directives) {
    assert.ok(headers.includes(d), `CSP must include ${d}`);
  }
  assert.ok(!headers.includes("'unsafe-inline'"), "the CSP must not allow inline script or style");
  assert.match(headers, /Strict-Transport-Security: max-age=31536000; includeSubDomains/);
  assert.ok(!/preload/.test(headers), "HSTS must not claim preload yet");
  assert.match(headers, /X-Content-Type-Options: nosniff/);
  assert.match(headers, /Referrer-Policy: strict-origin-when-cross-origin/);
  assert.match(headers, /Permissions-Policy: /);
});

test("#44 index.html has no inline script or style (a strict CSP needs none)", () => {
  const html = read("index.html");
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/i.test(html), "index.html must have no <script> without a src");
  assert.ok(!/\sstyle=/.test(html), "index.html must have no inline style attribute");
});

test("#44 a 404.html exists and links home", () => {
  assert.ok(existsSync(new URL("../404.html", import.meta.url)), "404.html must exist");
  const page = read("404.html");
  assert.match(page, /href="\/"/);
  assert.match(page, /href="\/css\/app\.css"/);
});

test("#44 package.json declares the wrangler deploy path", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.scripts.deploy, "wrangler deploy");
  assert.ok(pkg.devDependencies && pkg.devDependencies.wrangler, "wrangler is a devDependency");
});
