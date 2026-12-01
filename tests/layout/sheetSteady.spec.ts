import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';

// A table sheet on an iPad held sideways (1180×820, touch; fix-sheet-replacing-on-ipad). Purpose: once a sheet has
// opened (centred, as every pop-up off the phone since pw-1, loop 6) it stays put: it doesn't slide after opening,
// tapping rows never moves it (± 1 px, every frame after each tap), a screen that shrinks and grows back (Safari's
// toolbar) moves it at most once and it then holds still, and it stays whole on the screen and centred. Francis's
// iPad showed the Face table jumping on every tap. Desktop WebKit has no home bar, so the iPad's 20 px home-bar inset
// (env(safe-area-inset-bottom)) is added to the sheet's height cap by hand.
const homeBar = '.dialog--sheet { max-height: calc(100dvh - 2 * var(--gutter) - 20px) !important; }';

/** The card's middle sits at the screen's middle, across and down (± 1 px), and nothing placed it beside its button. */
async function expectCentred(sheet: Locator, width: number, height: number) {
  const box = (await sheet.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - width / 2), 'its middle across').toBeLessThanOrEqual(1);
  expect(Math.abs(box.y + box.height / 2 - height / 2), 'its middle down').toBeLessThanOrEqual(1);
  await expect(sheet).not.toHaveClass(/dialog--anchored/);
}

test('a table sheet stays where it opened through taps and a toolbar change, whole on screen', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 1180, height: 820 }, hasTouch: true });
  const page = await context.newPage();
  /** The open sheet's top on each of the next frames (a jump or a loop shows as more than one value). */
  const topsOverFrames = (p: Page, frames = 24): Promise<number[]> =>
    p.evaluate(
      (n) =>
        new Promise<number[]>((resolve) => {
          const tops: number[] = [];
          const step = () => {
            const card = document.querySelector('[role="dialog"][aria-modal="true"]');
            tops.push(card ? Math.round(card.getBoundingClientRect().top) : -1);
            if (tops.length >= n) resolve(tops);
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }),
      frames,
    );
  await page.goto('/gallery.html?theme=light&sheet=1');
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: homeBar });
  const open = page.getByRole('button', { name: 'Open the long table' });
  await open.scrollIntoViewIfNeeded();
  await open.tap();
  const sheet = page.getByRole('dialog', { name: 'Marsh finds' });
  await expect(sheet).toBeVisible();
  await expectCentred(sheet, 1180, 820);
  const onScreen = async (height: number) => {
    const box = (await sheet.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  };
  // Opened: it holds still from the first frame.
  const opened = await topsOverFrames(page);
  const start = opened[0]!;
  for (const top of opened) expect(Math.abs(top - start)).toBeLessThanOrEqual(1);
  await onScreen(820);
  // Rows tapped: it never moves.
  for (const n of [3, 5, 8]) {
    await sheet.getByRole('radio', { name: new RegExp(`^${n} `) }).tap();
    for (const top of await topsOverFrames(page)) expect(Math.abs(top - start)).toBeLessThanOrEqual(1);
    await onScreen(820);
  }
  // The toolbar shows (40 px less screen), then hides: each time it settles within a few frames and holds still.
  for (const height of [780, 820]) {
    await page.setViewportSize({ width: 1180, height });
    const tops = (await topsOverFrames(page)).slice(4);
    for (const top of tops) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(1);
    await onScreen(height);
    await expectCentred(sheet, 1180, height);
  }
  await context.close();
});

// Purpose (review of #666, Important 1): an iPad turned from sideways (1180×820) to upright (820×1180) with a table
// sheet open keeps the sheet centred: it stays whole on the screen, inside both sides, and usable (taller than 200 px,
// never collapsed to a sliver). The 20 px home-bar inset above, added to the height cap by hand, stands in for the
// iPad's: the real rule is `.dialog--sheet` in src/ui/Dialog.css.
test('a table sheet open when the iPad is turned upright stays whole on screen and usable', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 1180, height: 820 }, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/gallery.html?theme=light&sheet=1');
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: homeBar });
  const open = page.getByRole('button', { name: 'Open the long table' });
  await open.scrollIntoViewIfNeeded();
  await open.tap();
  const sheet = page.getByRole('dialog', { name: 'Marsh finds' });
  await expect(sheet).toBeVisible();
  await expectCentred(sheet, 1180, 820);
  await page.setViewportSize({ width: 820, height: 1180 });
  // A few frames for the resize and the size watch to settle.
  await page.evaluate(() => new Promise<void>((resolve) => { let n = 0; const step = () => (++n >= 6 ? resolve() : requestAnimationFrame(step)); requestAnimationFrame(step); }));
  const box = (await sheet.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(820);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(1180);
  expect(box.height).toBeGreaterThan(200);
  await expectCentred(sheet, 820, 1180);
  // Still usable: a row can be ticked (a long table's rows are radios named range first since #786).
  const row = sheet.getByRole('radio', { name: /^2 / });
  await row.tap();
  await expect(row).toBeChecked();
  await context.close();
});

// Purpose (second review of #666): a short sheet opened from a button low on an upright iPad (820×1180) opens
// centred, never cut down by where its button is; turned sideways (1180×820), it is as tall as it was upright (it
// fits the sideways screen; less the 20 px home bar at most), whole on screen, centred, and a row can still be ticked.
// The 20 px inset stands in for the iPad's home bar, as above (`.dialog--sheet` in src/ui/Dialog.css).
test('a short sheet opened low on an upright iPad keeps its height when turned sideways', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 820, height: 1180 }, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/gallery.html?theme=light&sheet=1');
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: homeBar });
  const open = page.getByRole('button', { name: 'Open the short table' });
  // Low on the screen, both ways up: with ?sheet=1 the gallery fixes this button 120 px above the bottom.
  await open.tap();
  const sheet = page.getByRole('dialog', { name: 'Pond trinkets' });
  await expect(sheet).toBeVisible();
  const frames = () => page.evaluate(() => new Promise<void>((resolve) => { let n = 0; const step = () => (++n >= 6 ? resolve() : requestAnimationFrame(step)); requestAnimationFrame(step); }));
  await frames();
  const upright = (await sheet.boundingBox())!;
  await expectCentred(sheet, 820, 1180);
  await page.setViewportSize({ width: 1180, height: 820 });
  await frames();
  const box = (await sheet.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(upright.height - 21);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(1180);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(820);
  await expectCentred(sheet, 1180, 820);
  const row = sheet.getByRole('radio', { name: /^2 / });
  await row.tap();
  await expect(row).toBeChecked();
  await context.close();
});
