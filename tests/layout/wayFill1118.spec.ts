// Move on's ways take the button fill (#1118; la-1, la-2; page 79, 79-1 D, and 79-6 L2 for the light fill, Linen),
// and what waits for the GM (Notices on the Scene since #1334; the Players tab) puts a made-up item's Approve, Edit
// first and Decline in one group (#1121; la-4; 79-4 G2), read in a real browser at 375 and 1180 px, light and dark.
// Purposes, in plain words:
//   1. Every way button in the GM's Move on is filled with the button fill (Linen in light, Vellum in dark), as every
//      other ordinary button is.
//   2. The made-up item's Approve, Edit first and Decline are one group: one height, one width, side by side, 44 px
//      targets, the group as wide as its row (or the group's list, one under another, where the words don't fit).
//      In the Scene's Notices pop-up (on a phone from its top row, #1336) and on the Players tab, where
//      the panel spans the page, it is one row at 1180 where it fits (79-4 G2), and on a phone it is the list.
//   3. After Edit first, the group holds Approve and Decline, still one group of one height and one width.
//   4. Neither screen scrolls sideways, and axe finds no serious problem.
// Named pictures go to test-results/layout-screens for sitting C. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const;

const ITEM_GROUP = 'Lantern of the drowned ferryman for Wren of the Lantern Wardens';

/** The place page with the made-up item waiting; opens Notices and gives the item's group in it (#1334). */
async function openNotices(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&session=running&madeUp=1');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
  return page.getByRole('dialog', { name: 'Notices' }).getByRole('group', { name: ITEM_GROUP });
}

/** The button fill as the browser writes it, and the fill of each element the locator finds. */
async function fillsOf(page: Page, where: Locator) {
  const buttonFill = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--button-fill)';
    document.body.appendChild(probe);
    const fill = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return fill;
  });
  const found = await where.evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  return { buttonFill, found };
}

/**
 * Waits until the group holds still: its look (row or list) and every button's box the same across four frames. The
 * waiting card is drawn apart and then moved into Notices; a move is no draw, so only the group's ResizeObserver sees
 * it, and the group picks the row or the list in the frame after (#1466). Until then it shows the row, and a box read
 * then is the row's. Four frames, not two: a probe queued before the group's own measure can run ahead of it.
 */
async function groupSteady(group: Locator) {
  await expect
    .poll(
      () =>
        group.evaluate(
          (g) =>
            new Promise<boolean>((done) => {
              const look = () => g.className + [...g.children].map((b) => JSON.stringify(b.getBoundingClientRect())).join();
              const before = look();
              let frames = 0;
              const step = () => (++frames >= 4 ? done(look() === before) : requestAnimationFrame(step));
              requestAnimationFrame(step);
            }),
        ),
      { message: 'the button group holds still' },
    )
    .toBe(true);
}

/**
 * Checks the made-up item's buttons are one group with these words: one width, one height, 44 px targets, side by
 * side unless the group is its list, the group as wide as its row. Returns whether the group stands as its list.
 */
async function checkGroup(page: Page, actions: Locator, words: string[]): Promise<boolean> {
  await expect(actions).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await groupSteady(actions.locator('.button-group'));
  const m = await actions.locator('.button-group').evaluate((g) => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height };
    };
    return { row: box(g.parentElement!), group: box(g), list: g.classList.contains('button-group--list'), buttons: [...g.children].map((b) => ({ words: (b.textContent ?? '').trim(), ...box(b) })) };
  });
  expect(m.buttons.map((b) => b.words)).toEqual(words);
  const [first] = m.buttons;
  for (const b of m.buttons) {
    expect(Math.abs(b.width - first!.width), `one width: ${b.words}`).toBeLessThanOrEqual(1);
    expect(Math.abs(b.height - first!.height), `one height: ${b.words}`).toBeLessThanOrEqual(1);
    expect(b.height, `44 px target: ${b.words}`).toBeGreaterThanOrEqual(44);
    if (!m.list) expect(b.top, `side by side: ${b.words}`).toBe(first!.top);
  }
  expect(Math.abs(m.group.width - m.row.width), 'the group fills its row').toBeLessThanOrEqual(1);
  return m.list;
}

