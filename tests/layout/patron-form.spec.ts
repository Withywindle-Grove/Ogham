// The GM's form for a patron's standing on the app's own screen (specs/magic-tab.md, MGT12, #2137; page 104, frames
// 104-F7, approved 2026-12-23, and Q24). The world is layout.html's ?as=gm&magic=1&embers=divine&magicTab=1&patronPage=1:
// the GM opens Wren's magic from Players, the patron's page, then its standing. &patron=displeased: −1 to attack, level 2
// withheld, why and to atone; &patron=harsh: −99, every level withheld, long words. At 1440, 1180, 1024, 820 and 375 px,
// light and dark. Purposes, each a plain sentence:
//   1. In disfavour the form has the switch, the three picks in one row at one size, the two rows under them, Why and To
//      atone, in the drawn order, and the open book beside the ✕; in favour the switch alone.
//   2. Long words, −99, 0 spells at every level and larger text stay inside the form.
//   3. On each: 44 px targets, nothing sideways, and the page's own checks find nothing.
//   4. A step past −1 says why, from the stepper; words still being typed are kept when the ✕ closes the form.
// Each run saves its pictures (`layout-screens/2137-<frame>-<width>-<scheme>.png`). Every name is invented.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { SCHEMES, SIZES, type Scheme } from './openBookScreen.ts';
import { openTab } from './playerTabs.ts';

