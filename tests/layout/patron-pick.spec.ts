// A character in play picks a circle (#2681; page 123, approved by Francis 2026-12-30, tablet and phone). The world is
// layout.html's ?magic=1&magicTab=1&embers=divine&patronKind=circle&circle=1|long (layoutPatronPick.ts): Wren, Neutral, with
// five circles to read and none picked. At 1180 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. The notice and the Magic tab's tile both open the page, and the tile stands after Pray.
//   2. The page has two columns of tiles on a tablet and one on a phone, and its foot stands at the screen's foot.
//   3. A circle closed to the character's alignment is under the fold, says why, and has no Pick.
//   4. Confirm with nothing picked says what is missing, on the screen.
//   5. One picked: what changes now and at the next rest; after Confirm the Circle tile, the toast, and the line that the
//      replaced spell is ready until the next rest.
//   6. Long names stay inside their tiles and the page.
//   7. In the GM's view of a player the notice, the page and the toast name the character.
//   8. An Undo after the garb was used says why it is refused (`circle=worn`: the garb comes already touched).
// Everywhere: nothing scrolls sideways, and the page's layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (2681-*), beside the approved drawing.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;
type Scheme = 'light' | 'dark';

async function open(page: Page, scheme: Scheme, circle: '1' | 'long' | 'worn' = '1', as: 'player' | 'gm' = 'player') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=${as}&magic=1&magicTab=1&embers=divine&patronKind=circle&circle=${circle}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

const pickPage = (page: Page) => page.getByRole('dialog', { name: 'Pick a circle' });
const tile = (page: Page) => page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: 'Pick a circle' });
const boxOf = async (part: Locator) => (await part.boundingBox())!;
const save = (page: Page, name: string, scheme: Scheme) => page.screenshot({ path: `test-results/layout-screens/2681-${name}-${page.viewportSize()!.width}-${scheme}.png`, animations: 'disabled' });

async function sound(page: Page, inside?: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, ...(inside ? [inside] : []))).toEqual([]);
}

