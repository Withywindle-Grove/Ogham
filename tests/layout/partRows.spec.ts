// A supplement's GM toolkit and Adventures (spec C, ticket #326; mockup december/56, frames 56-1 and 56-3, approved
// 2026-11-30), in a real browser on set-up step 3 and the GM's Rules tab, with messy data (`?supplement=1`): 999
// toolkit articles and an adventure whose name is 79 letters long.
// WebKit reads an article's name with a space before its hidden full stop ("Marsh creatures . Reed Zine 2"), so the
// names below allow one.
// Purposes:
//   Each article is one row, the whole row a Switch, its name and what it holds at the left and the track at the right,
//   on a phone too; the rest fold under "997 more, none allowed"; an allowed adventure's own rules sit one step further
//   in, each "From <adventure>", and the long name wraps with nothing cut or scrolling sideways. Every target is 44 px
//   and 8 px from every other (two fold lines stacked excepted, as #325's check has it); axe finds no serious problem; in
//   light and dark, at 1180 × 820 and 375 px. Each run saves a named picture for the built screen beside 56-1 and 56-3.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const ZINE = /^The Reed Zine, issues 1 to 7/;
const ABBEY = 'The Drowned Abbey of the Seventeen Lanterns, its undercroft and the river gate';

async function openSetupStep(page: Page) {
  await page.goto('/layout.html?as=gm&supplement=1');
  await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
  await page.getByLabel('Campaign name').fill('The Lantern Road');
  await page.getByRole('button', { name: 'Next: setting rules' }).click();
  await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
  await page.getByRole('checkbox', { name: /^Pick The Reed Zine/ }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  const group = page.getByRole('region', { name: ZINE });
  await expect(group.getByRole('switch', { name: /^Marsh creatures ?\./ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

/** The Rules tab, its Optional rules kind left folded, the GM toolkit and Adventures opened (they start folded there). */
async function openRulesTab(page: Page) {
  await page.goto('/layout.html?as=gm&supplement=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const group = page.getByRole('region', { name: ZINE });
  for (const kind of [/^GM toolkit, /, /^Adventures, /]) {
    const fold = group.getByRole('button', { name: kind });
    await fold.scrollIntoViewIfNeeded();
    if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
  }
  await expect(group.getByRole('switch', { name: /^Marsh creatures ?\./ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

/** The toolkit and adventure kinds: 44 px targets 8 px apart, rows one step in, an adventure's rules one more, nothing wider than the page. */
async function checkKinds(group: Locator, width: number) {
  const m = await group.evaluate((root) => {
    const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
    const kinds = [...root.querySelectorAll('.supplement__kind')].filter((k) => k.querySelector('.part-row'));
    const targets = kinds.flatMap((k) => [...k.querySelectorAll('button, [role="switch"]')]).filter((el) => !el.parentElement?.closest('button, [role="switch"]'));
    const boxes = targets
      .map((el) => ({ name: (el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 40), box: el.getBoundingClientRect(), fold: el.classList.contains('campaign-rules__toggle') }))
      .filter((t) => t.box.width > 0);
    const small = boxes.filter((t) => t.box.height < 44 || t.box.width < 44).map((t) => `${t.name} ${Math.round(t.box.width)}×${Math.round(t.box.height)}`);
    const close = boxes.flatMap((t, i) => boxes.slice(i + 1).filter((o) => !(t.fold && o.fold) && gap(t.box, o.box) < 8).map((o) => `${t.name} / ${o.name}`));
    const indentOf = (sel: string) =>
      kinds.flatMap((k) => {
        const left = k.querySelector(':scope > .campaign-rules__toggle')!.getBoundingClientRect().left;
        return [...k.querySelectorAll(sel)].map((row) => Math.round(row.getBoundingClientRect().left - left));
      });
    // The track sits inside the row, at its right, never past the page's edge (a long name wraps instead).
    const tracks = [...root.querySelectorAll('.part-row .switch__track')].map((t) => t.getBoundingClientRect().right);
    return {
      small,
      close,
      articles: [...new Set(indentOf('.part-row'))],
      own: [...new Set(indentOf('.supplement__own > .rule-row'))],
      right: Math.max(...boxes.map((t) => t.box.right), ...tracks),
    };
  });
  expect(m.small, 'every target 44 px').toEqual([]);
  expect(m.close, 'every target 8 px from the others').toEqual([]);
  // One step in, but at the edge of the GM's tile on a phone (#2509); an adventure's own rules one step further than that.
  const step = width < 700 && (await group.evaluate((root) => root.closest('.campaign-rules--tile') !== null)) ? 0 : 24;
  expect(m.articles, 'articles one step in').toEqual([step]);
  expect(m.right).toBeLessThanOrEqual(width);
  return { ...m, step };
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a supplement's GM toolkit and Adventures (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('set-up step 3: a row per article, the rest folded (56-1)', async ({ page }) => {
        const group = await openSetupStep(page);
        await expect(group.getByRole('switch', { name: /^Marsh creatures ?\./ })).toHaveText('Marsh creatures. Reed Zine 2. 8 creatures, 1 table');
        await expect(group.getByRole('switch', { name: /^Fen herbs and remedies ?\./ })).toHaveAttribute('aria-checked', 'false');
        await expect(group.getByRole('button', { name: '997 more, none allowed' })).toBeVisible();
        const m = await checkKinds(group, size.width);
        expect(m.own, 'no own rules while the adventure is off').toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        const toolkit = group.locator('.supplement__kind').filter({ has: page.getByRole('button', { name: /^GM toolkit, / }) });
        await toolkit.scrollIntoViewIfNeeded();
        await toolkit.screenshot({ path: `test-results/layout-screens/part-rows-setup-${size.width}-${scheme}.png` });
      });

      test('the Rules tab: two articles and the adventure allowed, its own rules under it (56-3)', async ({ page }) => {
        const group = await openRulesTab(page);
        for (const name of [/^Marsh creatures ?\./, /^Fen herbs and remedies ?\./]) {
          await group.getByRole('switch', { name }).click();
          await expect(group.getByRole('switch', { name })).toHaveAttribute('aria-checked', 'true');
        }
        const abbey = group.getByRole('switch', { name: new RegExp(`^${ABBEY} ?\\.`) });
        await abbey.click();
        await expect(abbey).toHaveAttribute('aria-checked', 'true');
        // No toast (#1341; page 92 part 2, 92-6): the switch moves and its row glows once.
        await expect(page.locator('.toast')).toHaveCount(0);
        const own = group.getByRole('group', { name: `${ABBEY}: its own rules` });
        await expect(own.getByRole('switch', { name: 'Rising water' })).toHaveAttribute('aria-checked', 'true');
        await expect(own.getByText(`From ${ABBEY}`)).toHaveCount(2);
        await expect(group.getByRole('button', { name: /^GM toolkit, 999, 2 allowed/ })).toBeVisible();
        const m = await checkKinds(group, size.width);
        expect(m.own, 'an adventure’s own rules one step further in').toEqual([m.step + 24]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The row's glow goes before the picture.
        await expect(page.locator('.reveal-glow')).toHaveCount(0, { timeout: 15000 });
        for (const kind of [/^GM toolkit, /, /^Adventures, /]) {
          const area = group.locator('.supplement__kind').filter({ has: page.getByRole('button', { name: kind }) });
          await area.scrollIntoViewIfNeeded();
          await area.screenshot({ path: `test-results/layout-screens/part-rows-rules-tab-${kind.source.includes('GM') ? 'toolkit' : 'adventures'}-${size.width}-${scheme}.png` });
        }
      });
    });
  }
}