async function openForm(page: Page, scheme: Scheme, { patron = '', larger = false }: { patron?: '' | 'displeased' | 'harsh'; larger?: boolean } = {}): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=gm&magic=1&embers=divine&magicTab=1&patronPage=1${patron ? `&patron=${patron}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: /^Open Wren.*magic$/ }).click();
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: /^Patron/ }).click();
  const word = patron ? 'Disfavoured' : 'Favoured';
  await page.getByRole('dialog', { name: 'Old Mother Sedge' }).getByRole('button', { name: word, exact: true }).click();
  const form = page.getByRole('dialog', { name: word, exact: true });
  await expect(form).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the patron’s form');
  await form.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return form;
}

/** Every control is a 44 px target inside the form, nothing goes sideways, and the page's checks find nothing. */
async function sound(page: Page, form: Locator) {
  const edge = (await form.boundingBox())!;
  for (const control of await allOf(form.locator('button, textarea'), { atLeast: 2 })) {
    const box = (await control.boundingBox())!;
    const what = await control.evaluate((el) => el.getAttribute('aria-label') ?? (el.textContent || el.id));
    expect(Math.round(Math.min(box.width, box.height)), `${what} is 44 px`).toBeGreaterThanOrEqual(44);
    expect(box.x, `${what} starts inside`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(box.x + box.width, `${what} ends inside`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  expect(await form.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing sideways').toBeLessThanOrEqual(0);
  const spilt = await form.evaluate((el) => [...el.querySelectorAll('button, textarea, h3')].filter((one) => one.scrollWidth > one.clientWidth + 1).map((one) => one.textContent));
  expect(spilt, 'no words wider than their part').toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

test.describe('1180 light, once: a tap', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test('4. A step past −1 says why, from the stepper; words still being typed are kept when the ✕ closes the form', async ({ page }) => {
    const form = await openForm(page, 'light', { patron: 'displeased' });
    await form.getByRole('button', { name: 'Less Penalty to attack' }).click();
    await expect(page.getByText('To drop it, tap −1 to attack.')).toBeVisible();
    await page.screenshot({ path: 'test-results/layout-screens/2137-at-least-1180-light.png', animations: 'disabled' });
    await page.keyboard.press('Escape');
    await expect(page.getByText('To drop it, tap −1 to attack.')).toHaveCount(0);
    await form.getByLabel('Why', { exact: true }).fill('Let the last lamp go out.');
    await form.getByRole('button', { name: 'Close' }).click();
    await expect(form).toHaveCount(0);
    await page.getByRole('dialog', { name: 'Old Mother Sedge' }).getByRole('button', { name: 'Disfavoured', exact: true }).click();
    await expect(form.getByLabel('Why', { exact: true })).toHaveValue('Let the last lamp go out.');
  });
});

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    const picture = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2137-${name}-${size.width}-${scheme}.png`, animations: 'disabled' });

    test.describe(`${size.width} ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1, 3. In disfavour (${size.width}, ${scheme})`, async ({ page }) => {
        const form = await openForm(page, scheme, { patron: 'displeased' });
        const tops: number[] = [];
        for (const part of [
          form.getByRole('switch', { name: 'Favoured' }),
          form.getByRole('heading', { name: 'Penalty' }),
          form.getByRole('button', { name: '−1 to attack' }),
          form.getByRole('group', { name: 'Penalty to attack' }),
          form.getByRole('button', { name: 'Reduced spellcasting: Level 2 spells withheld' }),
          form.getByLabel('Why', { exact: true }),
          form.getByLabel('To atone', { exact: true }),
        ])
          tops.push((await part.boundingBox())!.y);
        expect(tops, 'in the drawn order').toEqual([...tops].sort((a, b) => a - b));
        const picks = await allOf(form.getByRole('group', { name: 'Penalty', exact: true }).getByRole('button'), { atLeast: 3 });
        const boxes = await Promise.all(picks.map(async (pick) => (await pick.boundingBox())!));
        for (const box of boxes) {
          expect(Math.abs(box.y - boxes[0]!.y), 'the picks share a row').toBeLessThan(1);
          expect(Math.abs(box.width - boxes[0]!.width), 'the picks are one width').toBeLessThan(1);
          expect(Math.abs(box.height - boxes[0]!.height), 'the picks are one height').toBeLessThan(1);
        }
        const [book, close] = [(await form.getByRole('button', { name: /rule$/ }).boundingBox())!, (await form.getByRole('button', { name: 'Close' }).boundingBox())!];
        expect(book.x + book.width, 'the open book stands left of the ✕').toBeLessThanOrEqual(close.x + 0.5);
        const last = form.getByRole('button', { name: 'Reduced spellcasting: Level 2 spells withheld' });
        const under = await last.evaluate((el) => {
          const box = el.closest('.gm-patron__box')!;
          return box.getBoundingClientRect().bottom - parseFloat(getComputedStyle(box).paddingBlockEnd) - el.getBoundingClientRect().bottom;
        });
        expect(Math.abs(under), 'no empty band under the Penalty box’s last row').toBeLessThanOrEqual(1);
        await sound(page, form);
        await picture(page, size.width < 700 ? 'Q24' : 'F7');
      });

      test(`1, 3. In favour (${size.width}, ${scheme})`, async ({ page }) => {
        const form = await openForm(page, scheme);
        await expect(form.getByRole('switch', { name: 'Favoured' })).toHaveAttribute('aria-checked', 'true');
        await expect(form.getByRole('heading')).toHaveText(['Favoured']);
        await expect(form.locator('textarea')).toHaveCount(0);
        await sound(page, form);
        await picture(page, 'favoured');
      });

      for (const larger of [false, true]) {
        test(`2, 3. At its limits${larger ? ' in larger text' : ''} (${size.width}, ${scheme})`, async ({ page }) => {
          const form = await openForm(page, scheme, { patron: 'harsh', larger });
          await expect(form.getByRole('button', { name: '−99 to attack' })).toHaveAttribute('aria-pressed', 'true');
          await expect(form.getByLabel('Other penalty')).toHaveValue(/999 times\.$/);
          const lines = await form.getByText('Reduced spellcasting', { exact: true }).evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el.firstChild!);
            return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
          });
          expect(lines, 'two words, so at most two lines: neither is cut').toBeLessThanOrEqual(2);
          await sound(page, form);
          await picture(page, larger ? 'limits-larger' : 'limits');
          await form.getByLabel('To atone', { exact: true }).scrollIntoViewIfNeeded();
          await expect(form.getByRole('button', { name: 'Close' }), 'the ✕ stays in view').toBeInViewport({ ratio: 1 });
        });
      }
    });
  }
}
