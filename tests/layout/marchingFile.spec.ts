// The marching order as one file on an arrow, the front at the right (SB12, #1656; page 97: 97-G1 for the GM, 97-P1 and
// 97-P3 for a player, 97-H1 on a phone, and the list, 97-P4; approved 2026-12-21), in a real browser on the layout page's
// invented harbour. What it checks, in plain words:
//   * the stored rows of 1 to 3 (`&party=six`: two, one, three) draw as one file, the front row first, each row left to
//     right, the front at the card's right; no title to see, no "Front" or "Rear", no lights line;
//   * six fit one line of both cards, on a phone too; eight with long names stay inside the card, at 44 px;
//   * a player's own circle has the accent ring, and nobody's has it for the GM;
//   * "Edit marching order" is in the top row's ⋯ for a player (#1683), and on the GM's card shows with the keyboard's
//     focus only; it opens the list: front at the top, up and down on
//     each row, the ends' arrows looking unavailable and saying why; a long name wraps in its row;
//   * the GM drags a circle at once, and the file changes;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem, at 1180,
//     1440 and 375 px, in light and dark. Each test saves its picture (test-results/layout-screens).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function openScene(page: Page, as: 'gm' | 'player', extra: string) {
  await page.goto(`/layout.html?as=${as}&placePage=spots&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (as === 'player') await openTab(page, 'Scene');
  await expect(file(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const card = (page: Page) => page.locator('section.marching');
const file = (page: Page) => page.getByRole('list', { name: 'Marching order, front to back' });
/** The circles' names, front first: the start of each circle's label ("Ash, 12 of 12 hit points. Details"). */
const namesInFile = (page: Page) => file(page).locator('.party-circle').evaluateAll((els) => els.map((el) => (el.getAttribute('aria-label') ?? '').split(/[,.]/)[0]!));
/** Each place's box, front first. */
const places = async (page: Page) => Promise.all((await allOf(file(page).getByRole('listitem'), { atLeast: 1 })).map(async (r) => (await r.boundingBox())!));

/** Every circle is inside the card and a tap's size; each place is left of the one before it, or starts a line under it. */
async function expectFileFits(page: Page) {
  const outer = (await card(page).boundingBox())!;
  for (const circle of await allOf(file(page).locator('.party-circle'), { atLeast: 1 })) {
    const inner = (await circle.boundingBox())!;
    expect(inner.width).toBeGreaterThanOrEqual(43.5);
    expect(inner.height).toBeGreaterThanOrEqual(43.5);
    expect(inner.x).toBeGreaterThanOrEqual(outer.x - 0.5);
    expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
  }
  const boxes = await places(page);
  for (let i = 1; i < boxes.length; i += 1) {
    const sameLine = Math.abs(boxes[i]!.y - boxes[i - 1]!.y) < 1;
    if (sameLine) expect(boxes[i]!.x + boxes[i]!.width).toBeLessThanOrEqual(boxes[i - 1]!.x + 0.5);
    else expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.y);
  }
}

const lines = async (page: Page) => new Set((await places(page)).map((b) => Math.round(b.y))).size;

/** The card's picture, the page made tall enough that the fixed bars are clear of it. */
async function picture(page: Page, width: number, name: string) {
  await page.setViewportSize({ width, height: 3000 });
  await card(page).screenshot({ path: `test-results/layout-screens/${name}.png` });
}

/** Opens the list by keyboard: a player from the top row's ⋯ (#1683); the GM from the card's own button, which is out of
 * sight until it has the focus. */
async function openList(page: Page, as: 'gm' | 'player') {
  if (as === 'player') {
    // The Scene's ⋯ menu, not the Scene tab.
    // eslint-disable-next-line tome/layout-open-tab
    await page.getByRole('button', { name: 'Scene options' }).focus();
    await page.keyboard.press('Enter');
  } else {
    await file(page).locator('.party-circle').last().focus();
    await page.keyboard.press('Tab');
  }
  const edit = page.getByRole('button', { name: 'Edit marching order' });
  if (as === 'player') await edit.focus();
  await expect(edit).toBeFocused();
  const shown = (await edit.boundingBox())!;
  expect(shown.height).toBeGreaterThanOrEqual(43.5);
  await page.keyboard.press('Enter');
  const list = page.getByRole('dialog', { name: 'Marching order' });
  await expect(list).toBeVisible();
  return list;
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the marching order as one file (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      for (const as of ['gm', 'player'] as const) {
        // Purpose (97-G1, 97-P1, 97-H1): rows of two, one and three draw as one file on one line, the front at the
        // right, with no title, direction or lights line to see; only a player's own circle has the accent ring.
        test(`${as}: six in one file, the front at the right`, async ({ page }) => {
          await openScene(page, as, '&party=six');
          expect(await namesInFile(page)).toEqual(['Wren of the Lantern Wardens', 'Tam', 'Ash', 'Pell', 'Orrin', 'Briar']);
          await expectFileFits(page);
          expect(await lines(page)).toBe(1);
          await expect(card(page).getByRole('heading', { name: 'Marching order', exact: true })).toHaveClass('visually-hidden');
          await expect(card(page).getByText(/Front|Rear|lights? lit/)).toHaveCount(0);
          await expect(file(page).locator('.party-circle--you')).toHaveCount(as === 'gm' ? 0 : 1);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/1656-scene-${as}-${size.width}-${scheme}.png` });
          await picture(page, size.width, `1656-file-${as}-${size.width}-${scheme}`);
        });
      }

      // Purpose (SB12's overflow): eight in the file, a long name, 0 of 12 and 999 of 999, stay inside the card in order.
      test('eight with long names, inside the card', async ({ page }) => {
        await openScene(page, 'player', '&party=eight');
        expect(await namesInFile(page)).toHaveLength(8);
        await expectFileFits(page);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await picture(page, size.width, `1656-file-eight-${size.width}-${scheme}`);
      });

      // Purpose (#1128, point 4): a 45-letter name is its initials on the circle, and whole for a screen reader; hit points are in a label only.
      test('a long name: initials in the file, the whole name in the label', async ({ page }) => {
        await openScene(page, 'player', '&party=names');
        await expect(card(page).getByRole('button', { name: /^Bartholomew Reedwater-Finch of the Lower Fens, / })).toHaveText(/^\S{1,2}$/);
        await expect(card(page).getByRole('button', { name: /^Old Mother Heronfoot, half or less, 0 of 999 hit points/ })).toHaveCount(1);
        await expect(card(page).getByText('0 of 999')).toHaveCount(0);
        await expectFileFits(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (PL6): split, a player's own group alone, with one line over the file naming who is elsewhere.
      test('split: their own group alone, and who is elsewhere', async ({ page }) => {
        await openScene(page, 'player', '&party=six&split=1');
        const line = card(page).getByText('Your group. Ash is elsewhere.');
        await expect(line).toBeVisible();
        expect(await namesInFile(page)).toEqual(['Wren of the Lantern Wardens', 'Tam', 'Pell', 'Orrin', 'Briar']);
        const [said, first] = [(await line.boundingBox())!, (await places(page))[0]!];
        expect(first.y).toBeGreaterThanOrEqual(said.y + said.height);
        expect(await layoutProblems(page)).toEqual([]);
        await picture(page, size.width, `1656-file-split-${size.width}-${scheme}`);
      });

      // Purpose (97-P4): the list opens by keyboard, front at the top, with up and down on each row; a tap moves one
      // place at once and the list stays; the front's up looks unavailable and says why.
      test('the list: up and down on each row, the ends say why', async ({ page }) => {
        await openScene(page, 'player', '&party=six');
        const list = await openList(page, 'player');
        const rows = list.getByRole('listitem');
        await expect(rows).toHaveCount(6);
        await expect(rows.first()).toContainText('Wren of the Lantern Wardens');
        await expect(list.getByRole('button', { name: 'Move Wren of the Lantern Wardens forward' })).toHaveAttribute('aria-disabled', 'true');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1656-list-${size.width}-${scheme}.png` });
        await list.getByRole('button', { name: 'Move Wren of the Lantern Wardens forward' }).click({ force: true });
        await expect(rows.first()).toContainText('Wren of the Lantern Wardens is already at the front.');
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1656-list-why-${size.width}-${scheme}.png` });
        await list.getByRole('button', { name: 'Move Ash forward' }).click();
        await expect(rows.nth(1)).toContainText('Ash');
        await expect(list.getByRole('button', { name: 'Move Ash forward' })).toBeFocused();
        await list.getByRole('button', { name: 'Close' }).click();
        await expect.poll(() => namesInFile(page)).toEqual(['Wren of the Lantern Wardens', 'Ash', 'Tam', 'Pell', 'Orrin', 'Briar']);
      });

      // Purpose (97-P4's messy data): a 45-letter name wraps in its row, whole, and the arrows keep their size.
      test('the list: a long name wraps in its row', async ({ page }) => {
        await openScene(page, 'gm', '&party=names');
        const list = await openList(page, 'gm');
        const name = list.getByText('Bartholomew Reedwater-Finch of the Lower Fens', { exact: true });
        await expect(name).toBeVisible();
        expect(await name.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1656-list-names-${size.width}-${scheme}.png` });
      });
    });
  }
}

// Purpose (97-G1 draws no button): until it has the focus, the GM's "Edit marching order" takes 1 px and no border, so no
// browser counts it as a small thing to tap (WebKit measured 3 px with the border). `openList` checks its size with the focus.
test.describe("the GM's hidden button (1180, light)", () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });
  test('"Edit marching order" takes 1 px until it has the focus', async ({ page }) => {
    await openScene(page, 'gm', '&party=six');
    const hidden = (await card(page).getByRole('button', { name: 'Edit marching order' }).boundingBox())!;
    expect(hidden.width).toBeLessThanOrEqual(1);
    expect(hidden.height).toBeLessThanOrEqual(1);
  });
});

// The marks of who is hurt (#1284; page 137, 137-1) and the bar where a dragged circle lands (#1122; 137-2), approved
// 2027-01-02, with six circles: Wren (her light lit) and Orrin at half or less, Pell down.
for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`who is hurt, and where a circle lands (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (mmo-1, mmo-2): a skull on Pell, a drop on Wren and on Orrin, nothing on the others, for the GM and for a
      // player who sees them; each mark lies whole inside the card, and each circle's letter stays readable: a mark takes
      // at most a tenth of any letter's box and never its middle.
      for (const as of ['gm', 'player'] as const) {
        test(`${as}: a skull and two drops, and each letter stays readable`, async ({ page }) => {
          await openScene(page, as, '&party=six&hurt=1');
          await expect(file(page).locator('.party-circle__hurt')).toHaveCount(3);
          await expect(file(page).getByRole('button', { name: /^Pell, down, 0 of 9/ }).locator('.party-circle__hurt--down')).toBeVisible();
          for (const name of [/^Wren of the Lantern Wardens, half or less, /, /^Orrin, half or less, /]) await expect(file(page).getByRole('button', { name }).locator('.party-circle__hurt--half')).toBeVisible();
          await expectFileFits(page);
          const cover = await card(page).evaluate((section) => {
            const frame = section.getBoundingClientRect();
            const marks = [...section.querySelectorAll('.party-circle__hurt')].map((m) => m.getBoundingClientRect());
            const letters = [...section.querySelectorAll('.party-circle .portrait')].map((p) => {
              const range = document.createRange();
              range.selectNodeContents(p);
              return range.getBoundingClientRect();
            });
            const shares = letters.flatMap((l) =>
              marks.map((m) => {
                // Points of the letter's box that lie inside the mark's circle, on a grid of 20 by 20.
                let inside = 0;
                for (let x = 0; x < 20; x += 1) for (let y = 0; y < 20; y += 1) if (Math.hypot(l.x + ((x + 0.5) * l.width) / 20 - (m.x + m.width / 2), l.y + ((y + 0.5) * l.height) / 20 - (m.y + m.height / 2)) < m.width / 2) inside += 1;
                const middle = Math.hypot(l.x + l.width / 2 - (m.x + m.width / 2), l.y + l.height / 2 - (m.y + m.height / 2)) < m.width / 2;
                return { share: inside / 400, middle };
              }),
            );
            return {
              letters: letters.filter((l) => l.width > 0).length,
              most: Math.max(...shares.map((s) => s.share)),
              middles: shares.filter((s) => s.middle).length,
              outside: marks.filter((m) => m.left < frame.left || m.top < frame.top || m.right > frame.right).length,
            };
          });
          expect(cover).toMatchObject({ letters: 6, middles: 0, outside: 0 });
          expect(cover.most).toBeLessThanOrEqual(0.1);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/1284-hurt-${as}-${size.width}-${scheme}.png` });
        });
      }

      // Purpose (mmo-4): Orrin dragged forward place by place, past Wren's flame to the front, then back past the others:
      // one bar at each new place, in the middle of its gap, none at his own; the skull and the drops are hidden, and the
      // flame lies whole over the bar, never under it. After the drop the marks are back and no bar is left.
      test('the bar stands in the gap where the circle lands, and lies on no badge', async ({ page }) => {
        await openScene(page, 'gm', '&party=six&hurt=1');
        await card(page).scrollIntoViewIfNeeded();
        const boxes = await places(page);
        const at = (i: number) => ({ x: boxes[i]!.x + boxes[i]!.width / 2, y: boxes[i]!.y + boxes[i]!.height / 2 });
        const bar = file(page).locator('.sortable__bar');
        await page.mouse.move(at(4).x, at(4).y);
        await page.mouse.down();
        for (const to of [3, 2, 1, 0, 4, 5]) {
          await page.mouse.move(at(to).x, at(to).y + 34, { steps: 6 });
          await expect(file(page).locator('.party-circle__hurt:visible')).toHaveCount(0);
          if (to === 4) {
            await expect(bar).toHaveCount(0);
            continue;
          }
          await expect(bar).toHaveCount(1);
          const drawn = (await bar.boundingBox())!;
          const middle = drawn.x + drawn.width / 2;
          const over = boxes[to]!;
          // Ahead: between it and the one in front (at its right); behind: at its left. The ends have half the same gap.
          const gap = boxes[0]!.x - (boxes[1]!.x + boxes[1]!.width);
          expect(Math.abs(middle - (to < 4 ? over.x + over.width + gap / 2 : over.x - gap / 2))).toBeLessThanOrEqual(1);
          expect(drawn.height).toBeGreaterThanOrEqual(40);
          // The flame is painted over the bar where the two meet.
          const flame = (await file(page).locator('.party-circle__badge').boundingBox())!;
          const meets = drawn.x < flame.x + flame.width && drawn.x + drawn.width > flame.x;
          if (meets) {
            const [flameLayer, barLayer] = await Promise.all([file(page).locator('.party-circle__badge'), bar].map((part) => part.evaluate((el) => Number(getComputedStyle(el).zIndex))));
            expect(flameLayer!).toBeGreaterThan(barLayer!);
          }
          if (to === 1 || to === 0) await page.screenshot({ path: `test-results/layout-screens/1122-bar-${to === 1 ? 'second' : 'front'}-${size.width}-${scheme}.png` });
        }
        await page.mouse.move(at(1).x, at(1).y, { steps: 6 });
        await page.mouse.up();
        await expect.poll(() => namesInFile(page)).toEqual(['Wren of the Lantern Wardens', 'Orrin', 'Tam', 'Ash', 'Pell', 'Briar']);
        await expect(bar).toHaveCount(0);
        await expect(file(page).locator('.party-circle__hurt')).toHaveCount(3);
      });
    });
  }
}

// Purpose (SB12): the GM's mouse picks a circle up with no hold and drops it at the front; a tap without a move is not a drag.
test.describe("the GM's drag (1180, light)", () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });
  test('a circle dragged to the right goes to the front', async ({ page }) => {
    await openScene(page, 'gm', '&party=six');
    await card(page).scrollIntoViewIfNeeded();
    const boxes = await places(page);
    const at = (i: number) => ({ x: boxes[i]!.x + boxes[i]!.width / 2, y: boxes[i]!.y + boxes[i]!.height / 2 });
    await page.mouse.move(at(2).x, at(2).y);
    await page.mouse.down();
    await page.mouse.move(at(1).x, at(1).y, { steps: 6 });
    await page.mouse.move(at(0).x + 10, at(0).y, { steps: 6 });
    await card(page).screenshot({ path: 'test-results/layout-screens/1656-drag-gm-1180-light.png' });
    await page.mouse.up();
    await expect.poll(() => namesInFile(page)).toEqual(['Ash', 'Wren of the Lantern Wardens', 'Tam', 'Pell', 'Orrin', 'Briar']);
    // The drop opened nothing.
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
