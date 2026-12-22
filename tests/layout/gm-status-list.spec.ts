// #1797 (SB25 of docs/specs/scene-build.md; gms-3, gms-5): the GM's list of statuses, against page 97's frames 97-G77,
// 97-G78 and 97-G80 (tablet) and 97-H32, 97-H33 and 97-H35 (phone), on the P1 test character's `timed` head
// (`layout.html?as=gm&p1=timed`). The rings and the + themselves: lsc-status-rings.spec.ts. Purposes, each a test below,
// at 1180 × 820, 1024 × 768 and 375 × 812, light and dark:
//   1. The list opens on Until removed: a dash for the number and no eye; the search, Custom and ✕ are the head, with no
//      title and no Cancel, and the search takes no focus by itself. On a phone the units stand in two rows, and the
//      sheet is 90% of the screen's height, so the first two rows stay in view over a keyboard of 336 px (97-H62).
//   2. A tap on + from the dash starts at 1 Turn. With 3 Turns the number, the unit and the eye show; at 999 the + says why it stops, and nothing moves out of the
//      card; the eye closes.
//   3. Custom: the arrow, the name with the words of the search, What it does, the time row, Stacks and one accent, "Add
//      Tar-soaked"; the arrow goes back to the list.
//   4. At a larger text size (125% on a phone, as the phone's audit tried) every word of the units stays inside its
//      button.
//   5. With a keyboard of 336 px over a phone (97-H62; a stand-in for the real one, told as the browser tells it), the
//      last row scrolls clear of it; when the keyboard goes, the room under the rows goes too.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820, frames: ['97-G77', '97-G78', '97-G80'] },
  { name: 'tablet-1024', width: 1024, height: 768, frames: ['97-G77', '97-G78', '97-G80'] },
  { name: 'phone', width: 375, height: 812, frames: ['97-H32', '97-H33', '97-H35'] },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openList(page: Page) {
  await page.goto('/layout.html?as=gm&p1=timed');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: /^Brannoch Fenward, .*Open their character$/ }).first().click();
  await page.getByRole('button', { name: 'Add a status to Brannoch Fenward' }).click();
  await page.evaluate(() => document.fonts.ready);
  // The Custom form has a spoken name of its own.
  return page.getByRole('dialog', { name: /^(Add a status to|A custom status for) Brannoch Fenward$/ });
}

const boxOf = async (part: Locator) => (await part.boundingBox())!;
const units = (add: Locator) => add.getByRole('group', { name: 'How long' }).getByRole('button');

