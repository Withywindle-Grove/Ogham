// A tap on a door of the GM's dungeon map (#1793; spec scene-build, SB21; page 97, 97-G63, G101, G102, 97-H24, H51,
// approved 2026-12-22), in a real browser: the app's own map on the layout page's invented Gull Tower (`?bigMap=doors`,
// src/testing/bigMapLayout.tsx), and the pop-up's six states alone (`?door=states`, `messy`; src/gallery/DoorSpecimens.tsx).
// The map's picture is a plain drawing of rooms on a grid (gmMap.ts). What it checks, in plain words:
//   1. 97-G63, 97-H24: a finger's tap opens the pop-up at the foot: the state with its icon, the book icon and the ✕ on
//      one line, the key line, three equal buttons in one row; no accent; the door in its ring over the pop-up, and the
//      map as bright as before.
//   2. 97-G102: Break closes it at once, with no toast, and the door is drawn in two pieces.
//   3. A door that would stand under the pop-up, zoomed in, is moved up over it, and back once it closes.
//   4. A refused tap (Lock with no key) says why beside the button, and the pop-up stays.
//   5. The book icon opens the reader at the pack's rule on doors.
//   6. 97-G101, 97-H51: the six states, each with the buttons that fit, each button an equal share of the row; a long
//      key name wraps inside the pop-up.
//   7. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, light and dark.
//   8. 97-P31: the players' map draws a single and a double door, open and shut, by the same marks, and never the secret
//      one; no door there takes a tap.
//   9. A Reveal that still leaves the door hidden from players says which other way holds it, in words that all show.
//  10. Where the pack names the line of the book that describes that way, the words name the line and its place.
// Named pictures go to test-results/layout-screens, to be set beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { box, groundFloor, openGmMap, squareOnScreen } from './gmMap.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function pictured(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}
const popUp = (page: Page, state: string) => page.getByRole('dialog', { name: `Door, ${state}` });
/** The pop-up at rest: a sheet slides up on a phone, measured once it has stopped. */
const settled = (dialog: Locator) => dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
/** A finger on the middle of a door that lies along the foot of the square [x, y]. */
async function tapDoorUnder(page: Page, x: number, y: number) {
  const [above, under] = [await squareOnScreen(page, x, y), await squareOnScreen(page, x, y + 1)];
  await page.mouse.click(above.x, (above.y + under.y) / 2);
}
const STORE = [15, 7] as const;
const WELL = [16, 9] as const;
const ring = (page: Page) => page.locator('.gm-map__door-ring-ink');
/** Every button of the row on one line, as wide as the next, and the row filled from edge to edge (one alone too). */
async function oneEvenRow(door: Locator, count: number) {
  const row = door.getByRole('group', { name: 'The door' });
  const all = await Promise.all((await allOf(row.getByRole('button'), { atLeast: count })).map(box));
  expect(all).toHaveLength(count);
  const [whole, last] = [await box(row), all[all.length - 1]!];
  expect(Math.abs(last.x + last.width - all[0]!.x - whole.width)).toBeLessThan(2);
  for (const one of all) {
    expect(Math.abs(one.y - all[0]!.y)).toBeLessThan(1);
    expect(Math.abs(one.width - all[0]!.width)).toBeLessThan(2);
    expect(one.height).toBeGreaterThanOrEqual(48);
  }
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`a door of the GM's map (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.name === 'phone';

      // Purpose 1 and 2 (97-G63, 97-H24, 97-G102): the pop-up of a locked door over the map, then the door broken.
      test('97-G63, 97-H24, 97-G102: a locked door, then broken', async ({ page }) => {
        const sheet = await openGmMap(page, 'doors');
        // The gate hall's, and the one onto the rock.
        await expect(sheet.locator('.big-map__over .door-mark--open')).toHaveCount(2);
        await tapDoorUnder(page, ...STORE);
        const door = popUp(page, 'locked');
        await expect(door.getByText('Opens with the Brass key. No one in the party carries it.')).toBeVisible();
        const book = door.getByRole('button', { name: 'Doors rule' });
        await expect(book).toBeVisible();
        await settled(door);
        await expect(door.getByRole('group', { name: 'The door' }).getByRole('button')).toHaveText(['Unlock', 'Break', 'Block']);
        await oneEvenRow(door, 3);
        await expect(door.locator('.button-primary')).toHaveCount(0);
        await expect(door.getByRole('heading')).toHaveCount(0);
        // One line: the state, the book, the ✕.
        const middles = await Promise.all([door.locator('.door-pop__state'), book, door.getByRole('button', { name: 'Close' })].map(async (part) => box(part).then((b) => b.y + b.height / 2)));
        for (const middle of middles) expect(Math.abs(middle - middles[0]!)).toBeLessThan(3);
        // At the foot: of the screen on a phone, else of the map's sheet, which is the taller.
        const [card, map] = [await box(door), await box(sheet)];
        if (phone) expect(Math.abs(card.y + card.height - size.height)).toBeLessThan(2);
        else expect(card.y).toBeGreaterThan(map.y + map.height / 2);
        const around = await box(ring(page));
        expect(around.y + around.height).toBeLessThanOrEqual(card.y);
        // The map over it keeps its light: the pop-up's own ground is clear.
        expect(await page.locator('.dialog__backdrop--foot').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
        await pictured(page, `${phone ? '97-H24' : '97-G63'}-door-locked-${size.name}-${scheme}`);
        await door.getByRole('button', { name: 'Break' }).click();
        await expect(door).toHaveCount(0);
        await expect(sheet.locator('.big-map__over .door-mark--broken')).toHaveCount(1);
        await expect(ring(page)).toHaveCount(0);
        await expect(page.locator('.toast')).toHaveCount(0);
        await pictured(page, `97-G102-door-broken-${size.name}-${scheme}`);
      });

      // Purpose 3: whatever the GM has zoomed to, the tapped door is in view with its pop-up open.
      test('a door low on the map is moved up over its pop-up', async ({ page }) => {
        test.skip(scheme === 'dark' || phone, 'places are the same in the dark; on a phone the map stands over the pop-up');
        const sheet = await openGmMap(page, 'doors');
        for (let i = 0; i < 2; i += 1) await sheet.getByRole('button', { name: 'Zoom in' }).click();
        // The well room's door, brought down to the frame's lowest part.
        const frame = await box(sheet.locator('.gm-map__frame'));
        const from = { x: frame.x + frame.width * 0.3, y: frame.y + 30 };
        const at = await squareOnScreen(page, ...WELL);
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(from.x + (frame.x + frame.width * 0.2 - at.x), from.y + (frame.y + frame.height - 60 - at.y), { steps: 6 });
        await page.mouse.up();
        const before = await box(sheet.locator('.big-map__img'));
        await tapDoorUnder(page, ...WELL);
        const door = popUp(page, 'stuck');
        await settled(door);
        const card = await box(door);
        await expect.poll(async () => box(ring(page)).then((b) => b.y + b.height)).toBeLessThanOrEqual(card.y);
        await pictured(page, `97-G63-door-low-${size.name}-${scheme}`);
        await page.keyboard.press('Escape');
        await expect(door).toHaveCount(0);
        expect(await box(sheet.locator('.big-map__img'))).toEqual(before);
      });

      // Purpose 4 and 5: the door unlocked, then Lock with nobody carrying the key; then the pack's rule.
      test('Lock without the key says why; the book opens the rule', async ({ page }) => {
        await openGmMap(page, 'doors');
        await tapDoorUnder(page, ...STORE);
        await popUp(page, 'locked').getByRole('button', { name: 'Unlock' }).click();
        await expect(popUp(page, 'locked')).toHaveCount(0);
        await tapDoorUnder(page, ...STORE);
        const door = popUp(page, 'open');
        await settled(door);
        await expect(door.getByRole('group', { name: 'The door' }).getByRole('button')).toHaveText(['Lock', 'Stuck', 'Block']);
        await oneEvenRow(door, 3);
        await door.getByRole('button', { name: 'Lock', exact: true }).click();
        await expect(page.locator('.button-tip__words')).toHaveText('Nobody in the party carries the key to this door.');
        await pictured(page, `97-G63-door-no-key-${size.name}-${scheme}`);
        await page.keyboard.press('Escape');
        await expect(page.locator('.button-tip__words')).toHaveCount(0);
        await door.getByRole('button', { name: 'Doors rule' }).click();
        await expect(page.getByText('One of the party puts a shoulder to it, and the rest stand back.')).toBeVisible();
        await pictured(page, `97-G63-door-rule-${size.name}-${scheme}`);
      });

      // Purpose 6 (97-G101, 97-H51): the six states as page 97 draws them.
      test('97-G101, 97-H51: the six states', async ({ page }) => {
        await page.goto('/layout.html?door=states');
        const states = { open: ['Lock', 'Stuck', 'Block'], locked: ['Unlock', 'Break', 'Block'], stuck: ['Force open', 'Block'], secret: ['Reveal'], blocked: ['Unblock'], broken: ['Block'] };
        for (const [state, acts] of Object.entries(states)) {
          const door = page.getByRole('group', { name: `Door, ${state} (preview)` });
          await expect(door.getByRole('group', { name: 'The door' }).getByRole('button')).toHaveText(acts);
          // On a phone the still card is narrower than the pop-up, whose row the tests over the map measure.
          if (!phone) await oneEvenRow(door, acts.length);
        }
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `test-results/layout-screens/${phone ? '97-H51' : '97-G101'}-door-states-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 8 (97-P31): the doors on the players' map. The phone too: the players' map stands there as well.
      test("97-P31: single and double doors on the players' map", async ({ page }) => {
        await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: groundFloor() }));
        await page.goto('/layout.html?as=gm&playersMap=doors');
        await page.getByRole('button', { name: /the map: show the map whole/ }).click();
        const map = page.getByRole('dialog');
        await expect(map.locator('.big-map__img')).toBeVisible();
        // A double door has two leaves; the secret one is not there at all.
        await expect(map.locator('.door-mark--open')).toHaveCount(2);
        await expect(map.locator('.door-mark--open .door-mark__arc')).toHaveCount(3);
        await expect(map.locator('.door-mark--shut')).toHaveCount(2);
        await expect(map.locator('.door-mark--shut .door-mark__leaf')).toHaveCount(3);
        await expect(map.locator('.door-mark')).toHaveCount(4);
        await expect(map.locator('.gm-map__door')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await pictured(page, `97-P31-players-map-doors-${size.name}-${scheme}`);
      });

      // Purpose 9: the words of a Reveal that leaves the door hidden are long, and stand over the map once the pop-up is
      // gone; every one of them must be read on a phone too.
      test('a Reveal that leaves the door hidden says why', async ({ page }) => {
        const sheet = await openGmMap(page, 'doors');
        await sheet.getByRole('button', { name: /^The door between Gate hall and Cistern, secret$/ }).press('Enter');
        await popUp(page, 'secret').getByRole('button', { name: 'Reveal' }).click();
        const still = page.getByRole('dialog', { name: 'Players still can’t see this door' });
        await expect(still.getByText(/The adventure also hides a way between 4\. Stair and 5\. Cistern/)).toBeVisible();
        await expect(popUp(page, 'secret')).toHaveCount(0);
        await settled(still);
        await pictured(page, `97-G63-door-still-hidden-${size.name}-${scheme}`);
      });

      // Purpose 10 (#2437): the same door, where the pack names the line of the book that describes the other way: the
      // words say which line's eye to tap, and all of them can be read.
      test('a Reveal that leaves the door hidden names the line to tap', async ({ page }) => {
        const sheet = await openGmMap(page, 'doors&wayLine=1');
        await sheet.getByRole('button', { name: /^The door between Gate hall and Cistern, secret$/ }).press('Enter');
        await popUp(page, 'secret').getByRole('button', { name: 'Reveal' }).click();
        const still = page.getByRole('dialog', { name: 'Players still can’t see this door' });
        await expect(still.getByText(/tap the eye of its line in the book: “Damp climbs the wall.*” at 4\. Stair\./)).toBeVisible();
        await settled(still);
        await pictured(page, `door-still-hidden-line-${size.name}-${scheme}`);      });

      // Purpose 6: messy data.
      test('a long key name and three carriers wrap inside the pop-up', async ({ page }) => {
        await page.goto('/layout.html?door=messy');
        const door = page.getByRole('group', { name: 'Door, locked (preview)' });
        await expect(door.getByText(/Tarnished brass key of the drowned bell-ringer/)).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        for (const part of [door.locator('.obstacle-block__words'), ...(await allOf(door.getByRole('button'), { atLeast: 5 }))]) {
          const [inside, card] = [await box(part), await box(door)];
          expect(inside.x).toBeGreaterThanOrEqual(card.x);
          expect(inside.x + inside.width).toBeLessThanOrEqual(card.x + card.width + 1);
        }
        await pictured(page, `97-G63-door-messy-${size.name}-${scheme}`);
      });
    });
  }
}
