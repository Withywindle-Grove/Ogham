// The picture pass's fixes of notices-for-the-gm (review of c6ad5cef, P1, P2, the counted nits) and the pictures it
// could not find, on the layout page at 1180 and 375, light. What it checks, in plain words:
//   * the player's urgent item "Your torch goes out next turn" (92-11, 92-P4; `torch=low`): its title in the heading face
//     at the label size, "Torches left: 2" under it, Light another the card's whole width;
//   * the player's weather roll (92-11): Enter roll one plain button with the dice, the card's whole width, no accent;
//   * the GM's light card with Got it (92-5; `lights=low`);
//   * the GM's Urgent with the rest card (Rest is due, Answer), after Next turn on The Weary Causeway;
//   * "Nothing waits for you." (92-4) from the GM's Notices with nothing slow waiting, where the layout page has it;
//   * at 375 the pop-up is in the page's colour (92-P1, 92-P4), and a made-up item of 999 coins (`madeUp=999`) and long
//     names wrap with nothing scrolling sideways;
//   * every button 44 px, and axe finds no serious problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { stepTile } from './gmTiles.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openPlayer(page: Page, flags: string, campaign: RegExp) {
  await page.goto(`/layout.html?as=player&${flags}`);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

async function openGm(page: Page, flags: string, campaign: RegExp) {
  await page.goto(`/layout.html?as=gm&${flags}`);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

const door = (page: Page, name: 'Urgent' | 'Notices') => page.getByRole('button', { name: new RegExp(`^${name}, [1-9]\\d* waiting$`) }).first();

/** The item's inner width (its box less its padding) and the button's width. */
async function widths(item: Locator, button: Locator) {
  const inner = await item.evaluate((el) => {
    const s = getComputedStyle(el);
    return el.getBoundingClientRect().width - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  });
  return { inner, button: (await button.boundingBox())!.width };
}

/** The colour a token resolves to on this page. */
const colourOf = (page: Page, token: string) =>
  page.evaluate((t) => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = `var(${t})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return colour;
  }, token);

for (const size of SIZES) {
  test.describe(`notices pictures (${size.width} px, light)`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, colorScheme: 'light' });

    // Purpose (P2; 92-11, 92-P4): the light going out next turn is the player's urgent item, its title in the heading
    // face at the label size, the spare torches under it, Light another the card's whole width.
    test('the player’s torch going out next turn', async ({ page }) => {
      await openPlayer(page, 'torch=low', /The Weary Causeway/);
      await door(page, 'Urgent').click();
      const pop = page.getByRole('dialog', { name: 'Urgent' });
      const item = pop.getByRole('region', { name: 'Your light' });
      const title = item.locator('.player-urgent__title');
      await expect(title).toHaveText('Your torch goes out next turn');
      await expect(item.getByText('Torches left: 2')).toBeVisible();
      const face = await title.evaluate((el) => {
        const probe = document.createElement('span');
        probe.style.fontFamily = 'var(--font-heading)';
        probe.style.fontSize = 'var(--text-label)';
        // In the pop-up, not the page's body: the pop-up has the typefaces of the page it opens from (#2455).
        el.parentElement!.append(probe);
        const want = getComputedStyle(probe);
        const out = { family: getComputedStyle(el).fontFamily === want.fontFamily, size: getComputedStyle(el).fontSize === want.fontSize };
        probe.remove();
        return out;
      });
      expect(face).toEqual({ family: true, size: true });
      const light = item.getByRole('button', { name: 'Light another' });
      await expect(light).not.toHaveClass(/button-primary/);
      const w = await widths(item, light);
      expect(Math.abs(w.button - w.inner)).toBeLessThanOrEqual(1);
      expect((await light.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      if (size.name === 'phone') expect(await pop.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await colourOf(page, '--page'));
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf2-92-11-going-out-${size.width}-light.png` });
    });

    // Purpose (P1; 92-11; #2452): the weather roll's Enter roll is one plain button with the dice, beside the field on one
    // row where both fit, inside the card.
    test('the player’s weather roll: Enter roll plain, inside the card', async ({ page }) => {
      await openPlayer(page, '', /The Wet Road/);
      await door(page, 'Urgent').click();
      const item = page.getByRole('dialog', { name: 'Urgent' }).getByRole('region', { name: 'The GM asks' });
      await expect(item.getByLabel(/^Roll 1d6 for the weather/)).toBeVisible();
      const enter = item.getByRole('button', { name: 'Enter roll' });
      await expect(enter).not.toHaveClass(/button-primary/);
      await expect(enter.locator('svg')).toBeVisible();
      expect((await enter.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      const w = await widths(item, enter);
      expect(w.button).toBeLessThanOrEqual(w.inner + 1);
      await expect(page.getByRole('dialog', { name: 'Urgent' }).locator('.button-primary')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf2-92-11-roll-${size.width}-light.png` });
    });

    // Purpose (92-5): the GM's light card, "… goes out next turn", with Got it, 44 px.
    test('the GM’s light card with Got it', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running&lights=low', /The Drowned Marches of the Lantern Coast/);
      await door(page, 'Urgent').click();
      const pop = page.getByRole('dialog', { name: 'Urgent' });
      const got = pop.getByRole('button', { name: /^Got it, Rushlight/ });
      await expect(got).toBeVisible();
      expect((await got.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf2-92-5-light-card-${size.width}-light.png` });
    });

    // Purpose (92-5): the rest due waits behind the "!" as its card, "Rest is due", with Answer.
    test('the GM’s Urgent with the rest card', async ({ page }) => {
      await openGm(page, '', /The Weary Causeway/);
      await (await stepTile(page)).click();
      await door(page, 'Urgent').click();
      const pop = page.getByRole('dialog', { name: 'Urgent' });
      const answer = pop.getByRole('button', { name: 'Answer, Rest is due' });
      await expect(answer).toBeVisible();
      expect((await answer.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf2-92-5-rest-card-${size.width}-light.png` });
    });

    // Purpose (92-4): with nothing slow waiting, Notices says "Nothing waits for you.".
    test('Notices with nothing waiting', async ({ page }) => {
      await openGm(page, '', /The Weary Causeway/);
      await page.getByRole('button', { name: 'Notices', exact: true }).first().click();
      await expect(page.getByRole('dialog', { name: 'Nothing waits for you.' })).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf2-92-4-nothing-waits-${size.width}-light.png` });
    });

    // Purpose (spec story 47; 92-P1): a made-up item of 999 coins and long names wrap inside Notices; nothing scrolls
    // sideways.
    test('Notices with an item of 999 coins', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running&madeUp=999&asks=long', /The Drowned Marches of the Lantern Coast/);
      await door(page, 'Notices').click();
      const pop = page.getByRole('dialog', { name: 'Notices' });
      const ask = pop.getByText(/\b999\b/).first();
      await expect(ask).toBeVisible();
      await ask.scrollIntoViewIfNeeded();
      // Nit 5: no rule of the made thing's row runs under its buttons, and a request has no box of its own.
      expect(await pop.locator('.waiting-pop__item .pack__item').first().evaluate((el) => getComputedStyle(el).borderBottomStyle)).toBe('none');
      expect(await pop.locator('.waiting-pop__item .request').first().evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('none');
      if (size.name === 'phone') expect(await pop.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await colourOf(page, '--page'));
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/nfg-rf2-999-coins-${size.width}-light.png` });
    });
  });
}