/** Every part of the pop-up inside its card's edges. */
async function insideCard(add: Locator) {
  const out = await add.evaluate((card) => {
    const edge = card.getBoundingClientRect();
    return [...card.querySelectorAll('*')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 1 && (r.left < edge.left - 0.5 || r.right > edge.right + 0.5);
    }).map((el) => el.className.toString());
  });
  expect(out).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM's list of statuses, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const [opens, timed, custom] = size.frames;

      test(`${opens}: opens on Until removed, a dash and no eye (${size.width}, ${scheme})`, async ({ page }) => {
        const add = await openList(page);
        await expect(units(add)).toHaveText(['Turns', 'Hours', 'Days', 'Until rest', 'Until removed']);
        await expect(add.getByRole('button', { name: 'Until removed' })).toHaveAttribute('aria-pressed', 'true');
        await expect(add.locator('.stepper')).toContainText('–');
        await expect(add.locator('.eye-toggle')).toHaveCount(0);
        await expect(add.getByRole('heading')).toHaveCount(0);
        await expect(add.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
        await expect(add.getByRole('searchbox')).not.toBeFocused();

        const [search, own, close] = [await boxOf(add.getByRole('searchbox')), await boxOf(add.getByRole('button', { name: 'Custom' })), await boxOf(add.getByRole('button', { name: 'Close' }))];
        const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
        expect(Math.abs(middle(search) - middle(close))).toBeLessThanOrEqual(1);
        const rows = new Set((await units(add).evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))));
        expect(Math.abs(middle(own) - middle(search))).toBeLessThanOrEqual(1);
        expect(rows.size).toBe(size.name === 'phone' ? 2 : 1);
        if (size.name === 'phone') {
          await expect.poll(async () => Math.round((await boxOf(add)).y)).toBe(Math.round(size.height * 0.1));
        }
        await insideCard(add);
        await waitForSettled(page, `${opens} picture`);
        await page.screenshot({ path: shot(`${opens}-gm-status-list-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        if (size.name === 'phone') {
          // 97-H62: as the GM types, the sheet keeps its height and the first two rows stay over the keyboard.
          await add.getByRole('searchbox').fill('reed');
          await expect(add.getByRole('listitem')).toHaveCount(2);
          expect(Math.round((await boxOf(add)).y)).toBe(Math.round(size.height * 0.1));
          const second = await boxOf(add.getByRole('listitem').nth(1));
          expect(second.y + second.height).toBeLessThanOrEqual(size.height - 336);
          await page.screenshot({ path: shot(`97-H62-gm-status-typing-${size.width}-${scheme}`) });
        }
      });

      test(`${timed}: 3 Turns with the eye; 999 says why it stops (${size.width}, ${scheme})`, async ({ page }) => {
        const add = await openList(page);
        // + on the dash starts the first unit at 1.
        await add.getByRole('button', { name: 'More time' }).click();
        await expect(add.getByRole('button', { name: 'Turns', exact: true })).toHaveAttribute('aria-pressed', 'true');
        for (let n = 0; n < 2; n += 1) await add.getByRole('button', { name: 'More turns' }).click();
        const eye = add.getByRole('switch', { name: 'Players see the time left' });
        await expect(eye).toBeVisible();
        await waitForSettled(page, `${timed} picture`);
        await page.screenshot({ path: shot(`${timed}-gm-status-timed-${size.width}-${scheme}`) });
        await insideCard(add);
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        await add.getByRole('button', { name: 'Less turns' }).click();
        await add.getByRole('button', { name: 'Less turns' }).click();
        await add.getByRole('button', { name: 'Less turns' }).click();
        await expect(add.getByRole('alert')).toHaveText("It can't go under 1. For no time, tap Until removed.");
        await insideCard(add);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      test(`${custom}: the custom form (${size.width}, ${scheme})`, async ({ page }) => {
        const add = await openList(page);
        await add.getByRole('searchbox').fill('Tar-soaked');
        await add.getByRole('button', { name: 'Custom' }).click();
        await expect(add.getByRole('textbox', { name: 'Name' })).toHaveValue('Tar-soaked');
        await add.getByRole('textbox', { name: 'What it does' }).fill('Catches fire from any flame.');
        await add.getByRole('button', { name: 'Turns' }).click();
        await expect(add.locator('.button-primary')).toHaveCount(1);
        await expect(add.locator('.button-primary')).toHaveText('Add Tar-soaked');
        await insideCard(add);
        await waitForSettled(page, `${custom} picture`);
        await page.screenshot({ path: shot(`${custom}-gm-status-custom-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await add.getByRole('button', { name: 'Back to the list' }).click();
        await expect(add.getByRole('searchbox')).toHaveValue('Tar-soaked');
      });
    });
  }
}

test.describe("the GM's list of statuses over a phone's keyboard", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light', reducedMotion: 'reduce' });
  test('97-H62: the last row scrolls clear of the keyboard, and the room goes with it', async ({ page }) => {
    const add = await openList(page);
    const keyboard = (covers: number) =>
      page.evaluate((px) => {
        const seen = window.visualViewport!;
        Object.defineProperty(seen, 'height', { configurable: true, get: () => window.innerHeight - px });
        seen.dispatchEvent(new Event('resize'));
      }, covers);
    const toTheEnd = async () => {
      await add.evaluate((card) => card.scrollTo(0, card.scrollHeight));
      const last = await boxOf(add.getByRole('listitem').last());
      return last.y + last.height;
    };
    expect(await toTheEnd()).toBeGreaterThan(812 - 336);
    await keyboard(336);
    expect(await toTheEnd()).toBeLessThanOrEqual(812 - 336);
    await keyboard(0);
    expect(await toTheEnd()).toBeGreaterThan(812 - 336);
  });
});

test.describe("the GM's list of statuses at a larger text size on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light', reducedMotion: 'reduce' });
  test('at 125%, each unit keeps its whole word inside its button, and nothing leaves the card', async ({ page }) => {
    const add = await openList(page);
    await page.evaluate(() => document.documentElement.style.setProperty('--text-scale', '1.25'));
    await add.getByRole('button', { name: 'Turns' }).click();
    expect(await units(add).first().evaluate((el) => getComputedStyle(el).fontSize)).toBe('20px');
    const wide = await units(add).evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
    expect(wide).toEqual([]);
    await insideCard(add);
    await page.screenshot({ path: shot('97-H33-gm-status-large-text-375-light') });
  });
});
