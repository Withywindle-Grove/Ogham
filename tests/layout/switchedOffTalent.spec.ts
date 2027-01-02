// #2817: a talent that an optional rule switches off (page 129, approved 2027-01-02). The app's own pages
// (src/testing/layoutOffTalent.ts). What the pictures alone do not prove: the row stands in its place with no Pick,
// its tap opens the entry with no button, and nothing is cut. Tablet 1180 × 820 and a phone 375 × 812. Invented names.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

const picture = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2817-${name}.png` });

/** Creation as far as the stone kin's knacks: everything before them is put off or answered shortly. */
async function toKnacks(page: Page, state = '1') {
  const next = () => page.getByRole('button', { name: 'Next', exact: true }).click();
  const title = page.getByRole('heading', { level: 1 }).first();
  await page.goto(`/layout.html?as=new&creation=full&page129=${state}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
  await next();
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await next();
  await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
  await page.getByRole('checkbox', { name: 'Pick Reed Witch' }).click();
  for (let step = 0; step < 12 && (await title.textContent()) !== 'Fen knack'; step++) {
    const now = (await title.textContent()) ?? '';
    const name = page.getByLabel('Name', { exact: true });
    if (await name.count()) {
      await name.fill('Wren');
      await page.getByRole('checkbox').first().click();
    }
    const reeds = page.getByRole('checkbox', { name: /Pick Reedspeak/ });
    if (await reeds.count()) await reeds.click();
    const later = page.getByRole('button', { name: 'Decide later', exact: true });
    if ((await later.count()) && !(await reeds.count())) await later.click();
    else await next();
    await expect(title).not.toHaveText(now);
  }
  await expect(title).toHaveText('Fen knack');
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}

for (const size of SIZES) {
  for (const look of ['light', 'dark'] as const) {
    const end = `${size.width}-${look}`;
    test.describe(`a talent an optional rule switches off (${size.width}, ${look})`, () => {
      test.beforeEach(async ({ page }) => {
        if (look === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
        await page.setViewportSize(size);
      });

      // Purpose (sot-1, sot-2; frames 129-1 and 129-2): the first row has the line and no Pick; its entry has the line, the
      // sentence and the book's words, and no button but its ✕.
      test('creation', async ({ page }) => {
        await toKnacks(page);
        await expect(page.getByText('Not with Weapon skills', { exact: true })).toBeVisible();
        await expect(page.getByText('4 to choose from')).toBeVisible();
        await expect(page.getByRole('checkbox', { name: /^Pick/ })).toHaveCount(3);
        await picture(page, `creation-${end}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.getByRole('button', { name: /^Blade oath/ }).click();
        const entry = page.getByRole('dialog', { name: 'Blade oath' });
        await expect(entry.getByText('This campaign uses Weapon skills, so Blade oath can’t be picked.')).toBeVisible();
        await expect(entry.getByRole('button')).toHaveCount(1);
        await picture(page, `creation-entry-${end}`);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (sot-8): with nothing left to pick, the foot asks for nothing and Next goes on.
      test('creation, no other talent left', async ({ page }) => {
        await toKnacks(page, 'none');
        await expect(page.getByText('1 to choose from')).toBeVisible();
        await expect(page.getByText('Pick one, or Decide later')).toHaveCount(0);
        await picture(page, `none-left-${end}`);
        expect(await layoutProblems(page)).toEqual([]);
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        await expect(page.getByRole('heading', { level: 1 }).first()).not.toHaveText('Fen knack');
      });

      // Purpose (sot-6): Tam's talent was switched off before the draft was sent: Send says why and opens the list.
      test('Send to the GM', async ({ page }) => {
        await page.goto('/layout.html?as=new&creation=full&page129=draft');
        await page.getByRole('button', { name: /The Fen Census/ }).click();
        await page.getByRole('button', { name: 'Open Tam' }).click();
        await page.evaluate(() => document.fonts.ready);
        await page.getByRole('button', { name: 'Send to the GM' }).click();
        await expect(page.getByText('This campaign uses Weapon skills, so Blade oath can’t be picked. Pick another.').first()).toBeVisible();
        await picture(page, `send-${end}`);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (sot-6): the GM's Approve says why, and to send Tam back.
      test('Approve', async ({ page }) => {
        await page.goto('/layout.html?as=gm&creation=full&page129=waiting');
        await page.getByRole('button', { name: /The Fen Census/ }).first().click();
        await openTab(page, 'Players');
        await page.evaluate(() => document.fonts.ready);
        await page.getByRole('button', { name: 'Approve', exact: true }).click();
        await expect(page.getByText('This campaign uses Weapon skills, so Blade oath can’t be picked. Send it back to change it.').first()).toBeVisible();
        await picture(page, `approve-${end}`);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (sot-3; frames 129-3 and 129-4): Wren has the talent: the row says that it stays, and so does its entry.
      test('level up, a talent the character has', async ({ page }) => {
        await page.goto('/layout.html?as=player&new=player&p1=1&levelUp=previewtwice&page129=mine');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await page.evaluate(() => document.fonts.ready);
        await page.locator('.player-page .level-tile').click();
        await page.getByRole('dialog', { name: /reaches level 4/ }).getByRole('button', { name: 'Fen knack, choose' }).click();
        const knacks = page.getByRole('dialog', { name: 'Fen knack' });
        await expect(knacks.getByText('Not with Weapon skills. Yours stays.')).toBeVisible();
        await expect(knacks.getByRole('checkbox', { name: /Blade oath/ })).toHaveCount(0);
        await picture(page, `level-up-${end}`);
        expect(await layoutProblems(page)).toEqual([]);
        await knacks.getByRole('button', { name: /^Blade oath/ }).click();
        await expect(page.getByText('You had it before, and you keep it.', { exact: false })).toBeVisible();
        await picture(page, `level-up-entry-${end}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
