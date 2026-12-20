import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const swSource = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

function loadSw() {
  const listeners = {};
  const sandbox = { self: { addEventListener: (n, f) => { listeners[n] = f; } }, caches: {}, fetch: () => {} };
  vm.createContext(sandbox);
  vm.runInContext(swSource + '\n;this.__out = { CACHE_NAME, ASSETS_TO_CACHE, CHART_URL };', sandbox);
  return sandbox.__out;
}

function localAssets() {
  const urls = [];
  for (const m of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) urls.push(m[1]);
  for (const m of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) urls.push(m[1]);
  return urls;
}

test('Precache deckt alle lokalen Skripte und Styles mit identischer URL ab', () => {
  const { ASSETS_TO_CACHE } = loadSw();
  const precached = new Set(ASSETS_TO_CACHE.map(u => u.replace(/^\.\//, '')));
  const local = localAssets().filter(u => !/^https?:/.test(u));
  assert.ok(local.length >= 12);
  for (const url of local) assert.ok(precached.has(url), `fehlt im Precache: ${url}`);
});

test('Chart.js-CDN liegt nicht in der addAll-Liste, aber im HTML', () => {
  const { ASSETS_TO_CACHE, CHART_URL } = loadSw();
  assert.ok(localAssets().includes(CHART_URL));
  assert.ok(!ASSETS_TO_CACHE.includes(CHART_URL));
});

test('Alle ?v-Versionen im HTML sind identisch', () => {
  const versions = new Set(localAssets().map(u => (u.match(/\?v=(\d+)/) || [])[1]).filter(Boolean));
  assert.equal(versions.size, 1);
});
