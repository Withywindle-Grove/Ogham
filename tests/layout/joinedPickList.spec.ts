// The setting's pick list with a supplement's classes joining it (cl-2, ticket #606; docs/specs/creation-loop.md; the
// pop-up is page 62's built one, approved from pictures of the real screen at sitting C, cl-10), in a real browser with
// messy data (`?setting=joined`, layoutSetting.ts): "The Reed Zine, issue 2" requires Fen Rules, Advanced, and its two
// classes join Advanced's "Allowed classes", one with a 70-letter name and off.
// Purposes:
//   At 1180 × 820 and 375 px, light and dark: the row counts them with the setting's own ("10 of 14 allowed"); the
//   pop-up lists them after the setting's own, each with its source line ("From Reed Zine 2, p. 4"), the long name
//   wrapping; nothing scrolls sideways, every target is 44 px, and axe finds no serious problem. Each run saves named
//   pictures into layout-screens (joined-pick-list-*), for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const LONG = 'Warden of the Long Drowned Causeway beyond the Salt Road and the Abbey';

async function openList(page: Page) {
  await page.goto('/layout.html?as=gm&setting=joined');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const group = page.getByRole('region', { name: 'Fen Rules, Advanced' });
  await group.getByRole('button', { name: /^Player characters, / }).click();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the setting's pick list with a supplement's classes (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('cl-2: counted on the row, listed after the setting’s own with their source line', async ({ page }) => {
        const group = await openList(page);
        const list = group.getByRole('group', { name: 'Allowed classes', exact: true });
        // Advanced's 12 with three off, and the zine's two with one allowed.
        await list.getByRole('button', { name: 'Allowed classes: 10 of 14 allowed. Change' }).click();
        const dialog = page.getByRole('dialog', { name: 'Allowed classes' });
        await expect(dialog.getByText('From Reed Zine 2, p. 4')).toBeVisible();
        await expect(dialog.getByRole('switch', { name: LONG })).not.toBeChecked();
        await expect(dialog.getByRole('switch', { name: 'Heron caller' })).toBeChecked();
        const names = await dialog.locator('.pick-member__name').evaluateAll((all) => all.map((n) => n.textContent ?? ''));
        expect(names.slice(-2), 'the zine’s after the setting’s own').toEqual([LONG, 'Heron caller']);
        const small = await dialog.evaluate((root) =>
          [...root.querySelectorAll('button, [role="switch"]')]
            .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent ?? '', box: el.getBoundingClientRect() }))
            .filter((t) => t.box.width > 0 && (t.box.height < 44 || t.box.width < 44))
            .map((t) => t.name),
        );
        expect(small, 'every target 44 px').toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await dialog.screenshot({ path: `test-results/layout-screens/joined-pick-list-built-${size.width}-${scheme}.png` });
      });
    });
  }
}
