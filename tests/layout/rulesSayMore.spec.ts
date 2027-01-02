// What a rule's ⓘ says about Off, a choice the pack no longer has, and the old notes an Update empties (#595, #2634,
// #2472; mockup december/134, frames 134-1 to 134-6, approved 2027-01-02), in a real browser on the app's own screens.
// Purposes:
//   Each frame at 1180 × 820 and 375 px, light and dark: nothing sideways, every target 44 px and 8 px from the next, no
//   serious axe problem. Pictures named rules-say-more-134-N-<width>-<scheme>.png, in layout-screens.
//   134-1 to 134-3: a toolkit part's and a pick list's ⓘ: the book's words, then what Off does in smaller type; with no
//   words of the book, what Off does alone.
//   134-4 (`?setting=gone`): two rules whose choice is gone mark nothing, and the folds over them count them.
//   134-5 and 134-6 (`?refresh=notes`): the Update's row of old notes, and its pop-up with the reason behind the ⓘ.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const CAMPAIGN = 'The Drowned Marches of the Lantern Coast';
const MILL = 'The Sunken Mill';
const SHED = 'The Customs Shed on the Long Quay below the Seventeen Lanterns of Reedmouth';

declare const Buffer: { from(text: string): never };

const newer = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'River Rules', version: '0.3', kind: 'setting', changelog: [{ version: '0.3', date: '2026-11-28', text: 'Three places reworded.' }] },
  locations: [
    { id: 'sunken-mill', name: MILL, playerView: { text: 'A tall mill on stilts over the race.', exits: [{ text: 'A plank bridge (east)' }] }, gm: { notes: 'Old Tam keeps it.' } },
    { id: 'customs-shed', name: SHED, playerView: { text: 'A tarred shed on the quay, its shutters nailed.', exits: [{ text: 'A side door to the river, half sunk' }] }, gm: { notes: 'The clerk takes bribes.' } },
    { id: 'fen-lock', name: 'The Fen Lock', playerView: { text: 'A stone lock, its gates rusted.', exits: [{ text: 'The towpath (north)' }] }, gm: { notes: 'The keeper sleeps until noon.' } },
  ],
});

