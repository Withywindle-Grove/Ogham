// The party's figures over a rule in Adventure (#1744; scene-build SB8; pts-5; page 97, frame 97-G69, chosen 2026-12-22;
// the phone's by Claude), in a real browser on the layout page's invented harbour (`&region=1`, `&region=messy`), at 1180,
// 1024, 820, 1440 and 375 px, light and dark. What it checks, in plain words:
//   * the table stands under the rule's heading and over its words, one circle a character, in columns of one width, each
//     figure under its circle; nothing in it is bolder or of another colour;
//   * on a phone each action's name has its own line, and six characters fit with no scrolling;
//   * messy: eight characters, a name of 45 letters, a chance past its die and one in words keep inside the table's box;
//   * nothing scrolls the page sideways, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { rulesTile } from './gmTiles.ts';

async function openRule(page: Page, heading: string | RegExp, extra: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&caller=1&check=none&dungeon=1${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await (await rulesTile(page, 'Adventure')).click();
  const sheet = page.getByRole('dialog', { name: 'Adventure' });
  await sheet.getByRole('navigation', { name: 'Contents' }).getByRole('button', { name: heading }).click();
  await expect(sheet.getByRole('table').first()).toHaveAttribute('aria-busy', 'false');
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
  return sheet;
}

const clean = async (page: Page) => {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
};
const box = async (l: Locator) => (await l.boundingBox())!;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/party-figures-${name}.png` });

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the party's figures (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = width < 700;

      // Purpose (97-G69; pts-5): the table over the words, a circle a column, each figure under its own circle, none marked.
      test('Doors: one table over the rule', async ({ page }) => {
        const sheet = await openRule(page, 'Doors', '&party=six&region=1');
        const table = sheet.getByRole('table');
        const circles = table.locator('thead .portrait');
        await expect(circles).toHaveCount(6);
        await expect(table.locator('tbody th')).toHaveText(['Listen', 'Force a door', 'Pick a lock']);
        await expect(table.locator('.party-figures__die')).toHaveText(['d8']);
        const cells = table.locator('tbody td');
        await expect(cells).toHaveCount(18);
        const centre = (els: Element[]) => els.map((el) => el.getBoundingClientRect()).map((r) => r.x + r.width / 2);
        const [heads, under] = [await circles.evaluateAll(centre), await cells.evaluateAll(centre)];
        under.forEach((x, i) => expect(Math.abs(x - heads[i % 6]!)).toBeLessThanOrEqual(1));
        const gaps = heads.slice(1).map((x, i) => x - heads[i]!);
        expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
        const looks = await cells.locator('[aria-hidden]').evaluateAll((els) => els.map((el) => [getComputedStyle(el).color, getComputedStyle(el).fontWeight, getComputedStyle(el).fontSize].join()));
        expect([...new Set(looks)]).toHaveLength(1);
        expect(looks[0]).toContain('20px');
        const [title, frame, words] = [await box(sheet.getByRole('heading', { name: 'Doors' })), await box(table), await box(sheet.locator('.rule-text__p').first())];
        expect(frame.y).toBeGreaterThanOrEqual(title.y + title.height);
        expect(words.y).toBeGreaterThan(frame.y + frame.height);
        // The six fit: the table's own box does not scroll.
        expect(await sheet.locator('.party-figures').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        const [name, first] = [await box(table.locator('tbody th').first()), await box(cells.first())];
        if (phone) expect(first.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
        else expect(Math.abs(first.y - name.y)).toBeLessThanOrEqual(1);
        await shot(page, `97-G69-${width}-${scheme}`);
        await clean(page);
      });

      // Purpose (messy data): eight characters, a 45-letter action, three dice, a chance of 999 held to its die and one in
      // the pack's words: no circle or figure is cut, and what does not fit scrolls in the table's own box, not the page.
      test('messy: eight characters, long names, several dice', async ({ page }) => {
        const sheet = await openRule(page, /^The drowned customs house/, '&party=eight&region=messy');
        const table = sheet.getByRole('table').first();
        await expect(table.locator('thead .portrait')).toHaveCount(8);
        await expect(table.locator('.party-figures__die')).toHaveText(['d100', 'd6', 'd8']);
        await expect(table.getByText('100%').first()).toBeAttached();
        const over = await table.locator('td, th').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
        expect(over).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        await shot(page, `messy-${width}-${scheme}`);
        await clean(page);
      });
    });
  }
}
