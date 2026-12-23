// The Scene's creature sheet, person sheet and shown picture (#1673; scene-build SB4; page 97, frames 97-G32, 97-G29 and
// 97-P21), in a real browser on the layout page's invented jetty (`&bookRows=1`, the frames' words; `long`, the messy one)
// and the invented player's Scene (`&shownPicture=1|long`), at 1180, 1024, 820, 1440 and 375 px, light and dark. In plain
// words:
//   * a creature's sheet: the picture with its eye, the ✕ beside it, both 44 px, the pack's box, one Fight of half the foot;
//   * the eye's tap opens it with a glow and no toast, and its white lines keep their dark edge on a light picture;
//   * a picture that can't be loaded says so and leaves the ✕ clear of the words;
//   * a person's sheet: the box clear of the ✕, "Carries" and a row a thing with its open hand, then Fight and Send all;
//   * the longest words, 0 and 999 stay in the sheet; the ✕ stays in view while it scrolls, and the foot stays below;
//   * a player's tile stands first over the place's card, as wide as it, the picture whole; one tap takes it off;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture, to stand beside its frame.
import { expect, type Locator, type Page } from '@playwright/test';
import { CRAB_ALT, TIDE_CRAB_SVG } from '../../src/testing/shownPictures.ts';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const LONG_NAME = 'Bartholomew Underhill of the Nine Drowned Tides and the Long Sedge Causeway';
const EYE = 'Show the picture to the players';

async function openJetty(page: Page, words: '1' | 'long', more = '') {
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&bookRows=${words}${more}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function openCreature(page: Page, name = 'Tide crab') {
  await page.locator('.book-rows__stat--tap').first().click();
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet.locator('.entry-box')).toBeVisible();
  return sheet;
}
async function openPerson(page: Page, name = 'Odo Marsh') {
  await page.getByRole('button', { name: `Open ${name}`, exact: true }).click();
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet.getByRole('heading', { name: 'Carries' })).toBeVisible();
  return sheet;
}

async function checked(page: Page, name: string, within = '[role="dialog"]') {
  await waitForSettled(page, name);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, within)).toEqual([]);
}

const at = async (of: Locator) => (await of.boundingBox())!;
const apart = (a: { x: number; y: number; width: number; height: number }, b: typeof a) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

/** The ✕ covers no words: no line of text of the sheet lies under it. */
async function closeIsClear(sheet: Locator) {
  const under = await sheet.evaluate((dialog) => {
    const close = dialog.querySelector('[aria-label="Close"]')!.getBoundingClientRect();
    const found: string[] = [];
    const walk = document.createTreeWalker(dialog, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (walk.currentNode.parentElement!.closest('[aria-label="Close"]')) continue;
      const range = document.createRange();
      range.selectNodeContents(walk.currentNode);
      for (const r of range.getClientRects()) if (r.width > 1 && r.right > close.left + 1 && r.left < close.right - 1 && r.bottom > close.top + 1 && r.top < close.bottom - 1) found.push(walk.currentNode.textContent!);
    }
    return found;
  });
  expect(under).toEqual([]);
}

