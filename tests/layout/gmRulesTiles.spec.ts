// The GM's Rules tile, Region and Adventure (#1742; scene-build SB17; pts-4 to pts-6; page 97, frames 97-G67 and 97-G68,
// approved 2026-12-22 17:10 UTC, 97-G69 and 97-P12, approved 2026-12-22 14:02 UTC, the phone's by Claude), in a real browser
// on the layout page's invented harbour with `&region=1` (`&region=messy`: 45-letter names, 999, a long list, a wide
// table), at 1180, 1024, 820, 1440 and 375 px, light and dark. What it checks, in plain words:
//   * Rules opens two tiles of one width that fill the row (#2357, F59): Region and Adventure, their words whole;
//   * Region has no title: its two tabs stand on the ✕'s line, the chosen one filled; it opens on Knowledge, the harbour's
//     before the island's; on Rules the harbour's encounter rule shows and the island's does not;
//   * the harbour's short facts stand under its name, and each heading has its eye at the right, on one line with it
//     (rgs-1, rgs-2);
//   * Encounters and Resting stand first on Rules, two boxes of one size (97-G24, approved 2026-12-21; #1680);
//   * Adventure has the headings at the left and the open one's page at the right, its heading on the ✕'s line and still
//     in view when the page is scrolled; the headings stay where they are from page to page; on a phone, one step at a time;
//   * with no part marked, the reader says so;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openRegion, regionTab, rulesTile } from './gmTiles.ts';

async function openScene(page: Page, extra = '&region=1') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&dungeon=1${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.scene-page')).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
}

