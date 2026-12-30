// A supplement's group on the Optional rules list (spec C, ticket #325; mockup december/56, frames 56-1, 56-3 and 56-6,
// approved 2026-11-30), in a real browser on set-up step 3 and the GM's Rules tab, with messy data (`?supplement=1`):
// a long supplement name, "999 toolkit" in its head, a long topic name and a long rule name.
// Purposes:
//   The supplement's name, what it holds and "Written for" fit without sideways scroll; its Optional rules kind and
//   topics fold with 44 px lines; every target in the group (the folds, the Switches, the ⓘ, the pick-one's button) is
//   44 px and at least 8 px from every other (the parts of one row of choices excepted, #2322); rows sit one indent in from the kind, never more; axe finds no serious
//   problem, in light and dark, at 1180 × 820 and 375 px. Each run saves a named picture of the group into
//   layout-screens, for the built screen beside the approved one (56-1, 56-6).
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
  await expect(group.getByRole('switch', { name: 'Cantrips' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

async function openRulesTab(page: Page) {
  await page.goto('/layout.html?as=gm&supplement=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const group = page.getByRole('region', { name: ZINE });
  const kind = group.getByRole('button', { name: /^Optional rules, 9/ });
  await kind.scrollIntoViewIfNeeded();
  if ((await kind.getAttribute('aria-expanded')) !== 'true') await kind.click();
  await expect(group.getByRole('switch', { name: 'Cantrips' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

/** Every target in the group: 44 px, 8 px from the others; rows at these steps in from the kind's line and no other. */
async function checkGroup(group: Locator, width: number, ...steps: number[]) {
  await expect(group.getByText('9 rules, 999 toolkit, 1 adventure, none on')).toBeVisible();
  await expect(group.getByText('Written for River Rules')).toBeVisible();
  const m = await group.evaluate((root) => {
    const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
    const targets = [...root.querySelectorAll('button, [role="switch"]')].filter((el) => !el.parentElement?.closest('button, [role="switch"]'));
    const boxes = targets
      .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent ?? '', box: el.getBoundingClientRect(), fold: el.classList.contains('campaign-rules__toggle'), row: el.closest('.button-row') }))
      .filter((t) => t.box.width > 0);
    const small = boxes.filter((t) => t.box.height < 44 || t.box.width < 44).map((t) => `${t.name} ${Math.round(t.box.width)}×${Math.round(t.box.height)}`);
    // Two fold lines one under the other are full-width rows stacked as a list, its dotted rule between them, as the
    // built topic groups are and as 56-1 draws the kind's line over its first topic's; the parts of one
    // row of choices share their edge (105-3). Any other pair keeps 8 px.
    const close = boxes.flatMap((t, i) => boxes.slice(i + 1).filter((o) => !(t.fold && o.fold) && !(t.row && t.row === o.row) && gap(t.box, o.box) < 8).map((o) => `${t.name} / ${o.name}`));
    const kindLeft = root.querySelector('.supplement__kind > .campaign-rules__toggle')!.getBoundingClientRect().left;
    const indents = [...root.querySelectorAll('.rule-row')].map((row) => Math.round(row.getBoundingClientRect().left - kindLeft));
    const right = Math.max(...boxes.map((t) => t.box.right));
    return { small, close, indents: [...new Set(indents)], right };
  });
  expect(m.small, 'every target 44 px').toEqual([]);
  expect(m.close, 'every target 8 px from the others').toEqual([]);
  expect(m.indents, 'one indent, never more').toEqual(steps);
  expect(m.right).toBeLessThanOrEqual(width);
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a supplement's group (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('set-up step 3: the head, the open kind, its topics', async ({ page }) => {
        const group = await openSetupStep(page);
        // On a tile, as on the GM's page below (#2525); here the toolkit and the adventures are open too, a step in from
        // their own fold.
        await checkGroup(group, size.width, ...(size.width === 375 ? [0] : [48, 24]));
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await group.scrollIntoViewIfNeeded();
        await group.screenshot({ path: `test-results/layout-screens/supplement-group-setup-${size.width}-${scheme}.png` });
      });

      test('the Rules tab: the same group, its kind opened', async ({ page }) => {
        const group = await openRulesTab(page);
        // On the GM's tile (#2509) a rule stands under its topic's name, a step in from the kind and one from the topic; on
        // a phone at the tile's own edge.
        await checkGroup(group, size.width, size.width === 375 ? 0 : 48);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await group.scrollIntoViewIfNeeded();
        await group.screenshot({ path: `test-results/layout-screens/supplement-group-rules-tab-${size.width}-${scheme}.png` });
      });
    });
  }
}
