// New campaign in the standard look (#2525; project files 2479/8-campaigns-sign-in, approved by Francis 2026-12-29), in a
// real browser on the layout page. Invented names only. Purposes, in plain words:
//   1. Step 1: Cancel and Next are one pair, equal and 56 px high (one above the other where the words are too long), and
//      "Create campaign now" fills its row.
//   2. Step 2: the filters are one joined pill and each group of packs stands on one raised tile; with no pack, with many
//      and with long names. The preview of a file imported here has the standard look too.
//   3. Step 3: each group of rules stands on a tile, in the look of the GM's Rules page, with the pack's name over it.
//   4. The foot of steps 2 and 3: the line of words, then three equal buttons, 56 px high, the main one last.
//   5. No old typeface, by computed style, in any step or pop-up.
//   Each at 1180 and 375 px, light and dark; steps 1, 2 and 3 in Larger text too. Saves
//   `test-results/layout-screens/2525-<state>-<width>-<scheme>.png`.
import { expect, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

declare const Buffer: { from(text: string): never };

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];

async function start(page: Page, query = '?as=gm&library=1') {
  await page.goto(`/layout.html${query}`);
  await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
  await page.getByLabel('Campaign name').fill('The Heron Road');
}

const toPacks = (page: Page) => page.getByRole('button', { name: 'Next: setting rules' }).click();
const toRules = (page: Page) => page.getByRole('button', { name: 'Next', exact: true }).click();
/** Step 3 with River Rules and the long pack that changes it: a rule two packs offer, and a group for each pack. */
async function toRulesWithPacks(page: Page) {
  await toPacks(page);
  await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
  await page.getByRole('checkbox', { name: /^Pick A Very Long Homebrew/ }).click();
  await toRules(page);
  await expect(page.getByRole('heading', { name: 'Optional rules' })).toBeVisible();
}

/** Every check of a drawn state, then its picture: the whole page, or the open pop-up. */
async function check(page: Page, state: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const dialog = (await page.locator('.dialog').count()) > 0;
  const faults = (await lookFaults(page, dialog ? '.dialog' : '.new-campaign')) ?? [];
  // As drawn, and taken for faults: a pack's square check box, a choice that is a row of the tile, and a fold's name in ink
  // (the GM's Rules page has the last two too: gmRules2509).
  const drawn = (fault: { rule: string; what: string }) =>
    (fault.rule === 'square button' && (fault.what.startsWith('button.pick-row__tick') || /Overlay|River Rules, /.test(fault.what))) || (fault.rule === 'heading not red' && fault.what.startsWith('h2.rule-group__head'));
  expect(faults.filter((fault) => fault.sure && !drawn(fault))).toEqual([]);
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const size = page.viewportSize()!;
  if (!dialog) {
    const height = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
    await page.setViewportSize({ width: size.width, height: Math.min(4000, Math.max(size.height, height)) });
    await page.evaluate(() => scrollTo(0, 0));
  }
  await page.screenshot({ path: `test-results/layout-screens/2525-${state}-${size.width}-${scheme}.png` });
  await page.setViewportSize(size);
}

/** The buttons under a step: one size, 56 px high, 8 px apart, beside or under each other, in this order. */
async function equal(page: Page, selector: string, words: string[]) {
  const buttons = page.locator(selector);
  await expect(buttons).toHaveText(words);
  const boxes = await buttons.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  for (const [i, box] of boxes.entries()) {
    expect(box.height).toBeGreaterThanOrEqual(56);
    if (i === 0) continue;
    const before = boxes[i - 1]!;
    expect(Math.abs(before.width - box.width)).toBeLessThan(1);
    expect(Math.abs(before.height - box.height)).toBeLessThan(1);
    const beside = Math.abs(before.top - box.top) < 1;
    expect(Math.round(beside ? box.left - before.right : box.top - before.bottom)).toBe(8);
  }
}
const FOOT = '.creation-step__foot :is(.button-primary, .button-secondary)';

