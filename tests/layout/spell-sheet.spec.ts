// The one pop-up for a spell and a power (specs/magic-tab.md, MGT5, #2132; page 104, frames 104-B1, B2, G4, Q8 and A8,
// approved 2026-12-24). The world is layout.html's ?magic=1&embers=arcane&spellSheet=1&magicTab=1: Wren, an arcane
// Lantern Warden, has Glimmer ready twice (one cast), Mire grip ready (reversible at the cast: "Mire release", its own
// range and words; a save) and the long lantern's 78-letter name ready twice, its reversed name as long. A power is
// drawn alone (?powerSheet=…): no page lists powers yet (#1998, #2142). At 1440, 1180, 1024, 820 and 375 px, light and
// dark. Purposes, each a plain sentence:
//   1. A spell's first row is its icon, its name and its embers right after the name; the count is not written; Cast is
//      the one accent, at the right of the foot.
//   2. A spell with two ways opens at its own way, says what casting needs, and has Reverse at the left and Cast, the
//      accent, at the right. Reverse turns it to the reversed way's name, figures and words, and Cast stays (#2370). A
//      special case in its words ("Breaking free.") has the book's red pointer.
//   3. A long name and a reversed name as long are whole in both ways, never past the pop-up's edge.
//   4. From the spell list in Spellcasting the same spell is only to read: no embers and no Cast.
//   5. A power has the same pop-up with Use; with none left Use says why; with no limit it has no embers and no Use.
//   6. 999 castings and 0 castings fit, and with larger text at 375 px nothing spills.
//   7. From a pinned spell on the Player tab the same pop-up has its embers after the name too, and the count is not written (#2689).
//   8. While a spell may fail (#2426, approved 2026-12-28), the setting's words are the last line over Cast, with the
//      book's red label, in the pop-up with one way and in the one with Reverse.
//   Each pop-up: 44 px targets, nothing past the screen, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (2132-*), beside the approved frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openCasterList } from './openBookScreen.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;
type Scheme = 'light' | 'dark';

