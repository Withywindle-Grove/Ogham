// The Pack bench's browser steps (ticket #321; scripts/bench-steps.mjs; docs/testing.md, The Pack bench), tried for
// real on the layout page's Rules library with an invented bundle, as `npm run bench:run` drives the app on the test
// project. What it checks, in plain words:
//   * an invented bundle (a pack and its pictures in one .zip) imports through the app's own "Import a file";
//   * a picture is saved for each named screen, in the bench's order, and nothing else (a picture that can't be
//     saved fails the step);
//   * the same file a second time goes in as an Update of the pack already there, not a second copy, also when the
//     library's list is slow to load (#2015);
//   * a picture whose upload fails is reported with its status and its answer (#2015);
//   * a NEW account, who is asked "What should we call you?" first, is passed through that screen by the bench (#549),
//     and an account that already has its name goes straight on without being asked.
// The pictures land in test-results/bench-layout/ (not committed; not gallery pictures).
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { makeZip } from '../../src/testing/makeZip.ts';
import { runBenchSteps, SCREENS } from '../../scripts/bench-steps.mjs';
import { watchUploads } from '../../scripts/bench-uploads.mjs';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: Uint8Array): never };

// A real picture the browser can read: one grey pixel.
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

const PACK = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'bench-heron-isle', name: 'Heron Isle', kind: 'adventure' },
  locations: [{ id: 'reed-landing', name: 'The Reed Landing' }],
  images: [{ id: 'map-landing', file: 'images/map-landing.png', type: 'map', title: 'The Reed Landing', alt: 'A jetty in the reeds.', locationIds: ['reed-landing'] }],
});

const bundle = async () => ({
  name: 'heron-isle.zip',
  mimeType: 'application/zip',
  buffer: Buffer.from(await makeZip({ 'heron-isle/heron-isle.pack.json': PACK, 'heron-isle/images/map-landing.png': PIXEL })),
});

test.use({ viewport: { width: 1180, height: 820 } });

// Purpose: one run on an invented bundle imports it through the app and saves a picture per named screen.
test('imports a bundle and saves a picture per named screen', async ({ page }) => {
  const out = 'test-results/bench-layout/all';
  const result = await runBenchSteps(page, { home: '/layout.html?as=gm', file: await bundle(), packName: 'Heron Isle', campaign: 'The Drowned Marches', out });
  expect(result.updated).toBe(false);
  expect(result.notes).toEqual(['the app said: Heron Isle is in your library.']);
  expect(result.saved).toEqual(SCREENS.map((s) => `${out}/${s.name}.png`));
});

// Purpose: only the screens named are pictured, and a pack already in the library goes in as its Update.
test('a pack already there is updated, and only the named screens are pictured', async ({ page }) => {
  const out = 'test-results/bench-layout/update';
  const first = await runBenchSteps(page, { home: '/layout.html?as=gm', file: await bundle(), packName: 'Heron Isle', campaign: 'The Drowned Marches', out, screens: ['library'] });
  expect(first.updated).toBe(false);
  // The layout page keeps its stand-in data only while it stays open, so the second run starts from Your campaigns
  // without opening the page again.
  await page.getByRole('button', { name: 'Your campaigns' }).first().click();
  const again = await runBenchSteps(page, { home: '/layout.html?as=gm', file: await bundle(), packName: 'Heron Isle', campaign: 'The Drowned Marches', out, screens: ['preview'] });
  expect(again.updated).toBe(true);
  expect(again.saved).toEqual([`${out}/preview.png`]);
});

