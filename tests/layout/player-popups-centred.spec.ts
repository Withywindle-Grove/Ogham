// The Player tab's pop-ups on a tablet, centred and fitted to their content (row fb-7 of
// docs/plans/dec-player-popups-centred.md; rulings fb7-1 to fb7-6, 2026-11-20; page 31, frames FB7b to FB7h, approved
// 2026-11-20), on the shared stand-in character's new page (layout.html?as=player&new=player&p1=1; page 99, approved
// 2026-12-22). A skill, a trait and an ability open in the book there, which has its own size. Purposes, in plain words:
//   1. On a tablet held sideways, a pop-up opened from the head, from the left column, from the right column and from
//      the keyboard has its middle at the screen's middle, across and down (± 1 px).
//   2. A pop-up opened from inside another on the tab is centred too.
//   3. A pop-up that holds little is 440 px wide; one with a long line is 720 px and its lines wrap; one in between is
//      as wide as its longest line; none is under 440 or over 720, but Hit points, which is no wider than its content
//      (under 440) and centred; Max hit points too.
//   4. A pop-up's width does not change when something in it is tapped (a weapon's Give, its other stance), nor Notes'
//      when a long note is written (the scope check of 2026-11-20, Francis: "B").
//   5. At 1024 × 768 and on a tablet held upright (820 × 1180) a pop-up is centred and keeps the screen's margins.
//   6. On a phone (375 px) the sheet is at the bottom, the screen's width, as before.
//   7. On a screen outside the tab (the Pack tab) a Sheet is centred and fitted too (pw-1: the rule on every screen).
//   8. In dark mode a pop-up is centred and fitted the same way.
// (Purpose 9, the players' travel pop-up, left with the pop-up: the scene loop's review, fix line 3, PR 1056.)
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';

async function openPlayer(page: Page, width: number, height: number, p1 = '1') {
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&new=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(scoreTile(page)).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

/** The pop-up's box, and the screen's size. */
async function boxOf(dialog: Locator) {
  await expect(dialog).toBeVisible();
  // The phone's sheet slides up (200 ms): measured once it has come to rest.
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  return dialog.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height, screenWidth: window.innerWidth, screenHeight: window.innerHeight };
  });
}

async function expectCentred(dialog: Locator, what: string) {
  const b = await boxOf(dialog);
  expect(Math.abs((b.left + b.right) / 2 - b.screenWidth / 2), `${what}: its middle across`).toBeLessThanOrEqual(1);
  expect(Math.abs((b.top + b.bottom) / 2 - b.screenHeight / 2), `${what}: its middle down`).toBeLessThanOrEqual(1);
  await expect(dialog, `${what}: never placed beside its button`).not.toHaveClass(/dialog--anchored/);
  return b;
}

/** A score's tile in the right column: its pop-up says where the figure comes from. */
const scoreTile = (page: Page) => page.getByRole('button', { name: /^Muscle .*: where it comes from$/ });

/** The status Soaked, set by Brannoch of the long name (`p1=messy`): its longest line is between the least and the most. */
const soaked = (page: Page) => page.getByRole('button', { name: /^Soaked.*Details$/ }).first();

