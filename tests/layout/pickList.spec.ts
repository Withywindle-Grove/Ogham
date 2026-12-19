// A supplement's pick lists (spec C, ticket #327; mockup december/56, frames 56-1 and 56-2, approved 2026-11-30), in a
// real browser on set-up step 3 and the GM's Rules tab, with messy data (`?supplement=1`): three pick lists in one
// topic, of 5, 999 and 16 members, one member's name long.
// Purposes:
//   The pick buttons of one group are one width, the widest one's, at the rows' right on a tablet and under their words
//   on a phone (sp-23). Each list opens the choices' pop-up in its pick-many variant: the Wide pop-up with two columns
//   at 1180 × 820, the sheet with one column at 375 px; its rows are 44 px targets 8 px apart, Allow all and Allow none
//   among them; nothing scrolls sideways, long names wrap, and axe finds no serious problem, in light and dark. A
//   member's ⓘ, opened from inside the sheet, keeps its own form, the card. Closing after three switches shows no
//   toast: the list's count says it and its row glows once (#1341; page 92 part 2, 92-6). The 999-member list's head
//   fits and its pop-up scrolls. Each run saves named pictures into layout-screens,
//   for the built screen beside the approved one (56-1, 56-2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const ZINE = /^The Reed Zine, issues 1 to 7/;