// Purpose: when the library's list is slow to load, the bench waits for it, so the pack goes in as its Update and never
// as a second copy (#2015: it looked for Update before the list was there).
test('waits for a slow library before it chooses between Update and Import', async ({ page }) => {
  const input = { home: '/layout.html?as=gm&net=live', file: await bundle(), packName: 'Heron Isle', campaign: 'The Drowned Marches', out: 'test-results/bench-layout/slow', screens: ['library'] };
  await runBenchSteps(page, input);
  await page.getByRole('button', { name: 'Your campaigns' }).first().click();
  await expect(page.getByRole('heading', { name: 'Your campaigns' })).toBeVisible();
  await page.evaluate(() => ((window as unknown as { harnessNet?: string }).harnessNet = 'hold'));
  const again = runBenchSteps(page, input);
  // The library is open and its list is not: the moment the bench used to choose at.
  await expect(page.getByRole('heading', { name: 'Rules library' })).toBeVisible();
  await expect(page.getByText('Opening…')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByRole('region', { name: 'Preview' })).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { harnessRelease: () => void }).harnessRelease());
  expect((await again).updated).toBe(true);
  await expect(page.getByLabel('Update Heron Isle from a file')).toHaveCount(1);
});

// Purpose: in a real browser, a picture refused by Storage is reported with its status and its answer, one whose
// connection drops as having no answer, and one that goes in as in (#2015). The layout page has no Storage, so the
// page sends the three itself, and the test answers them.
test('reports the status and the answer of a failed picture upload', async ({ page }) => {
  await page.goto('/layout.html?as=gm');
  const at = `${new URL(page.url()).origin}/storage/v1/object/pack-files/pack-1`;
  await page.route(`${at}/map-landing`, (route) => route.fulfill({ status: 200, json: { Key: 'x' } }));
  await page.route(`${at}/map-jetty`, (route) => route.fulfill({ status: 429, headers: { 'retry-after': '2' }, json: { message: 'too many requests' } }));
  await page.route(`${at}/map-reeds`, (route) => route.abort());
  const uploads = watchUploads(page.context());
  const names = ['map-landing', 'map-jetty', 'map-reeds'];
  await page.evaluate(async ([where, ids]) => {
    for (const id of ids) {
      const body = new FormData();
      body.append('', new Blob(['a picture'], { type: 'image/png' }));
      await fetch(`${where}/${id}`, { method: 'POST', body }).catch(() => undefined);
    }
  }, [at, names] as const);
  const lines = await uploads.lines(names.map((id) => ({ id, map: true, inBundle: true })));
  expect(lines).toHaveLength(3);
  expect(lines[0]).toContain('1 went in, with 3 sent');
  expect(lines[1]).toMatch(/^failed: map-jetty, number 2 sent: status 429; \{"message":"too many requests"\}; retry-after 2; after \d+ ms$/);
  expect(lines[2]).toMatch(/^failed: map-reeds, number 3 sent: no answer: .+; after \d+ ms$/);
});

// Purpose: a new account, stopped at "What should we call you?", gets its display name typed in and goes on to the
// Rules library with no help (#549). The layout page's signed-out start, with the stand-in's accepted code, makes one.
test('a new account is passed through the name screen', async ({ page }) => {
  const out = 'test-results/bench-layout/new-account';
  // The address fills the code in and the tap sends it (#1596); the bench then starts from the name screen it finds.
  await page.goto('/layout.html?code=246810&email=bench@example.invalid');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
  const result = await runBenchSteps(page, { home: '/layout.html', file: await bundle(), packName: 'Heron Isle', campaign: 'The Drowned Marches', out, screens: ['library'] });
  expect(result.namedAs).toBe('Pack bench');
  expect(result.updated).toBe(false);
  expect(result.saved).toEqual([`${out}/library.png`]);
  await expect(page.getByRole('heading', { name: 'What should we call you?' })).toHaveCount(0);
});

// Purpose: an account that already has its name is never asked: the bench goes straight on and reports no name given.
test('an account with its name goes straight on', async ({ page }) => {
  const result = await runBenchSteps(page, { home: '/layout.html?as=gm', file: await bundle(), packName: 'Heron Isle', campaign: 'The Drowned Marches', out: 'test-results/bench-layout/named', screens: ['library'] });
  expect(result.namedAs).toBeNull();
});
