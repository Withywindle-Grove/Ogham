// The Freeform page (#2403; page 106, frame 106-6a, approved 2026-12-28), in a real browser on the creation world
// (?as=new&creation=full). What it checks, in plain words:
//   * the tiles follow the groups of the sheet layout, 12 px apart, the portrait right of the name on a tablet;
//   * on a tablet the boxes of a group stand side by side with their names under them; on a phone one under the other;
//   * with a printed sheet in the pack (&printed=1, #2485) the boxes stand in the sheet's order, side by side where the
//     sheet has them so, and what it has no box for stands last under "Not on the sheet";
//   * the campaign's name, the Log's button and the headings of the groups are not on the page;
//   * the states 106-6a does not draw (long names, five leanings, a field from a table, a portrait, a refusal, no pack)
//     and Larger text: no control under 44 px, no word cut, nothing past the side.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light', larger: false },
  { width: 1180, height: 820, scheme: 'dark', larger: false },
  { width: 820, height: 1180, scheme: 'light', larger: false },
  { width: 375, height: 812, scheme: 'light', larger: false },
  { width: 375, height: 812, scheme: 'dark', larger: false },
  { width: 1180, height: 820, scheme: 'light', larger: true },
  { width: 375, height: 812, scheme: 'light', larger: true },
] as const;

// The harness runs in Node, whose types the project does not install (hard rule 9).
declare const Buffer: { from(text: string, encoding: 'base64'): never };
/** One black pixel, as a picture chosen on the device. */
const PICTURE = { name: 'wren.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64') };

const box = async (at: Locator) => (await at.boundingBox())!;
const send = (page: Page) => page.getByRole('button', { name: 'Send to the GM', exact: true });

