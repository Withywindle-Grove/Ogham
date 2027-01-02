// The ways on, which the GM's Move on opens (#1681; docs/specs/scene-build.md, SB10 and SB16; page 97, frames 97-G26 and 97-H4), in a real browser
// on the layout page (`?moveOn=frame`, `gm`, `asked`, `none`, `none-way-out`, `way-out`; src/gallery/TravelSpecimens.tsx) and over the
// GM's Scene (`?as=gm&placePage=spot&ways=1`). What it checks, in plain words:
//   1. The title "Move on" stands over the rows, 24 px and in the title's red, with the ✕ at its right on the same line
//      (tsr-55, #2454; approved 2026-12-29).
//   2. Every row is a 44 px target as wide as the list, at least 8 px from the next, its
//      name in small capitals and its quiet words after it; a long name with 999 turns wraps inside its row.
//   3. A locked way shows the door; a way not open yet is no tap, and has Open the way, a 44 px target.
//   4. The way the caller asked for glows, alone, with the caller's circle at its right (SB16).
//   5. With no ways on, one sentence and Somewhere else under it (#2177), which opens the place picker over the Scene; at
//      a way out, End expedition is the last row; "Somewhere else" is never beside a way.
//   6. On a phone it comes from the foot, the full width and as tall as its rows; wider, it is a card.
//   7. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C (97-G26-…, 97-H4-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { stepTile, travelOn } from './gmTiles.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

