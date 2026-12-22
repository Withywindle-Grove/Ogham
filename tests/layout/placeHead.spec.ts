// The place page's head (5b's round; the lead, 2026-11-14), in a real browser on the layout page's invented harbour
// (`?placePage=spots&session=running`, with `&name=long` for the longest name and `&name=word` for one over-long
// word). What it checks, in plain words:
//   * the place's name breaks only between words; a single word wider than its whole line breaks (the lead,
//     2026-11-14), so nothing runs past the card and the page never scrolls sideways;
//   * Move on is the page's tile, not the head's (#1669; page 97), so a head with no book text is the name alone, the
//     card's whole width, with no line under it (B3) and no bar at a phone's foot;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem;
//   * the Location's card below the head, redrawn by B3 (its own block at the foot of this file);
//   * the trail's Locations panel and reading ahead, B2 (the last block).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openPlace(page: Page, name: '' | 'long' | 'word') {
  await page.goto(`/layout.html?as=gm&placePage=spots&session=running${name ? `&name=${name}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  // The place's tables load after it: wait for them, so the pictures show the page whole.
  await expect(page.getByText('What the tide left').first()).toBeVisible();
}

/** Whether any word of the name is split across two lines. */
const wordSplit = (page: Page) =>
  page.locator('.place-page__name').evaluate((el) => {
    const text = el.firstChild;
    if (!text || text.nodeType !== Node.TEXT_NODE) return 'no text node';
    const words = (text.textContent ?? '').split(' ');
    let at = 0;
    for (const word of words) {
      const range = document.createRange();
      range.setStart(text, at);
      range.setEnd(text, at + word.length);
      const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      if (tops.size > 1) return word;
      at += word.length + 1;
    }
    return null;
  });

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'a narrow tablet', width: 680, height: 1000 },
  { name: 'upright iPad', width: 834, height: 1194 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  test.describe(`the place card's head (${size.name}, ${size.width} px)`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    // Purpose: with the longest name, no word is split and the name takes the card's whole width: the harbour has no
    // book text, so its head has no button, and Move on is a tile outside the card.
    test('the longest name: whole words, the card’s whole width', async ({ page }) => {
      await openPlace(page, 'long');
      await expect(page.getByRole('button', { name: 'Move on' })).toHaveCount(1);
      expect(await wordSplit(page)).toBeNull();
      const words = (await page.locator('.place-page__title-words').boundingBox())!;
      const row = (await page.locator('.place-page__title-row').boundingBox())!;
      expect(Math.abs(words.width - row.width)).toBeLessThanOrEqual(1);
      await expect(page.locator('.place-page__title-row').getByRole('button')).toHaveCount(0);
      await expect(page.locator('.place-page__card').getByRole('button', { name: 'Move on' })).toHaveCount(0);
      // No line under the name (p2p-10): the name is the head's only words, but the ground's line in a day mode.
      await expect(page.locator('.place-page__title-words p')).toHaveCount(0);
      await page.screenshot({ path: `test-results/layout-screens/place-head-long-${size.width}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose: the frames' own name ("The Drowned Harbour") keeps its words whole too.
    test('the frames’ name: whole words', async ({ page }) => {
      await openPlace(page, '');
      expect(await wordSplit(page)).toBeNull();
    });
  });
}

// Purpose (the lead, 2026-11-14): a single word wider than its whole line breaks, so the page never scrolls sideways and
// the name stays inside the card.
for (const size of [
  { width: 375, height: 812 },
  { width: 1024, height: 768 },
] as const) {
  test.describe(`one over-long word in the name (${size.width} px)`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test('breaks inside the line; nothing runs past the card', async ({ page }) => {
      await openPlace(page, 'word');
      await expect(page.getByRole('button', { name: 'Move on' }).first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const card = (await page.locator('.place-page__card').first().boundingBox())!;
      const name = (await page.locator('.place-page__name').boundingBox())!;
      expect(name.x + name.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
      await page.screenshot({ path: `test-results/layout-screens/place-head-word-${size.width}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}

// The Location's card (plan scene-point-to-point B3, as #1671 draws it: the book's words, scene-build SB3), at the jetty
// (`?placePage=spot&session=running`) with two of its rows shown.
// Purpose, in plain words: on a phone and on a tablet the card has no "Pieces" heading, no "Players see", no Rename and no
// calls line; the book's words come straight under the name, the source line last; there is no check's card (pp93-1:
// Checks here went, its switch is in Rules); no "+ Piece", "+ Picture" or "Hide all" (gpp-1), and no count (#1133 B, G3);
// Knowledge and Rules are not on the card (#1669: the Region tile's), nor Notes (#1671); the Move on tile carries the
// footprints; nothing scrolls sideways, and axe finds no serious problem.
for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  test.describe(`the Location's card (${size.name}, ${size.width} px)`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test('the book’s words, no + Piece row or Hide all, no Notes, the source line last', async ({ page }) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
      const card = page.locator('.place-page__card');
      const words = card.locator('.book-rows');
      // Two rows shown: each eye opens at once.
      for (const name of [/^Show players: The ferrymen moor here/, /^Show players: At low water/]) await card.getByRole('switch', { name }).click();
      await expect(card.locator('[role="switch"][aria-checked="true"]')).toHaveCount(2);
      // No count (#1133 B, G3), and no Hide all with two rows shown (gpp-1).
      await expect(card.getByText(/of \d+ shown/)).toHaveCount(0);
      await expect(card.getByRole('button', { name: 'Hide all' })).toHaveCount(0);
      // No heading "Pieces", no Players see, no Rename, no calls line, no kind word.
      await expect(card.getByRole('heading', { name: 'Pieces' })).toHaveCount(0);
      await expect(card.getByText(/Players see|Rename for players|Calls to adventure/)).toHaveCount(0);
      await expect(card.getByText(/^(Description|Exit|Other|Treasure)\.$/)).toHaveCount(0);
      // The book's words straight under the name, the source line last on the card.
      await expect(words.locator('p').first()).toHaveText(/^The ferrymen moor here and nowhere else/);
      await expect(words.locator('p').last()).toHaveText('p. 38');
      // No check's card on the page (pp93-1; story 15): the check's switch is the Rules sheet's.
      await expect(card.getByRole('switch', { name: /Encounter check/ })).toHaveCount(0);
      await expect(card.getByText('Checks here')).toHaveCount(0);
      // No "+ Piece" row (gpp-1), neither Knowledge nor Rules (#1669), and no Notes (#1671).
      for (const name of ['+ Piece', '+ Picture', 'Knowledge', 'Rules', 'Notes']) await expect(card.getByRole('button', { name })).toHaveCount(0);
      await expect(card.locator('.place-page__foot')).toHaveCount(0);
      // Move on, the page's one, carries the footprints.
      const moveOn = page.getByRole('button', { name: 'Move on' });
      await expect(moveOn).toHaveCount(1);
      expect(await moveOn.locator('svg ellipse').count()).toBe(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      // An eye shows no toast (92-6), so nothing covers the card in the picture.
      await expect(page.locator('.toast-host > .toast')).toHaveCount(0);
      // Tall enough that the page needs no scrolling, so the fixed top bar never lies over the card in the picture.
      await page.setViewportSize({ width: size.width, height: 3000 });
      await page.locator('.scene-page').screenshot({ path: `test-results/layout-screens/location-card-${size.width}.png` });
    });
  });
}

// The trail and reading ahead (plan scene-point-to-point B2; p2p-8, p2p-9; page 23, LA2 to LA4, approved 2026-11-18;
// the driver's ruling "A", 2026-11-19), at the jetty with the places typed as the rulings name them
// (`?placePage=spot&session=running&kinds=p2p`: the island a Region, the harbour an Area, its spots Locations, one of
// them named at length). Purpose, in plain words: the Region in the trail is plain words; a tap on the Area opens the
// Locations panel, the Area's row first, then the party's own row (marked, washed, no tap), then each Location; every
// row that opens is at least 44 px; the long line stays on one line, set to cut with "…" (on a phone the long name
// wraps and the line is cut; on a tablet the centred, fitted panel may hold both whole, pw-1); a Location opened from it
// is read ahead, the line at the very top of the card ("Reading ahead. The party is at 1. The jetty."), "Back to the
// party" in that line, at its right on a tablet; the Move on tile stays, the party's (#1669); a tap on an eye opens the pop-up that says the party isn't here; nothing scrolls sideways, and axe finds no serious problem.
for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  test.describe(`the trail's panel and reading ahead (${size.name}, ${size.width} px)`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test('the Locations panel, then a Location read ahead', async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&kinds=p2p');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
      const trail = page.getByRole('navigation', { name: 'Where it sits' });
      await expect(trail.getByText('Saltwick Island')).toBeVisible();
      await expect(trail.getByRole('button', { name: 'Saltwick Island' })).toHaveCount(0);
      await trail.getByRole('button', { name: 'The Drowned Harbour' }).click();

      // The panel (LA2).
      const panel = page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' });
      await expect(panel).toBeVisible();
      const long = panel.locator('.list-row').filter({ hasText: 'Landing Stage' });
      await expect(long.locator('.list-row__sub')).toHaveText(/^Worn steps down into the water/);
      const titles = await panel.locator('.list-row__title').allTextContents();
      expect(titles.slice(0, 3)).toEqual(['The Drowned Harbour', '1. The jetty', '2. The wreck']);
      const here = panel.locator('.place-page__panel-here');
      await expect(here.getByText('The party is here.')).toBeVisible();
      await expect(here.getByRole('button')).toHaveCount(0);
      // The long name wraps; its line is one line, cut with "…".
      const [title, sub] = await Promise.all([long.locator('.list-row__title').boundingBox(), long.locator('.list-row__sub').boundingBox()]);
      if (!title || !sub) throw new Error('not drawn');
      const lineHeight = await long.locator('.list-row__sub').evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || el.getBoundingClientRect().height);
      expect(Math.round(sub.height)).toBeLessThanOrEqual(Math.ceil(lineHeight) + 1);
      // The line is set to cut with "…" at any width (pw-1: on a tablet the panel is centred and fitted, up to 720 px,
      // so this name and line may now fit whole).
      const cut = await long.locator('.list-row__sub').evaluate((el) => {
        const style = getComputedStyle(el);
        return { overflow: style.textOverflow, wrap: style.whiteSpace, hidden: style.overflowX, over: el.scrollWidth > el.clientWidth };
      });
      expect(cut).toMatchObject({ overflow: 'ellipsis', wrap: 'nowrap', hidden: 'hidden' });
      // On a phone the long name wraps (two lines or more) and its line is too long, so it is cut.
      if (size.name === 'phone') {
        expect(cut.over).toBe(true);
        expect(title.height).toBeGreaterThan(sub.height * 1.5);
      } else {
        // On a tablet the line is whole, or it is cut only because the panel is already at its widest, 720 px (review
        // R3: a panel narrower than the rule would cut it and still pass the style checks above).
        const panelWidth = (await panel.boundingBox())?.width ?? 0;
        expect(cut.over ? Math.abs(panelWidth - 720) <= 1 : true, `the line is whole, or cut at a 720 px panel (${Math.round(panelWidth)} px)`).toBe(true);
      }
      for (const box of await panel.locator('.list-row__body').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))) expect(Math.round(box)).toBeGreaterThanOrEqual(44);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/place-panel-${size.width}.png` });

      // Reading ahead at the breakwater (LA3, LA4 A).
      await panel.getByRole('button', { name: /^3\. The breakwater/ }).click();
      await expect(page.getByRole('heading', { name: '3. The breakwater' })).toBeVisible();
      const card = page.locator('.place-page__card');
      const line = card.locator('.place-page__ahead');
      await expect(line.getByRole('status')).toHaveText('Reading ahead. The party is at 1. The jetty.');
      await expect(card.getByRole('button', { name: 'Move on' })).toHaveCount(0);
      const back = page.getByRole('button', { name: 'Back to the party' });
      await expect(back).toHaveCount(1);
      const [lineBox, trailBox, backBox] = await Promise.all([line.boundingBox(), card.getByRole('navigation', { name: 'Where it sits' }).boundingBox(), back.boundingBox()]);
      if (!lineBox || !trailBox || !backBox) throw new Error('not drawn');
      expect(lineBox.y + lineBox.height).toBeLessThanOrEqual(trailBox.y + 1);
      await expect(line.getByRole('button', { name: 'Back to the party' })).toBeVisible();
      expect(backBox.x + backBox.width).toBeLessThanOrEqual(lineBox.x + lineBox.width + 0.5);
      expect(Math.round(backBox.height)).toBeGreaterThanOrEqual(44);
      // No count at the foot (#1133 B, G3).
      await expect(card.getByText(/of \d+ shown/)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/reading-ahead-${size.width}.png`, fullPage: true });

      // A tap on an eye explains (the driver's ruling "A").
      await card.getByRole('switch', { name: /^Show players: / }).first().click();
      const why = page.getByRole('dialog', { name: "The party isn't here" });
      await expect(why).toBeVisible();
      await expect(why.getByText("You're reading ahead. Show and change what is here once the party arrives.")).toBeVisible();
      // On a phone the sheet slides up from the bottom: the picture waits for it to stop moving (two reads 100 ms apart
      // agree; the page's own endless glows rule out waiting on every animation).
      await expect
        .poll(async () => {
          const a = await why.boundingBox();
          await page.waitForTimeout(100);
          const b = await why.boundingBox();
          return !!a && !!b && a.y === b.y;
        })
        .toBe(true);
      await page.screenshot({ path: `test-results/layout-screens/reading-ahead-eye-${size.width}.png` });
      await why.getByRole('button', { name: /Close/ }).click();

      // Back to the party.
      await back.click();
      await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Move on' })).toHaveCount(1);
    });
  });
}