async function toFreeform(page: Page, query = '') {
  await page.goto(`/layout.html?as=new&creation=full${query}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character', exact: true }).click();
  await page.getByRole('button', { name: /^Freeform/ }).click();
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('Who are they?');
  await page.evaluate(() => document.fonts.ready);
}

/** The words of the page's names that break inside themselves ("Nimblenes / s"). */
const brokenNames = (page: Page) =>
  page.locator('.freeform-page .small-name').evaluateAll((names) =>
    names.flatMap((name) => {
      const text = name.firstChild;
      if (!text?.textContent) return [];
      return [...text.textContent.matchAll(/[^\s-]+/g)].flatMap((word) => {
        const range = document.createRange();
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1 ? [word[0]] : [];
      });
    }),
  );

async function checked(page: Page, name: string, fullPage = true) {
  expect(await brokenNames(page)).toEqual([]);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const { width, height, scheme, larger } of VIEWS) {
  const at = `${width}-${scheme}${larger ? '-larger' : ''}`;
  const wide = width >= 700;
  test.describe(`the Freeform page at ${at}`, () => {
    test.beforeEach(async ({ page }) => {
      test.slow();
      await page.setViewportSize({ width, height });
      await page.addInitScript(([theme, size]) => {
        localStorage.setItem('grimoire.theme', theme!);
        if (size) localStorage.setItem('grimoire.textSize', size);
      }, [scheme, larger ? 'larger' : '']);
    });

    test('its tiles follow the sheet layout', async ({ page }) => {
      await toFreeform(page);
      const tiles = await allOf(page.locator('.freeform-page .tile-surface'), { atLeast: 6 });
      const boxes = await Promise.all(tiles.map(box));
      // Down the page, each row starts 12 px under the one before; two tiles of one row have one top.
      const tops = [...new Set(boxes.map((b) => Math.round(b.y)))];
      for (const [i, top] of tops.entries()) {
        if (i === 0) continue;
        const above = Math.max(...boxes.filter((b) => Math.round(b.y) < top).map((b) => b.y + b.height));
        expect(top - above).toBeGreaterThanOrEqual(11.5);
      }
      const [name, portrait] = [await box(page.getByLabel('Name', { exact: true })), await box(page.getByText('Add a portrait', { exact: true }))];
      if (wide) expect(portrait.x).toBeGreaterThan(name.x + name.width);
      else expect(portrait.y).toBeGreaterThan(name.y + name.height);
      // The scores: side by side on a tablet, one under the other on a phone, the name under its box or left of it.
      const scores = page.getByRole('group', { name: 'Abilities', exact: true });
      const [first, second, firstName] = [await box(scores.getByRole('textbox', { name: 'Muscle', exact: true })), await box(scores.getByRole('textbox', { name: 'Nimbleness', exact: true })), await box(scores.getByText('Muscle', { exact: true }))];
      if (wide) {
        expect(second.y).toBeCloseTo(first.y, 0);
        expect(firstName.y).toBeGreaterThanOrEqual(first.y + first.height);
      } else {
        expect(second.y).toBeGreaterThan(first.y);
        expect(firstName.x + firstName.width).toBeLessThanOrEqual(first.x);
      }
      // What went.
      await expect(page.getByText('Abilities', { exact: true })).toHaveCount(0);
      await expect(page.getByText(/New character in|Not on the sheet/)).toHaveCount(0);
      for (const log of await allOf(page.locator('.log-button'), { atLeast: 0 })) await expect(log).toBeHidden();
      await checked(page, `freeform-${at}`);
    });

    test("its tiles follow the setting's printed sheet", async ({ page }) => {
      await toFreeform(page, '&printed=1');
      // Every name on the page, in the order it is read: the sheet's own, then what the sheet has no box for.
      const names = await page.locator('.freeform-page .small-name').allTextContents();
      expect(names).toEqual(['Name', 'Kindred', 'Class', 'Leaning', 'Affiliation', 'Muscle', 'Nimbleness', 'Grit', 'Wit', 'Lore', 'Charm', 'Hit points', 'Level', 'Save vs mire', 'Spell ward', 'Armour', 'Attack', 'Movement', 'Hark', 'Languages', 'Literacy', 'Title', 'Background', 'Motto', 'Backstory (optional)']);
      const heading = page.getByRole('heading', { name: 'Not on the sheet', exact: true });
      const top = async (label: string) => (await box(page.getByText(label, { exact: true }))).y;
      expect(await top('Title')).toBeGreaterThan((await box(heading)).y);
      // The space of a section heading: 24 px over it and 8 px under it.
      const tiles = await Promise.all((await allOf(page.locator('.freeform-page .tile-surface'), { atLeast: 9 })).map(box));
      const at20 = await box(heading);
      const above = Math.max(...tiles.filter((t) => t.y < at20.y).map((t) => t.y + t.height));
      const under = Math.min(...tiles.filter((t) => t.y > at20.y).map((t) => t.y));
      expect([at20.y - above, under - at20.y - at20.height].map(Math.round)).toEqual([24, 8]);
      // Two tiles that the sheet has side by side stand so on a tablet.
      const [speed, tongues] = [await box(page.getByLabel('Movement', { exact: true })), await box(page.getByLabel('Languages', { exact: true }))];
      if (wide) expect(tongues.x).toBeGreaterThan(speed.x + speed.width);
      else expect(tongues.y).toBeGreaterThan(speed.y);
      await checked(page, `freeform-printed-${at}`);
    });

    test("long names on the setting's printed sheet", async ({ page }) => {
      await toFreeform(page, '&printed=1&ownFields=long&leanings=5&liege=1');
      await page.getByLabel('Name', { exact: true }).fill('Wilhelmina Thistledown of the Lower Causeway');
      await page.getByLabel('Kindred', { exact: true }).selectOption({ label: 'Stone kin' });
      await checked(page, `freeform-printed-long-${at}`);
    });

    test('long names, a Yes/No, a table and five leanings', async ({ page }) => {
      await toFreeform(page, '&ownFields=long&leanings=5&liege=1');
      await page.getByLabel('Name', { exact: true }).fill('Wilhelmina Thistledown of the Lower Causeway');
      await page.locator('input[type="file"]').setInputFiles(PICTURE);
      await expect(page.getByText('Change portrait')).toBeVisible();
      await page.getByLabel('Kindred', { exact: true }).selectOption({ label: 'Stone kin' });
      await page.getByLabel('Leaning', { exact: true }).selectOption('Causeway-keeper');
      await checked(page, `freeform-long-${at}`);
    });

    test('a refusal opens at the button', async ({ page }) => {
      await toFreeform(page);
      await send(page).click();
      const said = page.getByText(/^Give (your|the) character a name/);
      await expect(said).toBeVisible();
      const words = await box(said);
      expect(words.x).toBeGreaterThanOrEqual(0);
      expect(words.x + words.width).toBeLessThanOrEqual(width);
      await checked(page, `freeform-refused-${at}`, false);
    });
  });
}

// Purpose: while the character is on its way the button says so, and the page stays as it was.
test('the button says "Sending…" while it sends', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await toFreeform(page, '&slow=1');
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await page.getByLabel('Hit points', { exact: true }).fill('6');
  await page.getByRole('button', { name: 'Reed', exact: true }).click();
  await send(page).click();
  await expect(page.getByRole('button', { name: 'Sending…', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/layout-screens/freeform-sending-1180.png' });
  await expect(page.getByRole('heading', { name: 'Tam is ready' })).toBeVisible();
});

for (const width of [1180, 375]) {
  test(`with no pack, the Freeform page asks a name, a level and a backstory at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('/layout.html?as=new');
    await page.getByRole('button', { name: /The Weary Causeway/ }).click();
    await page.getByRole('button', { name: /Make another character/ }).click();
    await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('Who are they?');
    await expect(page.getByLabel('Kindred', { exact: true })).toHaveCount(0);
    await checked(page, `freeform-no-pack-${width}`);
  });
}