test.describe('on a tablet held sideways (1180 × 820)', () => {
  test.beforeEach(async ({ page }) => {
    await openPlayer(page, 1180, 820);
  });

  test('a pop-up from the head, the left column, the right column and the keyboard is centred', async ({ page }) => {
    // The head: a status ring.
    await page.getByRole('button', { name: /^Chilled, .*Details$/ }).first().click();
    await expectCentred(page.getByRole('dialog', { name: 'Chilled' }), 'a status, from the head');
    await page.keyboard.press('Escape');

    // The left column: the weapon in hand.
    await page.getByRole('button', { name: /^Reed spear/ }).first().click();
    await expectCentred(page.getByRole('dialog', { name: 'Reed spear' }), 'the weapon in hand, from the left column');
    await page.keyboard.press('Escape');

    // The right column: a score's tile.
    const tile = scoreTile(page);
    await tile.click();
    await expectCentred(page.getByRole('dialog', { name: 'Muscle' }), 'a score, from the right column');
    await page.keyboard.press('Escape');

    // From the keyboard, after a tap elsewhere on the page (the last tap used to win over the focus).
    await page.getByRole('region', { name: 'Vitals' }).click({ position: { x: 4, y: 4 } });
    await tile.focus();
    await page.keyboard.press('Enter');
    await expectCentred(page.getByRole('dialog', { name: 'Muscle' }), 'a score, from the keyboard');
  });

  test('a pop-up that holds little is 440 px; Hit points keeps its own width under 440, centred', async ({ page }) => {
    await page.getByRole('button', { name: /^Chilled, .*Details$/ }).first().click();
    const status = await expectCentred(page.getByRole('dialog', { name: 'Chilled' }), 'a status');
    expect(status.width, 'a status, little in it: 440').toBeCloseTo(440, 0);
    await page.screenshot({ path: 'test-results/layout-screens/fb7-status-1180.png' });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Hit points 11 of 16\. Type a value$/ }).click();
    const hp = await expectCentred(page.getByRole('dialog', { name: 'Hit points' }), 'Hit points');
    expect(hp.width, 'Hit points no wider than its content').toBeLessThan(440);
    await page.screenshot({ path: 'test-results/layout-screens/fb7-hit-points-1180.png' });
  });

  test("a pop-up's width does not change when a row in it is tapped", async ({ page }) => {
    // The weapon in hand: Give to opened over it and closed again leaves it as wide as it was.
    await page.getByRole('button', { name: /^Reed spear/ }).first().click();
    const spear = page.getByRole('dialog', { name: 'Reed spear' });
    const spearBefore = await expectCentred(spear, 'the weapon in hand');
    await spear.getByRole('button', { name: /^Give / }).click();
    await expect(page.getByRole('dialog')).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    const spearAfter = await boxOf(spear);
    expect(spearAfter.width, 'the weapon in hand, Give tapped').toBeCloseTo(spearBefore.width, 0);
    expect(spearAfter.left).toBeCloseTo(spearBefore.left, 0);
  });

  test('Notes keeps its width when a long note is written', async ({ page }) => {
    // The scope check of 2026-11-20 (Francis: "B"): adding a note never widens the pop-up. Its 720 px was of the old
    // list of notes; the new page opens the Scene's Notes, one writing box (97-G7).
    for (const name of ['Rules', 'Notes']) await page.locator('.page-groups').getByRole('button', { name, exact: true }).click();
    const notes = page.getByRole('dialog', { name: 'Notes' });
    const empty = await expectCentred(notes, 'Notes, empty');
    await notes.getByLabel('Your notes').fill('The lantern goes out if it is carried over running water: ask before the ford, and again before the weir.');
    const written = await expectCentred(notes, 'Notes, a long note written');
    expect(written.width, 'Notes, a long note written: as wide as before').toBeCloseTo(empty.width, 0);
    await page.screenshot({ path: 'test-results/layout-screens/fb7-notes-1180.png' });
  });
});

