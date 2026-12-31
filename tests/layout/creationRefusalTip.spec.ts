// A refusal in character creation said from the tapped button (Fewer toasts 7c, #1339; page 92 part 2, ⚑ 10; frames
// 92-8 and 92-P3; table 92-T), in a real browser on the layout page's full creation world, at a landscape tablet's
// width (1180) and a phone's (375), in both themes. What it checks, in plain words:
//   * Next on the Method step with no method picked opens the pop-up from the button beside Next, with "Pick one
//     first.", and no toast;
//   * the pop-up is at least 44 px tall, keeps inside the screen's margins, and its pointer stands over Next's middle;
//     nothing scrolls sideways;
//   * a tap on Next again closes it and does nothing else: the screen stays on the Method step;
//   * by a finger, one tap on a method closes it and picks that method (#2755).
// It saves pictures in test-results/layout-screens for the driver's review, beside 92-8 (tablet) and 92-P3 (phone);
// not compared pixel by pixel. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const METHOD_TITLE = 'How do you want to build?';

const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();

/** From the campaign list to guided creation's Method step. */
async function openMethod(page: Page) {
  await page.goto('/layout.html?as=new&creation=full');
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await expect(h1(page)).toHaveText(METHOD_TITLE);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a creation refusal from the tapped button (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (92-8, 92-T): a refusal known at once is said beside the tapped Next, inside the margins, pointing at
      // it, 44 px or taller, with no toast; a second tap on Next only closes it.
      test('Next with no method picked opens the pop-up beside Next, and a second tap there only closes it', async ({ page }) => {
        await openMethod(page);
        const next = page.getByRole('button', { name: 'Next', exact: true });
        await next.click();
        const tip = page.locator('body > .button-tip');
        await expect(tip).toBeVisible();
        await expect(tip.getByRole('status')).toHaveText('Pick one first.');
        await expect(page.locator('.toast-host')).toHaveCount(0);
        const at = (await tip.boundingBox())!;
        const button = (await next.boundingBox())!;
        const side = await tip.getAttribute('data-side');
        if (side === 'above') expect(at.y + at.height).toBeLessThanOrEqual(button.y);
        else expect(at.y).toBeGreaterThanOrEqual(button.y + button.height);
        expect(at.height).toBeGreaterThanOrEqual(44);
        const gutter = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')));
        expect(at.x).toBeGreaterThanOrEqual(gutter - 0.5);
        expect(at.x + at.width).toBeLessThanOrEqual(size.width - gutter + 0.5);
        const point = await tip.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--button-tip-point')));
        expect(Math.abs(at.x + point - (button.x + button.width / 2))).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/creation-refusal-tip-${size.width}-${scheme}.png` });
        // The next tap, on Next again, closes the pop-up and does nothing else.
        await next.click();
        await expect(tip).toHaveCount(0);
        await expect(h1(page)).toHaveText(METHOD_TITLE);
        await expect(page.locator('.toast-host')).toHaveCount(0);
      });
    });
  }
}

test.describe('a creation refusal, by touch (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  // Purpose (#2755): a finger's tap on a method's Pick closes the pop-up and picks the method, in that one tap.
  test('one tap on Pick closes the pop-up and picks', async ({ page }) => {
    await openMethod(page);
    await page.getByRole('button', { name: 'Next', exact: true }).tap();
    const tip = page.locator('body > .button-tip');
    await expect(tip).toBeVisible();
    const pick = page.getByRole('group', { name: 'Methods' }).getByRole('checkbox').first();
    await expect(pick).toHaveAttribute('aria-checked', 'false');
    await pick.tap();
    await expect(tip).toHaveCount(0);
    await expect(pick).toHaveAttribute('aria-checked', 'true');
  });
});
