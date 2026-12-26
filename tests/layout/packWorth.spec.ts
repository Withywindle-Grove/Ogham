// What a thing is worth, and the spark of a magic one, in the one pop-up of a thing on the new Pack tab (#2224; B2 of
// 2026-12-10; page 85, frame 85-F1b, approved 2026-12-10), the app's own screen on the layout page
// (`?new=pack&p1=four&packPage=worth`, src/testing/layoutPackPage.ts), in light and dark. In plain words:
//   1. The value is one line in the book's type, inside the pop-up; the ring nobody knows has none.
//   2. The spark stands after the thing's icon and before its name, in the info colour; "Magic." is under it.
//   3. A name of 64 letters, ×999 and a value of two coins in thousands wrap with nothing cut, at the app's normal and
//      larger text.
//   Each: no sideways scroll, axe clean. Pictures go to test-results/layout-screens (2224-*).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page) {
  await page.goto('/layout.html?as=player&new=pack&p1=four&packPage=worth');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Pack');
  await expect(page.locator('.pack-page .pack-place').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function openThing(page: Page, name: string): Promise<Locator> {
  await page.locator('.pack-page .thing-row__open').filter({ hasText: name }).first().click();
  const popup = page.getByRole('dialog');
  await expect(popup).toBeVisible();
  await waitForSettled(page, 'the pop-up');
  return popup;
}
async function close(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};
const worthLine = (popup: Locator) => popup.locator('.item-popup__line').filter({ hasText: /^(Value|Cost)/ });

/** The value's line is inside the pop-up, and nothing in the pop-up or on the page is cut or goes sideways. */
async function sound(page: Page, popup: Locator) {
  expect(await popup.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the pop-up').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}
async function worthStands(popup: Locator, says: string) {
  const line = worthLine(popup);
  await expect(line).toHaveText(says);
  const [edge, at] = [await box(popup), await box(line)];
  expect(at.x).toBeGreaterThanOrEqual(edge.x);
  expect(at.right).toBeLessThanOrEqual(edge.right);
  expect(await line.evaluate((el) => el.scrollWidth - el.clientWidth), 'the value is whole').toBeLessThanOrEqual(0);
}
/** Purpose 2: the icon, the spark, the name, in that order and apart, the spark whole inside the pop-up. */
async function sparkStands(page: Page, popup: Locator) {
  const spark = popup.locator('.dialog__title .spark');
  await expect(spark).toHaveCount(1);
  const [icon, at, name] = [
    await box(popup.locator('.thing-popup__icon')),
    await box(spark.locator('svg')),
    await popup.locator('.dialog__title').evaluate((el) => {
      const words = document.createRange();
      words.selectNodeContents([...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!);
      return words.getBoundingClientRect().left;
    }),
  ];
  expect(icon.right).toBeLessThanOrEqual(at.x);
  expect(at.right).toBeLessThanOrEqual(name);
  expect(at.width).toBeGreaterThanOrEqual(20);
  const info = await page.evaluate(() => {
    const probe = document.createElement('i');
    probe.style.color = 'var(--info)';
    document.body.append(probe);
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  });
  expect(await spark.evaluate((el) => getComputedStyle(el).color)).toBe(info);
  await expect(popup.locator('.pack__traits')).toHaveText('Magic.');
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test.describe(`what a thing is worth (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2224-${name}-${size.width}-${scheme}.png` });

      // Purpose 1: a made thing's value, and the ring nobody knows, which has no such line and no spark.
      test('a made thing says its value, an unknown one nothing', async ({ page }) => {
        await openPage(page);
        const whistle = await openThing(page, 'Bone whistle');
        await shot(page, 'made');
        await worthStands(whistle, 'Value 2 Gold');
        await sound(page, whistle);
        await close(page);
        const ring = await openThing(page, 'Plain silver ring');
        await shot(page, 'unknown');
        await expect(ring).toContainText('tarnished silver');
        await expect(worthLine(ring)).toHaveCount(0);
        await expect(ring.locator('.spark')).toHaveCount(0);
        await expect(ring).not.toContainText(/magic/i);
        await sound(page, ring);
      });

      // Purpose 2: 85-F1b, a ring whose truth its player knows.
      test('85-F1b: a known magic ring has the spark, the word and its cost', async ({ page }) => {
        await openPage(page);
        const ring = await openThing(page, 'Ring of the quiet heron');
        await shot(page, '85-F1b-known');
        await sparkStands(page, ring);
        await worthStands(ring, 'Cost 40 Gold');
        await sound(page, ring);
      });

      // Purpose 3: the long name, 999 and a long value.
      for (const larger of [false, true]) {
        test(`a long name, 999 and a long value${larger ? ', larger text' : ''}`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          await openPage(page);
          const vial = await openThing(page, 'Lantern Warden’s green glass vial');
          await shot(page, `long${larger ? '-larger' : ''}`);
          await sparkStands(page, vial);
          await worthStands(vial, 'Cost 9,999 Gold, 999 Silver');
          await sound(page, vial);
        });
      }
    });
  }
}