// Purpose: a tap on the person's own stat line, in their box, opens the person with what they carry, not their stat block
// as a creature (which has the same name here).
test('a person, from their own stat line', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openJetty(page, '1');
  const line = page.locator('.book-rows__stat:not(.book-rows__stat--tap)', { hasText: 'Armour 7, 1 hit die (4 hp)' });
  await line.scrollIntoViewIfNeeded();
  const { x, y, height } = await at(line);
  await page.mouse.click(x + 20, y + height / 2);
  await expect(page.getByRole('dialog', { name: 'Odo Marsh' }).getByRole('heading', { name: 'Carries' })).toBeVisible();
});

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene's creature and person (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-G32): the picture starts with the box and ends at the ✕, its eye stands on it, and Fight, half the foot
      // wide (all of a phone's), is the one accent.
      test('a creature, as its frame', async ({ page }) => {
        await openJetty(page, '1');
        const sheet = await openCreature(page);
        const picture = sheet.getByRole('img', { name: CRAB_ALT });
        await expect(picture).toBeVisible();
        const eye = sheet.getByRole('switch', { name: EYE });
        await expect(eye).toBeVisible();
        await checked(page, `97-G32-creature-${width}-${scheme}`);
        const [image, box, eyeAt, closeAt] = await Promise.all([at(picture), at(sheet.locator('.entry-box')), at(eye), at(sheet.getByRole('button', { name: 'Close' }))]);
        // The first row leaves the ✕ its place (#1745: no title, the ✕ at the right of the first row).
        expect(image.x).toBeCloseTo(box.x, 0);
        expect(image.x + image.width).toBeLessThanOrEqual(closeAt.x);
        expect(closeAt.x - (image.x + image.width)).toBeLessThanOrEqual(12);
        expect(apart(eyeAt, closeAt)).toBe(true);
        const fight = await at(sheet.getByRole('button', { name: 'Fight' }));
        if (width === 375) expect(fight.width).toBeCloseTo(box.width, 0);
        else expect(fight.width).toBeCloseTo((box.width - 12) / 2, 0);
        for (const tap of [eyeAt, closeAt]) expect(Math.min(tap.width, tap.height)).toBeGreaterThanOrEqual(44);
        await expect(sheet.locator('.button-primary')).toHaveText(['Fight']);
        await closeIsClear(sheet);
      });

      // Purpose (97-G29): the box, Carries with a row a thing and its open hand, then Fight beside Send all; Hire isn't there.
      test('a person, as the frame', async ({ page }) => {
        await openJetty(page, '1');
        const sheet = await openPerson(page);
        await expect(sheet.getByRole('button', { name: 'Give Club' })).toBeVisible();
        await checked(page, `97-G29-person-${width}-${scheme}`);
        await closeIsClear(sheet);
        await expect(sheet.locator('.button-primary')).toHaveText(['Send all']);
        await expect(sheet.getByRole('button', { name: /Hire/ })).toHaveCount(0);
      });

      // Purpose: the longest words, 0 and 999 stay inside; the ✕ stays in view at the sheet's end.
      test('the messy creature and person', async ({ page }) => {
        await openJetty(page, 'long');
        // Both stand under a heading, and every section starts shut (#2038).
        await page.getByRole('button', { name: /^Under the seaward half/ }).click();
        const creature = await openCreature(page, LONG_NAME);
        await expect(creature.getByRole('switch', { name: EYE })).toBeVisible();
        await checked(page, `1673-creature-long-${width}-${scheme}`);
        await creature.getByRole('button', { name: 'Close' }).click();
        const person = await openPerson(page, LONG_NAME);
        await expect(person.getByText(/The Hooded Lantern of the Nine/)).toBeVisible();
        await checked(page, `1673-person-long-${width}-${scheme}`);
        await closeIsClear(person);
        await person.locator('.button-primary, .button-secondary').last().scrollIntoViewIfNeeded();
        await expect(person.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
        await page.screenshot({ path: `test-results/layout-screens/1673-person-long-end-${width}-${scheme}.png` });
      });
    });

    test.describe(`the players' picture (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-P21): the tile stands over the place's card, as wide as it, before the notices, the picture whole; one
      // tap takes it off and the next tile moves up.
      test('the tile, and its tap', async ({ page }) => {
        await page.route('https://files.example/**', (route) => route.fulfill({ body: TIDE_CRAB_SVG, contentType: 'image/svg+xml' }));
        await page.goto('/layout.html?as=player&p1=1&notices=1&shownPicture=1');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await openTab(page, 'Scene');
        const tile = page.getByRole('button', { name: `Put away the picture: ${CRAB_ALT}` });
        await expect(tile.getByRole('img')).toBeVisible();
        await checked(page, `97-P21-picture-${width}-${scheme}`, '.players-page');
        const [tileAt, noticeAt, shape] = await Promise.all([
          at(tile),
          at(page.locator('.notice-tile:not(.notice-tile--picture)').first()),
          tile.locator('img').evaluate((img: HTMLImageElement) => ({ drawn: img.clientWidth / img.clientHeight, own: img.naturalWidth / img.naturalHeight, fit: getComputedStyle(img).objectFit })),
        ]);
        expect(tileAt.y + tileAt.height).toBeLessThan(noticeAt.y);
        expect(Math.abs(tileAt.width - noticeAt.width)).toBeLessThanOrEqual(1);
        // Whole: drawn in its own shape, or fitted inside its box.
        expect(shape.fit === 'contain' || Math.abs(shape.drawn - shape.own) < 0.03).toBe(true);
        await tile.click();
        await expect(tile).toHaveCount(0);
        await expect(page.locator('.notice-tile').first()).toBeVisible();
      });
    });
  }
}

test.describe('the states', () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });

  // Purpose (92-6): the eye opens at once with its glow, and no toast stands over the page.
  test('the eye’s tap opens it with no toast', async ({ page }) => {
    await openJetty(page, '1');
    const sheet = await openCreature(page);
    const eye = sheet.getByRole('switch', { name: EYE });
    await eye.click();
    await expect(eye).toHaveAttribute('aria-checked', 'true');
    await expect(sheet.locator('.entry-picture__eye')).toHaveClass(/reveal-glow/);
    await expect(page.locator('.toast')).toHaveCount(0);
    await checked(page, '1673-eye-shown-1180-light');
  });

  for (const width of [1180, 375] as const) {
    // Purpose: with no file the sheet says so, clear of the ✕, and the box is there to read.
    test(`a picture that can’t be loaded, on the GM's sheet (${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await openJetty(page, '1', '&picture=missing');
      const sheet = await openCreature(page);
      await expect(sheet.getByText('The picture couldn’t load.')).toBeVisible();
      await checked(page, `1673-picture-failed-gm-${width}-light`);
      await closeIsClear(sheet);
    });

    // Purpose: a player whose picture has no file reads so, with Try again and ✕, and its long words stay in the tile.
    test(`a picture that can’t be loaded, on the players' tile (${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 812 });
      await page.route('https://files.example/**', (route) => route.fulfill({ status: 404, body: '' }));
      await page.goto('/layout.html?as=player&p1=1&shownPicture=long');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await openTab(page, 'Scene');
      const tile = page.locator('.notice-tile--failed');
      await expect(tile.getByRole('button', { name: 'Try again' })).toBeVisible();
      await checked(page, `1673-picture-failed-player-${width}-light`, '.players-page');
    });
  }
});
