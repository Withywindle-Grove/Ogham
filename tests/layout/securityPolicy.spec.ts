// The packaged app under its security policy, with the policy enforced (#1597). The live site sends the policy as
// report-only first, so this check is what says that enforcing it later breaks nothing. The app is built and packaged
// as a deploy packages it, and served with the headers the package holds (scripts/packaged-app.mjs). Purposes, in
// plain words:
//   1. The built app opens, signs a person in and stores itself for offline use, and the browser refuses nothing.
//   2. The signed-in screens (every tab of the player and of the GM, on the stand-in database) load with nothing
//      refused, styles and fonts included.
//   3. What a session loads beyond the app's own files is let through: a stored picture, a picture just chosen (an SVG
//      with its own styles keeps them), the database and its live updates.
//   4. The policy does refuse: an inline script, and a script, a picture or a request to anywhere else. Without this,
//      a check that never saw a refusal would pass on a broken policy.
//   5. A missing file under /assets/ answers 404, a found one is kept for good, and any other path opens the app.
import { expect, type Page } from '@playwright/test';
import { startPackagedApp, SUPABASE, type PackagedApp } from '../../scripts/packaged-app.mjs';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';

// One build for the file: its tests run one after the other in one worker.
test.describe.configure({ mode: 'default' });
test.use({ viewport: { width: 1180, height: 820 } });

let app: PackagedApp;
test.beforeAll(async () => {
  test.setTimeout(120_000);
  app = await startPackagedApp();
});
test.afterAll(async () => {
  await app?.close();
});

/** Every load or script the browser refuses on this page from now on, as "directive: address". */
async function refusals(page: Page): Promise<string[]> {
  const seen: string[] = [];
  await page.exposeFunction('noteRefusal', (line: string) => seen.push(line));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as unknown as { noteRefusal: (line: string) => void }).noteRefusal(`${event.effectiveDirective}: ${event.blockedURI}`);
    });
  });
  return seen;
}

/**
 * That the browser refused nothing so far. It tells of a refusal a moment after it happens (a refused socket throws
 * nothing), so one picture from elsewhere is refused on purpose, and once word of it comes, any earlier one is there.
 */
async function onlyTheMarker(page: Page, refused: string[]) {
  await page.evaluate(() => {
    new Image().src = 'https://marker.example/last.png';
  });
  const marker = 'img-src: https://marker.example/last.png';
  await expect.poll(() => refused).toContain(marker);
  expect(refused).toEqual([marker]);
}

