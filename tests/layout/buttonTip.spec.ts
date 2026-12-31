// The pop-up from the button (page 92 part 2, ⚑ 10; frames 92-8 and 92-P3; ticket #1332), on the gallery's
// "button-tip" section, at a landscape tablet's width (1180) and a phone's (375), in both themes:
//   * the live Cook (a blocked button: it stays tappable) opens it beside itself, above when there is room, its pointer
//     aimed at Cook's middle, never past the screen's margins; at 375 it takes the width between the margins;
//   * it is at least 44 px tall, its words wrap inside it, and nothing scrolls sideways;
//   * a tap on empty space or on Cook again closes it and does nothing else; Escape closes it too. (A tap on another
//     button also acts, #2755: ButtonTip.test.tsx, and by touch creationRefusalTip.spec.ts.)
// No app screen gives explain its button yet (the Fewer toasts 7a to 7h tickets sort each refusal), so the picture is
// the gallery's live part; the app's 92-8 picture comes with the camp's ticket.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;
const THEMES = ['light', 'dark'] as const;

async function openTip(page: Page, theme: string) {
  await page.goto(`/gallery.html?theme=${theme}`);
  const section = page.locator('#button-tip');
  const cook = section.locator('.gallery__specimen').last().getByRole('button', { name: 'Cook' });
  await cook.scrollIntoViewIfNeeded();
  await cook.click();
  const tip = page.locator('body > .button-tip');
  await expect(tip).toBeVisible();
  return { section, cook, tip };
}

for (const size of SIZES) {
  for (const theme of THEMES) {
    test.describe(`the pop-up from the button at ${size.width} px, ${theme}`, () => {
      test.use({ viewport: size });

      // Purpose: beside the tapped button, pointing at it, inside the margins; at 375 the width between the margins;
      // 44 px or taller; nothing overflows.
      test('stands beside the button, points at it, and keeps inside the margins', async ({ page }) => {
        const { cook, tip } = await openTip(page, theme);
        await expect(tip.getByRole('status')).toHaveText('Only someone in the camp can cook.Odo is on watch outside it.');
        const at = (await tip.boundingBox())!;
        const button = (await cook.boundingBox())!;
        const side = await tip.getAttribute('data-side');
        if (side === 'above') expect(at.y + at.height).toBeLessThanOrEqual(button.y);
        else expect(at.y).toBeGreaterThanOrEqual(button.y + button.height);
        expect(at.height).toBeGreaterThanOrEqual(44);
        // Both lines in the standard typeface, though the pop-up hangs outside the screen that opened it (#2544).
        for (const line of ['.button-tip__title', '.button-tip__why']) expect(await tip.locator(line).evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/^"?Bitter/);
        const gutter = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')));
        expect(at.x).toBeGreaterThanOrEqual(gutter - 0.5);
        expect(at.x + at.width).toBeLessThanOrEqual(size.width - gutter + 0.5);
        if (size.width < 700) expect(Math.round(at.width)).toBe(size.width - 2 * gutter);
        // The pointer stands over the button's middle.
        const point = await tip.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--button-tip-point')));
        expect(Math.abs(at.x + point - (button.x + button.width / 2))).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        // The picture beside the frames (92-8 on a tablet, 92-P3's pop-up on a phone), with the Camp's buttons.
        const left = Math.max(0, Math.min(at.x, button.x) - 16);
        const top = Math.max(0, Math.min(at.y, button.y) - 16);
        const right = Math.min(size.width, Math.max(at.x + at.width, button.x + button.width) + 16);
        const bottom = Math.max(at.y + at.height, button.y + button.height) + 16;
        await page.screenshot({
          path: `test-results/layout-screens/button-tip-${size.width}-${theme}.png`,
          clip: { x: left, y: top, width: right - left, height: bottom - top },
        });
      });

      // Purpose: in a real browser, a tap on empty space closes it, and so does a tap on Cook itself, which does not open
      // it again; Escape closes it too.
      test('closes at the next tap and at Escape', async ({ page }) => {
        const { cook, tip } = await openTip(page, theme);
        await page.mouse.click(2, 2);
        await expect(tip).toHaveCount(0);
        await cook.click();
        await expect(tip).toBeVisible();
        await cook.click();
        await expect(tip).toHaveCount(0);
        await cook.click();
        await expect(tip).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(tip).toHaveCount(0);
      });
    });
  }
}

// Purpose (review nit 2): on a touch screen a tap on Cook that closes the pop-up does nothing else, though its click comes
// after the finger is lifted: a second tap on Cook closes it and does not open it again.
test.describe('the pop-up from the button, by touch (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test('the closing tap does nothing else', async ({ page }) => {
    await page.goto('/gallery.html?theme=light');
    const cook = page.locator('#button-tip .gallery__specimen').last().getByRole('button', { name: 'Cook' });
    await cook.scrollIntoViewIfNeeded();
    const tip = page.locator('body > .button-tip');
    const at = (await cook.boundingBox())!;
    await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
    await expect(tip).toBeVisible();
    await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
    await expect(tip).toHaveCount(0);
    // Its click, late or not, was taken: the pop-up stays shut.
    await page.waitForTimeout(800);
    await expect(tip).toHaveCount(0);
  });
});
