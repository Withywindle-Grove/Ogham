// The layout pages' wait for the web fonts (tests/fails.ts, `fontsAfterDrawing`; #210, #217):
//   * no layout test can measure a page before its web fonts have loaded: once `goto` is done, the page has drawn and
//     every font face it declares has loaded;
//   * a page that stays empty after it opens is opened again once, and the report keeps a note of what the page saw;
//   * a page still empty after the second opening fails, and its error says what the page saw both times.
import { expect } from '@playwright/test';
import { fontsAfterDrawing, test } from '../fails.ts';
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
