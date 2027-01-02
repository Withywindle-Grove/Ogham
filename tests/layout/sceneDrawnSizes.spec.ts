// The Scene's drawn sizes (#1952): what the picture check of 23 Dec 2026 found different from page 97 (approved
// 2026-12-21; the phone's by Claude), measured in the app's own screens on the layout page's invented harbour, on a tablet
// (1180 px) and a phone (375 px). What it checks, in plain words:
//   * the light's mark is 24 px and stands 6 px outside its circle, clear of the circle's middle (97-G1, 97-H1);
//   * Elect caller's circles are 64 px, on the page's colour (97-G6);
//   * the Weather sheet's lines are 18 px with the same space between each two (97-G8, 97-H7); its table has its heads in
//     small capitals and its numbers bold, in ink (97-G10);
//   * the share eyes are 24 px, in the muted ink (97-G1, 97-H1);
//   * on a phone the tiles' words are 19 px at the most, 16 px at the least, and the place's name 26 px, all of them larger
//     at the device's largest text size, with nothing cut (97-H1);
//   * on a phone Areas, Locations and the marching order come from the foot, as every sheet of the Scene (97-G35, 97-P4);
//   * a pop-up opened on the Scene has 20 px over its words, 24 px beside them and under them, on a phone 16, 16 and 28 (16 where it stands free);
//     one opened on another tab keeps the app's 12 px.
// Widths, taps, contrast and the pictures are the screens' own specs' (gmTopTiles, gmScenePage, findPlace, marchingFile).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const GM = 'as=gm&placePage=spot&session=running&map=added&party=six&caller=1';
const DAY = `${GM}&outdoors=1&daylight=1&sky=in`;

async function open(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (query.startsWith('as=player')) await openTab(page, 'Scene');
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const box = async (l: Locator) => (await l.boundingBox())!;
const tile = (page: Page, name: string | RegExp) => page.locator('.scene-page__tiles').getByRole('button', { name });
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name });

/** The value a colour token has on the page. */
const colourOf = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.createElement('i');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, token);

/** The space inside a pop-up: over its words, beside them, under them. */
const spaceIn = (popUp: Locator) =>
  popUp.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.paddingTop, s.paddingLeft, s.paddingRight, s.paddingBottom].map(parseFloat);
  });

