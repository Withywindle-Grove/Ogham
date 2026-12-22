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

// The Location's card redrawn (plan scene-point-to-point B3; p2p-10 to p2p-12, p2p-14; page 23, LA1 and LA4 B,
// approved 2026-11-18), at the jetty (`?placePage=spot&session=running`) with two of its five pieces shown, as LA1.
// Purpose, in plain words: on a phone and on a tablet the card has no "Pieces" heading, no "Players see", no Rename
// and no calls line; the description comes first with the words naming other pieces bold and underlined; there is no
// check's card (pp93-1: Checks here went, its switch is in Rules); no "+ Piece", "+ Picture" or "Hide all" (gpp-1), and
// no count (#1133 B, G3); Knowledge and Rules are not on the card (#1669: the Region tile's), so Notes follows the
// pieces; Notes is one folded row of 44 px with nothing of the notes showing, and opened it holds the source line; the
// Move on tile carries the footprints; nothing scrolls sideways, and axe finds no serious problem.
for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  test.describe(`the Location's card (${size.name}, ${size.width} px)`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test('the book’s format, no + Piece row or Hide all, Notes folded whole after the pieces', async ({ page }) => {
      // Two shows and a wait for their toast to go before the picture: more than the default 30 s under load.
      test.setTimeout(60_000);
      await page.goto('/layout.html?as=gm&placePage=spot&session=running');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
      const card = page.locator('.place-page__card');
      // sf-16: the description's words, beside the arrow that opens Edit piece (the words open nothing).
      const description = card.locator('.place-page__piece').filter({ has: page.getByRole('button', { name: 'Edit piece: Black piles, a mooring ring, weed to the waterline.' }) }).locator('.place-page__piece-words');
      await expect(description).toBeVisible();
      // LA1's state: the description and one more piece shown.
      for (const words of ['Black piles, a mooring ring, weed to the waterline.', 'Green copper; the fourth ring along is new iron, set this month.']) {
        await page.locator('.place-page__piece').filter({ has: page.getByRole('button', { name: `Edit piece: ${words}` }) }).getByRole('button', { name: 'Show players' }).click();
      }
      await expect(card.getByRole('button', { name: 'Hide from players' })).toHaveCount(2);
      // No count (#1133 B, G3), and no Hide all with two pieces shown (gpp-1).
      await expect(card.getByText(/of \d+ shown/)).toHaveCount(0);
      await expect(card.getByRole('button', { name: 'Hide all' })).toHaveCount(0);
      // No heading "Pieces", no Players see, no Rename, no calls line, no kind word.
      await expect(card.getByRole('heading', { name: 'Pieces' })).toHaveCount(0);
      await expect(card.getByText(/Players see|Rename for players|Calls to adventure/)).toHaveCount(0);
      await expect(card.getByText(/^(Description|Exit|Other|Treasure)\.$/)).toHaveCount(0);
      // The description first, its named words bold and underlined.
      await expect(card.locator('.place-page__pieces .place-page__opens').first()).toHaveAttribute('aria-label', 'Edit piece: Black piles, a mooring ring, weed to the waterline.');
      const marked = description.locator('.place-page__named');
      await expect(marked).toHaveText(['mooring ring', 'weed']);
      const look = await marked.first().evaluate((el) => ({ weight: Number(getComputedStyle(el).fontWeight), line: getComputedStyle(el).textDecorationLine }));
      expect(look.weight).toBeGreaterThanOrEqual(700);
      expect(look.line).toContain('underline');
      // No check's card on the page (pp93-1; story 15): the check's switch comes back with #1680.
      await expect(card.getByRole('switch', { name: /Encounter check/ })).toHaveCount(0);
      await expect(card.getByText('Checks here')).toHaveCount(0);
      // No "+ Piece" row (gpp-1), and neither Knowledge nor Rules (#1669): Notes after the last piece.
      for (const name of ['+ Piece', '+ Picture', 'Knowledge', 'Rules']) await expect(card.getByRole('button', { name })).toHaveCount(0);
      await expect(card.locator('.place-page__foot')).toHaveCount(0);
      const [lastPiece, notesRow] = await Promise.all([card.locator('.place-page__piece').last().boundingBox(), card.locator('.place-page__notes').boundingBox()]);
      if (!lastPiece || !notesRow) throw new Error('not drawn');
      expect(notesRow.y).toBeGreaterThanOrEqual(lastPiece.y + lastPiece.height - 0.5);
      // Notes: one folded row, 44 px, the word alone; opened, the source line inside.
      const notes = card.getByRole('button', { name: 'Notes' });
      await expect(notes).toHaveText('Notes');
      expect(Math.round((await notes.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
      // Move on, the page's one, carries the footprints.
      const moveOn = page.getByRole('button', { name: 'Move on' });
      await expect(moveOn).toHaveCount(1);
      expect(await moveOn.locator('svg ellipse').count()).toBe(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      // A picture of the page for the pull request, once the last toast has gone (it would cover the card). The mouse
      // is moved off first: a pointer resting over a toast holds it (tr-2).
      await page.mouse.move(0, 0);
      await expect(page.locator('.toast-host').getByRole('button', { name: 'Undo' })).toHaveCount(0, { timeout: 12_000 });
      // Tall enough that the page needs no scrolling, so the fixed top bar never lies over the card in the picture.
      await page.setViewportSize({ width: size.width, height: 3000 });
      await page.locator('.scene-page').screenshot({ path: `test-results/layout-screens/location-card-${size.width}.png` });
      await notes.click();
      await expect(card.getByText('From your adventure: The Reed Marches, p. 38.')).toBeVisible();
      await card.screenshot({ path: `test-results/layout-screens/location-card-notes-${size.width}.png` });
      expect(await layoutProblems(page)).toEqual([]);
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
      await card.getByRole('button', { name: 'Show players' }).first().click();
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

// Reading ahead with book text on a phone (review of PR 1405, finding 2; #1669). Purpose, in plain words: reading ahead a
// place with book text of its own (`&aheadBook=1`), Back to the party stands in the line over the card's name and the
// book button in the head, each at least 44 px tall, both inside the 375 px width and nothing cut; nothing scrolls
// sideways, and axe finds no serious problem.
test.describe('reading ahead with book text (phone, 375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('Back to the party in the line, the book button in the head', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/layout.html?as=gm&placePage=spot&session=running&kinds=p2p&aheadBook=1');
    await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
    await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
    await page.getByRole('navigation', { name: 'Where it sits' }).getByRole('button', { name: 'The Drowned Harbour' }).click();
    await page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' }).getByRole('button', { name: /^3\. The breakwater/ }).click();
    await expect(page.getByRole('heading', { name: '3. The breakwater' })).toBeVisible();
    await expect(page.locator('.place-page__ahead').getByRole('status')).toHaveText('Reading ahead. The party is at 1. The jetty.');

    const back = page.locator('.place-page__ahead').getByRole('button', { name: 'Back to the party' });
    const book = page.locator('.place-page__title-row').getByRole('button', { name: 'From the book' });
    await expect(back).toBeVisible();
    await expect(book).toBeVisible();
    const [backBox, bookBox] = await Promise.all([back.boundingBox(), book.boundingBox()]);
    if (!backBox || !bookBox) throw new Error('not drawn');
    for (const box of [backBox, bookBox]) {
      expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(375 + 0.5);
    }
    // Back to the party first, then the book button, at least the token gap (8 px) between them.
    expect(Math.round(bookBox.y - (backBox.y + backBox.height))).toBeGreaterThanOrEqual(8);
    // Nothing cut: each button's words and icon fit inside it.
    for (const button of [back, book]) {
      expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/reading-ahead-book-375.png' });

    // The book button shows the breakwater's own book text.
    await book.click();
    await expect(book).toHaveAttribute('aria-pressed', 'true');
    const text = page.getByRole('region', { name: 'From the book' });
    await expect(text.getByText(/The gap silts a little more each winter/)).toBeVisible();
    // Book mode while reading ahead, for the review's pairs (three-loop retro of 20 Dec 2026, finding 2; 93-16, #1386).
    await text.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/reading-ahead-book-on-375.png' });
  });
});

// Reading ahead a place with book text on a tablet (93-16 as drawn, #1386; three-loop retro of 20 Dec 2026, finding 2:
// no built picture showed the book button while reading ahead). Purpose, in plain words: at 1180 px, light and dark,
// reading ahead the breakwater (`&aheadBook=1`), the head holds the book button alone, at least 44 px tall;
// a tap presses it and shows the breakwater's own book text in place of its rows, not the party's place's text; a
// second tap brings the rows back; nothing scrolls sideways, and axe finds no serious problem.
for (const scheme of ['light', 'dark'] as const) {
  test.describe(`reading ahead with book text (tablet, 1180 px, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 }, colorScheme: scheme });
    test('the head holds the book button, and book mode shows the read place’s text', async ({ page }) => {
      test.setTimeout(60_000);
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&kinds=p2p&aheadBook=1');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
      await page.getByRole('navigation', { name: 'Where it sits' }).getByRole('button', { name: 'The Drowned Harbour' }).click();
      await page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' }).getByRole('button', { name: /^3\. The breakwater/ }).click();
      await expect(page.getByRole('heading', { name: '3. The breakwater' })).toBeVisible();
      await expect(page.locator('.place-page__ahead').getByRole('status')).toHaveText('Reading ahead. The party is at 1. The jetty.');

      const actions = page.locator('.place-page__head-actions');
      const book = actions.getByRole('button', { name: 'From the book', exact: true });
      await expect(actions.getByRole('button')).toHaveCount(1);
      await expect(book).toBeVisible();
      const bookBox = await book.boundingBox();
      if (!bookBox) throw new Error('not drawn');
      expect(Math.round(bookBox.height)).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: `test-results/layout-screens/reading-ahead-book-1180-${scheme}.png`, fullPage: true });

      // Book mode: the breakwater's own text in place of its rows, never the jetty's.
      await book.click();
      await expect(book).toHaveAttribute('aria-pressed', 'true');
      const text = page.getByRole('region', { name: 'From the book', exact: true });
      await expect(text.getByText(/The gap silts a little more each winter/)).toBeVisible();
      await expect(text.getByText(/The fourth mooring ring is new iron/)).toHaveCount(0);
      await expect(page.getByText('Two oars wide. The tide runs hard through it on the ebb.')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/reading-ahead-book-on-1180-${scheme}.png`, fullPage: true });

      // A second tap brings the rows back.
      await book.click();
      await expect(book).toHaveAttribute('aria-pressed', 'false');
      await expect(text).toHaveCount(0);
      await expect(page.getByText('Two oars wide. The tide runs hard through it on the ebb.')).toBeVisible();
    });
  });
}