test.describe('on other characters (1180 × 820)', () => {
  test('a pop-up opened from inside another is centred too', async ({ page }) => {
    await openPlayer(page, 1180, 820, '1&partyXp=1&lastShare=1');
    await page.getByRole('button', { name: /: open Experience$/ }).click();
    const first = page.getByRole('dialog', { name: 'Experience' });
    await expectCentred(first, 'Experience');
    await first.getByRole('button', { name: /^Your share/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(2);
    await expectCentred(page.getByRole('dialog').last(), 'your share, from Experience');
  });

  test("a pop-up's width does not change when a stance in it is tapped", async ({ page }) => {
    // A weapon with two stances: the switch changes its figures, not its width (ptb-27).
    await openPlayer(page, 1180, 820, 'icons');
    await page.getByRole('button', { name: /^Bog-ox horns/ }).first().click();
    const horns = page.getByRole('dialog', { name: 'Bog-ox horns' });
    const hornsBefore = await boxOf(horns);
    await horns.getByRole('button', { name: /^Butt/ }).click();
    await expect(horns).toContainText('d4 damage');
    const hornsAfter = await boxOf(horns);
    expect(hornsAfter.width, 'the horns, the other stance').toBeCloseTo(hornsBefore.width, 0);
    expect(hornsAfter.left).toBeCloseTo(hornsBefore.left, 0);
  });
});

test.describe('fit to content, on characters with longer words (1180 × 820)', () => {
  test('a pop-up with a long name takes the most, 720 px, and its name wraps', async ({ page }) => {
    await openPlayer(page, 1180, 820, 'modes');
    await page.getByRole('button', { name: /^Hand axe of the Seven Cairns/ }).first().click();
    const axe = page.getByRole('dialog').last();
    const a = await expectCentred(axe, 'a weapon with a long name');
    expect(a.width, 'the most: 720').toBeCloseTo(720, 0);
    const title = await axe.locator('.dialog__title').evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
    expect(title, 'its long name wraps at 720').toBeGreaterThan(1.5);
    await page.screenshot({ path: 'test-results/layout-screens/fb7-long-name-1180.png' });
  });

  test('a status with a longer line is between 440 and 720 px, as wide as its longest line', async ({ page }) => {
    await openPlayer(page, 1180, 820, 'messy');
    await soaked(page).click();
    const status = await expectCentred(page.getByRole('dialog', { name: 'Soaked' }), 'a status');
    expect(status.width, 'more than the least').toBeGreaterThan(440);
    expect(status.width, 'less than the most').toBeLessThan(720);
    // As wide as its longest line: the widest thing in it, at its own width, fills the card's content box.
    const fit = await page.getByRole('dialog', { name: 'Soaked' }).evaluate((card) => {
      const cs = getComputedStyle(card);
      const inner = card.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const widest = Math.max(
        ...[...card.children].map((c) => {
          const clone = c.cloneNode(true) as HTMLElement;
          clone.style.cssText = 'position:absolute;inline-size:max-content;visibility:hidden';
          card.appendChild(clone);
          const w = clone.getBoundingClientRect().width;
          clone.remove();
          return w;
        }),
      );
      return { inner, widest };
    });
    expect(Math.abs(fit.inner - fit.widest), `the card's inside ${fit.inner}, its longest line ${fit.widest}`).toBeLessThanOrEqual(1);
    await page.screenshot({ path: 'test-results/layout-screens/fb7-status-between-1180.png' });
  });
});

for (const size of [
  { name: 'a 1024 px tablet', width: 1024, height: 768 },
  { name: 'a tablet held upright', width: 820, height: 1180 },
] as const) {
  test(`on ${size.name} a pop-up is centred and keeps the screen's margins`, async ({ page }) => {
    await openPlayer(page, size.width, size.height);
    await scoreTile(page).click();
    const b = await expectCentred(page.getByRole('dialog', { name: 'Muscle' }), 'a score');
    expect(b.left, 'the left margin').toBeGreaterThanOrEqual(16 - 0.5);
    expect(b.right, 'the right margin').toBeLessThanOrEqual(size.width - 16 + 0.5);
    expect(b.width).toBeGreaterThanOrEqual(440 - 0.5);
    expect(b.width).toBeLessThanOrEqual(720 + 0.5);
    await page.screenshot({ path: `test-results/layout-screens/fb7-score-${size.width}.png` });
  });
}

test('on a phone the sheet is at the bottom, the screen\'s width, as before', async ({ page }) => {
  await openPlayer(page, 375, 812);
  await scoreTile(page).click();
  const dialog = page.getByRole('dialog', { name: 'Muscle' });
  const b = await boxOf(dialog);
  expect(b.left).toBeCloseTo(0, 0);
  expect(b.width).toBeCloseTo(375, 0);
  expect(b.bottom).toBeCloseTo(812, 0);
  await page.screenshot({ path: 'test-results/layout-screens/fb7-score-375.png' });
});

// Purpose (pw-1, loop 6; page 55, 55-5 B): outside the tab too (the Pack tab, a Sheet scope), a card pop-up opens
// centred and fitted on a tablet, never beside its button: the rule is the pop-up part's default on every screen.
test('outside the tab (the Pack tab) a Sheet is centred and fitted too', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/layout.html?as=player');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await page.getByRole('button', { name: /^Quilted coat/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Quilted coat' });
  await expect(dialog).toHaveClass(/dialog--centred/);
  const b = await expectCentred(dialog, 'an item on the Pack tab');
  expect(b.width).toBeGreaterThanOrEqual(439.5);
  expect(b.width).toBeLessThanOrEqual(720.5);
  await page.screenshot({ path: 'test-results/layout-screens/pw-pack-item-1180.png' });
});

test('in dark mode a pop-up is centred and fitted the same way', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await openPlayer(page, 1180, 820, 'messy');
  await soaked(page).click();
  const b = await expectCentred(page.getByRole('dialog', { name: 'Soaked' }), 'a status, dark');
  expect(b.width).toBeGreaterThan(440);
  expect(b.width).toBeLessThan(720);
  await page.screenshot({ path: 'test-results/layout-screens/fb7-status-between-1180-dark.png' });
});

// A fresh page of its own: the stand-in with no most hit points recorded, so the vitals offer "Set max".
test('Max hit points (no most recorded) keeps its own width under 440, centred', async ({ page }) => {
  await openPlayer(page, 1180, 820, '1&maxhp=none');
  await page.getByRole('button', { name: 'Set max' }).click();
  const max = await expectCentred(page.getByRole('dialog', { name: 'Max hit points' }), 'Max hit points');
  expect(max.width, 'Max hit points no wider than its content').toBeLessThan(440);
  await page.screenshot({ path: 'test-results/layout-screens/fb7-max-hit-points-1180.png' });
});