// Reading ahead on a phone (review of PR 1405, finding 2; #1669; #1671). Purpose, in plain words: reading ahead a place,
// Back to the party stands in the line over the card's name, at least 44 px tall, inside the 375 px width and not cut; the
// card reads that place's own words, never the party's place's; nothing scrolls sideways, and axe finds no serious
// problem.
test.describe('reading ahead with book text (phone, 375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('Back to the party in the line, the read place’s words on the card', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/layout.html?as=gm&placePage=spot&session=running&kinds=p2p');
    await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
    await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Where it sits' }).getByRole('button', { name: 'The Drowned Harbour' }).click();
    await page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' }).getByRole('button', { name: /^3\. The breakwater/ }).click();
    await expect(page.getByRole('heading', { name: '3. The breakwater' })).toBeVisible();
    await expect(page.locator('.place-page__ahead').getByRole('status')).toHaveText('Reading ahead. The party is at 1. The jetty.');

    const back = page.locator('.place-page__ahead').getByRole('button', { name: 'Back to the party' });
    await expect(back).toBeVisible();
    const backBox = await back.boundingBox();
    if (!backBox) throw new Error('not drawn');
    expect(Math.round(backBox.height)).toBeGreaterThanOrEqual(44);
    expect(backBox.x).toBeGreaterThanOrEqual(0);
    expect(backBox.x + backBox.width).toBeLessThanOrEqual(375 + 0.5);
    expect(await back.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    const words = page.locator('.book-rows');
    await expect(words.getByText(/Two oars wide\. The tide runs hard through it on the ebb\./)).toBeVisible();
    await expect(words.getByText(/The ferrymen moor here/)).toHaveCount(0);
    expect((await words.boundingBox())!.y).toBeGreaterThanOrEqual(backBox.y + backBox.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/reading-ahead-book-375.png' });
  });
});

