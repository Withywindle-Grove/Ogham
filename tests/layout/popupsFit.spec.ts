// Pop-ups fit the screen (FX2-7, ticket #748; item 11; frame 72-B3 of december/72, approved 2026-12-07), in a real
// browser on the layout page `layout.html?popupsFit=1` (src/gallery/PopupsFitSpecimens.tsx): a page taller than the
// screen whose buttons are reached only by scrolling down, each opening one form of the pop-up with words too long for
// the screen. Purposes, in plain words:
//   1. Every form but the full screen (the card, Wide, Picture, the drawer, Side, the sheet, and a card opened from
//      inside a sheet), opened on a scrolled page at 1,180 × 820, the PC (1,440 × 900) and 375 × 812, is never taller
//      than the screen: its head (the name and ✕) and its foot (the buttons) stay in view and can be tapped, wherever
//      its words are scrolled to inside it. This failed on the build before #748: the card scrolled as one, so its
//      foot (and, scrolled, its ✕) were out of view.
//   2. A short pop-up is as high as its words, with nothing to scroll; the phone's sheet from the foot is at most 90%
//      of the screen high; a pop-up opened from inside a sheet keeps its own form (a card, not a sheet).
//   3. 72-B3, light and dark: nothing runs past the screen, no target under 44 px, no serious accessibility problem;
//      its pictures go to test-results/layout-screens for sitting C.
//   4. B20: with the device's safe areas (a notch and a home bar, simulated through Chromium's own override; WebKit
//      has none, so CI's WebKit run skips this one), the card and its ✕ and foot keep clear of both.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

type Size = (typeof SIZES)[number];

/** Each form: the button that opens it, the pop-up's name, and whether it has a foot of buttons. */
const FORMS = [
  { form: 'card', button: 'Open the long pop-up', name: 'Holding your breath', foot: true },
  { form: 'wide', button: 'Open the wide pop-up', name: 'Holding your breath', foot: true },
  { form: 'picture', button: 'Open the picture pop-up', name: 'The Drowned Steps: The map', foot: false },
  { form: 'drawer', button: 'Open the drawer', name: 'Holding your breath', foot: false },
  { form: 'side', button: 'Open the side sheet', name: 'Holding your breath', foot: true },
  { form: 'sheet', button: 'Open the long sheet', name: 'Holding your breath', foot: true },
] as const;

/** The page opened at a size and scheme, scrolled down to its buttons. */
async function openPage(page: Page, size: Size, scheme: 'light' | 'dark' = 'light') {
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto('/layout.html?popupsFit=1');
  await page.evaluate(() => document.fonts.ready);
}

/** Opens a pop-up from its button at the page's foot, the page scrolled down to reach it. */
async function open(page: Page, button: string, name: string): Promise<Locator> {
  const opener = page.getByRole('button', { name: button });
  await opener.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY), 'the page is scrolled').toBeGreaterThan(0);
  await opener.click();
  const card = page.getByRole('dialog', { name }).last();
  await expect(card).toBeVisible();
  await waitForSettled(page, 'open');
  return card;
}

/** Where on the screen a thing may be: inside the screen, less the safe areas. */
interface Room {
  top: number;
  bottom: number;
}

/** Whether the element is wholly inside the room and on top at its middle (nothing covers it, so a tap reaches it). */
async function inViewAndTappable(target: Locator, room: Room, what: string) {
  const box = (await target.boundingBox())!;
  expect(box.y, `${what}: its top in view`).toBeGreaterThanOrEqual(room.top - 0.5);
  expect(box.y + box.height, `${what}: its foot in view`).toBeLessThanOrEqual(room.bottom + 0.5);
  const onTop = await target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit !== null && el.contains(hit);
  });
  expect(onTop, `${what}: nothing covers it`).toBe(true);
}

/** Scrolls the part of the pop-up that scrolls (the card, or Side's body) to a share of its length; false if none. */
async function scrollInside(card: Locator, share: number): Promise<boolean> {
  return card.evaluate((el, at) => {
    const parts = [el, ...el.querySelectorAll<HTMLElement>('.dialog__side-body')];
    const scroller = parts.find((p) => p.scrollHeight > p.clientHeight + 1);
    if (!scroller) return false;
    scroller.scrollTop = (scroller.scrollHeight - scroller.clientHeight) * at;
    return true;
  }, share);
}

/** The card inside the room, its ✕ and its foot's buttons in view and tappable, at the top, middle and end of its words. */
async function expectFits(card: Locator, room: Room, foot: boolean, scrolls: boolean) {
  const box = (await card.boundingBox())!;
  expect(box.y, 'the card starts on the screen').toBeGreaterThanOrEqual(-0.5);
  expect(box.y + box.height, 'the card ends on the screen').toBeLessThanOrEqual((await card.evaluate(() => window.innerHeight)) + 0.5);
  for (const share of [0, 0.5, 1]) {
    const scrolled = await scrollInside(card, share);
    if (scrolls) expect(scrolled, 'its words are longer than the screen, so they scroll inside it').toBe(true);
    await inViewAndTappable(card.getByRole('button', { name: 'Close' }).first(), room, `✕, scrolled to ${share}`);
    if (foot) {
      const buttons = card.locator('.dialog__actions').last().getByRole('button');
      for (const b of await buttons.all()) await inViewAndTappable(b, room, `the foot's button, scrolled to ${share}`);
    }
  }
}

