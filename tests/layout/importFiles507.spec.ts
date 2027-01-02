// Import files with several files (#507; page 58, frames 58-1, 58-2, 58-3, 58-10), a renamed id's note (#463; page 61,
// 61-1 and 61-6) and the pop-up of an item its pack no longer holds (#466; 61-2), in a real browser on the layout page.
// Invented names only. Purposes, in plain words:
//   1. Three picked files and two that can't run: the order, what each does, the skipped ones with why, one wide button.
//   2. The run: "1 of 3" by the title and the next file's name on the button, long names wrapping; at the end one toast
//      with one Undo, clear of the bar on a phone.
//   3. A save that is refused: what is saved, what is not, and Try again, which goes on from there.
//   4. Files that hold no rules: "Nothing to update". No connection: why not, from the tapped button.
//   5. The note names things by kind and name, and "and N more" opens every one.
//   6. Wield on an item its pack no longer holds says so from the button (92-8), and what can still be done.
//   7. Wield on a weapon the class's rule refuses says the rule and its note from the button (92-8).
//   Each at 1180 and 375 px, light and dark. Saves `test-results/layout-screens/507-<state>-<width>-<scheme>.png`.
import { expect, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

declare const Buffer: { from(text: string): never };

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];
const file = (name: string, pack: Record<string, unknown>) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, ...pack })) });
const ABBEY = 'The Drowned Abbey of the Seventeen Lanterns, its undercroft and the river gate';
const river = file('1-river.json', {
  meta: { id: 'river-rules', name: 'River Rules', version: '0.3', kind: 'setting' },
  classes: [{ id: 'cinder-warden', name: 'Cinder Warden', replaces: ['lantern-warden'], hitDie: 'd8' }],
  races: [{ id: 'marsh-folk', name: 'Marsh folk' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }],
});
const zine = file('2-zine.json', { meta: { id: 'reed-zine', name: 'The Reed Zine', version: '7', kind: 'adventure', requires: ['river-rules'] }, items: [{ id: 'reed-basket', name: 'Reed basket' }] });
const abbey = file('3-abbey.json', { meta: { id: 'drowned-abbey', name: ABBEY, version: '2', kind: 'adventure', requires: ['river-rules', 'reed-zine'] }, locations: [{ id: 'gate', name: 'The river gate' }] });
const hollow = file('4-hollow.json', { meta: { id: 'moth-hollow', name: 'Moth Hollow', version: '1', kind: 'adventure', requires: ['moth-rules'] }, locations: [{ id: 'hollow', name: 'The hollow' }] });
const photo = (name: string) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from('not a pack') });