/** The layout page's ways on at a state, at rest: a sheet slides up on a phone. */
async function openTravel(page: Page, state: string) {
  await page.goto(`/layout.html?moveOn=${state}`);
  const sheet = page.getByRole('dialog', { name: 'Move on', exact: true });
  await sheet.waitFor();
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM’s ways on (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const frame = size.name === '375' ? '97-H4-travel-375' : `97-G26-travel-${size.name}`;

      // Purpose 1 (97-G26, 97-H4; tsr-55): the title and the ✕ on one line, and the frame's three rows under them.
      test('the frame: the title Move on with the ✕, and three rows under it', async ({ page }) => {
        const sheet = await openTravel(page, 'frame');
        await expect(sheet.locator('.travel-row__name')).toHaveText(['2. The fish market', '3. Ferry steps', 'The fen road']);
        const title = sheet.getByRole('heading', { name: 'Move on', exact: true });
        const drawn = await title.evaluate((el) => {
          const red = document.createElement('span');
          red.style.color = 'var(--book-label)';
          el.append(red);
          const wanted = getComputedStyle(red).color;
          red.remove();
          return { size: getComputedStyle(el).fontSize, isRed: getComputedStyle(el).color === wanted };
        });
        expect(drawn).toEqual({ size: '24px', isRed: true });
        const [head, first, close] = await Promise.all([box(title), box(sheet.locator('.travel-row').first()), box(sheet.getByRole('button', { name: 'Close' }))]);
        expect(close.x).toBeGreaterThanOrEqual(head.x + head.width - 1);
        expect(Math.abs(close.y + close.height / 2 - (head.y + head.height / 2))).toBeLessThanOrEqual(8);
        expect(first.y).toBeGreaterThanOrEqual(head.y + head.height);
        // Purpose 6: on a phone it comes from the foot, the full width, as tall as its rows; wider, it is a card.
        const card = await box(sheet);
        if (size.name === '375') {
          expect([card.x, card.width, Math.round(card.y + card.height)]).toEqual([0, size.width, size.height]);
          expect(card.height).toBeLessThan(size.height / 2);
        } else expect(card.y + card.height).toBeLessThan(size.height);
        await shoot(page, `${frame}-${scheme}`);
      });

      // Purposes 2 and 3: every kind of row, messy ones too.
      test('every kind of row: targets, gaps, long words, Open the way', async ({ page }) => {
        const sheet = await openTravel(page, 'gm');
        const rows = await sheet.locator('.travel-row').all();
        expect(rows).toHaveLength(8);
        const boxes = await Promise.all(rows.map(box));
        for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44);
        for (let i = 1; i < boxes.length; i += 1) expect(Math.abs(boxes[i]!.width - boxes[0]!.width)).toBeLessThanOrEqual(1);
        for (let i = 1; i < boxes.length; i += 1) expect(Math.round(boxes[i]!.y - (boxes[i - 1]!.y + boxes[i - 1]!.height))).toBeGreaterThanOrEqual(8);
        // The long name and its words stay inside their row.
        const stair = sheet.locator('.travel-row').filter({ hasText: '12. The Water Stair' });
        const [outer, inner] = await Promise.all([box(stair), box(stair.locator('.travel-row__text'))]);
        expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
        expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
        // A way out of the Area names the Area it leads to (#2362).
        await expect(stair).toContainText('to the Customs Quarter');
        await expect(sheet.locator('.travel-row').filter({ hasText: '7. The strongroom' })).toContainText('no time given, through the strongroom door, locked');
        // Not open yet: the row itself is no button.
        const gate = sheet.locator('.travel-row').filter({ hasText: '6. The reed gate' });
        expect(await gate.evaluate((el) => el.tagName)).toBe('DIV');
        const open = gate.getByRole('button', { name: 'Open the way to 6. The reed gate' });
        await expect(open).toHaveText('Open the way');
        expect((await box(open)).height).toBeGreaterThanOrEqual(44);
        await shoot(page, `${frame}-many-${scheme}`);
      });

      // Purpose 4 (SB16): the asked way's row, and it alone, glows, with the caller's circle inside it at the right.
      test('the way the caller asked for glows, with the circle', async ({ page }) => {
        const sheet = await openTravel(page, 'asked');
        await expect(sheet.locator('.travel-row--glowing')).toHaveCount(1);
        const asked = sheet.getByRole('button', { name: /2\. The fish market.*asked by Wenna$/ });
        await expect(asked).toHaveClass(/travel-row--glowing/);
        const [row, words, circle] = await Promise.all([box(asked), box(asked.locator('.travel-row__text')), box(asked.locator('.travel-row__asker'))]);
        expect(circle.x).toBeGreaterThanOrEqual(words.x + words.width);
        expect(circle.x + circle.width).toBeLessThanOrEqual(row.x + row.width);
        await shoot(page, `${frame}-asked-${scheme}`);
      });

      // Purpose 5: the two ends of the list.
      test('no ways on: one sentence and Somewhere else; a way out: End expedition last', async ({ page }) => {
        const none = await openTravel(page, 'none');
        const sentence = none.getByText('No ways on from here in your packs.');
        await expect(sentence).toBeVisible();
        await expect(none.locator('.travel-row')).toHaveText(['Somewhere else – no time passes']);
        const [said, row] = await Promise.all([box(sentence), box(none.locator('.travel-row'))]);
        expect(row.y).toBeGreaterThanOrEqual(said.y + said.height);
        expect(row.height).toBeGreaterThanOrEqual(44);
        await shoot(page, `${frame}-none-${scheme}`);
        const both = await openTravel(page, 'none-way-out');
        await expect(both.locator('.travel-row')).toHaveText(['Somewhere else – no time passes', 'End expedition']);
        await shoot(page, `${frame}-none-way-out-${scheme}`);
        const out = await openTravel(page, 'way-out');
        await expect(out.locator('.travel-row').last()).toHaveText('End expedition');
        await expect(page.getByText(/Somewhere else/)).toHaveCount(0);
        await shoot(page, `${frame}-way-out-${scheme}`);
      });

      // The tiles and the sheet in the app (#2357, 97-G26): one tap on Move on opens it over the GM's Scene.
      test('over the GM’s Scene', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&ways=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await expect(await stepTile(page)).toBeVisible();
        await shoot(page, `97-G25-move-on-${size.name}-${scheme}`);
        await travelOn(page);
        const sheet = page.getByRole('dialog', { name: 'Move on', exact: true });
        await expect(sheet.getByRole('button', { name: /^2\. The wreck/ }).first()).toBeVisible();
        await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        await shoot(page, `${frame}-scene-${scheme}`);
      });

      // Purpose 5 in the app (#2177): the jetty with no ways on; Somewhere else over the Scene, then the picker in its place.
      test('no ways on, over the GM’s Scene: Somewhere else opens the picker', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&kinds=p2p&areas=1&party=six&caller=1&check=none&bookRows=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await travelOn(page);
        const sheet = page.getByRole('dialog', { name: 'Move on', exact: true });
        const elsewhere = sheet.getByRole('button', { name: 'Somewhere else – no time passes' });
        await expect(elsewhere).toBeVisible();
        await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        await shoot(page, `2177-A-${size.name}-${scheme}`);
        await elsewhere.click();
        const picker = page.getByRole('dialog', { name: 'Where now?' });
        await expect(picker).toBeVisible();
        await expect(sheet).toHaveCount(0);
        // The picker as it opens (#2503): the path of the party's place, and Near here under it; then World over Near here.
        await expect(picker.getByRole('region', { name: 'Near here' })).toBeVisible();
        await expect(picker.getByRole('region', { name: 'World' })).toHaveCount(0);
        await shoot(page, `where-now-opens-${size.name}-${scheme}`);
        await picker.getByRole('button', { name: 'World', exact: true }).click();
        await expect(picker.getByRole('region', { name: 'World' })).toContainText('Party here');
        await shoot(page, `where-now-world-${size.name}-${scheme}`);
      });

      // The players' suggestions can't be read (SB16): a toast says so, the ways stand, and none glows.
      test('the suggestions unread: the toast, and no way glows', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&ways=1&asksFail=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await travelOn(page);
        const sheet = page.getByRole('dialog', { name: 'Move on', exact: true });
        await expect(sheet.getByRole('button', { name: /^2\. The wreck/ }).first()).toBeVisible();
        await expect(page.locator('.toast')).toContainText("Couldn't check which way the players asked for.");
        await expect(sheet.locator('.travel-row--glowing')).toHaveCount(0);
        await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        await shoot(page, `${frame}-asks-unread-${scheme}`);
      });
    });
  }
}
