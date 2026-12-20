// LU4 (#827; the level-up loop; frames 75-B1, 75-B2 and 75-M2 of docs/design/mockups/december/75-level-up-loop-sitting-a.html,
// approved 2026-12-08): the End card's "Share party XP" row after "In a safe place?" is answered Yes, the Share party XP
// sheet with its people, the split and Give out, and the "+ XP from the GM" pop-up opened from inside it
// (`layout.html?as=gm&share=1`, src/testing/layoutHarness.tsx). Tablet 1180 × 820, the PC 1440 × 900 and a phone
// 375 × 812, light and dark; `share=messy`: 99,999 XP and a long-named hireling.
// It saves pictures in test-results/layout-screens for sitting C to set beside the frames; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { departStart } from './depart.ts';
import { endExpeditionAt } from './endExpedition.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function endAtSafety(page: Page, width: number, height: number, scheme: Scheme, flag: '1' | 'messy') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=gm&share=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
  await page.getByRole('button', { name: 'Start session' }).click();
  await page.getByRole('button', { name: 'Depart' }).click();
  await departStart(page);
  await page.getByRole('button', { name: 'Time options' }).click();
  await page.getByRole('button', { name: 'End expedition' }).click();
  await endExpeditionAt(page);
  const card = page.getByRole('region', { name: 'Expedition ended' });
  await expect(card).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return card;
}

async function openSheet(page: Page, width: number, height: number, scheme: Scheme, flag: '1' | 'messy' = '1') {
  const card = await endAtSafety(page, width, height, scheme, flag);
  await card.getByRole('radio', { name: 'Yes' }).or(card.getByRole('button', { name: 'Yes', exact: true })).first().click();
  const total = flag === 'messy' ? '99,999' : '255';
  await card.getByRole('button', { name: `Share party XP, ${total}` }).click();
  const sheet = page.getByRole('dialog', { name: 'Share party XP' });
  await expect(sheet).toBeVisible();
  // The "Expedition ended" toast goes before a picture is taken: it covers the sheet's foot (review of #1049, nit 11).
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  return sheet;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose (75-B1, lu-8, lu-14): no row until the question is answered; after Yes the row "Share party XP, 255"
    // (a comma for the drawn middle dot, words rule 11) with its sources in words, 44 px tall, and no new accent.
    test(`the End card's Share party XP row (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const card = await endAtSafety(page, size.width, size.height, scheme, '1');
      await expect(card.getByText(/^Share party XP/)).toHaveCount(0);
      await card.getByRole('radio', { name: 'Yes' }).or(card.getByRole('button', { name: 'Yes', exact: true })).first().click();
      const row = card.getByRole('button', { name: 'Share party XP, 255' });
      await expect(row).toBeVisible();
      await expect(card).toContainText('Share party XP, 255');
      expect((await row.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/75-B1-share-row-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (75-B2): the sheet shows the sources' table, who shares as circles (a hireling left out with its reason,
    // a person with no class left out), the split with its sum line, and one accent: "Give out 255 XP", 44 px.
    test(`the Share party XP sheet (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const sheet = await openSheet(page, size.width, size.height, scheme);
      await expect(sheet.getByRole('table', { name: 'Party XP by source' })).toBeVisible();
      await expect(sheet.getByRole('table', { name: 'The split' })).toBeVisible();
      await expect(sheet.getByText('No share: a hireling')).toBeVisible();
      await expect(sheet.getByText('No share: no class yet')).toBeVisible();
      const give = sheet.getByRole('button', { name: /^Give out [\d,]+ XP$/ });
      await expect(give).toBeVisible();
      expect((await give.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(await sheet.locator('.button-primary').count()).toBe(1);
      for (const circle of await allOf(sheet.locator('.party-circle--toggle'), { atLeast: 1 })) {
        expect((await circle.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: `test-results/layout-screens/75-B2-share-sheet-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (75-M2, the SheetScope rule): "XP from the GM" opens its pop-up over the sheet with its own form (its
    // fields and Add button stay inside it, not in the sheet's foot), and the screen passes the checks.
    test(`the XP from the GM pop-up (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const sheet = await openSheet(page, size.width, size.height, scheme);
      await sheet.getByRole('button', { name: /XP from the GM/ }).click();
      const pop = page.getByRole('dialog', { name: 'XP from the GM' });
      await expect(pop).toBeVisible();
      await expect(pop.getByLabel('How much')).toBeVisible();
      await expect(pop.getByRole('button', { name: /^Add/ })).toBeVisible();
      await expect(page.locator('.share-xp__foot').getByRole('button', { name: /^Add/ })).toHaveCount(0);
      await page.screenshot({ path: `test-results/layout-screens/75-M2-xp-from-gm-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (75-M2, the frame's own state; review of #1049, nit 14): with every waiting line taken out while the
    // sheet is open, it says "Nothing waiting." with an ⓘ that holds what fills it (#1133 rule 4, R4-42), keeps XP from
    // the GM, has no accent, and fits.
    test(`the Share party XP sheet with nothing waiting (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      const sheet = await openSheet(page, size.width, size.height, scheme);
      expect(await page.evaluate(() => (window as unknown as { __partyXpTakenOut: () => Promise<string> }).__partyXpTakenOut())).toBe('ok');
      await expect(sheet.locator('.share-xp__nothing')).toContainText('Nothing waiting.');
      await expect(sheet.getByText(/gathers here/)).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: 'XP from foes, finds and treasure gathers here until the party is back in a safe place.' })).toBeVisible();
      await expect(sheet.getByRole('button', { name: 'XP from the GM' })).toBeVisible();
      expect(await sheet.locator('.button-primary').count()).toBe(0);
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await page.screenshot({ path: `test-results/layout-screens/75-M2-nothing-waiting-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }

  // Purpose (messy data): 99,999 XP and a long-named hireling fit the sheet with nothing past its box.
  test(`the Share party XP sheet with messy data (${size.name} ${size.width})`, async ({ page }) => {
    const sheet = await openSheet(page, size.width, size.height, 'light', 'messy');
    await expect(sheet.getByRole('button', { name: /^Give out [\d,]+ XP$/ })).toBeVisible();
    await page.screenshot({ path: `test-results/layout-screens/75-B2-share-sheet-messy-${size.width}.png` });
    expect(await layoutProblems(page)).toEqual([]);
  });
}

// Purpose (75-B2 → done): Give out shares the XP in one tap, closes the sheet and shows "Gave out 255 XP" with Undo.
test('Give out shares the XP with an Undo toast (tablet)', async ({ page }) => {
  const sheet = await openSheet(page, 1180, 820, 'light');
  const give = sheet.getByRole('button', { name: /^Give out [\d,]+ XP$/ });
  const words = (await give.textContent()) ?? '';
  await give.click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText(words.replace('Give out', 'Gave out'))).toBeVisible();
});