/** Answers the invented database: a sign-in that works, and nothing stored. */
async function answerDatabase(page: Page) {
  const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
  const user = {
    id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'wren@lantern.example',
    app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T10:00:00Z',
  };
  await page.route(`${SUPABASE}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (pathname === '/auth/v1/verify') {
      const session = { access_token: 'invented.invented.invented', refresh_token: 'invented', token_type: 'bearer', expires_in: 3600, user };
      return route.fulfill({ headers, json: { ...session, expires_at: Math.floor(Date.now() / 1000) + 3600 } });
    }
    if (pathname.startsWith('/auth/')) return route.fulfill({ headers, json: pathname === '/auth/v1/user' ? user : {} });
    if (pathname === '/rest/v1/profiles') return route.fulfill({ headers, json: [{ id: user.id, display_name: 'Wren', named_at: null }] });
    return route.fulfill({ headers, json: [] });
  });
}

test('the built app signs a person in and stores itself for offline use, with nothing refused', async ({ page }) => {
  const refused = await refusals(page);
  await answerDatabase(page);
  await page.goto(`${app.url}/`);
  await page.getByLabel('Email').fill('wren@lantern.example');
  await page.getByRole('button', { name: 'Email me a code' }).click();
  await page.getByLabel('Sign-in code').fill('246810');
  await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
  // Ready means that the service worker installed, so it fetched and kept every file of the app.
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).active !== null)).toBe(true);
  await onlyTheMarker(page, refused);
});

// The Log comes last: it opens over the page and covers the menu.
for (const [who, tabs] of [
  ['player', ['Scene', 'Pack', 'Magic', 'Player', 'Log']],
  ['gm', ['Players', 'Rules', 'Scene', 'Log']],
] as const) {
  test(`the signed-in screens load with nothing refused (${who})`, async ({ page }) => {
    const refused = await refusals(page);
    await page.goto(`${app.url}/layout.html?as=${who}&magic=1`);
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    for (const tab of tabs) {
      await openTab(page, tab);
      await page.waitForLoadState('networkidle');
    }
    // The bundled fonts came from the app itself.
    expect(await page.evaluate(() => [...document.fonts].filter((font) => font.status === 'loaded').length)).toBeGreaterThan(0);
    await onlyTheMarker(page, refused);
  });
}

test('pictures and the database are let through', async ({ page }) => {
  const refused = await refusals(page);
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><style>rect { fill: rgb(0, 128, 0) }</style><rect width="10" height="10"/></svg>';
  await page.route(`${SUPABASE}/**`, (route) =>
    route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'image/svg+xml', body: svg }),
  );
  await page.goto(`${app.url}/`);
  await expect(page.getByLabel('Email')).toBeVisible();
  const seen = await page.evaluate(
    async ({ base, words }) => {
      const load = async (src: string) => {
        const picture = new Image();
        picture.src = src;
        await picture.decode();
        return picture;
      };
      const stored = await load(`${base}/storage/v1/object/sign/pictures/heron.svg?token=invented`);
      const chosen = await load(URL.createObjectURL(new Blob([words], { type: 'image/svg+xml' })));
      const drawing = document.createElement('canvas').getContext('2d')!;
      drawing.drawImage(chosen, 0, 0);
      const answer = await fetch(`${base}/rest/v1/campaigns`);
      // Whether the live updates' address answers is not the point: the policy is asked before the browser connects.
      new WebSocket(`${base.replace('https:', 'wss:')}/realtime/v1/websocket`).close();
      return { stored: stored.naturalWidth, colour: [...drawing.getImageData(5, 5, 1, 1).data], answer: answer.status };
    },
    { base: SUPABASE, words: svg },
  );
  expect(seen).toEqual({ stored: 10, colour: [0, 128, 0, 255], answer: 200 });
  await onlyTheMarker(page, refused);
});

test('the policy refuses an inline script, and a script, a picture or a request to anywhere else', async ({ page }) => {
  const refused = await refusals(page);
  await page.goto(`${app.url}/`);
  await expect(page.getByLabel('Email')).toBeVisible();
  await page.evaluate(() => {
    const inline = document.createElement('script');
    inline.textContent = 'window.lanternOut = true';
    const elsewhere = document.createElement('script');
    elsewhere.src = 'https://elsewhere.example/heron.js';
    document.body.append(inline, elsewhere);
    new Image().src = 'https://elsewhere.example/heron.png';
    void fetch('https://elsewhere.example/heron').catch(() => undefined);
  });
  await expect
    .poll(() => refused.map((line) => line.replace(/\/heron.*$/, '')).sort())
    .toEqual([
      'connect-src: https://elsewhere.example',
      'img-src: https://elsewhere.example',
      'script-src-elem: https://elsewhere.example',
      'script-src-elem: inline',
    ]);
  expect(await page.evaluate(() => 'lanternOut' in window)).toBe(false);
});

test('a missing asset answers 404, a found one is kept for good, any other path opens the app', async ({ request }) => {
  const page = await request.get(`${app.url}/join/HERON`);
  expect(page.status()).toBe(200);
  const html = await page.text();
  expect(html).toContain('<div id="root">');
  expect(page.headers()['cache-control']).toBeUndefined();

  const script = /src="(\/assets\/main-[^"]+\.js)"/.exec(html)![1]!;
  const found = await request.get(`${app.url}${script}`);
  expect(found.status()).toBe(200);
  expect(found.headers()['cache-control']).toBe('public, max-age=31536000, immutable');

  const missing = await request.get(`${app.url}/assets/main-gone.js`);
  expect(missing.status()).toBe(404);
  expect(missing.headers()['cache-control']).toBeUndefined();
  expect(await missing.text()).not.toContain('<div id="root">');
});
