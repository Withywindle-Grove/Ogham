// Two small pop-ups of the Player screen built to the rules in force (plan test-feedback-2026-11-19, rows A1 and A2;
// Francis's test notes, items 2 and 3; no frame draws either pop-up), on the shared P1-like character
// (layout.html?as=player&p1=1), in WebKit on a phone (375 px) and a tablet held sideways (1180 px). Purposes, in plain
// words:
//   1. In the Portrait pop-up, once a picture is chosen, "Change portrait" and "Remove portrait" sit side by side at one
//      height and in one size of words (p2p-16, 2026-11-18: controls side by side in one row share one height).
//   2. In the Portrait pop-up, the circle is centred and as large as the screen allows with the title and every
//      button in view and no scroll, never larger than the picture itself (Francis, 29 Dec 2026: "Open as large as the
//      screen allows but no larger than the source image"), and Change and Remove end at the same right edge as Save portrait below them (Francis on the built picture, 19 Nov: "top buttons and bottom
//      button should be aligned right. Portrait circle should be centered and larger."); the buttons block is
//      centred under the circle, its middle the circle's, while the title and ✕ keep the pop-up's full width (Francis
//      on the next pictures, 19 Nov: "keep relative positions and center").
//   3. In the Hit points pop-up, "Cancel" and "Set" are equal halves of one row, Set at the right (prt-5, #2321), directly
//      under the last line and as wide as the number box (Francis, 19 Nov: "the buttons should be under the fillable
//      box"; the line "Temporary" stands between since #2380). "Max hit points" draws the same form (`HpForm` in HpPopUps.tsx).
//   4. On a tablet the Hit points pop-up is no wider than its content: no empty area right of the box (Francis, 19 Nov:
//      "why is the box so wide? ... too much blank space at the top right"); on a phone its column (label, box, Set
//      and Cancel) is centred in the sheet as one group, the label still starting where the box starts.
//   5. Both pop-ups fit a 375 px phone with nothing under 14 px and no sideways scroll, in light and dark.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