async function openSetupStep(page: Page) {
  await page.goto('/layout.html?as=gm&supplement=1');
  await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
  await page.getByLabel('Campaign name').fill('The Lantern Road');
  await page.getByRole('button', { name: 'Next: setting rules' }).click();
  await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
  await page.getByRole('checkbox', { name: /^Pick The Reed Zine/ }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const group = page.getByRole('region', { name: ZINE });
  await expect(group.getByRole('button', { name: 'Kin-classes: 0 of 16 allowed. Change' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

/** Every target in the pop-up: 44 px, 8 px from every other; the members' columns, by their rows' left edges. */
async function measure(dialog: Locator) {
  return dialog.evaluate((root) => {
    const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
    const boxes = [...root.querySelectorAll('button, [role="switch"]')]
      .filter((el) => !el.parentElement?.closest('button, [role="switch"]'))
      .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent ?? '', box: el.getBoundingClientRect() }))
      .filter((t) => t.box.width > 0);
    const small = boxes.filter((t) => t.box.height < 44 || t.box.width < 44).map((t) => `${t.name} ${Math.round(t.box.width)}×${Math.round(t.box.height)}`);
    const close = boxes.flatMap((t, i) => boxes.slice(i + 1).filter((o) => gap(t.box, o.box) < 8).map((o) => `${t.name} / ${o.name}`));
    const columns = new Set([...root.querySelectorAll('.pick-member')].map((row) => Math.round(row.getBoundingClientRect().left))).size;
    return { small, close, columns };
  });
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820, columns: 2, form: /dialog--wide/ },
  { name: 'phone', width: 375, height: 812, columns: 1, form: /dialog--sheet/ },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a pick list (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('the pick buttons of one group are one width, at the right or under their words', async ({ page }) => {
        const group = await openSetupStep(page);
        const m = await group.locator('.supplement__picks').evaluate((picks) =>
          [...picks.querySelectorAll('.rule-pick')].map((row) => {
            const button = row.querySelector('button')!.getBoundingClientRect();
            const name = row.querySelector('.rule-row__name')!.getBoundingClientRect();
            return { width: Math.round(button.width), under: button.top >= name.bottom, left: Math.abs(button.left - name.left) <= 1, right: Math.abs(row.getBoundingClientRect().right - button.right) <= 1 };
          }),
        );
        expect(m).toHaveLength(3);
        expect(new Set(m.map((r) => r.width)).size, 'one width').toBe(1);
        const where = m.map((r) => (size.name === 'phone' ? { under: r.under, left: r.left } : { under: r.under, right: r.right }));
        const want = size.name === 'phone' ? { under: true, left: true } : { under: false, right: true };
        expect(where, size.name === 'phone' ? 'under their words, at their left' : 'at the right, beside their words').toEqual([want, want, want]);
        expect(await layoutProblems(page)).toEqual([]);
        const picks = group.locator('.supplement__picks');
        await picks.scrollIntoViewIfNeeded();
        await picks.screenshot({ path: `test-results/layout-screens/pick-list-rows-${size.width}-${scheme}.png` });
      });

      test('the pop-up: Wide with two columns on a tablet, the sheet with one on a phone; its ⓘ a card; no toast on close, the row glows', async ({ page }) => {
        const group = await openSetupStep(page);
        await group.getByRole('button', { name: 'Kin-classes: 0 of 16 allowed. Change' }).click();
        const dialog = page.getByRole('dialog', { name: 'Kin-classes' });
        await expect(dialog).toHaveClass(size.form);
        for (const name of ['Lantern Warden', 'Stone-sleeper', /^Ash-born warden/]) await dialog.getByRole('switch', { name }).click();
        await expect(dialog.getByText('3 of 16 allowed')).toBeVisible();
        const m = await measure(dialog);
        expect(m.small, 'every target 44 px').toEqual([]);
        expect(m.close, 'every target 8 px from the others').toEqual([]);
        expect(m.columns).toBe(size.columns);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.waitForTimeout(250);
        await page.screenshot({ path: `test-results/layout-screens/pick-list-${size.width}-${scheme}.png` });

        // A member's ⓘ from inside the sheet keeps its own form: a card, never a second sheet.
        await dialog.getByRole('button', { name: 'About Lantern Warden' }).click();
        const about = page.getByRole('dialog', { name: 'Lantern Warden' });
        await expect(about.getByText(/a kin-class of the reed country/)).toBeVisible();
        await expect(about).not.toHaveClass(/dialog--sheet/);
        await expect(about).toHaveClass(/dialog--centred/);
        expect(await layoutProblems(page)).toEqual([]);
        await about.getByRole('button', { name: 'Close' }).click();

        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(group.getByRole('button', { name: 'Kin-classes: 3 of 16 allowed. Change' })).toBeVisible();
        await expect(group.locator('.reveal-glow')).toHaveCount(1);
        await expect(page.locator('.toast')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/pick-list-closed-${size.width}-${scheme}.png` });
      });
    });
  }
}

test.describe('a pick list of 999', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('its head fits and its pop-up scrolls', async ({ page }) => {
    const group = await openSetupStep(page);
    await group.getByRole('button', { name: 'New kindreds: 0 of 999 allowed. Change' }).click();
    const dialog = page.getByRole('dialog', { name: 'New kindreds' });
    await expect(dialog.getByText('0 of 999 allowed')).toBeVisible();
    await dialog.getByRole('button', { name: 'Allow all 999' }).click();
    await expect(dialog.getByText('999 of 999 allowed')).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    const scrolls = await dialog.evaluate((card) => [card, ...card.querySelectorAll('*')].some((el) => el.scrollHeight > el.clientHeight + 1 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowY)));
    expect(scrolls, 'the list scrolls inside the sheet').toBe(true);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(group.getByRole('button', { name: 'New kindreds: 999 of 999 allowed. Change' })).toBeVisible();
  });
});

test.describe('the Rules tab: a pick list', () => {
  for (const size of [
    { width: 1180, height: 820, form: /dialog--wide/ },
    { width: 375, height: 812, form: /dialog--sheet/ },
  ]) {
    // Purpose: on the Rules tab the pop-up saves a switch; closed, the count says it, with no toast (#1341; 92-6).
    test(`opens its pop-up and saves a switch, no toast on close (${size.width} px)`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=gm&supplement=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Rules');
      const group = page.getByRole('region', { name: ZINE });
      const kind = group.getByRole('button', { name: /^Optional rules, 9/ });
      await kind.scrollIntoViewIfNeeded();
      if ((await kind.getAttribute('aria-expanded')) !== 'true') await kind.click();
      await group.getByRole('button', { name: 'Kin-classes: 0 of 16 allowed. Change' }).click();
      const dialog = page.getByRole('dialog', { name: 'Kin-classes' });
      await expect(dialog).toHaveClass(size.form);
      await dialog.getByRole('switch', { name: 'Lantern Warden' }).click();
      await expect(dialog.getByRole('switch', { name: 'Lantern Warden' })).toHaveAttribute('aria-checked', 'true');
      expect(await layoutProblems(page)).toEqual([]);
      await dialog.getByRole('button', { name: 'Close' }).click();
      await expect(group.getByRole('button', { name: 'Kin-classes: 1 of 16 allowed. Change' })).toBeVisible();
      await expect(page.locator('.toast')).toHaveCount(0);
    });
  }
});