for (const { name, width, height } of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  const phone = name === 'phone';

  test.describe(`the Scene's drawn sizes (${name}, ${width} px)`, () => {
    test.use({ viewport: { width, height }, reducedMotion: 'reduce' });

    // Purpose (97-G1, 97-H1): the light's mark is 24 px, 6 px outside the circle at its foot and its right, and starts
    // past the circle's middle, so the letter in it is never covered.
    test('the light’s mark stands outside its circle', async ({ page }) => {
      await open(page, DAY);
      const lit = page.locator('.marching .party-circle--lit').first();
      // Both in one reading: the tiles above fit their words a frame after they draw, which moves the row by a line.
      const { disc, mark } = await lit.evaluate((el) => {
        const rect = (part: string) => el.querySelector(part)!.getBoundingClientRect().toJSON() as DOMRect;
        return { disc: rect('.party-circle__disc'), mark: rect('.party-circle__badge') };
      });
      expect([mark.width, mark.height].map(Math.round)).toEqual([24, 24]);
      expect(mark.x + mark.width - (disc.x + disc.width)).toBeCloseTo(6, 0);
      expect(mark.y + mark.height - (disc.y + disc.height)).toBeCloseTo(6, 0);
      expect(mark.x).toBeGreaterThan(disc.x + disc.width / 2);
      expect(mark.y).toBeGreaterThan(disc.y + disc.height / 2);
    });

    // Purpose (97-G6): every circle of Elect caller is 64 px, "No caller" too, and filled with the page's colour.
    test('Elect caller’s circles', async ({ page }) => {
      await open(page, DAY);
      await tile(page, /^Caller: /).click();
      await tile(page, 'Elect caller').click();
      const looks = await sheet(page, 'Elect caller')
        .locator('.portrait, .caller__empty')
        .evaluateAll((els) => els.map((el) => [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height), getComputedStyle(el).backgroundColor]));
      expect(looks).toHaveLength(7);
      const ground = await colourOf(page, '--page');
      for (const look of looks) expect(look).toEqual([64, 64, ground]);
    });

    // Purpose (97-G8, 97-H7): the lines of the weather that is in are 18 px, and the space after the first, which stands
    // on the ✕'s row, is the space after the second.
    test('the Weather sheet’s lines', async ({ page }) => {
      await open(page, DAY);
      await tile(page, 'Weather: Drizzle').click();
      const lines = sheet(page, 'Weather').locator('.book-line, .weather__quiet');
      await expect(lines).toHaveCount(3);
      expect(await sheet(page, 'Weather').locator('.book-line').evaluateAll((els) => els.map((el) => getComputedStyle(el).fontSize))).toEqual(['18px', '18px']);
      const [first, second, third] = [await box(lines.nth(0)), await box(lines.nth(1)), await box(lines.nth(2))];
      expect(Math.abs(second.y - (first.y + first.height) - (third.y - (second.y + second.height)))).toBeLessThanOrEqual(1);
    });

    // Purpose (97-G10, as the built 97-G34): the weather table's heads are small capitals in the muted ink, its numbers
    // bold and in ink.
    test('the weather table’s letters', async ({ page }) => {
      await open(page, DAY.replace('sky=in', 'sky=due'));
      await tile(page, 'Roll for weather').click();
      const table = sheet(page, 'Weather').locator('.book-tap-table');
      const [muted, ink] = [await colourOf(page, '--muted'), await colourOf(page, '--ink')];
      const heads = await table.locator('.book-tap-head__die-name, .book-tap-head__row > span:not(.book-tap-head__die)').evaluateAll((els) =>
        els.map((el) => {
          const s = getComputedStyle(el);
          return [s.fontFamily.split(',')[0]!.replace(/["']/g, ''), s.textTransform, s.fontSize, s.color];
        }),
      );
      expect(heads).toHaveLength(3);
      for (const head of heads) expect(head).toEqual(['Alegreya Sans SC', 'uppercase', '16px', muted]);
      const numbers = await table.locator('.option-row__range').evaluateAll((els) => els.map((el) => [getComputedStyle(el).fontWeight, getComputedStyle(el).color]));
      expect(numbers).toHaveLength(6);
      for (const number of numbers) expect(number).toEqual(['700', ink]);
    });

    // Purpose (97-G1, 97-H1): the card's share eyes are 24 px in the muted ink, each still a 44 px tap.
    test('the share eyes', async ({ page }) => {
      await open(page, `${GM}&check=none&bookRows=1`);
      const eyes = page.locator('.book-rows .eye-toggle');
      await expect(eyes.first()).toBeVisible();
      const muted = await colourOf(page, '--muted');
      const looks = await eyes.evaluateAll((els) => els.map((el) => [Math.round(el.querySelector('svg')!.getBoundingClientRect().width), getComputedStyle(el).color, el.getBoundingClientRect().width >= 44 && el.getBoundingClientRect().height >= 44]));
      for (const look of looks) expect(look).toEqual([24, muted, true]);
    });

    // Purpose (97-G8, 97-H7; Francis approved it for the Scene alone): the space inside a pop-up opened on the Scene is the
    // drawn one, and a pop-up of another tab keeps the app's.
    test('the space inside the pop-ups', async ({ page }) => {
      await open(page, DAY);
      await tile(page, 'Weather: Drizzle').click();
      expect(await spaceIn(sheet(page, 'Weather'))).toEqual(phone ? [16, 16, 16, 28] : [20, 24, 24, 24]);
      await page.keyboard.press('Escape');
      await page.goto('/layout.html?as=player&placePage=spots&session=running&map=shown');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await openTab(page, 'Player');
      await page.getByRole('button', { name: /^Hit points/ }).first().click();
      expect(await spaceIn(page.getByRole('dialog'))).toEqual([12, 12, 12, 12]);
    });

    // Purpose: the sheets that open from the place's own words, a creature's and a person's (#1673), and Move on (#1681) have
    // the Scene's space too. A creature's stands free on a phone, so it has 16 px on every side (#2455).
    test('the space inside a creature’s sheet, a person’s and Move on', async ({ page }) => {
      await open(page, `${GM}&check=none&coin=1&bookRows=1`);
      const drawn = phone ? [16, 16, 16, 28] : [20, 24, 24, 24];
      await page.locator('.book-rows__stat--tap').first().click();
      expect(await spaceIn(sheet(page, 'Tide crab'))).toEqual(phone ? [16, 16, 16, 16] : drawn);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Open Odo Marsh', exact: true }).click();
      expect(await spaceIn(sheet(page, 'Odo Marsh'))).toEqual(drawn);
      await page.keyboard.press('Escape');
      await tile(page, 'Move on').click();
      expect(await spaceIn(sheet(page, 'Move on'))).toEqual(drawn);
    });

    // Purpose (97-G11, 97-H6): the Encounter sheet's switch, in its title's place, stands the drawn space under the card's
    // top; and "Light which?", asked from the Scene, is that page's pop-up too (#1678 and #1692 joined to #1952).
    test('the space inside the Encounter sheet and Light which?', async ({ page }) => {
      await open(page, 'as=gm&placePage=wreck&details=1&session=running&check=table');
      await page.getByRole('button', { name: 'Encounter', exact: true }).click();
      const encounter = page.getByRole('dialog').filter({ has: page.locator('.encounter-sheet') });
      expect(await spaceIn(encounter)).toEqual(phone ? [16, 16, 16, 28] : [20, 24, 24, 24]);
      expect(Math.round((await box(encounter.locator('.button-row'))).y - (await box(encounter)).y)).toBe(phone ? 16 : 20);
      // In a dungeon, where a group with no light has its Light tile (#1670).
      await open(page, 'as=player&placePage=spots&session=running&lights=several&explored=dungeon');
      await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Light/ }).click();
      expect(await spaceIn(sheet(page, 'Light which?'))).toEqual(phone ? [16, 16, 16, 28] : [20, 24, 24, 24]);
    });
  });
}