async function settled(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/gm-rules-${name}.png` });

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};
const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
const reader = (page: Page) => page.getByRole('dialog', { name: 'Adventure' });
const headings = (sheet: Locator) => sheet.getByRole('heading').allTextContents();

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's Rules tile (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = width < 700;

      // Purpose (97-G67; #2357, F59): the row Rules opens is Region and Adventure alone, of one width, the row full.
      test('Rules opens two tiles of one width', async ({ page }) => {
        await openScene(page);
        await rulesTile(page, 'Region');
        const row = page.getByRole('group', { name: 'Rules', exact: true });
        const places = row.locator('.raised-tile');
        await expect(places).toHaveText(['Region', 'Adventure']);
        const boxes = await places.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as { width: number; y: number; right: number }));
        const whole = await box(row);
        expect(Math.abs(boxes[1]!.right - (whole.x + whole.width))).toBeLessThanOrEqual(1);
        for (const b of boxes) {
          expect(Math.abs(b.width - boxes[0]!.width)).toBeLessThanOrEqual(1);
          expect(Math.abs(b.y - boxes[0]!.y)).toBeLessThanOrEqual(1);
        }
        expect(await page.locator('.raised-tile__word').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
        await settled(page);
        await page.screenshot({ path: `test-results/layout-screens/gm-rules-tiles-${width}-${scheme}.png`, fullPage: true });
        await clean(page);
      });

      // Purpose (97-G68; 97-G24): the tabs on the ✕'s line and no title; each tab's levels, narrowest first; the island's
      // encounter rule gives way to the harbour's.
      test('Region: Knowledge and Rules by level', async ({ page }) => {
        await openScene(page);
        const sheet = await openRegion(page);
        const knowledge = regionTab(sheet, 'Knowledge');
        await expect(knowledge).toHaveAttribute('aria-pressed', 'true');
        expect(await headings(sheet)).toEqual(['The Drowned Harbour', 'Where is this place?', 'What is here?', 'Who is here?', 'What do they know?', 'Saltwick Island', 'What does everyone say?']);
        const [tab, other, close, card] = [await box(knowledge), await box(regionTab(sheet, 'Rules')), await box(sheet.getByRole('button', { name: 'Close' })), await box(sheet)];
        expect(Math.abs(middle(tab) - middle(close))).toBeLessThanOrEqual(6);
        expect(Math.abs(tab.width - other.width)).toBeLessThanOrEqual(1);
        expect(close.x).toBeGreaterThan(other.x + other.width);
        // On a phone the sheet stands at the foot, the full width; else in the middle.
        if (phone) expect([Math.round(card.x), Math.round(card.width), Math.round(card.y + card.height)]).toEqual([0, width, 812]);
        else expect(Math.abs(card.x * 2 + card.width - width)).toBeLessThanOrEqual(2);
        await settled(page);
        await shot(page, `region-knowledge-${width}-${scheme}`);
        await clean(page);
        await regionTab(sheet, 'Rules').click();
        expect(await headings(sheet)).toEqual(['The Drowned Harbour', 'Rowing the harbour', 'Sinking in the cold water', 'Encounters in the harbour', 'Saltwick Island', 'The salt wind']);
        // The four rules' eyes, and the two switches.
        await expect(sheet.getByRole('switch')).toHaveCount(6);
        await settled(page);
        await shot(page, `region-rules-${width}-${scheme}`);
        await clean(page);
      });

      // Purpose (97-G24; #1680): Encounters and Resting stand over the first level, two boxes of one size, side by side but
      // on a phone, where they stand one under the other, 8 px or more and a thin line between (#2452); neither name breaks; a tap turns one off and moves nothing.
      test('Region: the Encounters and Resting switches', async ({ page }) => {
        await openScene(page);
        const sheet = await openRegion(page, 'Rules');
        const [encounters, resting] = [sheet.getByRole('switch', { name: 'Encounters', exact: true }), sheet.getByRole('switch', { name: 'Resting', exact: true })];
        await expect(encounters).toHaveAttribute('aria-checked', 'true');
        const [a, b, name] = [await box(encounters), await box(resting), await box(sheet.getByRole('heading', { name: 'The Drowned Harbour' }))];
        expect([Math.round(b.width), Math.round(b.height)]).toEqual([Math.round(a.width), Math.round(a.height)]);
        if (phone) {
          expect(b.y).toBeGreaterThanOrEqual(a.y + a.height + 8);
          for (const row of [a, b]) expect(row.height).toBeGreaterThanOrEqual(44);
          expect(await resting.evaluate((el) => getComputedStyle(el.closest('.region-sheet__switch')!).borderTopStyle)).toBe('solid');
        } else expect([Math.round(b.y), b.x >= a.x + a.width + 8]).toEqual([Math.round(a.y), true]);
        expect(name.y).toBeGreaterThanOrEqual(b.y + b.height);
        for (const word of [encounters, resting]) expect(await word.locator('.switch__name').evaluate((el) => el.getClientRects()[0]!.height < 1.9 * parseFloat(getComputedStyle(el).fontSize))).toBe(true);
        await resting.click();
        await expect(resting).toHaveAttribute('aria-checked', 'false');
        await expect(encounters).toHaveAttribute('aria-checked', 'true');
        expect(await box(resting)).toEqual(b);
        await settled(page);
        await shot(page, `97-G24-region-switches-${width}-${scheme}`);
        await clean(page);
      });

      // Purpose (97-G46, 97-G47; #1680): the ⋯ menu's last row is Exploration; its pop-up is one joined row of four choices
      // of one size (#2296), two by two on a phone, each word whole, the one now chosen; the ✕ stands inside the card, clear
      // of them.
      test('⋯: the Exploration row and its four choices', async ({ page }) => {
        await openScene(page);
        await page.getByRole('button', { name: 'Time options' }).click();
        const row = page.getByRole('button', { name: /^Exploration(?! method)/ });
        await expect(row).toHaveText(/^Exploration (Dungeon|Wilderness|Waterborne)$/);
        expect(await row.evaluate((el) => el.parentElement!.lastElementChild === el), 'the last row').toBe(true);
        await row.scrollIntoViewIfNeeded();
        await settled(page);
        await page.screenshot({ path: `test-results/layout-screens/97-G46-exploration-row-${width}-${scheme}.png` });
        await clean(page);
        await row.click();
        const sheet = page.getByRole('dialog', { name: 'Exploration', exact: true });
        const ways = sheet.getByRole('group', { name: 'Way of exploring' }).getByRole('button');
        await expect(ways).toHaveText(['Dungeon', 'Point to point', 'Wilderness', 'Waterborne']);
        await expect(sheet.getByRole('button', { pressed: true })).toHaveCount(1);
        await settled(page);
        const boxes = [await box(ways.nth(0)), await box(ways.nth(1)), await box(ways.nth(2)), await box(ways.nth(3))];
        for (const [i, b] of boxes.entries()) {
          expect(Math.abs(b.width - boxes[0]!.width)).toBeLessThanOrEqual(1);
          expect(b.height).toBeGreaterThanOrEqual(44);
          expect(Math.abs(b.y - (boxes[0]!.y + (phone && i > 1 ? boxes[0]!.height : 0)))).toBeLessThanOrEqual(2);
        }
        expect(await ways.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
        const close = await box(sheet.getByRole('button', { name: /^Close/ }));
        expect(close.x).toBeGreaterThanOrEqual(boxes[3]!.x + boxes[3]!.width);
        await page.screenshot({ path: `test-results/layout-screens/97-G47-exploration-${width}-${scheme}.png` });
        await clean(page);
        // Point to point (#2296): the pop-up closes, the menu's row says it, and its bold words are whole when it opens again.
        await ways.nth(1).click();
        await expect(sheet).toHaveCount(0);
        await page.getByRole('button', { name: 'Time options' }).click();
        await expect(row).toHaveText('Exploration Point to point');
        await settled(page);
        await page.screenshot({ path: `test-results/layout-screens/exploration-row-point-to-point-${width}-${scheme}.png` });
        await row.click();
        await expect(sheet.getByRole('button', { pressed: true })).toHaveText(['Point to point']);
        await settled(page);
        expect(await ways.evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/exploration-point-to-point-${width}-${scheme}.png` });
        await clean(page);
      });

      // Purpose (#2432; drawing B, Francis 2026-12-29): with weather rules, under the four ways stands the switch Outdoors: a
      // thin line over it from the row's left edge, the same room over the line, over the switch and under it. A tap turns it
      // with the pop-up open and moves nothing; the page's Weather tile goes and comes with it.
      test('⋯: the switch Outdoors under the ways', async ({ page }) => {
        await openScene(page, '&explored=dungeon&open=1&daylight=1&sky=in');
        await expect(page.getByRole('button', { name: /^Weather: Drizzle/ })).toBeVisible();
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: /^Exploration(?! method)/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Exploration', exact: true });
        const outdoors = sheet.getByRole('switch', { name: 'Outdoors' });
        const track = outdoors.locator('.switch__track');
        await expect(outdoors).toBeChecked();
        await settled(page);
        const card = await box(sheet);
        const line = await box(sheet.locator('.exploration-sheet__sky'));
        const on = await box(track);
        const over = on.y - line.y;
        expect(Math.abs(over - (card.y + card.height - on.y - on.height)), 'the room over and under').toBeLessThanOrEqual(2);
        expect((await box(outdoors)).height).toBeGreaterThanOrEqual(44);
        const ways = await box(sheet.getByRole('group', { name: 'Way of exploring' }));
        expect(Math.abs(line.y - ways.y - ways.height - over), 'the room between the ways and the line').toBeLessThanOrEqual(2);
        expect(Math.abs(line.x - ways.x)).toBeLessThanOrEqual(1);
        const face = (l: Locator) => l.evaluate((el) => getComputedStyle(el).fontFamily);
        await expect(outdoors.locator('.switch__name')).toHaveCSS('font-size', '20px');
        expect(await face(outdoors.locator('.switch__name'))).toBe(await face(sheet.getByRole('button', { name: 'Dungeon' })));
        await page.screenshot({ path: `test-results/layout-screens/exploration-outdoors-on-${width}-${scheme}.png` });
        await clean(page);
        await outdoors.click();
        await expect(outdoors).not.toBeChecked();
        await expect(page.getByRole('button', { name: /^Weather/, includeHidden: true })).toHaveCount(0);
        await settled(page);
        expect([await box(sheet), await box(track)]).toEqual([card, on]);
        await page.screenshot({ path: `test-results/layout-screens/exploration-outdoors-off-${width}-${scheme}.png` });
        await clean(page);
        await outdoors.click();
        await expect(page.getByRole('button', { name: /^Weather: Drizzle/, includeHidden: true })).toHaveCount(1);
      });

      // Purpose (rgs-1, rgs-2): the short facts stand under the place's name, before the first heading, at the reading size;
      // each heading has its eye on its own line, all at one right edge inside the sheet, read aloud as "Shown to the
      // players" (a shared section is everyone's, #1924); a tap opens the eye there and then, and moves nothing.
      test('Region: the short facts first, and an eye at each heading', async ({ page }) => {
        await openScene(page);
        const sheet = await openRegion(page);
        await expect(sheet.getByRole('switch')).toHaveCount(5);
        const facts = sheet.getByRole('group', { name: 'Facts' });
        await expect(facts.locator('p')).toHaveText(['Ruler. The harbour watch, for the lighthouse keeper.', 'Tides. Two a day; the bar dries at low water.', 'Landing. A silver piece for each boat, paid at the first jetty.']);
        expect(await facts.locator('p').first().evaluate((el) => getComputedStyle(el).fontSize)).toBe('20px');
        const where = sheet.getByRole('heading', { name: 'Where is this place?' });
        const [name, lines, first] = [await box(sheet.getByRole('heading', { name: 'The Drowned Harbour' })), await box(facts), await box(where)];
        expect(lines.y).toBeGreaterThanOrEqual(name.y + name.height);
        expect(first.y).toBeGreaterThanOrEqual(lines.y + lines.height);
        const card = await box(sheet);
        const eyes: number[] = [];
        for (const heading of ['Where is this place?', 'What is here?', 'Who is here?']) {
          const [title, eye] = [await box(sheet.getByRole('heading', { name: heading })), await box(sheet.getByRole('switch', { name: `Shown to the players: ${heading}` }))];
          expect(Math.abs(middle(title) - middle(eye))).toBeLessThanOrEqual(2);
          expect(eye.x).toBeGreaterThanOrEqual(title.x + title.width);
          eyes.push(Math.round(eye.x + eye.width));
        }
        expect(new Set(eyes).size).toBe(1);
        expect(eyes[0]!).toBeLessThanOrEqual(card.x + card.width);
        const what = sheet.getByRole('switch', { name: 'Shown to the players: What is here?' });
        await expect(what).toHaveAttribute('aria-checked', 'false');
        const before = await box(sheet.getByRole('heading', { name: 'Who is here?' }));
        await what.click();
        await expect(what).toHaveAttribute('aria-checked', 'true');
        expect(await box(sheet.getByRole('heading', { name: 'Who is here?' }))).toEqual(before);
        await settled(page);
        await shot(page, `region-eyes-${width}-${scheme}`);
        await clean(page);
      });

      // Purpose (97-G69, 97-P12): the headings beside the open page, both steady; on a phone one step at a time.
      test('Adventure: the rule reader', async ({ page }) => {
        await openScene(page);
        await (await rulesTile(page, 'Adventure')).click();
        const sheet = reader(page);
        const contents = sheet.getByRole('navigation', { name: 'Contents' });
        // The packs in the campaign's order, each in its own.
        await expect(contents.getByRole('button')).toHaveText(['Swimming and climbing', 'Turns and time', 'Light', 'Marching order', 'Doors', /^What listens/, 'Searching', 'Resting', 'Getting lost']);
        await expect(sheet.getByText('Adventure', { exact: true })).toHaveCount(0);
        await settled(page);
        if (phone) await shot(page, `reader-list-${width}-${scheme}`);
        await clean(page);
        const doors = contents.getByRole('button', { name: 'Doors' });
        const before = await box(doors);
        await doors.click();
        const title = sheet.getByRole('heading', { name: 'Doors' });
        await expect(sheet.getByRole('article')).toContainText('Only someone trained with picks can open a lock without its key.');
        await expect(sheet.getByText('River Rules, p. 12')).toBeVisible();
        expect(await sheet.locator('.rule-text__p').first().evaluate((el) => getComputedStyle(el).fontSize)).toBe('20px');
        const [head, close] = [await box(title), await box(sheet.getByRole('button', { name: 'Close' }))];
        expect(Math.abs(middle(head) - middle(close))).toBeLessThanOrEqual(8);
        if (phone) {
          await expect(contents).toHaveCount(0);
          await expect(sheet.getByRole('button', { name: 'Back' })).toBeVisible();
        } else {
          expect(await box(doors)).toEqual(before);
          expect(head.x).toBeGreaterThan(before.x + before.width);
        }
        await shot(page, `reader-${width}-${scheme}`);
        await clean(page);
      });

      // Purpose (the brief's messy data): long names, 999, a wide table and a list longer than the sheet break nothing;
      // scrolled to its foot, a long page keeps its heading, the ✕ and the headings in view.
      test('messy: long names, 999, a long list and a wide table', async ({ page }) => {
        await openScene(page, '&region=messy');
        const region = await openRegion(page, 'Rules');
        await region.getByText('Seen from the jetty').scrollIntoViewIfNeeded();
        await settled(page);
        await shot(page, `messy-region-${width}-${scheme}`);
        await clean(page);
        // The rule the book keeps for the GM: its crossed eye says why, in a pop-up of its own over the sheet.
        await region.getByRole('button', { name: /^The GM's alone: / }).click();
        await expect(page.getByText('The book keeps this for the GM: players never see it.')).toBeVisible();
        await settled(page);
        await shot(page, `messy-region-why-${width}-${scheme}`);
        await clean(page);
        await page.keyboard.press('Escape');
        await expect(page.getByText('The book keeps this for the GM: players never see it.')).toHaveCount(0);
        await region.getByRole('button', { name: 'Close' }).click();
        await (await rulesTile(page, 'Adventure')).click();
        const sheet = reader(page);
        await sheet.getByRole('button', { name: /^The drowned customs house/ }).click();
        await sheet.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        await expect(sheet.getByRole('heading', { name: /^The drowned customs house/ })).toBeInViewport();
        await expect(sheet.getByRole('button', { name: 'Close' })).toBeInViewport();
        if (!phone) {
          const last = sheet.getByRole('button', { name: 'Marsh lore, part 14' });
          await last.scrollIntoViewIfNeeded();
          await expect(last).toBeInViewport();
        }
        await shot(page, `messy-reader-${width}-${scheme}`);
        await clean(page);
      });
    });
  }
}

// Purpose (the ticket: "with no marked part it says so"): the layout page's packs mark none without `&region`.
test('Adventure with no part marked says so', async ({ page }) => {
  await openScene(page, '');
  await (await rulesTile(page, 'Adventure')).click();
  await expect(reader(page).getByText('These setting rules have no adventuring rules yet.')).toBeVisible();
  await settled(page);
  await shot(page, 'reader-none-1280-light');
  await clean(page);
});