async function toMagicTab(page: Page, scheme: Scheme, { magicTab = '1', larger = false, risk = '' } = {}) {
  await dress(page, scheme, larger);
  await page.goto(`/layout.html?as=player&magic=1&embers=arcane&spellSheet=1&magicTab=${magicTab}${risk && `&spellRisk=${risk}`}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await expect(page.getByRole('button', { name: /^Glimmer, \d+ of \d+ left/ })).toBeVisible();
}

async function dress(page: Page, scheme: Scheme, larger = false) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
}

async function settled(page: Page, sheet: Locator) {
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the pop-up');
}

/** Every button in the pop-up is a 44 px target inside it, and the page's own checks find nothing. */
async function sound(page: Page, sheet: Locator) {
  const edge = (await sheet.boundingBox())!;
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 1 })) {
    // An ⓘ is a mark in a line of words: its tap area is drawn round it (layoutProblems measures it).
    if ((await button.textContent())?.trim() === 'ⓘ') continue;
    const box = (await button.boundingBox())!;
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(box.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(box.x + box.width, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** The embers stand after the name's last word, on the line where it ends, and before the star or the ✕. */
async function embersAfterName(sheet: Locator) {
  const { end, embers, next } = await sheet.evaluate((el) => {
    const words = el.querySelector('.dialog__title-words')!;
    const text = [...words.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!;
    const range = document.createRange();
    range.selectNodeContents(text);
    const last = [...range.getClientRects()].at(-1)!;
    const marks = words.querySelector('.embers')!.getBoundingClientRect();
    const buttons = [...el.querySelectorAll('.dialog__head button')].map((b) => b.getBoundingClientRect().left);
    return { end: { right: last.right, top: last.top, bottom: last.bottom }, embers: { left: marks.left, right: marks.right, middle: marks.top + marks.height / 2 }, next: Math.min(...buttons) };
  });
  // On the same line, or on the next where the name fills its line to the end.
  if (embers.middle < end.bottom) {
    expect(embers.left, 'the embers come after the name').toBeGreaterThanOrEqual(end.right - 1);
    expect(embers.middle, 'on the line of its last word').toBeGreaterThan(end.top);
  }
  expect(embers.right, 'the embers clear the star and the ✕').toBeLessThanOrEqual(next + 0.5);
}

const inFoot = (sheet: Locator) => sheet.locator('.thing-popup__foot button');
/** The last button stands at the pop-up's right, within its own padding. */
async function footAtRight(sheet: Locator) {
  const [edge, last] = [(await sheet.boundingBox())!, (await inFoot(sheet).last().boundingBox())!];
  expect(edge.x + edge.width - (last.x + last.width), 'the foot’s last button is at the right').toBeLessThanOrEqual(33);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}-${scheme}`;
    const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2132-${name}-${at}.png`, animations: 'disabled' });

    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1. a spell: its embers beside its name, Cast at the right (${at})`, async ({ page }) => {
        await toMagicTab(page, scheme);
        await page.getByRole('button', { name: /^Glimmer, 1 of 2 left/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Glimmer, 1 of 2 left today' });
        await settled(page, sheet);
        await expect(sheet.locator('.dialog__title .embers__ember')).toHaveCount(1);
        await expect(sheet.locator('.dialog__title .embers__spent')).toHaveCount(1);
        await embersAfterName(sheet);
        await expect(inFoot(sheet)).toHaveText(['Cast']);
        await footAtRight(sheet);
        await sound(page, sheet);
        await shot(page, 'B1-spell');
      });

      test(`2. two ways: one at a time, Reverse turns the pop-up, Cast at the right (${at})`, async ({ page }) => {
        await toMagicTab(page, scheme);
        await page.getByRole('button', { name: /^Mire grip, / }).click();
        const sheet = page.getByRole('dialog', { name: 'Mire grip, 1 of 1 left today' });
        await settled(page, sheet);
        await expect(sheet.locator('.cast-sheet__fact')).toHaveText([/^Duration 2 rounds$/, /^Range 70 ft$/, /^Save spells$/, /^To cast Speak the words aloud/]);
        await expect(sheet.getByText('The mud lets go of one creature it holds.')).toHaveCount(0);
        const [pointer, red] = await sheet.locator('.rule-text__p').filter({ hasText: 'Breaking free.' }).evaluate((el) => {
          const probe = document.createElement('span');
          probe.style.color = 'var(--book-label)';
          el.append(probe);
          const label = getComputedStyle(probe).color;
          probe.remove();
          return [getComputedStyle(el, '::before').backgroundColor, label];
        });
        expect(pointer, 'the special case has the book’s red pointer').toBe(red);
        await expect(sheet.getByText('Fen rules p. 12', { exact: true })).toBeVisible();
        await expect(inFoot(sheet)).toHaveText(['Reverse', 'Cast']);
        await footAtRight(sheet);
        await sound(page, sheet);
        await shot(page, 'B2-two-ways');

        await inFoot(sheet).first().click();
        const turned = page.getByRole('dialog', { name: 'Mire release, 1 of 1 left today' });
        await settled(page, turned);
        await expect(turned.locator('.cast-sheet__fact')).toHaveText([/^Duration 2 rounds$/, /^Range 30 ft$/, /^Save spells$/, /^To cast Speak the words aloud/]);
        await expect(turned.getByText('The mud lets go of one creature it holds.')).toBeVisible();
        await expect(turned.locator('.rule-text__p').filter({ hasText: 'Breaking free.' })).toHaveCount(0);
        await expect(inFoot(turned)).toHaveText(['Reverse', 'Cast']);
        await expect(inFoot(turned).first()).toBeFocused();
        await embersAfterName(turned);
        await footAtRight(turned);
        await sound(page, turned);
        await shot(page, 'B2-two-ways-turned');
      });

      test(`3. a long name and a long reversed name, each whole (${at})`, async ({ page }) => {
        await toMagicTab(page, scheme);
        await page.getByRole('button', { name: /^Cast The long lantern/ }).click();
        const sheet = page.getByRole('dialog', { name: /^The long lantern/ });
        await settled(page, sheet);
        await embersAfterName(sheet);
        await expect(inFoot(sheet)).toHaveCount(2);
        await inFoot(sheet).last().scrollIntoViewIfNeeded();
        await sound(page, sheet);
        await shot(page, 'long-names');
        await inFoot(sheet).first().click();
        const turned = page.getByRole('dialog', { name: /^The long darkness/ });
        await settled(page, turned);
        await embersAfterName(turned);
        await turned.locator('.dialog__title').scrollIntoViewIfNeeded();
        expect(await turned.locator('.dialog__title-words').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'the reversed name wraps inside the pop-up').toBe(true);
        await sound(page, turned);
        await shot(page, 'long-names-turned');
      });

      test(`4. from a spell list, only to read (${at})`, async ({ page }) => {
        await toMagicTab(page, scheme);
        const book = await openCasterList(page);
        await book.getByRole('button', { name: 'Glimmer', exact: true }).click();
        const sheet = page.getByRole('dialog', { name: 'Glimmer', exact: true });
        await settled(page, sheet);
        await expect(sheet.locator('.embers')).toHaveCount(0);
        await expect(inFoot(sheet)).toHaveCount(0);
        await sound(page, sheet);
        await shot(page, 'G4-from-a-list');
      });

      test(`5. a power: Use, none left, and no limit (${at})`, async ({ page }) => {
        await dress(page, scheme);
        const open = async (scene: string) => {
          await page.goto(`/layout.html?powerSheet=${scene}`);
          const sheet = page.getByRole('dialog', { name: /^Still as/ });
          await settled(page, sheet);
          await sound(page, sheet);
          return sheet;
        };
        const limit = await open('limit');
        await expect(limit).toHaveAccessibleName('Still as a heron, 1 of 2 left today');
        await embersAfterName(limit);
        await expect(inFoot(limit)).toHaveText(['Use']);
        await footAtRight(limit);
        await shot(page, 'A8-power');
        const none = await open('none');
        await inFoot(none).click();
        await expect(page.getByRole('status').filter({ hasText: 'None left today.' })).toBeInViewport({ ratio: 1 });
        await shot(page, 'A8-power-none-left');
        const nolimit = await open('nolimit');
        await expect(nolimit).toHaveAccessibleName('Still as a heron');
        await expect(nolimit.locator('.embers')).toHaveCount(0);
        await expect(inFoot(nolimit)).toHaveCount(0);
        await shot(page, 'A8-power-no-limit');
        await embersAfterName(await open('long'));
        await shot(page, 'A8-power-long');
      });

      for (const { risk, label, spell, buttons } of [
        { risk: 'watch', label: 'After a watch', spell: 'Glimmer', buttons: ['Cast'] },
        { risk: 'badRest', label: 'After a bad night', spell: 'Mire grip', buttons: ['Reverse', 'Cast'] },
      ]) {
        test(`8. ${label.toLowerCase()} the setting's words stand over Cast, ${spell} (${at})`, async ({ page }) => {
          await toMagicTab(page, scheme, { risk });
          await page.getByRole('button', { name: new RegExp(`^${spell}, `) }).click();
          const sheet = page.getByRole('dialog', { name: new RegExp(`^${spell}, `) });
          await settled(page, sheet);
          const line = sheet.locator('.cast-sheet__fact').last();
          await expect(line).toHaveText(`${label} Roll 1d8 for each spell you cast. On a 1 it fizzles.`);
          const [own, needs] = [line.locator('.book-label'), sheet.locator('.cast-sheet__fact').filter({ hasText: /^To cast/ }).locator('.book-label')];
          const colourOf = (label: Locator) => label.evaluate((el) => getComputedStyle(el).color);
          expect(await colourOf(own), 'the label has the colour of the others').toBe(await colourOf(needs));
          await expect(inFoot(sheet)).toHaveText(buttons);
          await inFoot(sheet).last().scrollIntoViewIfNeeded();
          const [words, cast] = [(await line.boundingBox())!, (await inFoot(sheet).first().boundingBox())!];
          expect(words.y + words.height, 'the words end over Cast').toBeLessThanOrEqual(cast.y);
          await sound(page, sheet);
          await shot(page, `2426-${risk}`);
          await sheet.screenshot({ path: `test-results/layout-screens/2426-popup-${risk}-${at}.png`, animations: 'disabled' });
        });
      }

      test(`7. from a pinned spell on the Player tab, the embers after the name (${at})`, async ({ page }) => {
        await dress(page, scheme);
        await page.goto('/layout.html?as=player&p1=spells');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await page.getByRole('list', { name: 'Pinned spells' }).getByRole('button', { name: /^Marsh light/ }).click();
        const sheet = page.getByRole('dialog', { name: /^Marsh light, \d of \d left today$/ });
        await settled(page, sheet);
        await expect(sheet.locator('.dialog__title .embers')).toHaveCount(1);
        await expect(sheet.locator('.thing-popup__left')).toHaveCount(0);
        await expect(inFoot(sheet)).toHaveText(['Cast']);
        await sound(page, sheet);
        await shot(page, '99-P19-player-tab');
      });
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`375 px, larger text, ${scheme}`, () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test(`6. 999 castings, then none left, with larger text (375, ${scheme})`, async ({ page }) => {
      await toMagicTab(page, scheme, { magicTab: '999', larger: true });
      await page.getByRole('button', { name: /^Glimmer, \d+ of 999 left/ }).click();
      const many = page.getByRole('dialog', { name: /^Glimmer, \d+ of 999 left today$/ });
      await settled(page, many);
      await embersAfterName(many);
      await sound(page, many);
      await page.screenshot({ path: `test-results/layout-screens/2132-999-larger-375-${scheme}.png`, animations: 'disabled' });
      await many.getByRole('button', { name: 'Close' }).click();

      // Mire grip's one casting spent: its pop-up says 0, and Cast says why it can't be cast.
      await page.getByRole('button', { name: /^Mire grip, / }).click();
      await page.getByRole('dialog', { name: /^Mire grip/ }).getByRole('button', { name: 'Cast Mire grip' }).click();
      await page.getByRole('button', { name: /^Mire grip, 0 of 1 left/ }).click();
      const spent = page.getByRole('dialog', { name: 'Mire grip, 0 of 1 left today' });
      await settled(page, spent);
      await sound(page, spent);
      await spent.getByRole('button', { name: 'Cast Mire grip' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'None left today.' })).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/layout-screens/2132-none-left-larger-375-${scheme}.png`, animations: 'disabled' });
    });
  });
}
