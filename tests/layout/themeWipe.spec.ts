// The dark mode wipe in a real browser (std-46; page 125, frame 125-5, approved 2027-01-01; #2827), in the app's own
// drawer, at 1180 and 375 px. Not in the gallery: Safari's engine needs seconds for each picture of that long page. What
// it checks, in plain words:
//   1. The new theme, dark or light, comes in a circle that starts at the tap, grows as far as the farthest corner, and is
//      gone after it.
//   2. A tap during the wipe acts at once: on another control, and on the theme itself. It does not close the drawer, as
//      a tap on the page outside it would.
//   3. "Device" does not wipe when the theme stays the same.
//   4. With Reduce Motion on, nothing runs and the theme changes at once.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const part = (page: Page, group: string, name: string) => page.getByRole('group', { name: group, exact: true }).getByRole('button', { name, exact: true });
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme ?? 'device');
const wipes = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === 'theme-wipe').length);

/** Opens the drawer at This device. Each wipe is held at its start, so that what follows does not race it. */
async function openDevice(page: Page) {
  await page.goto('/layout.html?as=player');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
  await page.locator('.nav-drawer__person').click();
  await part(page, 'Text size', 'Large').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = '::view-transition-new(root) { animation-play-state: paused; }';
  });
}

/** The middle of a part, on the screen: where a tap goes with no wait of Playwright's own. */
async function middle(page: Page, group: string, name: string) {
  const box = (await part(page, group, name).boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2] as const;
}

for (const size of SIZES) {
  test.describe(`The dark mode wipe (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'no-preference', colorScheme: 'light' });

    for (const [from, to] of [
      ['light', 'Dark'],
      ['dark', 'Light'],
    ] as const) {
      test(`to ${to}: grows from the tap to the farthest corner, and is gone`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: from });
        await openDevice(page);
        const [x, y] = await middle(page, 'Theme', to);
        await page.mouse.click(x, y);
        await expect.poll(() => wipes(page)).toBe(1);
        expect(await theme(page)).toBe(to.toLowerCase());
        const circleAt = (time: number) =>
          page.evaluate((at) => {
            const wipe = document.getAnimations().find((a) => a instanceof CSSAnimation && a.animationName === 'theme-wipe')!;
            wipe.currentTime = at;
            return (getComputedStyle(document.documentElement, '::view-transition-new(root)').clipPath.match(/[\d.]+/g) ?? []).map(Number);
          }, time);
        const start = await circleAt(0);
        expect(start[0]).toBe(0);
        expect(Math.abs(start[1]! - x)).toBeLessThan(1.5);
        expect(Math.abs(start[2]! - y)).toBeLessThan(1.5);
        await circleAt(90);
        await page.screenshot({ path: `test-results/layout-screens/125-5-drawer-${size.name}-to-${to.toLowerCase()}.png` });
        const end = await circleAt(449.9);
        expect(end[0]).toBeGreaterThanOrEqual(Math.hypot(Math.max(x, size.width - x), Math.max(y, size.height - y)) - 2);
        await page.evaluate(() => document.getAnimations().forEach((a) => a instanceof CSSAnimation && a.animationName === 'theme-wipe' && a.finish()));
        await expect.poll(() => wipes(page)).toBe(0);
        expect(await theme(page)).toBe(to.toLowerCase());
      });
    }

    for (const by of ['mouse', 'finger'] as const) {
      test.describe(`by ${by}`, () => {
        test.use({ hasTouch: by === 'finger' });

        test('a tap during the wipe acts at once, and the drawer stays', async ({ page }) => {
          await openDevice(page);
          const tap = async (group: string, name: string) => {
            const at = await middle(page, group, name);
            await (by === 'finger' ? page.touchscreen.tap(...at) : page.mouse.click(...at));
          };
          await tap('Theme', 'Dark');
          await expect.poll(() => wipes(page)).toBe(1);
          await tap('Text size', 'Large');
          await expect(part(page, 'Text size', 'Large')).toHaveAttribute('aria-pressed', 'true');
          expect(await wipes(page)).toBe(0);
          expect(await theme(page)).toBe('dark');
          // The size moved the row.
          await part(page, 'Theme', 'Light').scrollIntoViewIfNeeded();
          await tap('Theme', 'Light');
          await expect.poll(() => wipes(page)).toBe(1);
          await tap('Theme', 'Dark');
          await expect(part(page, 'Theme', 'Dark')).toHaveAttribute('aria-pressed', 'true');
          await expect.poll(() => theme(page)).toBe('dark');
        });
      });
    }

    test('does not wipe to Device when the theme stays the same', async ({ page }) => {
      await openDevice(page);
      await part(page, 'Theme', 'Light').click();
      await part(page, 'Theme', 'Device').click();
      await expect.poll(() => theme(page)).toBe('device');
      expect(await wipes(page)).toBe(0);
    });
  });

  test.describe(`The theme with Reduce Motion on (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce', colorScheme: 'light' });

    test('changes at once', async ({ page }) => {
      await openDevice(page);
      const seen = await part(page, 'Theme', 'Dark').evaluate((el) => {
        (el as HTMLElement).click();
        return document.documentElement.dataset.theme;
      });
      expect(seen).toBe('dark');
      expect(await wipes(page)).toBe(0);
    });
  });
}