test.describe("the Scene's drawn sizes on a phone alone (375 px)", () => {
  test.use({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });

  // Purpose (97-H1, 97-H5; 06, Text size): every row's words are 19 px where they fit and never under 16 px, and the
  // place's name is 26 px; at the largest text size the name and the least size are a quarter larger, and no word is cut.
  for (const scale of [1, 1.25]) {
    test(`the tiles’ words and the place’s name (text size ${scale})`, async ({ page }) => {
      if (scale > 1) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await open(page, DAY);
      const rows = await page.locator('.scene-page__tiles .raised-tiles').evaluateAll((els) => els.map((row) => [...row.querySelectorAll('.raised-tile__word')].map((w) => parseFloat(getComputedStyle(w).fontSize))));
      expect(rows.length).toBeGreaterThanOrEqual(2);
      for (const row of rows) {
        expect(new Set(row).size).toBe(1);
        expect(row[0]!).toBeGreaterThanOrEqual(16 * scale - 0.1);
        expect(row[0]!).toBeLessThanOrEqual(19 * scale + 0.1);
      }
      // "Rules", "Next day" and "Move on" fit at the full size; at the largest text the row shrinks a little (#2357).
      if (scale === 1) expect(rows.at(-1)![0]!).toBeCloseTo(19, 1);
      expect(parseFloat(await page.locator('.place-page__name').evaluate((el) => getComputedStyle(el).fontSize))).toBeCloseTo(26 * scale, 1);
      expect(await page.locator('.raised-tile__word').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent))).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/scene-drawn-phone-words-${scale}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
    });
  }

  /** The pop-up stands on the screen's foot, as wide as the screen. */
  async function fromTheFoot(popUp: Locator) {
    await popUp.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const b = await box(popUp);
    expect([b.x, b.width, b.y + b.height].map(Math.round)).toEqual([0, 375, 812]);
  }

  // Purpose (spec scene-build, Rules for the whole Scene, Sheets): Areas and Locations come from the foot.
  test('Areas and Locations come from the foot', async ({ page }) => {
    await open(page, `${GM}&kinds=p2p&areas=1&check=none&bookRows=1`);
    const trail = page.getByRole('navigation', { name: 'Where it sits' });
    await trail.getByRole('button', { name: 'Saltwick Island' }).click();
    await fromTheFoot(sheet(page, 'Saltwick Island: Areas'));
    await page.keyboard.press('Escape');
    await trail.getByRole('button', { name: 'The Drowned Harbour' }).click();
    await fromTheFoot(sheet(page, 'The Drowned Harbour: Locations'));
  });

  // Purpose (the same rule; 97-P4): the marching order's list comes from the foot.
  test('the marching order comes from the foot', async ({ page }) => {
    await open(page, 'as=player&placePage=spots&session=running&party=six');
    // The Scene's ⋯ menu, not the Scene tab.
    // eslint-disable-next-line tome/layout-open-tab
    await page.getByRole('button', { name: 'Scene options' }).click();
    await page.getByRole('button', { name: 'Edit marching order' }).click();
    await fromTheFoot(sheet(page, 'Marching order'));
  });
});
