// The steppers that say why they stop (#1474; words approved by Francis, 2026-12-22, in the blocked action's pop-up
// form of page 92): one tap past a limit on the app's screens (the camp's two sheets and the activity's from the
// app's own parts drawn alone, src/testing/stepperLimitScenes.tsx), on a tablet held sideways (1180 × 820) and a phone
// (375 × 812). Purposes, in plain words:
//   At a limit the pop-up opens from the tapped button with the approved words, whole inside the screen, over the
//   sheet or page it was opened from; the count does not move; the next tap closes the pop-up only, and a sheet stays.
//   Nothing scrolls sideways, no tap target is under 44 px and no text under 14 px; axe finds no serious problem.
// Pictures: test-results/layout-screens/stepper-limit-<screen>-<width>-<scheme>.png. Every name is invented.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

const SCREENS: { name: string; button: string | RegExp; words: string; sheet: string | null; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'give',
    button: 'More how many',
    words: "18 at most.That's the whole stack.",
    sheet: 'Give Reed arrows',
    open: async (page) => {
      await page.goto('/layout.html?as=player&give=crowd');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Pack');
      await page.getByRole('button', { name: /^Reed arrows/ }).click();
      await page.getByRole('button', { name: 'Give to' }).click();
    },
  },
  {
    // A new character's starting level, on the guided creation's page (no sheet under the pop-up).
    name: 'starting-level',
    button: 'Less starting level',
    words: 'Level 1 is the lowest.',
    sheet: null,
    open: async (page) => {
      await page.goto('/layout.html?as=new&gear=1&skipped=1');
      await page.getByRole('button', { name: /The Fen Muster/ }).click();
      await page.getByRole('button', { name: 'Create your character' }).click();
      await page.getByRole('button', { name: /^Guided/ }).click();
      const title = page.getByRole('heading', { level: 1 }).first();
      const next = () => page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(title).toHaveText(/^Scores/);
      await next();
      // A one-of-many pick moves on by itself (ct-1); otherwise Next (as skippedStep.spec.ts).
      for (const name of ['Bog folk', 'Warden of the Seventeen Drowned Lanterns']) {
        const before = await title.textContent();
        await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
        await page.waitForTimeout(150);
        if ((await title.textContent()) === before) await next();
      }
      if ((await title.textContent()) === 'Adjust scores') await next();
      await expect(title).toHaveText('Who they are');
    },
  },
  {
    // The GM's Rules for this campaign: the fixed starting level, under its choice.
    name: 'fixed-level',
    button: 'Less fixed starting level',
    words: 'Level 1 is the lowest.',
    sheet: null,
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /^The Drowned Marches/ }).first().click();
      await openTab(page, 'Rules');
      await page.getByRole('button', { name: /^Characters/ }).click();
      await page.getByRole('radio', { name: /^Fixed level/ }).click();
    },
  },
  {
    // New campaign's rules step: the same choice before the campaign exists.
    name: 'new-campaign-level',
    button: 'Less fixed starting level',
    words: 'Level 1 is the lowest.',
    sheet: null,
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
      await page.getByLabel('Campaign name').fill('The Heron Road');
      await page.getByRole('button', { name: 'Next: setting rules' }).click();
      await page.getByRole('button', { name: /^Next/ }).click();
      await page.getByRole('button', { name: /^App, / }).click();
      await page.getByRole('radio', { name: /^Fixed level/ }).click();
    },
  },
  {
    // The GM's Leave the dungeon, whose escape roll counts the depth.
    name: 'leave-dungeon',
    button: 'Less levels below the first',
    words: '0 is the first level.Tap + for each level below it.',
    sheet: 'Leave the dungeon',
    open: async (page) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&daylight=1&marks=all&exit=depth');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await page.getByRole('button', { name: 'Leave the dungeon' }).click();
    },
  },
  {
    // The camp's firewood, from a pack of 3 bundles (src/testing/stepperLimitScenes.tsx).
    name: 'firewood',
    button: 'Less bundles of Bog-wood bundle',
    words: '1 bundle at least.To add none, close this.',
    sheet: 'Add firewood from packs',
    open: async (page) => {
      await page.goto('/layout.html?stepperLimit=camp');
      await page.getByRole('button', { name: 'Add firewood from packs' }).click();
    },
  },
  {
    // The camp's food to cook.
    name: 'cook',
    button: 'Less Eel to cook',
    words: 'None picked.Tap + to cook some.',
    sheet: 'Cook',
    open: async (page) => {
      await page.goto('/layout.html?stepperLimit=camp');
      await page.getByRole('button', { name: 'Cook', exact: true }).click();
    },
  },
  {
    // An activity's result, counted.
    name: 'activity',
    button: /^Less How many Reed bundle/,
    words: '1 at least.',
    sheet: 'Gather reeds',
    open: async (page) => {
      await page.goto('/layout.html?stepperLimit=activity');
      await page.getByRole('button', { name: 'Gather reeds' }).click();
    },
  },
];

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const screen of SCREENS) {
      test(`${screen.name}: a tap past the limit says why, ${size.width} px, ${scheme}`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme: scheme });
        await screen.open(page);
        const button = page.getByRole('button', { name: screen.button });
        await expect(button).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const count = page.locator('.stepper').filter({ has: button }).locator('.stepper__value');
        const before = (await count.textContent()) ?? '';
        await button.click();
        const tip = page.locator('.button-tip');
        await expect(tip.locator('.button-tip__words')).toHaveText(screen.words);
        await expect(count).toHaveText(before);
        const box = (await tip.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height);
        // Over the sheet, not under it: what is drawn at the pop-up's middle is the pop-up.
        const onTop = await tip.evaluate((el) => {
          const b = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2));
        });
        expect(onTop).toBe(true);
        await page.screenshot({ path: `test-results/layout-screens/stepper-limit-${screen.name}-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The next tap, on the same button, closes the pop-up and does nothing else.
        await button.click({ force: true });
        await expect(tip).toHaveCount(0);
        if (screen.sheet) await expect(page.getByRole('dialog', { name: screen.sheet })).toBeVisible();
      });
    }
  }
}
