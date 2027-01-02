// The powers a kindred gives, on the Magic tab (#2577; pictures approved by Francis 2026-12-30, on frames 104-A8 and
// 104-Q17). The world is layout.html's ?magic=1&embers=none&magicTab=1&kindred=<state> (layoutKindredPowers.ts): Wren, a
// Lantern Warden with no magic of the class, of the Bog folk. At 1180 and 375 px, light and dark. Purposes:
//   1. A power held is a row with neither embers nor Use; long names, a long limit and a word that cannot break stay
//      inside the screen; a tap opens its text.
//   2. With none held the row has its words, then Pick, a 44 px target at the right; the player of an approved character
//      picks there (Francis, 2027-01-01: "The player picks"; #2803), and the power's own row stands in its place.
//   3. Pick opens creation's table in a pop-up in the tab's own typeface.
//   4. A pinned power stands on the Player tab with its limit and no Cast.
//   5. First spells, opened from To finish in the notices, is a pop-up of its own with Done whole on the screen, over the
//      width of the foot.
//   6. The same for a class that casts from a book: its spells are creation's tiles, level in each row, the name and Pick
//      in the middle of each.
//   7. Level-0 spells owed by a rule switched on after the character was made (#2769): the line in To finish, its pop-up
//      with that group alone, before approval and after it, and the line gone once they are picked.
//   8. A pinned power of the kindred opened shows no "To cast" line from a class that writes what casting needs (#2814).
// Everywhere: nothing scrolls sideways, and the page's layout and accessibility checks find nothing.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;
type Scheme = 'light' | 'dark';