async function openPage(page: Page) {
  await openTab(page, 'Magic');
  await tile(page).click();
  await expect(pickPage(page)).toBeVisible();
  await waitForSettled(page, 'the page');
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`pick a circle in play (${size.width}, ${scheme})`, () => {
      test.use({ viewport: size });

      test('1. the notice', async ({ page }) => {
        await open(page, scheme);
        await page.getByRole('button', { name: 'Notices, 1 new' }).first().click();
        const notices = page.getByRole('dialog', { name: 'Notices' });
        await expect(notices.getByText('Your GM turned circles on.')).toBeVisible();
        await waitForSettled(page, 'the notices');
        await sound(page, '.dialog');
        await save(page, '1-notice', scheme);
        await notices.getByRole('button', { name: 'Pick a circle' }).click();
        await expect(pickPage(page)).toBeVisible();
        await expect(notices).toHaveCount(0);
      });

      test('1 to 4. the tile and the page', async ({ page }) => {
        await open(page, scheme);
        await openTab(page, 'Magic');
        const pray = page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: 'Pray' });
        const [before, here] = [await boxOf(pray), await boxOf(tile(page))];
        expect(here.y > before.y || here.x > before.x, 'after Pray').toBe(true);
        await waitForSettled(page, 'the Magic tab');
        await sound(page);
        await save(page, '2-magic', scheme);

        await tile(page).click();
        await waitForSettled(page, 'the page');
        const rows = await allOf(pickPage(page).locator('.pick-row:visible'), { atLeast: 4 });
        const columns = new Set(await Promise.all(rows.map(async (r) => Math.round((await boxOf(r)).x))));
        expect(columns.size).toBe(size.width >= 700 ? 2 : 1);
        const foot = await boxOf(page.locator('.patron-pick__foot'));
        expect(Math.abs(foot.y + foot.height - size.height), 'the foot at the screen’s foot').toBeLessThanOrEqual(1);
        await sound(page, '.dialog');
        await save(page, '3-page', scheme);

        await pickPage(page).getByRole('button', { name: 'Confirm' }).click();
        await expect(page.locator('.button-tip')).toContainText('Pick a circle first');
        await expect(page.locator('.button-tip')).toBeInViewport({ ratio: 1 });
        await save(page, '3-nothing-picked', scheme);
        await page.keyboard.press('Escape');

        await pickPage(page).getByRole('button', { name: /^Circle Ombrey/ }).click();
        const entry = page.getByRole('dialog', { name: 'Circle Ombrey' });
        await expect(entry.getByRole('button', { name: /^Pick/ })).toBeVisible();
        await waitForSettled(page, 'the circle’s own page');
        await sound(page, '.dialog');
        await save(page, '5-entry', scheme);
        await entry.getByRole('button', { name: 'Close' }).click();

        await pickPage(page).getByText('1 more is not open to you').click();
        const closed = pickPage(page).locator('.pick-row', { hasText: 'Circle Wrenlow' });
        await expect(closed).toContainText('Not open to Neutral');
        await expect(closed.getByRole('checkbox')).toHaveCount(0);
      });

      test('5. one picked, and after', async ({ page }) => {
        await open(page, scheme);
        await openPage(page);
        await pickPage(page).getByRole('checkbox', { name: 'Pick Circle Ombrey' }).click();
        await pickPage(page).getByText('1 more is not open to you').click();
        await expect(pickPage(page).getByText('Dusk hood and Pierced lamp in your Pack, free')).toBeAttached();
        const [now, later, tile] = [await boxOf(pickPage(page).getByText(/in your Pack, free$/)), await boxOf(pickPage(page).getByText('Damp wick in place of Mire grip')), await boxOf(pickPage(page).locator('.pick-row:visible').last())];
        expect(later.x, 'both words start in one column').toBe(now.x);
        const label = await boxOf(pickPage(page).getByText('From your next rest'));
        if (size.width >= 700) expect(later.x - (label.x + label.width), 'space between a label and its words').toBeGreaterThanOrEqual(23);
        expect((await boxOf(pickPage(page).getByRole('heading', { name: 'What changes' }))).y - (tile.y + tile.height), 'space over the heading').toBeGreaterThanOrEqual(24);
        await pickPage(page).locator('.dialog__body').evaluate((body) => body.scrollTo(0, body.scrollHeight));
        await waitForSettled(page, 'the page');
        await sound(page, '.dialog');
        await save(page, '4-picked', scheme);

        await pickPage(page).getByRole('button', { name: /^Circle Ombrey/ }).click();
        await waitForSettled(page, 'the circle’s own page');
        await sound(page, '.dialog');
        await save(page, '8-entry-picked', scheme);
        await page.getByRole('dialog', { name: 'Circle Ombrey' }).getByRole('button', { name: 'Close' }).click();

        await pickPage(page).getByRole('button', { name: 'Confirm' }).click();
        await expect(pickPage(page)).toHaveCount(0);
        await expect(page.getByText('You joined Circle Ombrey. Dusk hood and Pierced lamp are in your Pack.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Circle, favoured' })).toBeVisible();
        await expect(page.getByText(/70 ft, until your next rest$/)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Notices, 1 new' }), 'the notice is off the count').toHaveCount(0);
        await waitForSettled(page, 'the Magic tab');
        await sound(page);
        await save(page, '6-after', scheme);
      });

      test('7. the GM picks for the player', async ({ page }) => {
        const name = 'Wren of the Lantern Wardens';
        await open(page, scheme, '1', 'gm');
        await openTab(page, 'Players');
        await page.getByRole('button', { name: `Open ${name}’ magic` }).click();
        // On a phone the GM's view has no Notices (99-G1): the tile is the way in.
        if (size.width < 700) await tile(page).click();
        else {
          await page.getByRole('button', { name: /^Notices, \d+ new$/ }).first().click();
          const notices = page.getByRole('dialog', { name: 'Notices' });
          await expect(notices.getByText(`${name} can pick a circle`)).toBeVisible();
          await expect(notices.getByText('Circles are on in this campaign.')).toBeVisible();
          await waitForSettled(page, 'the notices');
          await sound(page, '.dialog');
          await save(page, '9-gm-notice', scheme);
          await notices.getByRole('button', { name: 'Pick a circle' }).click();
        }
        await pickPage(page).getByRole('checkbox', { name: 'Pick Circle Ombrey' }).click();
        await pickPage(page).getByText(`1 more is not open to ${name}`).click();
        await expect(pickPage(page).getByText('Dusk hood and Pierced lamp in the Pack, free')).toBeAttached();
        await pickPage(page).locator('.dialog__body').evaluate((body) => body.scrollTo(0, body.scrollHeight));
        await waitForSettled(page, 'the page');
        await sound(page, '.dialog');
        await save(page, '9-gm-page', scheme);
        await pickPage(page).getByRole('button', { name: 'Confirm' }).click();
        await expect(page.getByText(`${name} joined Circle Ombrey. Dusk hood and Pierced lamp are in the Pack.`)).toBeVisible();
      });

      test('8. an Undo that comes too late', async ({ page }) => {
        await open(page, scheme, 'worn');
        await openPage(page);
        await pickPage(page).getByRole('checkbox', { name: 'Pick Circle Ombrey' }).click();
        await pickPage(page).getByRole('button', { name: 'Confirm' }).click();
        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(page.getByText("The garb has been used since, so this can't be undone.")).toBeVisible();
        await waitForSettled(page, 'the Magic tab');
        await sound(page);
        await save(page, '10-undo-refused', scheme);
      });

      test('6. long names', async ({ page }) => {
        await open(page, scheme, 'long');
        await openPage(page);
        await pickPage(page).getByRole('checkbox', { name: /^Pick Circle of the Moth-keepers/ }).click();
        await pickPage(page).getByText('1 more is not open to you').click();
        const whole = await boxOf(pickPage(page));
        for (const row of await allOf(pickPage(page).locator('.pick-row:visible'), { atLeast: 5 })) {
          const box = await boxOf(row);
          expect(box.x + box.width).toBeLessThanOrEqual(whole.x + whole.width);
        }
        await pickPage(page).locator('.dialog__body').evaluate((body) => body.scrollTo(0, body.scrollHeight));
        await sound(page, '.dialog');
        await save(page, '7-long', scheme);
      });
    });
  }
}