// A picture, made in the page itself, given to the pop-up's file input as a player's photo would be.
async function choosePicture(dialog: Locator, size: { width: number; height: number }) {
  await dialog.locator('input[type="file"]').evaluate(async (input: HTMLInputElement, { width, height }) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#6b8f71';
    context.fillRect(0, 0, width, height);
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
    const files = new DataTransfer();
    files.items.add(new File([blob], 'lantern.png', { type: 'image/png' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, size);
}

async function openPortrait(page: Page, size = { width: 900, height: 900 }) {
  await page.getByRole('button', { name: /^Add a portrait for Brannoch/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Portrait' });
  await expect(dialog).toBeVisible();
  await choosePicture(dialog, size);
  await expect(dialog.getByRole('button', { name: 'Remove portrait' })).toBeVisible();
  // The circle takes its limit from the picture once it is read.
  await expect(dialog.locator('.portrait--large')).toHaveAttribute('style', /--portrait-own/);
  await settled(page);
  return dialog;
}

async function openHitPoints(page: Page) {
  await page.getByRole('button', { name: /^Hit points 11 of 16\. Type a value$/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Hit points' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
  return dialog;
}

// On a phone a sheet slides up from the bottom: wait until it has stopped before measuring or taking its picture.
async function settled(page: Page) {
  await page.waitForFunction(() => [...document.querySelectorAll('.dialog__backdrop')].every((b) => b.getAnimations({ subtree: true }).every((a) => a.playState !== 'running')));
}

// Purpose 2, on a phone held sideways, too low for the circle and the buttons together: the circle keeps 128 px, more than
// the head's 96 px that was tapped, and the pop-up scrolls to its buttons.
test("the Portrait pop-up's circle is never smaller than 128 px on a very low screen (667 by 375 px)", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await openPlayer(page);
  const dialog = await openPortrait(page);
  expect((await dialog.locator('.portrait--large').boundingBox())!.width).toBeCloseTo(128, 0);
  await dialog.getByRole('button', { name: 'Save portrait' }).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole('button', { name: 'Save portrait' })).toBeInViewport({ ratio: 1 });
});

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
] as const) {
  test(`the Portrait pop-up's Change and Remove share one height and one size of words (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page);
    const dialog = await openPortrait(page);
    await expect(dialog.locator('.portrait-picker__change')).toHaveText('Change portrait');
    // Both read in one go: on a phone the sheet may still be sliding up, so two separate reads would see two tops.
    const [a, b] = await dialog.locator('.portrait-picker__actions').evaluate((row) =>
      [row.querySelector('.portrait-picker__change')!, row.querySelector('button')!].map((node) => ({ height: node.getBoundingClientRect().height, top: node.getBoundingClientRect().top, font: getComputedStyle(node).fontSize })),
    ) as [{ height: number; top: number; font: string }, { height: number; top: number; font: string }];
    expect(await dialog.locator('.portrait-picker__actions button').textContent()).toBe('Remove portrait');
    expect(Math.abs(a.height - b.height), `Change ${a.height} px, Remove ${b.height} px`).toBeLessThanOrEqual(0.5);
    expect(a.height, 'a 44 px tap').toBeGreaterThanOrEqual(43.5);
    expect(a.font).toBe(b.font);
    // Side by side, the two share a row (one height is about the row, so check they are in one).
    expect(Math.abs(a.top - b.top)).toBeLessThanOrEqual(0.5);
    await page.screenshot({ path: `test-results/layout-screens/player-popup-portrait-${size.width}-light.png` });
  });

  test(`the Portrait pop-up's circle is centred and larger, and its buttons block is centred under it, Change and Remove ending where Save portrait ends (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page);
    const dialog = await openPortrait(page);
    const m = await dialog.evaluate((card) => {
      const box = (el: Element) => el.getBoundingClientRect();
      const style = getComputedStyle(card);
      const c = box(card);
      const contentLeft = c.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
      const contentRight = c.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
      const circle = box(card.querySelector('.portrait-picker__chosen > .portrait')!);
      const change = box(card.querySelector('.portrait-picker__change')!);
      const remove = box(card.querySelector('.portrait-picker__actions > button')!);
      const save = box(card.querySelector('.dialog__actions > .button-primary')!);
      const head = box(card.querySelector('.dialog__head')!);
      return {
        contentLeft,
        contentRight,
        circle: { left: circle.left, right: circle.right, width: circle.width, height: circle.height },
        blockLeft: Math.min(change.left, save.left),
        removeRight: remove.right,
        saveRight: save.right,
        headLeft: head.left,
        // The head reaches a step past the padding on purpose (Dialog.css, its negative inline-end margin).
        headRight: head.right + parseFloat(getComputedStyle(card.querySelector('.dialog__head')!).marginRight),
      };
    });
    // A phone's pop-up from side to side; on the tablet more than the circles' 512 px copy: the pop-up reads the larger one
    // (Francis, 29 Dec 2026: "Let's size up the copy kept of the image"), up to the screen's height.
    if (size.width < 700) expect(m.circle.width).toBeCloseTo(m.contentRight - m.contentLeft, 0);
    else expect(m.circle.width).toBeGreaterThan(530);
    expect(m.circle.height).toBeCloseTo(m.circle.width, 0);
    const middle = (m.contentLeft + m.contentRight) / 2;
    const circleMiddle = (m.circle.left + m.circle.right) / 2;
    expect(Math.abs(circleMiddle - middle), 'the circle centred in the pop-up').toBeLessThanOrEqual(1);
    expect(Math.abs(m.removeRight - m.saveRight), `Remove ends at ${m.removeRight}, Save portrait at ${m.saveRight}`).toBeLessThanOrEqual(1);
    const blockMiddle = (m.blockLeft + m.saveRight) / 2;
    expect(Math.abs(blockMiddle - circleMiddle), `the buttons block's middle ${blockMiddle}, the circle's ${circleMiddle}`).toBeLessThanOrEqual(1);
    // The title and ✕ stay where they were: across the pop-up's whole width.
    expect(Math.abs(m.headLeft - m.contentLeft), 'the title at the left').toBeLessThanOrEqual(1);
    expect(Math.abs(m.headRight - m.contentRight), 'the ✕ at the right').toBeLessThanOrEqual(1);
  });

  for (const text of ['standard', 'larger'] as const) {
    // The screen as it is, then a low one (a phone held sideways, a small window). A test for each picture: the app opened
    // for all six in one test ran out of its 30 s on a busy machine.
    for (const height of [size.height, 480]) {
      for (const [width, high, own] of [[2000, 2000, 1600], [900, 400, 400], [90, 120, 90]] as const) {
        const what = `a picture of ${width} by ${high}, a screen ${height} px high`;
        test(`the Portrait pop-up keeps every button in view with no scroll, its circle never larger than the picture (${size.name}, ${text} text, ${what})`, async ({ page }) => {
          await page.addInitScript((value) => localStorage.setItem('grimoire.textSize', value), text);
          await page.setViewportSize({ width: size.width, height });
          await openPlayer(page);
          const dialog = await openPortrait(page, { width, height: high });
          const at = await dialog.evaluate((card) => {
            const circle = card.querySelector('.portrait-picker__chosen > .portrait')!.getBoundingClientRect();
            return { width: circle.width, height: circle.height, down: card.scrollHeight - card.clientHeight, across: card.scrollWidth - card.clientWidth };
          });
          expect(at.width, what).toBeLessThanOrEqual(own + 1);
          expect(at.width, what).toBeGreaterThanOrEqual(90);
          expect(Math.abs(at.width - at.height), `round: ${what}`).toBeLessThanOrEqual(1);
          expect(at.down, `no scroll: ${what}`).toBeLessThanOrEqual(0);
          expect(at.across, `no sideways scroll: ${what}`).toBeLessThanOrEqual(0);
          for (const name of ['Close', 'Remove portrait', 'Save portrait']) await expect(dialog.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
          if (own !== 400) await page.screenshot({ path: `test-results/layout-screens/player-popup-portrait-${own === 1600 ? 'large' : 'small'}-${text}-${size.width}x${height}.png` });
        });
      }
    }
  }

  // Purpose 2, for a portrait saved before: it opens at the picture's own shorter side or as large as the screen allows;
  // and one that can't be read (no connection) keeps the 128 px circle, never a great empty one.
  for (const read of [true, false]) {
    test(`a saved portrait ${read ? 'opens large' : "that can't be read keeps a small circle"} (${size.name}, ${size.width} px)`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.route('https://files.example/**', (route) =>
        read ? route.fulfill({ body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#6b8f71"/></svg>', contentType: 'image/svg+xml' }) : route.abort(),
      );
      await openPlayer(page);
      const first = await openPortrait(page);
      await first.getByRole('button', { name: 'Save portrait' }).click();
      await expect(first).toHaveCount(0);
      await page.getByRole('button', { name: /^Change Brannoch.* portrait$/ }).click();
      const dialog = page.getByRole('dialog', { name: 'Portrait' });
      await expect(dialog.getByRole('button', { name: 'Remove portrait' })).toBeVisible();
      const circle = dialog.locator('.portrait--large');
      if (read) await expect(circle).toHaveAttribute('style', /--portrait-own/);
      await settled(page);
      const width = (await circle.boundingBox())!.width;
      if (!read) expect(width).toBeCloseTo(128, 0);
      else if (size.width > 700) expect(width).toBeCloseTo(400, 0);
      else expect(width).toBeGreaterThan(300);
      await page.screenshot({ path: `test-results/layout-screens/player-popup-portrait-saved-${read ? 'read' : 'unread'}-${size.width}.png` });
    });
  }

  test(`the Hit points pop-up's Cancel and Set are equal halves of one row under the box and the line "Temporary", Set at the right (${size.name}, ${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await openPlayer(page);
    const dialog = await openHitPoints(page);
    const measured = await dialog.evaluate((card) => {
      const read = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
      };
      const style = getComputedStyle(card);
      const contentLeft = card.getBoundingClientRect().left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
      const contentRight = card.getBoundingClientRect().right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
      const foot = card.querySelector('.dialog__actions')!;
      return {
        contentLeft,
        contentRight,
        form: read(card.querySelector('form')!),
        // The field's small name is the pop-up's first row, level with the ✕ (prt-1, #2321).
        label: read(card.querySelector('.dialog__first-row .small-name')!),
        close: read(card.querySelector('.close-button')!),
        head: { right: card.querySelector('.dialog__head')!.getBoundingClientRect().right + parseFloat(getComputedStyle(card.querySelector('.dialog__head')!).marginRight) },
        gap: parseFloat(getComputedStyle(card.querySelector('form')!).rowGap),
        input: read(card.querySelector('input')!),
        line: { ...read(card.querySelector('.hp__temporary')!), margin: parseFloat(getComputedStyle(card.querySelector('.hp__temporary')!).marginTop) },
        foot: read(foot),
        buttons: [...foot.querySelectorAll(':scope > button')].map((b) => ({ ...read(b), text: b.textContent })),
      };
    });
    expect(measured.buttons.map((b) => b.text)).toEqual(['Cancel', 'Set']);
    const [cancel, set] = measured.buttons as [(typeof measured.buttons)[number], (typeof measured.buttons)[number]];
    expect(Math.abs(set.height - cancel.height), `Set ${set.height} px, Cancel ${cancel.height} px`).toBeLessThanOrEqual(0.5);
    expect(set.height, 'a 44 px tap').toBeGreaterThanOrEqual(43.5);
    expect(Math.abs(set.top - cancel.top), 'side by side in one row').toBeLessThanOrEqual(0.5);
    expect(cancel.right, 'Cancel before Set').toBeLessThan(set.left);
    expect(set.left - cancel.right, '8 px between').toBeGreaterThanOrEqual(7.5);
    expect(Math.abs(set.width - cancel.width), 'equal halves').toBeLessThanOrEqual(0.5);
    // Under the box: the line of the temporary points alone stands between (#2380), one gap and its own margin from each.
    expect(Math.abs(measured.line.top - measured.input.bottom - measured.gap - measured.line.margin), 'the line under the box').toBeLessThanOrEqual(1);
    expect(Math.abs(measured.foot.top - measured.line.bottom - measured.gap - measured.line.margin), 'the foot directly under the line').toBeLessThanOrEqual(1);
    expect(Math.abs(measured.foot.left - measured.input.left), 'the foot starts where the box starts').toBeLessThanOrEqual(1);
    expect(Math.abs(measured.foot.right - measured.input.right), 'the foot is as wide as the box').toBeLessThanOrEqual(1);
    expect(Math.abs(set.right - measured.input.right), `Set ends at ${set.right}, the box at ${measured.input.right}`).toBeLessThanOrEqual(1);
    expect(cancel.left, "Cancel within the box's column").toBeGreaterThanOrEqual(measured.input.left - 0.5);
    if (size.width >= 700) {
      // On a tablet the pop-up is no wider than its content: the box's column reaches the card's right edge.
      expect(Math.abs(measured.contentRight - measured.input.right), `the box ends at ${measured.input.right}, the pop-up's edge at ${measured.contentRight}`).toBeLessThanOrEqual(1);
    }
    // The column fills the pop-up, on a phone too (105-R3), so the box starts where its small name does.
    const formMiddle = (measured.form.left + measured.form.right) / 2;
    const cardMiddle = (measured.contentLeft + measured.contentRight) / 2;
    expect(Math.abs(formMiddle - cardMiddle), `the column's middle ${formMiddle}, the pop-up's ${cardMiddle}`).toBeLessThanOrEqual(1);
    expect(Math.abs(measured.label.left - measured.input.left), 'the label left-aligned with the box').toBeLessThanOrEqual(1);
    expect(Math.abs((measured.label.top + measured.label.bottom - measured.close.top - measured.close.bottom) / 2), 'the label level with the ✕').toBeLessThanOrEqual(2);
    expect(Math.abs(measured.head.right - measured.contentRight), 'the small name and ✕ across the whole pop-up').toBeLessThanOrEqual(1);
    await page.screenshot({ path: `test-results/layout-screens/player-popup-hit-points-${size.width}-light.png` });
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the two pop-ups at 375 px (${scheme})`, () => {
    test.use({ colorScheme: scheme });
    test(`Portrait and Hit points fit a phone (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await openPlayer(page);
      const portrait = await openPortrait(page);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      // The built pictures (no frame draws these pop-ups; they're approved from these), kept in the layout run's artifacts.
      await page.screenshot({ path: `test-results/layout-screens/player-popup-portrait-375-${scheme}.png` });
      await portrait.getByRole('button', { name: 'Close' }).click();
      await expect(portrait).toHaveCount(0);
      await openHitPoints(page);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await page.screenshot({ path: `test-results/layout-screens/player-popup-hit-points-375-${scheme}.png` });
    });
  });
}