async function openMagic(page: Page, scheme: Scheme, kindred: 'held' | 'owed' | 'pick' | 'caster' | 'messy' | 'glimmers' | 'glimmers-pick', more = '') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&magicTab=1&embers=none&kindred=${kindred}${more}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await expect(page.getByRole('group', { name: 'Magic today' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the Magic tab');
}

const save = (page: Page, name: string, scheme: Scheme) => page.screenshot({ path: `test-results/layout-screens/2577-${name}-${page.viewportSize()!.width}-${scheme}.png`, animations: 'disabled' });

async function sound(page: Page, inside?: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, ...(inside ? [inside] : []))).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a kindred's power (${size.width}, ${scheme})`, () => {
      test.use({ viewport: size });

      for (const [kindred, count] of [['held', 1], ['messy', 2]] as const) {
        test(`1. ${kindred}: rows to read`, async ({ page }) => {
          await openMagic(page, scheme, kindred);
          const rows = page.locator('.prepared-spell');
          await expect(rows).toHaveCount(count);
          await expect(rows.locator('.embers, .prepared-spell__cast')).toHaveCount(0);
          await sound(page);
          await save(page, kindred, scheme);
          await rows.first().locator('.prepared-spell__open').click();
          await expect(page.getByRole('dialog')).toBeVisible();
          await waitForSettled(page, 'the power');
          await sound(page, '.dialog');
          await save(page, `${kindred}-opened`, scheme);
        });
      }

      test('2. none held, and the player of an approved character picks', async ({ page }) => {
        await openMagic(page, scheme, 'owed');
        const row = page.locator('.prepared-spell--owed');
        await expect(row).toContainText('No bog knack yet');
        const pick = row.getByRole('button', { name: 'Pick bog knack' });
        const [words, button, whole] = await Promise.all([row.locator('.prepared-spell__words').boundingBox(), pick.boundingBox(), row.boundingBox()]);
        expect(Math.min(button!.width, button!.height), 'a 44 px target').toBeGreaterThanOrEqual(44);
        expect(button!.x, 'Pick is right of the words').toBeGreaterThanOrEqual(words!.x + words!.width);
        expect(whole!.x + whole!.width - (button!.x + button!.width), 'and at the end of the row').toBeLessThanOrEqual(16);
        await sound(page);
        await save(page, 'owed', scheme);
        await pick.click();
        const sheet = page.getByRole('dialog', { name: 'Bog knack' });
        await sheet.getByRole('radio').first().click({ position: { x: 20, y: 20 } });
        await sheet.getByRole('button', { name: 'Done' }).click();
        await expect(row).toHaveCount(0);
        await expect(page.locator('.prepared-spell')).toHaveCount(1);
        await waitForSettled(page, 'the picked power');
        await save(page, 'owed-picked', scheme);
      });

      test('4. a pinned power on the Player tab', async ({ page }) => {
        await openMagic(page, scheme, 'messy');
        await openTab(page, 'Player');
        await expect(page.getByText('The slow patience of moss', { exact: false }).first()).toBeVisible();
        await expect(page.getByRole('button', { name: /^Cast/ })).toHaveCount(0);
        await waitForSettled(page, 'the Player tab');
        await sound(page);
        await save(page, 'pinned', scheme);
      });

      test('8. a pinned power opened, for a class that says what casting needs', async ({ page }) => {
        await openMagic(page, scheme, 'held', '&needs=1');
        await openTab(page, 'Player');
        await page.getByRole('button', { name: /^Friend of frogs/ }).click();
        const pop = page.getByRole('dialog', { name: /^Friend of frogs/ });
        await expect(pop).toContainText('frogs and toads tell you');
        await expect(pop).not.toContainText('To cast');
        await waitForSettled(page, 'the power');
        await sound(page, '.dialog');
        await save(page, 'pinned-opened', scheme);
      });

      test('5. First spells from To finish', async ({ page }) => {
        await openMagic(page, scheme, 'pick');
        await openTab(page, 'Player');
        await page.getByRole('button', { name: /^Notices/ }).first().click();
        // The step's line, not the Magic tab.
        await page.getByRole('region', { name: 'To finish' }).getByText('Magic', { exact: true }).click();
        const pop = page.getByRole('dialog', { name: 'Magic' });
        await expect(pop.getByRole('radio')).toHaveCount(2);
        const done = pop.getByRole('button', { name: 'Done' });
        await expect(done).toBeInViewport({ ratio: 1 });
        const [button, foot] = await Promise.all([done.boundingBox(), pop.locator('.dialog__actions').boundingBox()]);
        expect(button!.width, 'with nothing beside it, Done fills the foot').toBeCloseTo(foot!.width, 0);
        await waitForSettled(page, 'First spells');
        expect(await pop.getByRole('radio').first().evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Bitter');
        await sound(page, '.dialog');
        await save(page, 'finish', scheme);
      });

      test('6. First spells from To finish, for a caster', async ({ page }) => {
        await openMagic(page, scheme, 'caster');
        await openTab(page, 'Player');
        await page.getByRole('button', { name: /^Notices/ }).first().click();
        await page.getByRole('region', { name: 'To finish' }).getByText('Magic', { exact: true }).click();
        const pop = page.getByRole('dialog', { name: 'Magic' });
        const tiles = pop.locator('.pick-rows--three > .pick-row');
        await expect(tiles).toHaveCount(14);
        await waitForSettled(page, 'First spells');
        await sound(page, '.dialog');
        await save(page, 'finish-caster', scheme);
        // Tiles beside each other are as high as each other.
        const boxes = (await Promise.all((await tiles.all()).slice(1).map((t) => t.boundingBox()))).map((b) => b!);
        for (const b of boxes) for (const c of boxes) if (Math.abs(b.y - c.y) < 1) expect(b.height).toBeCloseTo(c.height, 0);
        expect(new Set(boxes.map((b) => Math.round(b.x))).size, 'two across on a tablet, one on a phone').toBe(size.width > 700 ? 2 : 1);
        // The name and Pick stand in the middle of their tile, also where the name takes two lines or its neighbour's does.
        const offMiddle = await tiles.evaluateAll((all) =>
          all.flatMap((tile) => {
            const at = tile.getBoundingClientRect();
            return [...tile.querySelectorAll('.pick-row__name, .pick-row__picks button')].map((part) => {
              const r = part.getBoundingClientRect();
              return { words: part.textContent, off: Math.round(Math.abs(r.top + r.height / 2 - (at.top + at.height / 2))) };
            });
          }),
        );
        expect(offMiddle.filter((p) => p.off > 1)).toEqual([]);
        const done = pop.getByRole('button', { name: 'Done' });
        await expect(done, 'the foot stays in view over a long list').toBeInViewport({ ratio: 1 });
        const [button, foot] = await Promise.all([done.boundingBox(), pop.locator('.dialog__actions').boundingBox()]);
        expect(button!.width, 'Done fills the foot').toBeCloseTo(foot!.width, 0);
      });

      for (const when of ['before approval', 'after approval'] as const) {
        test(`7. level-0 spells owed, ${when}`, async ({ page }) => {
          await openMagic(page, scheme, when === 'before approval' ? 'glimmers-pick' : 'glimmers');
          await openTab(page, 'Player');
          await page.getByRole('button', { name: /^Notices/ }).first().click();
          const line = page.getByRole('region', { name: 'To finish' }).getByText('Glimmers: 2 to pick', { exact: true });
          await expect(line).toBeVisible();
          await waitForSettled(page, 'the notices');
          await sound(page, '.dialog');
          if (when === 'after approval') await save(page, 'glimmers-line', scheme);
          await line.click();
          const pop = page.getByRole('dialog', { name: 'Glimmers' });
          await expect(pop.locator('.pick-rows--three > .pick-row')).toHaveCount(5);
          await expect(pop.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
          await waitForSettled(page, 'the glimmers');
          await sound(page, '.dialog');
          if (when === 'before approval') return;
          await save(page, 'glimmers-pick', scheme);
          const picks = pop.locator('.pick-row__picks [role="checkbox"]');
          await picks.nth(0).click();
          await picks.nth(1).click();
          await pop.getByRole('button', { name: 'Done' }).click();
          await expect(pop).toHaveCount(0);
          await expect(line).toHaveCount(0);
        });
      }

      test('3. none held, and the player may pick', async ({ page }) => {
        await openMagic(page, scheme, 'pick');
        await page.getByRole('button', { name: 'Pick bog knack' }).click();
        const sheet = page.getByRole('dialog', { name: 'Bog knack' });
        await expect(sheet.getByRole('radio')).toHaveCount(2);
        await waitForSettled(page, 'the pick');
        const faces = await sheet.getByRole('radio').first().evaluate((el) => getComputedStyle(el).fontFamily);
        expect(faces).toContain('Bitter');
        await sound(page, '.dialog');
        await save(page, 'pick', scheme);
        // Done keeps its width when the words beside it come (the picture approved on 2026-12-30).
        const done = sheet.getByRole('button', { name: 'Done' });
        const before = (await done.boundingBox())!.width;
        // The row's number: on a phone its middle is the ⓘ.
        await sheet.getByRole('radio').first().click({ position: { x: 20, y: 20 } });
        await expect(sheet.locator('.level-up__foot-say')).not.toBeEmpty();
        expect((await done.boundingBox())!.width).toBeCloseTo(before, 0);
      });
    });
  }
}