for (const size of SIZES) {
  const room: Room = { top: 0, bottom: size.height };
  for (const f of FORMS) {
    test(`a long ${f.form} pop-up on a scrolled page keeps its head and foot in view (${size.name})`, async ({ page }) => {
      await openPage(page, size);
      const card = await open(page, f.button, f.name);
      await expectFits(card, room, f.foot, f.form !== 'picture');
      if (f.form === 'sheet' && size.width < 700) {
        const box = (await card.boundingBox())!;
        expect(box.height, "the phone's sheet is at most 90% high").toBeLessThanOrEqual(size.height * 0.9 + 0.5);
      }
    });
  }

  test(`a short pop-up hugs its words (${size.name})`, async ({ page }) => {
    await openPage(page, size);
    const card = await open(page, 'Open the short pop-up', 'The oath of the Lantern Wardens at Drownstair');
    expect(await card.evaluate((el) => el.scrollHeight <= el.clientHeight + 1), 'nothing to scroll').toBe(true);
    const box = (await card.boundingBox())!;
    expect(box.height, 'no taller than its words').toBeLessThan(size.height / 2);
    await expectFits(card, room, true, false);
    expect(await layoutProblems(page)).toEqual([]);
  });

  test(`a pop-up opened from inside a sheet keeps its own form and fits (${size.name})`, async ({ page }) => {
    await openPage(page, size);
    const sheet = await open(page, 'Open the long sheet', 'Holding your breath');
    const inner = sheet.getByRole('button', { name: 'Open a pop-up from the sheet' });
    await inner.scrollIntoViewIfNeeded();
    await inner.click();
    const card = page.getByRole('dialog', { name: 'In a current' });
    await expect(card).toBeVisible();
    await waitForSettled(page, 'inner');
    await expect(card).not.toHaveClass(/dialog--sheet/);
    await expect(card).toHaveClass(/dialog--centred/);
    await expectFits(card, room, true, true);
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`72-B3: the long pop-up on a scrolled page, its head and foot in view (${size.name}, ${scheme})`, async ({ page }) => {
      await openPage(page, size, scheme);
      const card = await open(page, 'Open the long pop-up', 'Holding your breath');
      await expectFits(card, room, true, true);
      await scrollInside(card, 0.4);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B3-fitted-pop-${size.name}-${scheme}.png` });
    });
  }

  // Purpose: a long pop-up you only read has the thin line over its Got it, because its words scroll under it (Francis,
  // 9 Dec, the decision card on cef-7 against FX2-7 / 72-B3). A short one keeps cef-7's foot with no line: checked on the
  // Player tab's save pop-up in bookLook.spec.ts.
  test(`a long Got it pop-up has the line over its foot (${size.name})`, async ({ page }) => {
    await openPage(page, size);
    const long = await open(page, 'Open the long pop-up', 'Holding your breath');
    const foot = await long.locator('.dialog__got-it').evaluate((f) => ({ style: getComputedStyle(f).borderTopStyle, width: parseFloat(getComputedStyle(f).borderTopWidth) }));
    expect(foot).toEqual({ style: 'solid', width: 1 });
  });
}

for (const size of [SIZES[0], SIZES[2]]) {
  const insets = size.width < 700 ? { top: 47, bottom: 34 } : { top: 24, bottom: 20 };
  const room: Room = { top: insets.top, bottom: size.height - insets.bottom };
  for (const f of [...FORMS, { form: 'short', button: 'Open the short pop-up', name: 'The oath of the Lantern Wardens at Drownstair', foot: true }] as const) {
    test(`B20: a ${f.form} pop-up keeps clear of the safe areas (${size.name})`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'only Chromium can simulate the safe areas');
      await openPage(page, size);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets } as never);
      const card = await open(page, f.button, f.name);
      // A card that floats (not a whole-height form, not the phone's sheet from the foot) keeps clear of both areas.
      const floats = await card.evaluate((el) => !/dialog--(drawer|side|sheet)/.test(el.className) && getComputedStyle(el).borderTopLeftRadius !== '0px');
      if (floats) {
        const box = (await card.boundingBox())!;
        expect(box.y, 'the card clears the notch').toBeGreaterThanOrEqual(room.top - 0.5);
        expect(box.y + box.height, 'the card clears the home bar').toBeLessThanOrEqual(room.bottom + 0.5);
      }
      await expectFits(card, room, f.foot, false);
    });
  }
}
