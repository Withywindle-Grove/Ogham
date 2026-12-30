// #1121 part A (la-4; page 79, 79-4 G2, approved 2026-12-09): rows of two action buttons moved to the button group,
// measured in a real browser on a phone (375 px) and a landscape tablet (1180 px). The Start over? pop-up's pair is
// checked in creationWorld.spec.ts, where the walk to the review lives. Purposes, in plain words:
//   1. The GM's No and Yes on a player's ask in Waiting for you are one group: one height, one width, one size of
//      words, side by side (read on the Players tab, whose panel stays at every width: the place page has none since
//      #1334, notices-for-the-gm).
//   2. The camp's talk, It worked and It didn't work, is one group across the step's row: one height, one width.
//   3. The notices sheet's lone Next (the first of two notices) and lone Back (the last) fill the foot (std-6, #2321);
//      Back carries its arrow and Next its chevron (#1133 C-29).
//   4. With three notices, the second's Back and Next are equal halves of the foot (one height, one width), and Next
//      pressed from the keyboard, which brings Back in, keeps the focus.
// The notices open from the top row's Notices of the new Player tab (`&new=player`; page 99) at both widths.
// Named pictures go to test-results/layout-screens for sitting C. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const;

type Box = { left: number; right: number; top: number; width: number; height: number };

/** Each button of a group: its words and its box; and the box of the row it fills. */
async function group(where: Locator) {
  return where.evaluate((g) => {
    const box = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height };
    };
    const parent = g.parentElement!;
    const pad = getComputedStyle(parent);
    const row = box(parent);
    // The room the group has: its parent less the padding (a pop-up's foot stands inside the card's).
    return { row: { ...row, width: row.width - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) }, group: box(g), buttons: [...g.children].map((b) => ({ words: (b.textContent ?? '').trim(), size: getComputedStyle(b).fontSize, ...box(b) })) };
  });
}

function oneShape(m: Awaited<ReturnType<typeof group>>, words: string[], at: string) {
  expect(m.buttons.map((b) => b.words), `in order (${at})`).toEqual(words);
  const [a, b] = m.buttons;
  expect(Math.abs(a!.width - b!.width), `one width (${at})`).toBeLessThanOrEqual(1);
  expect(Math.abs(a!.height - b!.height), `one height (${at})`).toBeLessThanOrEqual(1);
  expect(b!.size, `one size of words (${at})`).toBe(a!.size);
  expect(a!.height, `44 px targets (${at})`).toBeGreaterThanOrEqual(44);
  expect(a!.top, `side by side (${at})`).toBe(b!.top);
  expect(b!.left - a!.right, `8 px apart (${at})`).toBeCloseTo(8, 0);
  expect(Math.abs(m.group.width - m.row.width), `the group fills its row (${at})`).toBeLessThanOrEqual(1);
}

/** Where the notices open on the new Player tab: the top row's Notices, on a phone too (99-Q2). */
const noticesOpener = (page: Page) => page.locator('.top-row').getByRole('button', { name: /^Notices/ });

async function openCampaign(page: Page, url: string, name: RegExp) {
  await page.goto(url);
  await page.getByRole('button', { name }).click();
}

