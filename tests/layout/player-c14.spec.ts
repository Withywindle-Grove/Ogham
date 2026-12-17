// dec-13 C14 (docs/plans/dec-13-the-player-screen.md; ps-2, ps-9, frames P1 and P2 of december/14, approved
// 2026-11-14): the weapon in hand as its own block, on the shared P1-like character (`layout.html?as=player&p1=1`, the
// reed spear in hand) and its messy weapon (`p1=weapon`: a long name, melee and missile, a Grip). Purposes:
//   The weapon in hand is its own bordered block, under armour class and attack and above At hand, outside it.
//   Its name is 20 px and its roll lines' figures 20 px, their small words 14 px (nothing under 14); its name and its
//   Attack are 44 px targets at least.
//   With two buttons (Grip and Attack) they take their own line under the name, at the block's right, 8 px apart (P1);
//   from 600 px the rolls share that line, at its left, each figure on one line (#1174, alternative A).
//   The Grip sheet lists the app's Thrown (#1174); picked, the block shows the missile line alone.
//   A weapon both kinds with no pack grip (`p1=heldthrown`) gets Grip, Held and Thrown, Held showing the melee line.
//   Everything stays inside the block and the page never scrolls sideways, at 375 px (a phone) and 1024 px (a tablet).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf } from './checks.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const;