/**
 * The edit mark stands beside "Edit first", never over it. Both boxes are read in one call, from one layout: two
 * separate reads can straddle the group's flip from the row to the list, and then the mark is read in the row and the
 * button a row lower (#1466).
 */
async function checkEditMark(actions: Locator) {
  await groupSteady(actions.locator('.button-group'));
  const { icon, button } = await actions.getByRole('button', { name: 'Edit first' }).evaluate((b) => {
    const marks = b.querySelectorAll('svg');
    if (marks.length !== 1) throw new Error(`Edit first has ${marks.length} marks, not one`);
    const svg = marks[0]!;
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { y: r.top, height: r.height };
    };
    return { icon: box(svg), button: box(b) };
  });
  expect(icon.y + icon.height, 'the mark reaches below the middle of its button').toBeGreaterThan(button.y + button.height / 2);
}

async function checkPageAndShoot(page: Page, actions: Locator, picture: string) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await actions.evaluate((a) => a.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `test-results/layout-screens/${picture}.png` });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} px, ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose 1 and 4: every way button carries the button fill; the page passes the checks.
      test('Move on: every way button has the button fill', async ({ page }) => {
        await page.goto('/layout.html?moveOn=gm');
        const dialog = page.getByRole('dialog', { name: 'Move on: From the jetty, where to?' });
        await dialog.waitFor();
        await page.evaluate(() => document.fonts.ready);
        const { buttonFill, found } = await fillsOf(page, dialog.locator('.way-button'));
        expect(buttonFill).not.toBe('rgba(0, 0, 0, 0)');
        expect(found.length).toBeGreaterThan(1);
        for (const fill of found) expect(fill).toBe(buttonFill);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1118-way-fill-${size.name}-${scheme}.png` });
      });

      // Purpose 2 and 4: the made-up item's three buttons are one group in the Scene's Notices (#1334), the list on a phone.
      test("Notices: a made-up item's Approve, Edit first and Decline are one group, the list on a phone", async ({ page }) => {
        const actions = await openNotices(page);
        // On a phone the group ends as the list: wait for it, so no read lands on the row it shows first (#1466).
        if (size.width === 375) await expect(actions.locator('.button-group')).toHaveClass(/button-group--list/);
        const list = await checkGroup(page, actions, ['Approve', 'Edit first', 'Decline']);
        if (size.width === 375) expect(list, 'the list in Notices on a phone').toBe(true);
        await checkEditMark(actions);
        await checkPageAndShoot(page, actions, `1121-made-up-group-${size.name}-${scheme}`);
      });

      // Purpose 2 and 4: on the Players tab the panel spans the page, so at 1180 the group is one row (79-4 G2); on a
      // phone it is the list.
      test("Players tab: a made-up item's Approve, Edit first and Decline are one group, one row where it fits, the list on a phone", async ({ page }) => {
        await page.goto('/layout.html?as=gm&madeUp=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Players');
        const actions = page.getByRole('group', { name: ITEM_GROUP });
        // On a phone the group ends as the list: wait for it, so no read lands on a row shown first (#1466).
        if (size.width === 375) await expect(actions.locator('.button-group')).toHaveClass(/button-group--list/);
        const list = await checkGroup(page, actions, ['Approve', 'Edit first', 'Decline']);
        if (size.width >= 1180) expect(list, 'one row on the Players tab at 1180').toBe(false);
        if (size.width === 375) expect(list, 'the list on the Players tab on a phone').toBe(true);
        await checkEditMark(actions);
        await checkPageAndShoot(page, actions, `GmCampaign-1121-made-up-group-${size.name}-${scheme}`);
      });

      // Purpose 3 and 4: after Edit first the group holds Approve and Decline, still one group.
      test("Notices: after Edit first, Approve and Decline stay one group", async ({ page }) => {
        const actions = await openNotices(page);
        await actions.getByRole('button', { name: 'Edit first' }).click();
        await expect(page.getByRole('group', { name: 'Edit Lantern of the drowned ferryman' })).toBeVisible();
        await checkGroup(page, actions, ['Approve', 'Decline']);
        await checkPageAndShoot(page, actions, `1121-made-up-edit-first-${size.name}-${scheme}`);
      });
    });
  }
}
