// The one pop-up of a thing on the new Player tab (#1836; docs/specs/player-tab.md, PLT3; page 99, 99-P18, P21, Q10, Q11;
// page 100, 100-P26, Q26), the app's own screen on the layout page (`?new=player&p1=spells&left=popup|popuplong`,
// src/testing/layoutPlayerLeft.ts), in light and dark. In plain words:
//   1. A weapon: the grip switch the whole width with the side in use filled, then its two rolls (side by side; on a phone
//      one under the other), its words, then the foot: Put away, Give and Drop fill it in equal parts (#2321).
//   2. A bow has its arrows as the switch, a rod its charges, each with its own button at the right of what is left.
//   3. An item: what is left at the left and its own button at the right of one line, under the name; Give and Drop.
//   4. Long names, 999 and 0, and larger text keep inside the screen.
//   5. A pop-up opened from it keeps its own form: on a phone the warning is a card, with its sides clear of the screen's
//      edges, and the one Give sheet rises from the foot as it does everywhere.
//   6. A pinned item's star is the accent red with no ground; unpinned, it is a muted outline.
//   7. What a rule or the GM says of a thing is in it (`p1=unlit&left=notes|noteslong`): a weapon the class may not use
//      says so with the warning sign, what it inflicts, and each roll's own note under that roll; a thing not identified
//      says what the character notices, and nothing of what it is.
//   8. A burning light with words in the book has the open book between its star and its ✕ (`left=rule|rulelong`, #2463):
//      the words open as a card over it, and closing them goes back to it, with the focus on the book.
//   Each: 44 px targets, no sideways scroll, nothing cut, axe clean. Pictures go to test-results/layout-screens (1836-*).
// The spell's and the ability's (99-P19, P20) are playerPageLeft.spec.ts's and spell-sheet.spec.ts's.
import { expect, type Locator, type Page } from '@playwright/test';
import { FORK_RULE, NOTED, NOTICED } from '../../src/testing/layoutPlayerLeft.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, PINNED_STAR, pinStarLook, waitForSettled } from './checks.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, left: 'popup' | 'popuplong' | 'notes' | 'noteslong' | 'rule' | 'rulelong') {
  const noted = left === 'notes' || left === 'noteslong';
  const ruled = left === 'rule' || left === 'rulelong';
  await page.goto(`/layout.html?as=player&new=player&p1=${noted ? 'unlit' : 'spells'}&left=${left}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(ruled ? page.locator('.player-tiles__light') : page.locator('.player-page .hand-row').filter({ hasText: noted ? NOTED[left].ring : 'Bog spikes' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** Opens a thing's pop-up from its tile or its row. */
async function openThing(page: Page, name: string): Promise<Locator> {
  await page.locator('.player-page :is(.weapon-tile, .hand-row__open)').filter({ hasText: name }).first().click();
  const popup = page.getByRole('dialog', { name });
  await expect(popup).toBeVisible();
  await waitForSettled(page, 'the pop-up');
  return popup;
}
async function close(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};

/** Every button is a 44 px target inside the pop-up, nothing goes sideways, and the page's checks find nothing. */
async function sound(page: Page, popup: Locator) {
  const edge = await box(popup);
  for (const button of await allOf(popup.getByRole('button'), { atLeast: 3 })) {
    const b = await box(button);
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(b.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(b.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(b.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(b.right, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.right + 0.5);
  }
  expect(await popup.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the pop-up').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** What is left and the thing's own button stand on one line, the button at the right end. */
async function oneLine(popup: Locator) {
  const [line, left, act] = [await box(popup.locator('.thing-popup__now')), await box(popup.locator('.thing-popup__left')), await box(popup.locator('.thing-popup__now button'))];
  expect(left.right).toBeLessThanOrEqual(act.x);
  expect(Math.abs(act.right - line.right)).toBeLessThanOrEqual(1);
  expect(Math.abs((left.y + left.bottom) / 2 - (act.y + act.bottom) / 2)).toBeLessThanOrEqual(2);
}

/** The foot's buttons fill it at every width: equal parts of one row, or a list where the words don't fit (#2321). */
async function footStands(popup: Locator) {
  const buttons = await allOf(popup.locator('.thing-popup__foot button'), { atLeast: 2 });
  const [foot, first, last] = [await box(popup.locator('.thing-popup__foot')), await box(buttons[0]!), await box(buttons.at(-1)!)];
  expect(Math.abs(last.right - foot.right)).toBeLessThanOrEqual(1);
  expect(Math.abs(first.x - foot.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(first.width - last.width), 'equal parts').toBeLessThanOrEqual(1);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`the one pop-up of a thing (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1836-${name}-${at}.png` });

      // Purpose 1: a weapon with two grips (99-P18, Q10).
      test('a weapon: its grips, its rolls, its words, three buttons', async ({ page }) => {
        await openPage(page, 'popup');
        const popup = await openThing(page, 'Reed spear');
        await shot(page, 'P18-weapon');
        const grips = popup.getByRole('group', { name: 'Grip' });
        const [content, row] = [await box(popup.locator('.item-popup__rolls')), await box(grips)];
        expect([Math.round(row.x), Math.round(row.right)]).toEqual([Math.round(content.x), Math.round(content.right)]);
        const fill = (name: string) => grips.getByRole('button', { name, exact: true }).evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
        // The grip in use has the row of choices' raised pill, not a fill of ink (125-10; std-51).
        const pill = await grips.evaluate((el) => {
          const probe = el.appendChild(document.createElement('i'));
          probe.style.color = 'var(--choice-pill)';
          const colour = getComputedStyle(probe).color;
          probe.remove();
          return colour;
        });
        expect(await fill('One hand')).toBe(pill);
        expect(await fill('Two hands, d8')).not.toBe(pill);
        const [hit, damage] = [await box(popup.locator('.item-popup__roll').first()), await box(popup.locator('.item-popup__roll').last())];
        if (phone) expect(damage.y).toBeGreaterThanOrEqual(hit.bottom);
        else {
          expect(Math.round(damage.y)).toBe(Math.round(hit.y));
          expect(damage.x).toBeGreaterThanOrEqual(hit.right);
        }
        await footStands(popup);
        await sound(page, popup);
        await grips.getByRole('button', { name: 'Two hands, d8' }).click();
        await expect(popup.locator('.item-popup__figure').last()).toHaveText('d8 damage');
        expect(await fill('Two hands, d8')).toBe(pill);
        await shot(page, 'P18-two-hands');
      });

      // Purpose 2: a bow's arrows, a rod's charges.
      test('a bow with its arrows, and a rod with charges', async ({ page }) => {
        await openPage(page, 'popup');
        const bow = await openThing(page, 'Heron bow');
        await expect(bow.locator('.thing-popup__left')).toHaveText('Reed arrows ×18');
        await oneLine(bow);
        await shot(page, 'bow');
        await sound(page, bow);
        await close(page);
        const rod = await openThing(page, 'Ember rod');
        await oneLine(rod);
        await shot(page, 'rod');
        await sound(page, rod);
      });

      // Purpose 7: short, then with long names and long words.
      for (const left of ['notes', 'noteslong'] as const) {
        test(`what a rule or the GM says of a thing (${left})`, async ({ page }) => {
          await openPage(page, left);
          const fork = await openThing(page, NOTED[left].fork);
          const warning = fork.getByRole('note').filter({ hasText: `can't use ${NOTED[left].fork}. ${FORK_RULE}` });
          await expect(warning).toBeVisible();
          await expect(warning.locator('svg')).toBeVisible();
          await expect(fork.locator('.item-popup__line').filter({ hasText: /^Inflicts/ })).toHaveText('Inflicts Reed-cut. A shallow cut that stings in the wet.');
          const rolls = fork.locator('.item-popup__roll');
          await expect(rolls).toHaveCount(2);
          await expect(rolls.nth(0).locator('.item-popup__note')).toHaveText(/^\+3 vs /);
          await expect(rolls.nth(1).locator('.item-popup__note')).toHaveText(/^damage \+4 vs /);
          await shot(page, `${left}-weapon`);
          await sound(page, fork);
          await close(page);
          const ring = await openThing(page, NOTED[left].ring);
          await expect(ring.locator('.item-popup__line').filter({ hasText: 'What you notice.' })).toContainText(NOTICED);
          await shot(page, `${left}-unidentified`);
          await sound(page, ring);
        });
      }

      // Purpose 6: the star in the head of a pinned draught (99-P21, Q11), and of a spear in hand that is not pinned (99-P18, Q10).
      test('an item’s pin star: the accent with no ground when pinned, else a muted outline', async ({ page }) => {
        await openPage(page, 'popup');
        const draught = await openThing(page, 'Moss draught');
        await expect.poll(() => pinStarLook(draught.getByRole('button', { name: 'Unpin' }))).toEqual(PINNED_STAR);
        await close(page);
        const spear = await openThing(page, 'Reed spear');
        await expect.poll(() => pinStarLook(spear.getByRole('button', { name: 'Pin to top' }))).toMatchObject({ accent: false, muted: true });
      });

      // Purpose 3: a draught (99-P21, Q11, as 100-P26 and Q26 redraw its button) and a wand.
      test('an item: its count and its button on one line', async ({ page }) => {
        await openPage(page, 'popup');
        const draught = await openThing(page, 'Moss draught');
        await oneLine(draught);
        await footStands(draught);
        await shot(page, 'P26-item');
        await sound(page, draught);
        await close(page);
        const wand = await openThing(page, 'Wand of reeds');
        await oneLine(wand);
        await shot(page, 'P26-wand');
        await sound(page, wand);
      });

      // Purpose 4: long names, 999 and 0, at the app's normal and larger text.
      for (const larger of [false, true]) {
        test(`long names, 999 and 0${larger ? ', larger text' : ''}`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          await openPage(page, 'popuplong');
          const size = larger ? '-larger' : '';
          for (const [name, file] of [['Hooked eel-spear', 'long-weapon'], ['Stoppered flask', 'long-999'], ['Wand of the seven', 'long-0'], ['Heron bow', 'long-bow']] as const) {
            await page.locator('.player-page :is(.weapon-tile, .hand-row__open)').filter({ hasText: name }).first().click();
            const popup = page.getByRole('dialog');
            await expect(popup).toBeVisible();
            await waitForSettled(page, 'the pop-up');
            await shot(page, `${file}${size}`);
            await sound(page, popup);
            await close(page);
          }
        });
      }

      // Purpose 8: the open book of a burning light, between the star and the ✕, and the words it opens: a card over the
      // pop-up on every screen, a phone's too; then with a long name, at the app's normal and larger text.
      for (const [left, larger] of [['rule', false], ['rulelong', false], ['rulelong', true]] as const) {
        test(`the book’s words on a light (${left}${larger ? ', larger text' : ''})`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          await openPage(page, left);
          await page.locator('.player-tiles__light').getByRole('button', { name: /^Storm lantern/ }).click();
          const light = page.getByRole('dialog');
          await expect(light).toBeVisible();
          await waitForSettled(page, 'the light’s pop-up');
          const file = `2463-${left}${larger ? '-larger' : ''}`;
          const [star, book, close] = [await box(light.getByRole('button', { name: 'Pin to top' })), await box(light.getByRole('button', { name: /^Storm lantern.* rule$/ })), await box(light.getByRole('button', { name: 'Close' }))];
          expect(star.right).toBeLessThanOrEqual(book.x);
          expect(book.right).toBeLessThanOrEqual(close.x);
          expect(Math.abs(book.y + book.height / 2 - (close.y + close.height / 2)), 'the book and the ✕ on one line').toBeLessThanOrEqual(2);
          const shots = (name: string) => page.screenshot({ path: `test-results/layout-screens/${file}-${name}-${at}.png` });
          await shots('light');
          await sound(page, light);
          await light.getByRole('button', { name: /rule$/ }).click();
          await expect(page.getByRole('dialog')).toHaveCount(2);
          const rule = page.getByRole('dialog').last();
          await waitForSettled(page, 'the rule');
          await expect(rule).not.toHaveClass(/dialog--sheet/);
          const source = rule.locator('.rule-text__source');
          await expect(source).toHaveText('Lantern road extras, p. 41');
          expect(await source.evaluate((el) => getComputedStyle(el).marginBottom), 'no space of its own under the source').toBe('0px');
          await shots('rule');
          const edge = await box(rule);
          expect(edge.x).toBeGreaterThan(0);
          expect(edge.right).toBeLessThan(size.width);
          expect(edge.bottom).toBeLessThan(size.height);
          expect(await rule.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the rule').toBeLessThanOrEqual(0);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
          await rule.getByRole('button', { name: 'Close' }).click();
          await expect(light).toHaveCount(1);
          await expect(light.getByRole('button', { name: /rule$/ })).toBeFocused();
        });
      }

      // Purpose 5: what opens from it keeps its own form.
      test('the warning stays a card, and Give is the one Give sheet', async ({ page }) => {
        await openPage(page, 'popup');
        const knife = await openThing(page, 'Eel knife');
        await knife.getByRole('button', { name: 'Wield Eel knife' }).click();
        const card = page.getByRole('dialog', { name: 'Put on Eel knife?' });
        await expect(card).toBeVisible();
        await waitForSettled(page, 'the warning');
        await expect(card).not.toHaveClass(/dialog--sheet/);
        await shot(page, 'warning');
        const edge = await box(card);
        expect(edge.x).toBeGreaterThan(0);
        expect(edge.right).toBeLessThan(size.width);
        expect(edge.bottom).toBeLessThan(size.height);
        await sound(page, card);
        await card.getByRole('button', { name: 'Keep things as they are' }).click();
        await close(page);
        const draught = await openThing(page, 'Moss draught');
        await draught.getByRole('button', { name: 'Give Moss draught' }).click();
        const give = page.getByRole('dialog', { name: /Give/ });
        await expect(give).toBeVisible();
        await waitForSettled(page, 'the Give sheet');
        await shot(page, 'give');
        if (phone) expect(Math.round((await box(give)).bottom)).toBe(size.height);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }
}