async function openRules(page: Page, state: '1' | 'gone', chapter: string) {
  await page.goto(`/layout.html?as=gm&setting=${state}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const group = page.getByRole('region', { name: 'Fen Rules, Advanced' });
  await group.getByRole('button', { name: new RegExp(`^${chapter}, `) }).click();
  await page.evaluate(() => document.fonts.ready);
  return group;
}

async function check(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    const shot = (page: Page, frame: string) => page.screenshot({ path: `test-results/layout-screens/rules-say-more-${frame}-${size.width}-${scheme}.png` });

    test.describe(`rules say more (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, deviceScaleFactor: 2 });

      for (const { frame, chapter, name, lines } of [
        {
          frame: '134-1',
          chapter: 'Adventuring',
          name: 'Advice for the party',
          lines: [
            'What a careful party does before it goes into the fen: who carries the light, who walks last, and when to turn back.',
            'Read it to new players before the first expedition, or let them find it out.',
            'p. 148',
            'Off: these are offered nowhere. The core rule stays.',
          ],
        },
        {
          frame: '134-2',
          chapter: 'Player characters',
          name: 'Allowed classes',
          lines: ['Each character has a class: what they are trained to do, how hard they are to kill, and what they gain with each level.', 'p. 20', 'Off'],
        },
        { frame: '134-3', chapter: 'Magic', name: 'Spell lists and spells', lines: ['Off: these are offered nowhere. The core rule stays.'] },
      ]) {
        // Purpose (rsm-1 to rsm-3): the book's words come first, what Off does last and smaller; or alone, at full size.
        test(`${frame}: the ⓘ of ${name}`, async ({ page }) => {
          const group = await openRules(page, '1', chapter);
          await group.getByRole('button', { name: `About ${name}`, exact: true }).first().click();
          const dialog = page.getByRole('dialog', { name });
          const words = dialog.locator('p');
          await expect(words).toHaveCount(lines.length);
          for (const [at, line] of lines.entries()) await expect(words.nth(at)).toContainText(line);
          const sizes = await words.evaluateAll((all) => all.map((p) => parseFloat(getComputedStyle(p).fontSize)));
          expect(Math.min(...sizes)).toBeGreaterThanOrEqual(14);
          if (lines.length > 1) expect(sizes.at(-1)!).toBeLessThan(sizes[0]!);
          await shot(page, frame);
          await check(page);
        });
      }

      // Purpose (rsm-4, rsm-5): the lost choices say so, nothing is marked, and the folds count them, closed too.
      test('134-4: two choices that the pack no longer has', async ({ page }) => {
        const group = await openRules(page, 'gone', 'Adventuring');
        const chapter = group.getByRole('button', { name: /^Adventuring, / });
        const fold = group.getByRole('button', { name: /^Other fight matters, / });
        await expect(chapter.getByText('2 to pick again')).toBeVisible();
        await expect(fold.getByText('1 to pick again')).toBeVisible();
        await fold.click();
        await expect(group.getByText('Your choice is no longer in the pack. Pick again. Until then: Light.')).toBeVisible();
        await expect(group.getByText('Your choice is no longer in the pack. Pick again. Until then: Off.')).toBeVisible();
        for (const rule of ['Carrying', 'Charging in']) {
          const row = group.getByRole('group', { name: `${rule}, nothing picked yet` });
          await expect(row.locator('[aria-pressed="true"]')).toHaveCount(0);
          await expect(row.getByRole('switch')).toHaveCount(0);
        }
        await chapter.evaluate((el) => {
          el.scrollIntoView({ block: 'start' });
          for (const box of [document.scrollingElement!, ...document.querySelectorAll('*')]) {
            if (box.scrollTop > 0 && box.scrollHeight > box.clientHeight + 200) {
              box.scrollTop -= 90;
              break;
            }
          }
        });
        await page.mouse.move(2, 2);
        await shot(page, '134-4');
        await check(page);
        await chapter.click();
        await expect(chapter.getByText('2 to pick again')).toBeVisible();
      });

      // Purpose (rsm-4, rsm-5, where the drawing shows no frame): the card of a topic that two packs share says it with
      // nothing ticked, and a supplement's folds count theirs; messy data, long names at 375 px.
      test('a lost choice on a shared topic and in a supplement', async ({ page }) => {
        await page.goto('/layout.html?as=gm&clash=1&supplement=1&gone=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Rules');
        const topic = page.getByRole('button', { name: /^Initiative ties.*nothing picked yet/ });
        await expect(page.getByText(/^Your choice is no longer in the pack\. Pick again\. Until then: The lantern-keeper/)).toBeVisible();
        // The ⓘ stays by the name: the amber line, as long as the page, does not push it to the row's end.
        const about = page.locator('.rule-card__head', { has: topic }).getByRole('button', { name: /packs offer it; one choice counts\.$/ });
        const [name, icon] = [(await topic.boundingBox())!, (await about.boundingBox())!];
        expect(icon.x - (name.x + name.width)).toBeLessThan(16);
        if (size.width > 1000) expect(icon.x).toBeLessThan(size.width * 0.75);
        // With nothing ticked the card stands open from the start.
        const card = page.getByRole('group', { name: /^Choice for initiative ties/ });
        await expect(card.locator('[aria-pressed="false"]')).toHaveCount(4);
        await expect(card.locator('[aria-pressed="true"]')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await topic.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.mouse.move(2, 2);
        await shot(page, 'shared-topic');
        await check(page);
        const group = page.getByRole('region', { name: /^The Reed Zine/ });
        const rules = group.getByRole('button', { name: /^Optional rules, / });
        await expect(rules.getByText('2 to pick again')).toBeVisible();
        await rules.click();
        const fold = group.getByRole('button', { name: /^Characters, / });
        await expect(fold.getByText('1 to pick again')).toBeVisible();
        await rules.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.mouse.move(2, 2);
        await shot(page, 'supplement');
        await check(page);
      });

      // Purpose (rsm-5): a supplement with two topics has plain headings, and the heading says it; so does the fold of the
      // adventures that are allowed.
      test('a lost choice under a plain heading, and in an adventure', async ({ page }) => {
        await page.goto('/layout.html?as=gm&supplement=1&gone=few');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Rules');
        const group = page.getByRole('region', { name: /^The Reed Zine/ });
        const adventures = group.getByRole('button', { name: /^Adventures, / });
        await expect(adventures.getByText('1 to pick again')).toBeVisible();
        const rules = group.getByRole('button', { name: /^Optional rules, / });
        await rules.click();
        await expect(group.getByRole('heading', { name: /^Characters/ }).getByText('1 to pick again')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await rules.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.mouse.move(2, 2);
        await shot(page, 'plain-heading');
        await check(page);
        await adventures.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shot(page, 'adventures');
        await check(page);
      });

      // Purpose (rsm-6, rsm-7): the Update says in how many places old notes go, a kept place's line too, and why.
      test('134-5 and 134-6: the old notes that an Update empties', async ({ page }) => {
        await page.goto('/layout.html?as=gm&magic=1&refresh=notes');
        await page.getByRole('button', { name: 'Account and device options' }).click();
        // The library's row in the account menu, not the Rules tab.
        // eslint-disable-next-line tome/layout-open-tab
        await page.getByRole('button', { name: 'Rules library' }).click();
        await page.getByLabel('Update River Rules from a file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(newer) });
        const head = page.getByRole('heading', { name: 'Places in your campaigns' });
        await expect(head).toBeVisible();
        await expect(page.getByRole('button', { name: `1 takes the book’s new words, In ${CAMPAIGN}` })).toBeVisible();
        const row = page.getByRole('button', { name: `Old notes emptied in 2, In ${CAMPAIGN}` });
        await expect(row).toBeVisible();
        await expect(page.getByText(`${CAMPAIGN}. Book’s words changed. Old notes emptied.`)).toBeVisible();
        await expect(page.getByText(`${CAMPAIGN}. Book’s words changed. 2 parts players saw kept.`)).toBeVisible();
        await head.evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await page.mouse.move(2, 2);
        await shot(page, '134-5');
        await check(page);
        await row.click();
        const dialog = page.getByRole('dialog', { name: 'Old notes emptied' });
        await expect(dialog.getByRole('listitem')).toHaveText([`The Fen Lock${CAMPAIGN}`, `${MILL}${CAMPAIGN}`]);
        await page.mouse.move(2, 2);
        await shot(page, '134-6');
        await check(page);
        await dialog.getByRole('button', { name: /^An older import copied/ }).click();
        await expect(page.getByText(/^An older import copied lines of the book into your notes\./)).toBeVisible();
        await shot(page, '134-6-why');
        await check(page);
      });
    });
  }
}
