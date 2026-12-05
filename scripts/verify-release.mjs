// Release evidence: built applications, identical fictional data and cold Chromium contexts.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const before = process.argv[2];
assert.ok(before, 'Pass the baseline checkout with its production build in dist/');
const candidate = process.cwd();
const roots = { before: resolve(before), after: candidate };
const full = '/reference/anime-2026-27.json.gz';
const compact = '/reference/scores-2026-27.json.gz';
const records = JSON.parse(gunzipSync(readFileSync(candidate + '/dist' + full)));
const ids = records.filter(row => Number.isFinite(row.score)).slice(0, 200).map(row => row.id);
assert.equal(ids.length, 200);
const snapshot = {
  schemaVersion: 1, mediaKind: 'anime', revision: 1, progress: [], collections: [], seasonAnnotations: [],
  entries: ids.map((id, i) => ({
    kind: 'anime', id: 'fixture-' + i, title: 'Fictional title ' + String(i).padStart(3, '0'),
    aliases: [], genres: [], synopsis: '', seasons: [], reference202627: id,
  })),
};
const out = resolve('release-evidence');
mkdirSync(out, { recursive: true });
const servers = [];
let browser;
const evidence = { fixtureCount: ids.length, network: { latencyMs: 80, downloadBytesPerSecond: 1250000, uploadBytesPerSecond: 625000 }, runs: { before: [], after: [] }, signIn: [] };
async function contextFor(url, viewport, signedOut = false) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    const request = route.request();
    if (!request.url().startsWith(url + '/')) return route.abort();
    if (new URL(request.url()).pathname === '/api/library') {
      assert.equal(request.method(), 'GET', 'Release fixture must be read-only');
      return signedOut ? route.fulfill({ status: 401, json: { error: 'Sign-in required' } }) : route.fulfill({ json: snapshot });
    }
    if (new URL(request.url()).pathname.startsWith('/api/')) return route.abort();
    return route.continue();
  });
  return context;
}
try {
  const urls = {};
  for (const [variant, root] of Object.entries(roots)) {
    const port = variant === 'before' ? 4181 : 4182;
    const server = await preview({ root, configFile: false, plugins: [{
      name: 'raw-reference-fixture',
      configurePreviewServer(server) {
        server.middlewares.use((req, res, next) => {
          const path = req.url?.split('?')[0];
          if (path !== full && path !== compact) return next();
          let bytes;
          try { bytes = readFileSync(root + '/dist' + path); }
          catch { res.statusCode = 404; res.end(); return; }
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Content-Length', bytes.length);
          res.setHeader('Cache-Control', 'no-store');
          res.end(bytes);
        });
      },
    }], preview: { host: '127.0.0.1', port, strictPort: true } });
    servers.push(server.httpServer);
    urls[variant] = 'http://127.0.0.1:' + port;
  }
  browser = await chromium.launch();
  for (const width of [390, 1860]) {
    const context = await contextFor(urls.after, { width, height: 1000 }, true);
    try {
      const page = await context.newPage();
      await page.goto(urls.after + '/?auth=signed-out');
      await page.getByRole('link', { name: 'Sign in with Hugging Face' }).waitFor();
      const layout = await page.evaluate(async () => {
        const header = document.querySelector('.masthead');
        const pseudo = getComputedStyle(header, '::before');
        const foreground = getComputedStyle(header, '::after');
        const isDesktop = innerWidth >= 1000;
        const artwork = isDesktop ? '/art/castle-panorama.svg' : '/art/landscape-0.webp';
        if (!pseudo.backgroundImage.includes(artwork)) throw new Error('Unexpected banner art');
        const art = new Image();
        art.src = artwork;
        await art.decode();
        const portrait = new Image();
        portrait.src = '/art/landscape-0.webp';
        await portrait.decode();
        if (isDesktop && !foreground.backgroundImage.includes('/art/landscape-0.webp')) throw new Error('Original foreground missing');
        const range = document.createRange();
        range.selectNodeContents(header.querySelector('h1'));
        return {
          viewport: innerWidth, pageWidth: document.documentElement.scrollWidth,
          headerWidth: header.getBoundingClientRect().width, headerHeight: header.getBoundingClientRect().height,
          headingWidth: range.getBoundingClientRect().width,
          artworkWidth: parseFloat(pseudo.width), naturalWidth: art.naturalWidth, naturalHeight: art.naturalHeight,
          backgroundSize: pseudo.backgroundSize, artwork, portraitWidth: portrait.naturalWidth,
          foregroundWidth: isDesktop ? parseFloat(foreground.width) : parseFloat(pseudo.width),
        };
      });
      assert.ok(layout.pageWidth <= width, 'Sign-in overflow');
      assert.ok(layout.artworkWidth > 0, 'Banner artwork missing');
      assert.ok(layout.foregroundWidth <= layout.portraitWidth + 1, 'Banner must not upscale its portrait');
      if (width >= 1000) {
        assert.ok(layout.artwork.endsWith('.svg'), 'Desktop requires scalable art');
        assert.ok(layout.artworkWidth >= layout.headerWidth * .6, 'Desktop scene must cover most of the header');
      }
      evidence.signIn.push(layout);
      await page.screenshot({ path: out + '/sign-in-' + width + '.png', fullPage: true });
    } finally { await context.close(); }
  }
  for (let trial = 0; trial < 3; trial++) {
    for (const variant of trial % 2 ? ['after', 'before'] : ['before', 'after']) {
      const context = await contextFor(urls[variant], { width: 1860, height: 1000 });
      try {
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
        await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 80, downloadThroughput: 1250000, uploadThroughput: 625000 });
        const requests = [];
        page.on('request', request => {
          const path = new URL(request.url()).pathname;
          if (path.startsWith('/reference/')) requests.push(path);
        });
        const expected = variant === 'before' && !existsSync(roots.before + '/dist' + compact) ? full : compact;
        const initialResponse = page.waitForResponse(response => new URL(response.url()).pathname === expected && response.ok());
        // Both the current baseline and candidate have a dedicated catalogue route.
        // The root is the editorial Home and is not a valid catalogue benchmark.
        await page.goto(urls[variant] + '/all-anime', { waitUntil: 'domcontentloaded' });
        try {
          await page.locator('.series-card').first().waitFor({ state: 'visible' });
        } catch (error) {
          console.log('CATALOGUE_DIAGNOSTIC', JSON.stringify({variant, path:new URL(page.url()).pathname, title:await page.title(), cards:await page.locator('.series-card').count()}));
          throw error;
        }
        const cardsMs = await page.evaluate(() => performance.now());
        const response = await initialResponse;
        const payload = readFileSync(roots[variant] + '/dist' + expected);
        assert.equal(Number(response.headers()['content-length']), payload.length, 'Browser response length differs from served fixture');
        assert.equal(payload[0], 0x1f, 'Reference must arrive as raw gzip bytes');
        assert.equal(payload[1], 0x8b, 'Reference gzip signature missing');
        try {
          await page.locator('.series-card .series-meta').filter({ hasText: /^Community / }).first().waitFor({ state: 'visible' });
        } catch (error) {
          console.log('REFERENCE_DIAGNOSTIC', JSON.stringify({ variant, requests, headers: response.headers(), bytes: payload.length, firstCard: await page.locator('.series-card').first().innerText() }));
          throw error;
        }
        const scoresMs = await page.evaluate(() => performance.now());
        const bytes = Number(response.headers()['content-length']);
        assert.equal(bytes, readFileSync(roots[variant] + '/dist' + expected).length, 'Unexpected reference response size');
        const startupRequests = requests.slice();
        assert.deepEqual([...new Set(startupRequests)], [expected], 'Unexpected initial reference request');
        if (variant === 'after') {
          await Promise.all([
            page.waitForResponse(r => new URL(r.url()).pathname === full && r.ok()),
            page.getByRole('searchbox').fill('Fictional title 000'),
          ]);
          assert.ok(requests.includes(full), 'Search must fetch the deferred reference');
        }
        evidence.runs[variant].push({ cardsMs: Math.round(cardsMs), scoresMs: Math.round(scoresMs), initialReferenceBytes: bytes, startupRequests, allReferenceRequests: requests.slice() });
        if (trial === 0 && variant === 'after') await page.screenshot({ path: out + '/catalogue-1860.png' });
      } finally { await context.close(); }
    }
  }
  const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  evidence.medians = Object.fromEntries(Object.entries(evidence.runs).map(([key, runs]) => [key, {
    cardsMs: median(runs.map(r => r.cardsMs)), scoresMs: median(runs.map(r => r.scoresMs)), initialReferenceBytes: median(runs.map(r => r.initialReferenceBytes)),
  }]));
  assert.ok(evidence.medians.after.initialReferenceBytes <= evidence.medians.before.initialReferenceBytes, 'Initial reference payload regression');
  console.log('RELEASE_EVIDENCE ' + JSON.stringify(evidence));
} finally {
  writeFileSync(out + '/measurements.json', JSON.stringify(evidence, null, 2) + '\n');
  await browser?.close();
  await Promise.all(servers.map(server => new Promise(resolve => server.close(resolve))));
}
