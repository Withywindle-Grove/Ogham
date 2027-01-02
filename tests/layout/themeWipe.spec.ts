// The dark mode wipe in a real browser (std-46; page 125, frame 125-5, approved 2027-01-01; #2827), on the gallery's open
// ⋯ menu and in the app's drawer, at 1180 and 375 px. What it checks, in plain words:
//   1. The new theme comes in a circle that starts at the tap, grows as far as the farthest corner, and is gone after it.
//   2. A tap during the wipe acts at once: on another control, and on the theme itself.
//   3. In the app's own drawer, to dark and to light: the picture, and a tap on the way does not close the drawer.
//   4. "Device" does not wipe when the theme stays the same.
//   5. With Reduce Motion on, nothing runs and the theme changes at once.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

/** A part of a row in the ⋯ menu; the gallery's page has rows of its own with the same names. */
const part = (page: Page, group: string, name: string) => page.locator('.more-menu__panel').getByRole('group', { name: group, exact: true }).getByRole('button', { name, exact: true });
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme ?? 'device');
const wipes = (page: Page) => page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === 'theme-wipe').length);

async function openMenu(page: Page) {
  await page.goto('/gallery.html?theme=light');
  const dark = part(page, 'Theme', 'Dark');
  await dark.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.evaluate(() => document.fonts.ready);
  return dark;
}

/** Holds each wipe at its start, so that what follows does not race it. */
const holdWipes = (page: Page) =>
  page.evaluate(() => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = '::view-transition-new(root) { animation-play-state: paused; }';
  });

/** The middle of a part, on the screen: where a mouse taps it with no wait of Playwright's own. */
async function middle(page: Page, group: string, name: string) {
  const box = (await part(page, group, name).boundingBox())!;
  return [box.x + box.width / 2, box.y + box.height / 2] as const;
}

for (const size of SIZES) {
  test.describe(`The dark mode wipe (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'no-preference', colorScheme: 'light' });

    test('grows from the tap to the farthest corner, and is gone', async ({ page }) => {
      await openMenu(page);
      await holdWipes(page);
      const [x, y] = await middle(page, 'Theme', 'Dark');
      await page.mouse.click(x, y);
      await expect.poll(() => wipes(page)).toBe(1);
      expect(await theme(page)).toBe('dark');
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
      await circleAt(110);
      await page.screenshot({ path: `test-results/layout-screens/125-5-theme-wipe-${size.name}.png` });
      const end = await circleAt(449.9);
      expect(end[0]).toBeGreaterThanOrEqual(Math.hypot(Math.max(x, size.width - x), Math.max(y, size.height - y)) - 2);
      await page.evaluate(() => document.getAnimations().forEach((a) => a instanceof CSSAnimation && a.animationName === 'theme-wipe' && a.finish()));
      await expect.poll(() => wipes(page)).toBe(0);
      expect(await theme(page)).toBe('dark');
    });

    for (const by of ['mouse', 'finger'] as const) {
      test.describe(`by ${by}`, () => {
        test.use({ hasTouch: by === 'finger' });

        test('a tap during the wipe acts at once', async ({ page }) => {
          await openMenu(page);
          await holdWipes(page);
          // What a part that closes on a press elsewhere would hear: never a press on the root.
          await page.evaluate(() => {
            const heard: string[] = [];
            document.addEventListener('pointerdown', (e) => heard.push((e.target as Element).closest('button')?.textContent ?? (e.target as Element).tagName), true);
            Object.assign(window, { heard });
          });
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
          await part(page, 'Theme', 'Light').evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await tap('Theme', 'Light');
          await expect.poll(() => wipes(page)).toBe(1);
          await tap('Theme', 'Dark');
          await expect(part(page, 'Theme', 'Dark')).toHaveAttribute('aria-pressed', 'true');
          await expect.poll(() => theme(page)).toBe('dark');
          expect(await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual(['Dark', 'Large', 'Light', 'Dark']);
        });
      });
    }

    for (const [from, to] of [
      ['light', 'Dark'],
      ['dark', 'Light'],
    ] as const) {
      test(`in the app's own drawer, to ${to}: the picture, and a tap on the way leaves the drawer open`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: from });
        await page.goto('/layout.html?as=player');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
        await page.locator('.nav-drawer__person').click();
        const choice = (group: string, name: string) => page.getByRole('group', { name: group, exact: true }).getByRole('button', { name, exact: true });
        await choice('Theme', to).scrollIntoViewIfNeeded();
        await page.evaluate(() => document.fonts.ready);
        await holdWipes(page);
        await choice('Theme', to).click();
        await expect.poll(() => wipes(page)).toBe(1);
        await page.evaluate(() => {
          document.getAnimations().find((a) => a instanceof CSSAnimation && a.animationName === 'theme-wipe')!.currentTime = 90;
        });
        await page.screenshot({ path: `test-results/layout-screens/125-5-drawer-${size.name}-to-${to.toLowerCase()}.png` });
        const other = (await choice('Theme', 'Device').boundingBox())!;
        await page.mouse.click(other.x + other.width / 2, other.y + other.height / 2);
        await expect(choice('Theme', 'Device')).toHaveAttribute('aria-pressed', 'true');
        await expect.poll(() => theme(page)).toBe('device');
      });
    }

    test('does not wipe to Device when the theme stays the same', async ({ page }) => {
      await openMenu(page);
      await holdWipes(page);
      await part(page, 'Theme', 'Light').click();
      await part(page, 'Theme', 'Device').click();
      await expect.poll(() => theme(page)).toBe('device');
      expect(await wipes(page)).toBe(0);
    });
  });

  test.describe(`The theme with Reduce Motion on (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce', colorScheme: 'light' });

    test('changes at once', async ({ page }) => {
      const dark = await openMenu(page);
      const seen = await dark.evaluate((el) => {
        (el as HTMLElement).click();
        return document.documentElement.dataset.theme;
      });
      expect(seen).toBe('dark');
      expect(await wipes(page)).toBe(0);
    });
  });
}
