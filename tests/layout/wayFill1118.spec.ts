// What waits for the GM (Notices on the Scene since #1334; the Players tab) puts a made-up item's Edit, Send back
// and Approve in one group (#1121; la-4; 79-4 G2; since MG-3, #1033, 92-2's words and order), read in a real browser
// at 375 and 1180 px, light and dark.
// Purposes, in plain words (1, the fill of the way buttons, went with the buttons: #1693):
//   2. The made-up item's Edit, Send back and Approve are one group: one height, one width, side by side, 44 px
//      targets, the group as wide as its row (or the group's list, one under another, where the words don't fit).
//      In the Scene's Notices pop-up (on a phone from its top row, #1336) and on the Players tab, where
//      the panel spans the page, it is one row at 1180 where it fits (79-4 G2), and on a phone it is the list.
//   3. Edit opens the GM's sheet for the made thing (85-D2) with the form; its Send back and Approve are the foot's
//      equal parts, of one height and one width (#2321).
//   4. Neither screen scrolls sideways, and axe finds no serious problem.
//   5. As its card moves into Notices, the group is never a cut row for a moment (#1488).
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
 * side unless the group is its list, the group as wide as its row. A pop-up's foot (#2321) is its own `group`. Returns
 * whether the group stands as its list.
 */
async function checkGroup(page: Page, actions: Locator, words: string[], group = actions.locator('.button-group')): Promise<boolean> {
  await expect(actions).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await groupSteady(group);
  const m = await group.evaluate((g) => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height };
    };
    const around = getComputedStyle(g.parentElement!);
    const row = { width: g.parentElement!.clientWidth - parseFloat(around.paddingLeft) - parseFloat(around.paddingRight) };
    const list = g.classList.contains('button-group--list') || g.classList.contains('dialog__actions--stacked');
    return { row, group: box(g), list, buttons: [...g.children].map((b) => ({ words: (b.textContent ?? '').trim(), ...box(b) })) };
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
 * The edit mark stands beside "Edit", never over it. The icon and the button are read in one frame: two separate reads
 * could straddle the group's flip from the row to the list (#1466; the card moves into the pop-up, and the group
 * measures a frame later), and WebKit read the icon about 40 px above its button (PR 1405's layout run 50599931822).
 * The check waits for the group to hold still, and the button must hold exactly one mark.
 */
async function checkEditMark(actions: Locator) {
  await groupSteady(actions.locator('.button-group'));
  const edit = actions.getByRole('button', { name: 'Edit' });
  await expect
    .poll(
      () =>
        edit.evaluate((b) => {
          const marks = b.querySelectorAll('svg');
          if (marks.length !== 1) throw new Error(`Edit has ${marks.length} marks, not one`);
          const icon = marks[0]!.getBoundingClientRect();
          const button = b.getBoundingClientRect();
          return icon.bottom - (button.top + button.height / 2);
        }),
      { message: "the edit mark's foot is below the button's middle" },
    )
    .toBeGreaterThan(0);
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

      // Purpose 2 and 4: the made-up item's three buttons are one group in the Scene's Notices (#1334).
      test("Notices: a made-up item's Edit, Send back and Approve are one group", async ({ page }) => {
        const actions = await openNotices(page);
        await checkGroup(page, actions, ['Edit', 'Send back', 'Approve']);
        await checkEditMark(actions);
        await checkPageAndShoot(page, actions, `1121-made-up-group-${size.name}-${scheme}`);
      });

      // Purpose 5: no frame the browser draws shows the group as a row with cut words, from the tap on Notices on.
      test('Notices: the group is never a cut row for a moment', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&madeUp=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        const notices = page.getByRole('button', { name: /^Notices, \d+ waiting$/ });
        await expect(notices).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate((name) => {
          const seen: string[] = [];
          (window as unknown as { seen: string[] }).seen = seen;
          const look = () => {
            const buttons = [...document.querySelectorAll<HTMLElement>(`[role="dialog"] [role="group"][aria-label="${name}"] .button-group > button`)];
            if (buttons.length > 0) seen.push(buttons.some((b) => b.scrollWidth > b.clientWidth + 1) ? 'cut' : 'whole');
            requestAnimationFrame(look);
          };
          requestAnimationFrame(look);
        }, ITEM_GROUP);
        await notices.click();
        const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
        await expect.poll(async () => (await seen()).length).toBeGreaterThan(5);
        expect((await seen()).filter((look) => look === 'cut')).toEqual([]);
      });

      // Purpose 2 and 4: on the Players tab the panel spans the page, so at 1180 the group is one row (79-4 G2).
      test("Players tab: a made-up item's Edit, Send back and Approve are one group, one row where it fits", async ({ page }) => {
        await page.goto('/layout.html?as=gm&madeUp=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Players');
        const actions = page.getByRole('group', { name: ITEM_GROUP });
        const list = await checkGroup(page, actions, ['Edit', 'Send back', 'Approve']);
        if (size.width >= 1180) expect(list, 'one row on the Players tab at 1180').toBe(false);
        await checkEditMark(actions);
        await checkPageAndShoot(page, actions, `GmCampaign-1121-made-up-group-${size.name}-${scheme}`);
      });

      // Purpose 3 and 4: Edit opens the sheet with the form; its Send back and Approve are equal parts of its foot (#2321).
      test("Notices: Edit opens the made thing's sheet, its Send back and Approve equal parts of the foot", async ({ page }) => {
        const actions = await openNotices(page);
        await actions.getByRole('button', { name: 'Edit' }).click();
        const sheet = page.getByRole('dialog', { name: 'Lantern of the drowned ferryman' });
        await expect(sheet.getByLabel('Name')).toBeVisible();
        const foot = sheet.locator('.dialog__actions');
        await checkGroup(page, foot, ['Send back', 'Approve'], foot);
        await checkPageAndShoot(page, foot, `1121-made-up-edit-${size.name}-${scheme}`);
      });
    });
  }
}
