// The toasts of a weapon put in hand that puts others away (#1021 item 2, #1016; rulings sc-3 and sc-4), in a real
// browser at 375 px, 1024 px and 1180 px, light and dark. Purposes, in plain words:
//   1. The item sheet's In hand (`?hands=1`): with two weapons put away and three 45-letter names, the toast says each
//      name whole, wraps on the screen, and keeps Undo whole, at least 44 px.
//   2. The creation shop's In hand (`?gear=1&darts=1`): a third weapon bought into the hands asks which one it replaces
//      (#1876), whole on the screen, and says the purchase and what it put away in one toast, with its Undo.
// Each run saves its picture into layout-screens (hands-*.png).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

/** The toast that says `words`: whole, on the screen, its Undo inside it and at least 44 px; then its picture. */
async function toastWhole(page: Page, words: string, picture: string) {
  const toast = page.locator('.toast').filter({ hasText: words });
  await expect(toast.locator('.toast__text')).toHaveText(words);
  await page.evaluate(() => document.fonts.ready);
  const undo = toast.getByRole('button', { name: 'Undo' });
  // Slid in: its place is read once it has stopped.
  await expect(async () => {
    const before = await toast.boundingBox();
    await page.waitForTimeout(100);
    expect(await toast.boundingBox()).toEqual(before);
  }).toPass();
  const [box, button] = [(await toast.boundingBox())!, (await undo.boundingBox())!];
  const width = page.viewportSize()!.width;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  expect(button.x).toBeGreaterThanOrEqual(box.x);
  expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width);
  expect(button.height).toBeGreaterThanOrEqual(44);
  expect(await toast.locator('.toast__text').evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await page.screenshot({ path: `test-results/layout-screens/hands-${picture}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Guided creation in The Fen Muster to Gear, the Warden's kit (its spear in hand) taken, and the shop open. */
async function toShop(page: Page) {
  await page.goto('/layout.html?as=new&gear=1&darts=1');
  await page.getByRole('button', { name: /The Fen Muster/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  const h1 = page.getByRole('heading', { level: 1 }).first();
  const next = page.getByRole('button', { name: 'Next', exact: true });
  await expect(h1).toHaveText(/^Scores/);
  await next.click();
  for (const name of ['Bog folk', 'Lantern Warden']) {
    const title = await h1.textContent();
    await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
    await page.waitForTimeout(150);
    if ((await h1.textContent()) === title) await next.click();
  }
  if ((await h1.textContent()) === 'Adjust scores') await next.click();
  await expect(h1).toHaveText('Who they are');
  await page.getByLabel('Name').first().fill('Tam');
  await next.click();
  await expect(h1).toHaveText(/^Gear/);
  await page.getByRole('checkbox', { name: "Pick Warden's kit" }).click();
  await expect(page.locator('.gear-tally__last')).toHaveText("Last taken: Warden's kit");
  await page.getByRole('button', { name: 'Open The shop' }).click();
}

for (const size of [
  { width: 375, height: 812 },
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a weapon in hand puts others away (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose 1.
      test('the item sheet: the toast names both long weapons whole, with Undo', async ({ page }) => {
        await page.goto('/layout.html?as=player&new=pack&hands=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Pack');
        await page.getByRole('button', { name: /^Bog maul of the last keeper/ }).first().click();
        await page.getByRole('dialog').getByRole('button', { name: 'In hand' }).click();
        await toastWhole(page, 'Bog maul of the last keeper of the long marsh in hand; Boat hook of the seven drowned lantern cairns and Reed spear of the old water gates at the weir put away', `sheet-${size.width}-${scheme}`);
      });

      // Purpose 2.
      test('the creation shop: a third weapon bought In hand asks which goes and says it, with Undo', async ({ page }) => {
        await toShop(page);
        await page.getByLabel('Search items').fill('dart');
        for (const name of ['Bog dart', 'Eel dart']) {
          await page.getByRole('button', { name: `Buy ${name}, 1 gp` }).click();
          await page.getByRole('radio', { name: 'In hand' }).click();
          await page.getByRole('button', { name: 'Buy 1' }).click();
          if (name === 'Eel dart') {
            const question = page.getByRole('dialog', { name: 'Both hands full. Which do you replace?' });
            await expect(question).toBeInViewport({ ratio: 1 });
            await page.screenshot({ path: `test-results/layout-screens/1876-shop-${size.width}-${scheme}.png` });
            expect(await layoutProblems(page)).toEqual([]);
            expect(await accessibilityProblems(page)).toEqual([]);
            await question.getByRole('button', { name: 'Reed spear' }).click();
          }
          await expect(page.locator('.toast__text').filter({ hasText: `Bought ${name}` })).toBeVisible();
        }
        await toastWhole(page, 'Bought Eel dart for 1 gp. Eel dart in hand; Reed spear put away', `shop-${size.width}-${scheme}`);
      });
    });
  }
}