for (const size of SIZES) {
  test.describe(`${size.name} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
    });

    test("the GM's No and Yes on a player's ask: one group, Yes at the right", async ({ page }) => {
      await openCampaign(page, '/layout.html?as=gm&placePage=spot&session=running&viewScene=1', /The Drowned Marches/);
      await openTab(page, 'Players');
      const card = page.locator('.request--gm').filter({ hasText: 'Search the hold' });
      await expect(card).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      oneShape(await group(card.locator('.button-group')), ['No', 'Yes'], size.name);
      expect(await layoutProblems(page)).toEqual([]);
      // The card in the middle of the screen, drawn with what stands around it (the phone's bars stay over its edges).
      await card.evaluate((c) => c.scrollIntoView({ block: 'center', inline: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/1121a-yes-no-${size.name}-light.png` });
    });

    test("the camp's talk: It worked and It didn't work, one group across the step", async ({ page }) => {
      await openCampaign(page, '/layout.html?as=gm', /The Reed Camp/);
      const talk = page.locator('.camp__talk');
      await expect(talk.getByRole('button', { name: 'It worked' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      oneShape(await group(talk.locator('.button-group')), ['It worked', 'It didn’t work'], size.name);
      const step = await talk.evaluate((t) => {
        const s = t.closest('.camp__step')!;
        const pad = parseFloat(getComputedStyle(s).paddingRight) || 0;
        return { step: s.getBoundingClientRect().right - pad, talk: t.getBoundingClientRect().right };
      });
      expect(Math.abs(step.step - step.talk), 'across the step').toBeLessThanOrEqual(1);
      expect(await layoutProblems(page)).toEqual([]);
      const shot = talk.locator('xpath=ancestor::*[contains(@class, "camp__step")][1]');
      await shot.scrollIntoViewIfNeeded();
      await shot.screenshot({ path: `test-results/layout-screens/1121a-camp-talk-${size.name}-light.png` });
    });

    test('the notices sheet: a lone Next or Back fills the foot', async ({ page }) => {
      await openCampaign(page, '/layout.html?as=player&new=player&p1=finish', /The Storm Lantern Road/);
      await noticesOpener(page).click();
      const sheet = page.getByRole('dialog', { name: 'Notices' });
      const foot = sheet.locator('.dialog__actions');
      await expect(sheet.getByText('1 of 2')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const [words, picture] of [
        ['Next', 'next'],
        ['Back', 'back'],
      ] as const) {
        const m = await foot.evaluate((f, w) => {
          const b = [...f.querySelectorAll('button')].find((x) => (x.textContent ?? '').trim() === w)!;
          const pad = parseFloat(getComputedStyle(f).paddingRight) || 0;
          const [button, row] = [b.getBoundingClientRect(), f.getBoundingClientRect()];
          return { buttons: f.querySelectorAll('button').length, left: button.left, right: button.right, footLeft: row.left + pad, footRight: row.right - pad, icon: !!b.querySelector('svg') };
        }, words);
        expect(m.buttons, `${words} alone (${size.name})`).toBe(1);
        expect(Math.abs(m.footRight - m.right), `${words} reaches the foot's right (${size.name})`).toBeLessThanOrEqual(1);
        expect(Math.abs(m.footLeft - m.left), `${words} reaches the foot's left (${size.name})`).toBeLessThanOrEqual(1);
        expect(m.icon, `Back carries its arrow, Next its chevron (#1133 C-29) (${size.name})`).toBe(true);
        await sheet.screenshot({ path: `test-results/layout-screens/1121a-notices-${picture}-${size.name}-light.png` });
        if (words === 'Next') {
          await sheet.getByRole('button', { name: 'Next' }).click();
          await expect(sheet.getByText('2 of 2')).toBeVisible();
        }
      }
    });

    test('the notices sheet with three: Back and Next together are equal halves of the foot', async ({ page }) => {
      await openCampaign(page, '/layout.html?as=player&new=player&p1=finish', /The Storm Lantern Road/);
      // The page has two notices; a third comes from the player's own Max HP change, sent to the GM through Edit on
      // Your characters (no state of the layout page has three).
      // Your characters is in the Menu: the top row's on a phone, the bar's on a tablet (as layout.spec.ts).
      await page.locator('.top-row').getByRole('button', { name: 'Menu' }).first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Your characters', exact: true }).click();
      await page.getByRole('button', { name: /^Edit/ }).first().click();
      await page.getByRole('button', { name: 'More Max HP' }).click();
      await page.getByRole('button', { name: 'Send to the GM' }).click();
      await page.getByRole('button', { name: 'Back to Brannoch Fenward' }).click();
      await expect(noticesOpener(page)).toHaveAttribute('aria-label', /^Notices, 3 /);
      // The send's toast goes first, so the picture shows the foot, not the toast over it.
      await expect(page.getByText('Sent to your GM.')).toBeHidden({ timeout: 20_000 });
      await noticesOpener(page).click();
      const sheet = page.getByRole('dialog', { name: 'Notices' });
      // Next from the keyboard: WebKit may leave a clicked button unfocused.
      await sheet.getByRole('button', { name: 'Next' }).focus();
      await page.keyboard.press('Enter');
      await expect(sheet.getByText('2 of 3')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      oneShape(await group(sheet.locator('.dialog__actions')), ['Back', 'Next'], size.name);
      await expect(sheet.getByRole('button', { name: 'Next' }), `Next keeps the focus (${size.name})`).toBeFocused();
      expect(await layoutProblems(page)).toEqual([]);
      await sheet.screenshot({ path: `test-results/layout-screens/1121a-notices-both-${size.name}-light.png` });
    });
  });
}
