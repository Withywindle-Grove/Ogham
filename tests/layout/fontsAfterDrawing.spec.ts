// The layout pages' wait for the web fonts (tests/fails.ts, `fontsAfterDrawing`; #210, #217):
//   * no layout test can measure a page before its web fonts have loaded: once `goto` is done, the page has drawn and
//     every font face it declares has loaded;
//   * no layout test can tap on Your campaigns before its list is there, since the list moves what stands under it (#2866);
//   * a page that stays empty after it opens is opened again once, and the report keeps a note of what the page saw;
//   * a page still empty after the second opening fails, and its error says what the page saw both times.
import { expect } from '@playwright/test';
import { firstPageOpened, fontsAfterDrawing, test } from '../fails.ts';
import { SOURCE_PAGES } from './sourcePages.ts';

test.use({ baseURL: SOURCE_PAGES });

const PAGE = '/layout.html?as=gm';
const ENTRY = '**/src/testing/layoutHarness.tsx';

test('once goto is done, the page has drawn and every declared font face has loaded', async ({ page }) => {
  await page.goto(PAGE);
  expect(await page.locator('#root > *').count()).toBeGreaterThan(0);
  const faces = await page.evaluate(() => {
    const all: string[] = [];
    document.fonts.forEach((face) => all.push(`${face.family} ${face.weight} ${face.status}`));
    return all;
  });
  expect(faces.length).toBeGreaterThan(0);
  expect(faces.filter((face) => !face.endsWith(' loaded'))).toEqual([]);
});

test('once goto is done, the campaign list is there, also when it comes late', async ({ page }) => {
  await page.goto(`${PAGE}&slow=1`);
  // Read at once, with no wait of its own.
  expect(await page.locator('.campaign-row').count()).toBeGreaterThan(0);
  expect(await page.getByText('Opening…').count()).toBe(0);
});

test('a list that does not come leaves a note, and another screen’s “Opening…” is not waited for', async ({ page }) => {
  const notes = () => test.info().annotations.filter((note) => note.type === 'list-not-there');
  await page.goto(PAGE);
  await page.evaluate(() => {
    document.body.innerHTML = '<p role="status">Opening…</p>';
  });
  await firstPageOpened(page, 300);
  expect(notes()).toHaveLength(0);
  await page.evaluate(() => {
    document.body.innerHTML = '<section class="picker"><p role="status">Opening…</p></section>';
  });
  await firstPageOpened(page, 300);
  expect(notes()).toHaveLength(1);
});

test('a page whose script failed to load is opened again once, with a note of what it saw', async ({ context }) => {
  const page = await context.newPage();
  let refused = 0;
  await page.route(ENTRY, (route) => (refused++ === 0 ? route.abort() : route.continue()));
  await page.goto(PAGE);
  await fontsAfterDrawing(page, () => page.reload(), 2_000);
  expect(refused).toBe(2);
  expect(await page.locator('#root > *').count()).toBeGreaterThan(0);
  const notes = test.info().annotations.filter((note) => note.type === 'page-reopened');
  expect(notes).toHaveLength(1);
  expect(notes[0]?.description).toContain('request failed:');
  expect(notes[0]?.description).toContain('layoutHarness.tsx');
});

test('a page still empty after the second opening fails, saying what it saw both times', async ({ context }) => {
  const page = await context.newPage();
  await page.route(ENTRY, (route) => route.abort());
  await page.goto(PAGE);
  const error = await fontsAfterDrawing(page, () => page.reload(), 1_000).then(
    () => null,
    (failure: unknown) => (failure instanceof Error ? failure.message : String(failure)),
  );
  expect(error).toContain('stayed empty, opened twice');
  expect(error?.match(/request failed: \S*layoutHarness\.tsx/g)).toHaveLength(2);
});