for (const size of SIZES) {
  const phone = size.width < 700;
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`New campaign, ${size.width} px, ${colorScheme}`, () => {
      test.use({ viewport: size, colorScheme });

      test('step 1: one pair of buttons, and Create campaign now fills its row', async ({ page }) => {
        await start(page);
        await equal(page, '.new-campaign > .button-group > button', ['Cancel', 'Next: setting rules']);
        const [group, now] = await page.locator('.new-campaign > .button-group, .new-campaign__create-now').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
        expect(now).toBe(group);
        await check(page, 'name');
        await page.getByLabel('Campaign name').fill('');
        await page.getByRole('button', { name: 'Create campaign now' }).click();
        await expect(page.getByText('Give the campaign a name.')).toBeVisible();
        await check(page, 'name-missing');
      });

      test('step 2: a joined pill, each group on a tile, three equal buttons', async ({ page }) => {
        await start(page);
        await toPacks(page);
        await expect(page.getByRole('checkbox', { name: 'Pick River Rules' })).toBeVisible();
        await equal(page, FOOT, ['Import a file', 'Back', 'Next']);
        for (const tile of await allOf(page.locator('.kind-group .tile-surface'), { atLeast: 2 })) await expect(tile).toBeVisible();
        await check(page, 'packs');
        await page.getByRole('checkbox', { name: /^Pick A Very Long Homebrew/ }).click();
        await expect(page.getByRole('status', { name: 'Step status' })).toContainText('needs River Rules');
        await check(page, 'packs-needs');
        await page.getByRole('button', { name: 'Help me choose' }).click();
        await check(page, 'packs-help');
        await page.getByRole('button', { name: 'About Create campaign now' }).click();
        await check(page, 'packs-now');
      });

      test('step 2 with no pack, and the preview of an import', async ({ page }) => {
        await start(page, '?as=new');
        await toPacks(page);
        // Import a file shares its third of the row with its ⓘ.
        await expect(page.locator(FOOT)).toHaveText(['Import a file', 'Back', 'Next']);
        await expect(page.getByRole('button', { name: 'About Import a file' })).toBeVisible();
        await check(page, 'packs-none');
        // The preview of an import, inside New campaign: the standard look, and Cancel leads back to the step.
        const mill = { format: 'tabletop-pack', formatVersion: 2, meta: { id: 'the-sunken-mill', name: 'The Sunken Mill', kind: 'adventure', version: '1', description: 'A mill on stilts over the race.' }, locations: [{ id: 'race', name: 'The race' }] };
        await page.getByLabel('Import a file').first().setInputFiles({ name: 'mill.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(mill)) });
        await expect(page.getByRole('button', { name: 'Save to your library' })).toBeVisible();
        await check(page, 'packs-import');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(page.getByRole('heading', { name: 'Setting rules', exact: true })).toBeVisible();
      });

      test('step 3: the rules on tiles, each pack’s name over its own', async ({ page }) => {
        await start(page);
        await toRulesWithPacks(page);
        await equal(page, FOOT, ["Reset to the books' defaults", 'Back', 'Create campaign']);
        await check(page, 'rules');
        await page.getByRole('button', { name: /^App/ }).click();
        await expect(page.getByRole('switch').first()).toBeVisible();
        // A setting's name has no space of its own, as on the GM's Rules page: the row is as high as there.
        for (const name of await allOf(page.locator('.campaign-rules__rule-name'), { atLeast: 1 })) await expect(name).toHaveCSS('margin', '0px');
        await check(page, 'rules-app');
        await page.getByRole('button', { name: 'Help me choose' }).click();
        await check(page, 'rules-help');
      });

      test('step 3 with no pack', async ({ page }) => {
        await start(page, '?as=gm');
        await toPacks(page);
        await toRules(page);
        await expect(page.getByRole('group', { name: 'Encumbrance' })).toBeVisible();
        await check(page, 'rules-none');
      });

      test('step 3 with a setting in chapters', async ({ page }) => {
        await start(page, '?as=gm&setting=setup');
        await toPacks(page);
        for (const box of await allOf(page.getByRole('checkbox', { name: /^Pick / }), { atLeast: 1 })) await box.click();
        await toRules(page);
        await expect(page.getByRole('heading', { name: 'Optional rules' })).toBeVisible();
        const over = await page.locator('.setting-group, .supplement').evaluateAll((all) => all.filter((g) => g.matches('section')).map((g) => g.querySelector('.supplement__head')!.closest('.tile-surface') === null && g.querySelector('.tile-surface') !== null));
        expect(over.length).toBeGreaterThan(0);
        expect(over).not.toContain(false);
        await check(page, 'rules-chapters');
      });

      test('Larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await start(page);
        await check(page, 'name-larger');
        await toPacks(page);
        await check(page, 'packs-larger');
        await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
        await toRules(page);
        await expect(page.getByRole('heading', { name: 'Optional rules' })).toBeVisible();
        if (phone) await equal(page, FOOT, ["Reset to the books' defaults", 'Back', 'Create campaign']);
        await check(page, 'rules-larger');
      });
    });
  }
}