async function openPlayer(page: Page, p1: string) {
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Weapon in hand' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const fontSize = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

async function staysInside(page: Page) {
  const block = page.locator('.weapon-in-hand');
  const outer = (await block.boundingBox())!;
  for (const inner of await allOf(block.locator('button, .weapon-in-hand__roll'), { atLeast: 1 })) {
    const box = (await inner.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(outer.x - 0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(outer.x + outer.width + 0.5);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

for (const size of SIZES) {
  test(`the weapon in hand is its own block above At hand (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page, '1');
    const region = page.getByRole('region', { name: 'Weapon in hand' });
    const block = region.locator('.weapon-in-hand');
    await expect(block).toHaveCount(1);
    expect(await block.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('solid');

    // Under armour class and attack, above At hand (which no longer lists the spear).
    const [vitals, mine, atHand] = await Promise.all([page.getByRole('region', { name: 'Vitals' }).boundingBox(), region.boundingBox(), page.getByRole('region', { name: 'At hand' }).boundingBox()]);
    expect(mine!.y).toBeGreaterThanOrEqual(vitals!.y + vitals!.height - 0.5);
    expect(atHand!.y).toBeGreaterThanOrEqual(mine!.y + mine!.height - 0.5);
    await expect(page.getByRole('region', { name: 'At hand' }).getByRole('button', { name: /^Reed spear/ })).toHaveCount(0);

    // The type: the name and the figures 20 px, the small words 14 px.
    expect(await fontSize(page, '.weapon-in-hand .pack__name')).toBeCloseTo(20, 0);
    expect(await fontSize(page, '.weapon-in-hand__figure')).toBeCloseTo(20, 0);
    expect(await fontSize(page, '.weapon-in-hand__label')).toBeCloseTo(14, 0);
    await expect(region.locator('.weapon-in-hand__roll')).toHaveText(['d20 +3 to hit', 'd6 damage']);

    // 44 px targets (t44-1): the name (it opens the item's sheet) and Attack.
    for (const target of [region.getByRole('button', { name: /^Reed spear/ }), region.getByRole('button', { name: 'Attack with Reed spear' })]) {
      const box = (await target.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    await staysInside(page);
  });

  test(`a long weapon with a Grip keeps its two buttons together under the name, inside the block (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page, 'weapon');
    const region = page.getByRole('region', { name: 'Weapon in hand' });
    const name = (await region.getByRole('button', { name: /^Hooked eel-spear/ }).boundingBox())!;
    const grip = (await region.getByRole('button', { name: /^Grip/ }).boundingBox())!;
    const attack = (await region.getByRole('button', { name: /^Attack/ }).boundingBox())!;
    const block = (await region.locator('.weapon-in-hand').boundingBox())!;
    // Their own line under the name, at the block's right, 8 px apart, each 44 px.
    expect(grip.y).toBeGreaterThanOrEqual(name.y + name.height - 0.5);
    expect(Math.abs(grip.y - attack.y)).toBeLessThan(1);
    expect(attack.x - (grip.x + grip.width)).toBeGreaterThanOrEqual(8 - 0.5);
    expect(block.x + block.width - (attack.x + attack.width)).toBeLessThan(24);
    for (const b of [grip, attack]) expect(b.height).toBeGreaterThanOrEqual(44);
    // Two kinds, held in one hand: the melee line alone, then the damage (#1174; the app's Thrown grip shows the missile line).
    await expect(region.locator('.weapon-in-hand__roll')).toHaveText([/^d20 \+\d+ to hit$/, '2d4 damage']);
    await expect(region.getByText('In hand, Grip: One hand')).toBeVisible();
    // From 600 px (#1174, alternative A) the rolls share the buttons' line, at their left; a phone keeps them under the buttons.
    const rolls = (await region.locator('.weapon-in-hand__rolls').boundingBox())!;
    if (size.width >= 600) {
      expect(rolls.x + rolls.width).toBeLessThanOrEqual(grip.x + 0.5);
      expect(rolls.y).toBeLessThan(attack.y + attack.height);
      expect(rolls.y + rolls.height).toBeGreaterThan(attack.y);
    } else expect(rolls.y).toBeGreaterThanOrEqual(attack.y + attack.height - 0.5);
    await staysInside(page);
  });

  test(`the Grip sheet lists the app's Thrown; picked, the block shows the missile line alone (${size.name}, ${size.width} px)`, async ({ page }) => {
    // Purpose: a weapon both melee and missile whose pack grips name no kind gets a Thrown row from the app (#1174), and
    // picking it leaves one to-hit line and the damage, inside the block.
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page, 'weapon');
    const region = page.getByRole('region', { name: 'Weapon in hand' });
    await region.getByRole('button', { name: /^Grip/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Grip' });
    await expect(sheet).toBeVisible();
    for (const row of ['One hand', 'Two hands', 'Thrown']) await expect(sheet.getByText(row, { exact: true })).toBeVisible();
    await sheet.getByText('Thrown', { exact: true }).click();
    await expect(region.getByText('In hand, Grip: Thrown')).toBeVisible();
    await expect(region.locator('.weapon-in-hand__roll')).toHaveText([/^d20 \+\d+ to hit$/, '2d4 damage']);
    await staysInside(page);
  });

  test(`a weapon both kinds with no pack grip gets Grip: Held and Thrown (${size.name}, ${size.width} px)`, async ({ page }) => {
    // Purpose: #1174 (Francis 2026-12-11, "Add a Grip button to them"): the app's Grip, Held first and in use (the melee
    // line alone), then Thrown; the two buttons as on any Grip, inside the block.
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page, 'heldthrown');
    const region = page.getByRole('region', { name: 'Weapon in hand' });
    await expect(region.getByText('In hand, Grip: Held')).toBeVisible();
    await expect(region.locator('.weapon-in-hand__roll')).toHaveText([/^d20 \+\d+ to hit$/, '2d4 damage']);
    await region.getByRole('button', { name: /^Grip/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Grip' });
    await expect(sheet.getByRole('checkbox')).toHaveCount(2);
    for (const row of ['Held', 'Thrown']) await expect(sheet.getByText(row, { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await staysInside(page);
  });

  test(`each roll stays on one line, with wide figures and at Larger text (${size.name}, ${size.width} px)`, async ({ page }) => {
    // Purpose: beside the buttons (alternative A) a wide roll ("d20 +13", "2d12 +11 damage", Larger text) never breaks:
    // the buttons go under the rolls instead (review of #1176, Important 3).
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page, 'weapon');
    const region = page.getByRole('region', { name: 'Weapon in hand' });
    const figures = region.locator('.weapon-in-hand__figure');
    await figures.first().evaluate((el) => (el.textContent = 'd20 +13'));
    await figures.last().evaluate((el) => (el.textContent = '2d12 +11'));
    // The tablet's width, then 600 px, the narrowest that sets the rolls beside the buttons.
    for (const width of size.width >= 600 ? [size.width, 600] : [size.width]) {
      await page.setViewportSize({ width, height: size.height });
      for (const roll of await allOf(region.locator('.weapon-in-hand__roll'), { atLeast: 1 })) {
        const figure = (await roll.locator('.weapon-in-hand__figure').boundingBox())!;
        expect((await roll.boundingBox())!.height).toBeLessThan(figure.height * 1.5);
      }
      await staysInside(page);
    }
  });
}
