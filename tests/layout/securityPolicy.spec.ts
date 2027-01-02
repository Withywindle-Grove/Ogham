// The packaged app under its security policy (#1597), which the browser enforces (#1645): what the policy does not name
// is blocked for every player, so this check is what says that it breaks nothing. The app is built and packaged as a
// deploy packages it, and served with the headers the package holds (scripts/packaged-app.mjs). Purposes, in plain words:
//   1. The built app opens, signs a person in and stores itself for offline use, and the browser refuses nothing. Opened
//      again from that stored copy, it has the same policy and still opens.
//   2. The signed-in screens (every tab of the player and of the GM, on the stand-in database) load with nothing
//      refused, styles and fonts included.
//   3. What a session loads beyond the app's own files is let through: a stored picture, a picture just chosen (an SVG
//      with its own styles keeps them), the database and its live updates.
//   4. The screens that load the most do it with nothing refused: a dungeon map cut from stored pictures, the arrival in
//      a town, a picture shown to the players, a campaign's stored picture, a portrait chosen on the device, and the
//      printed sheet with its pages, its portrait and its PDF. The gallery and the print trial of a preview too.
//   5. The policy does refuse: an inline script, and a script, a picture or a request to anywhere else. Without this,
//      a check that never saw a refusal would pass on a broken policy.
//   6. A missing file under /assets/ answers 404, a found one is kept for good, and any other path opens the app.
import { expect, type Locator, type Page } from '@playwright/test';
import { startPackagedApp, SUPABASE, type PackagedApp } from '../../scripts/packaged-app.mjs';
import { ARRIVAL_ART } from '../../src/testing/arrivalPictures.ts';
import { CRAB_ALT } from '../../src/testing/shownPictures.ts';
import { test } from '../fails.ts';
import { groundFloor } from './gmMap.ts';
import { openTab } from './playerTabs.ts';

// The harness runs in Node, whose types the project does not install (hard rule 9).
declare const Buffer: { from(text: string, encoding: 'base64'): never };

/** One black pixel, as a picture chosen on the device. */
const PICTURE = { name: 'wren.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64') };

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

// Purpose: an installed app opens from the copy it stored, and the browser takes the policy from that copy's headers.
test('the stored copy of the app opens under the same policy, with nothing refused', async ({ page }) => {
  const refused = await refusals(page);
  await page.goto(`${app.url}/`);
  await expect(page.getByLabel('Email')).toBeVisible();
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await page.reload();
  await expect(page.getByLabel('Email')).toBeVisible();
  // A service worker answered this load, so the page is the stored copy.
  expect(await page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).workerStart)).toBeGreaterThan(0);
  // The marker is refused, so the stored copy holds the policy.
  await onlyTheMarker(page, refused);
});

/** Answers every stored picture's link with this drawing. */
const servePictures = (page: Page, body: string) =>
  page.route(`${SUPABASE}/storage/**`, (route) => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'image/svg+xml', body }));

/** That these pictures are there and the browser drew each one. */
async function drawn(pictures: Locator) {
  await expect(pictures.first()).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => pictures.evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
}

// Purpose: 4 above. Each opens its screen as its own layout check does, and looks at the picture itself: a picture that
// the browser refused has no width.
test('a dungeon map opens from stored pictures, with nothing refused', async ({ page }) => {
  const refused = await refusals(page);
  await servePictures(page, groundFloor());
  await page.goto(`${app.url}/layout.html?as=gm&bigMap=ways`);
  await drawn(page.getByRole('dialog', { name: 'Dungeon map' }).locator('.big-map__img'));
  await onlyTheMarker(page, refused);
});

test('the arrival in a town shows its picture, with nothing refused', async ({ page }) => {
  const refused = await refusals(page);
  await servePictures(page, ARRIVAL_ART['art']!);
  await page.goto(`${app.url}/layout.html?as=gm&arrival=art`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await drawn(page.locator('.arrival img'));
  await onlyTheMarker(page, refused);
});

test('a picture shown to the players, and a campaign’s stored picture, load with nothing refused', async ({ page }) => {
  const refused = await refusals(page);
  await servePictures(page, '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#2f6b4a"/></svg>');
  await page.goto(`${app.url}/layout.html?as=player&p1=1&notices=1&shownPicture=1`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Scene');
  await drawn(page.getByRole('button', { name: `Put away the picture: ${CRAB_ALT}` }).getByRole('img'));
  await page.goto(`${app.url}/layout.html?as=gm&railSigil=1`);
  await drawn(page.locator(`img[src^="${SUPABASE}/storage/"]`));
  await onlyTheMarker(page, refused);
});

test('a portrait chosen on the device shows, with nothing refused', async ({ page }) => {
  const refused = await refusals(page);
  await page.goto(`${app.url}/layout.html?as=new&creation=full`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character', exact: true }).click();
  await page.getByRole('button', { name: /^Freeform/ }).click();
  await page.locator('input[type="file"]').setInputFiles(PICTURE);
  await expect(page.getByText('Change portrait')).toBeVisible();
  await drawn(page.locator('img[src^="blob:"]'));
  await onlyTheMarker(page, refused);
});

test('the printed sheet shows its pages and gives its PDF, with nothing refused', async ({ page }) => {
  const refused = await refusals(page);
  const portraits: string[] = [];
  await page.route(`${SUPABASE}/storage/**`, (route) => {
    portraits.push(route.request().url());
    return route.fulfill({ path: 'src/testing/printSheet/low-marsh-portrait.png', headers: { 'access-control-allow-origin': '*', 'content-type': 'image/png' } });
  });
  await page.goto(`${app.url}/layout.html?print=two`);
  const popUp = page.getByRole('dialog', { name: 'Print' });
  const pages = popUp.getByRole('region', { name: 'Pages' }).getByRole('img');
  await expect(pages).toHaveCount(2, { timeout: 20_000 });
  await drawn(pages);
  expect(portraits.length).toBeGreaterThan(0);
  const download = page.waitForEvent('download');
  await popUp.getByRole('button', { name: 'Print or save' }).click();
  expect(await (await download).failure()).toBeNull();
  await onlyTheMarker(page, refused);
});

// Purpose: a preview also serves the gallery and the print trial, where looks are approved, under the same policy.
test('a preview’s gallery and print trial load with nothing refused', async ({ page }) => {
  const refused = await refusals(page);
  await page.goto(`${app.url}/gallery.html`);
  await drawn(page.locator('img.book-rows__small, .book-rows__small img'));
  await page.goto(`${app.url}/gallery-print.html`);
  await drawn(page.locator('.print-trial__pages img'));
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