async function openLibrary(page: Page, more = '') {
  await page.goto(`/layout.html?as=gm&library=1${more}`);
  await page.getByRole('button', { name: 'Account and device options' }).click();
  // A row of the ⋯ menu, not a tab: the open-tab rule's name match is a false positive here.
  // eslint-disable-next-line tome/layout-open-tab
  await page.getByRole('button', { name: 'Rules library' }).click();
  await expect(page.getByRole('heading', { name: 'Rules library' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

/** Every check of a drawn state, then its picture at the window's own size. */
async function check(page: Page, state: string, root: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).slice(0, 20).map((a) => Promise.race([a.finished.catch(() => undefined), new Promise((go) => setTimeout(go, 400))]))));
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const faults = (await lookFaults(page, root)) ?? [];
  expect(faults.filter((fault) => fault.sure)).toEqual([]);
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  await page.screenshot({ path: `test-results/layout-screens/507-${state}-${page.viewportSize()!.width}-${scheme}.png` });
}

/** The two buttons of a foot are one size. */
async function oneSize(page: Page, foot: string) {
  const [a, b] = await page.locator(`${foot} > button`).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
  expect(Math.abs(a!.width - b!.width)).toBeLessThan(1);
  expect(Math.abs(a!.height - b!.height)).toBeLessThan(1);
}

for (const size of SIZES) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`Import files (${size.width} px, ${colorScheme})`, () => {
      test.use({ viewport: size, colorScheme });

      // Purposes 1 and 2.
      test('the order, each file in turn, and one toast', async ({ page }) => {
        await openLibrary(page);
        await check(page, 'library', '.library');
        await page.getByLabel('Import files').setInputFiles([abbey, hollow, zine, photo('IMG_2041.jpg'), river]);
        const order = page.getByRole('dialog', { name: 'Update from 5 files' });
        await expect(order.getByText('In this order')).toBeVisible();
        await expect(order.getByText('Update. In 1 campaign.')).toBeVisible();
        await expect(order.getByText('Skipped: 2')).toBeVisible();
        await expect(order).toContainText('IMG_2041.jpg is not a rules file.');
        await check(page, 'order', '.dialog');
        await order.getByRole('button', { name: 'Start with River Rules' }).click();
        await expect(page.getByText('1 of 3')).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Update River Rules' })).toBeFocused();
        await oneSize(page, '.library__foot');
        await check(page, 'first', '.library');
        await page.locator('.library__foot').scrollIntoViewIfNeeded();
        await check(page, 'first-foot', '.library');
        await page.getByRole('button', { name: 'Update, then The Reed Zine' }).click();
        await expect(page.getByText('2 of 3')).toBeVisible();
        const next = page.getByRole('button', { name: `Save, then ${ABBEY}` });
        await expect(next).toBeVisible();
        await next.scrollIntoViewIfNeeded();
        await check(page, 'second', '.library');
        await next.click();
        await page.getByRole('button', { name: 'Save to your library' }).click();
        await expect(page.getByText('Updated 1 and added 2.')).toBeVisible();
        const undo = (await page.locator('.toast').getByRole('button', { name: 'Undo' }).boundingBox())!;
        expect(undo.height).toBeGreaterThanOrEqual(44);
        await check(page, 'done', '.library');
      });

      // Purpose 3.
      test('a save that is refused stops the run', async ({ page }) => {
        await openLibrary(page, '&importFails=second');
        await page.getByLabel('Import files').setInputFiles([abbey, zine, river]);
        await page.getByRole('button', { name: 'Start with River Rules' }).click();
        await page.getByRole('button', { name: 'Update, then The Reed Zine' }).click();
        await page.getByRole('button', { name: `Save, then ${ABBEY}` }).click();
        const stopped = page.getByRole('dialog', { name: 'Stopped at The Reed Zine' });
        await expect(stopped).toContainText('River Rules is updated. The Reed Zine could not be saved. Nothing of it changed.');
        await expect(stopped).toContainText(`${ABBEY} waits for it.`);
        await check(page, 'stopped', '.dialog');
        await stopped.getByRole('button', { name: 'Try again' }).click();
        await expect(page.getByText('3 of 3')).toBeVisible();
      });

      // Purpose 4.
      test('nothing to update, and no connection', async ({ page, context }) => {
        await openLibrary(page);
        await page.getByLabel('Import files').setInputFiles([photo('IMG_2041.jpg'), photo('IMG_2042.jpg')]);
        await expect(page.getByRole('dialog', { name: 'Nothing to update' })).toContainText('None of these 2 files is a rules file.');
        await check(page, 'nothing', '.dialog');
        await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
        await context.setOffline(true);
        await page.getByText('Import files', { exact: true }).click();
        await expect(page.getByText("Can't update offline")).toBeVisible();
        await check(page, 'offline', '.library');
        await context.setOffline(false);
      });

      // Purpose 5.
      test('a renamed id names the things that still use it', async ({ page }) => {
        const uses = ['Causeway', 'Mist', 'Mud', 'Reeds', 'Weir', 'Wicker gate on the long road to the lower sluice'];
        const fen = file('fen.json', { meta: { name: 'Fen Rules', version: '2', kind: 'setting' }, tables: uses.map((name, i) => ({ id: `t-${i}`, name, rows: [{ min: 1, max: 6, result: 'A glimmer', spellIds: ['glimmer'] }] })) });
        const renamed = file('river.json', { meta: { name: 'River Rules', version: '0.3', kind: 'setting' }, spells: [{ id: 'marsh-light', name: 'Marsh light', replaces: ['glimmer'], range: '30 ft' }] });
        await page.goto('/layout.html?as=gm');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Rules');
        await page.getByLabel('Update Fen Rules from a new file').setInputFiles(fen);
        await page.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }).click();
        await expect(page.locator('.toast')).toContainText('Fen Rules was updated.');
        await page.getByLabel('Update River Rules from a new file').setInputFiles(renamed);
        const note = page.getByRole('region', { name: 'Preview' }).getByRole('listitem').filter({ hasText: 'Marsh light has a new id in River Rules. In Fen Rules: the table Causeway, the table Mist, the table Mud and 3 more still use its old id.' });
        await expect(note).toBeVisible();
        // The first Update's toast leaves by itself once the pointer is off it, so the picture holds the note and the buttons.
        await page.mouse.move(1, 1);
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 20_000 });
        await page.locator('.library__foot').scrollIntoViewIfNeeded();
        await check(page, 'renamed','.library__preview');
        await note.getByRole('link', { name: 'and 3 more' }).click();
        const all = page.getByRole('dialog', { name: 'Marsh light’s old id' });
        for (const name of uses) await expect(all.getByText(`The table ${name}`)).toBeVisible();
        await check(page, 'renamed-all', '.dialog');
      });

      // Purpose 6.
      test('an item its pack no longer holds', async ({ page }) => {
        await page.goto('/layout.html?as=player&removedItem=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.getByRole('button', { name: 'Wield Reed cutter' }).click();
        const tip = page.locator('.button-tip');
        await expect(tip).toContainText("Can't wield the Reed cutter");
        await expect(tip).toContainText("The Reed cutter is no longer in River Rules, so it is off. It can't be worn, held or used. You can still drop it or give it away.");
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await check(page, 'removed', '.button-tip');
      });

      // Purpose 7.
      test("a class's rule refuses Wield from the button", async ({ page }) => {
        await page.goto('/layout.html?as=player&removedItem=class');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.getByRole('button', { name: 'Wield Reed cutter' }).click();
        const tip = page.locator('.button-tip');
        await expect(tip).toContainText("Lantern Warden can't use Reed cutter");
        await expect(tip).toContainText('Knives only: a warden keeps one hand for the lantern.');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await check(page, 'refused', '.button-tip');
      });
    });
  }
}
