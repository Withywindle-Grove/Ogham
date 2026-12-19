// #1133 group e (rules 3 and 4 on the Scene's sheets and cards; Francis's pick of 19 Dec 2026, "Take your advice"):
// the changed cards and pop-ups at 1180 px and 375 px, light, with no sideways scrolling, 44 px taps and no
// accessibility problem; a picture of each is saved as layout-screens/1133c-e-<screen>-<width>-light.png for Francis
// to approve before the merge. Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart } from './depart.ts';
import { expectTab, openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

async function openFenTrek(page: Page, as: 'gm' | 'player', name: RegExp) {
  await page.goto(`/layout.html?as=${as}`);
  await page.getByRole('button', { name }).click();
  if (as === 'player') await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: as === 'player' ? /^(Heron Rise|Fen trek), day/ : /^Fen trek/ }).first()).toBeVisible();
}

const SCENES: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    // The GM's camp (C-3, C-34): the talk's answers with their icons; the night note behind the ⓘ beside its name.
    name: 'camp',
    open: async (page) => {
      await openFenTrek(page, 'gm', /The Reed Camp/);
      await expect(page.getByText('Set watches').first()).toBeVisible();
      await expect(page.getByText(/Next day asks it first/)).toHaveCount(0);
    },
  },
  {
    // The GM's day (C-11, C-13): Set by hand with its quill, Found the way and Still lost with theirs.
    name: 'wilderness-day',
    open: async (page) => {
      await openFenTrek(page, 'gm', /The Long Fen Road/);
      await expect(page.getByRole('button', { name: 'Set by hand' }).locator('svg')).toHaveCount(1);
      await expect(page.getByRole('group', { name: 'Lost' }).getByRole('button', { name: 'Found the way' }).locator('svg')).toHaveCount(1);
    },
  },
  {
    // Set by hand (C-14, C-48): the number with its ⓘ beside it, Save and Cancel with their icons; the how-to is off
    // the face.
    name: 'set-by-hand',
    open: async (page) => {
      await openFenTrek(page, 'gm', /The Long Fen Road/);
      await page.getByRole('button', { name: 'Set by hand' }).click();
      const pop = page.getByRole('dialog', { name: /^Today's / });
      await expect(pop.getByRole('button', { name: /^A whole number of / })).toBeVisible();
      await expect(pop.getByText(/Clear it to work it out/)).toHaveCount(0);
    },
  },
  {
    // The reminder card (C-5, C-6): −1, +1 and Modifier with their icons.
    name: 'scene-check',
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await expectTab(page, 'Scene');
      await page.getByRole('button', { name: 'Start session' }).click();
      await page.getByRole('button', { name: 'Depart' }).click();
      await departStart(page);
      await page.getByRole('button', { name: 'Next turn' }).click();
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeVisible();
      await page.getByRole('button', { name: 'Next turn' }).click();
      await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
      const due = page.getByRole('dialog', { name: 'Notices' }).getByRole('region', { name: 'Due' });
      await expect(due.getByRole('button', { name: '+ Modifier, Wandering check' }).locator('svg')).toHaveCount(1);
    },
  },
];

for (const size of SIZES) {
  test.describe(`${size.width}px, light`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    for (const scene of SCENES) {
      test(`${scene.name}: no sideways scrolling, taps at least 44px, readable text, accessible`, async ({ page }) => {
        await scene.open(page);
        await page.screenshot({ path: `test-results/layout-screens/1133c-e-${scene.name}-${size.width}-light.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }
  });
}