// Reading ahead a place on a tablet (three-loop retro of 20 Dec 2026, finding 2; #1671). Purpose, in plain words: at
// 1180 px, light and dark, reading ahead the breakwater, the head is the name alone with no book button, and the card
// reads the breakwater's own words, not the party's place's; nothing scrolls sideways, and axe finds no serious problem.
for (const scheme of ['light', 'dark'] as const) {
  test.describe(`reading ahead with book text (tablet, 1180 px, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 }, colorScheme: scheme });
    test('the head is the name alone, over the read place’s own words', async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&kinds=p2p');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
      await page.getByRole('navigation', { name: 'Where it sits' }).getByRole('button', { name: 'The Drowned Harbour' }).click();
      await page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' }).getByRole('button', { name: /^3\. The breakwater/ }).click();
      await expect(page.getByRole('heading', { name: '3. The breakwater' })).toBeVisible();
      await expect(page.locator('.place-page__ahead').getByRole('status')).toHaveText('Reading ahead. The party is at 1. The jetty.');

      // The head is the name alone; the words are the breakwater's own, never the jetty's.
      await expect(page.locator('.place-page__title-row').getByRole('button')).toHaveCount(0);
      const words = page.locator('.book-rows');
      await expect(words.getByText(/Two oars wide\. The tide runs hard through it on the ebb\./)).toBeVisible();
      await expect(words.getByText(/The fourth mooring ring is new iron/)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/reading-ahead-book-1180-${scheme}.png`, fullPage: true });
    });
  });
}
