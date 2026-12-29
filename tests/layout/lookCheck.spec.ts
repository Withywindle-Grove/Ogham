// The look check (scripts/look-check.mjs), read in a real browser on small pages made here. Purposes, in plain words:
//   1. It finds each fault it promises to find.
//   2. It leaves the right form of the same thing alone: a check that calls out good work is soon ignored.
//   3. It says "look at", not "off", where the trial of 29 Dec 2026 showed that it guesses wrong.
import { expect, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';

const STYLE = `<style>
  :root { --book-label: rgb(160, 30, 20); --accent: rgb(120, 20, 20); }
  body { font-family: Bitter, serif; }
  button { height: 48px; border: 1px solid #888; border-radius: 24px; font: inherit; background: #fff; }
  h2 { color: var(--book-label); }
  .main { background: var(--accent); }
</style>`;

/** The rules found on a page with this body, the sure ones and the "look at" ones apart. */
async function read(page: Page, body: string, root?: string) {
  await page.setContent(STYLE + body);
  const faults = await lookFaults(page, root);
  if (!faults) throw new Error('the root is not on the page');
  const rules = (sure: boolean) => faults.filter((fault) => fault.sure === sure).map((fault) => fault.rule);
  return { off: rules(true), lookAt: rules(false) };
}

const OFF: [rule: string, wrong: string, right: string][] = [
  ['typeface EB Garamond', '<p style="font-family: \'EB Garamond\'">Old words</p>', '<p style="font-family: \'Alegreya Sans SC\'">Small name</p><p style="font-family: serif">⋯</p>'],
  ['the word "Average"', '<p>Average</p>', '<p>The average, not rolled</p>'],
  ['dotted or double line', '<p style="border-bottom: 3px double">Row</p>', '<p style="border-bottom: 1px solid"><a style="text-decoration: underline dotted">Rule</a></p>'],
  ['heading not red', '<h2 style="color: #000">Gear</h2>', '<h1>The page</h1><h2>Gear</h2><h2 class="place-page__name" style="color: #000">The jetty</h2>'],
  ['"Buy" or "Pay" in a button, not the price', '<button>Pay 5 sp</button>', '<button>5 sp</button>'],
  [
    'square button',
    '<button style="border-radius: 4px">Close</button>',
    '<button>Close</button><button style="height: 72px; border-radius: 8px">Inventory</button><div class="button-row"><button style="border-radius: 0">Day</button></div>',
  ],
];

for (const [rule, wrong, right] of OFF) {
  test(`the look check finds: ${rule}; and leaves the right form alone`, async ({ page }) => {
    expect((await read(page, wrong)).off).toEqual([rule]);
    expect(await read(page, right)).toEqual({ off: [], lookAt: [] });
  });
}

const LOOK_AT: [rule: string, wrong: string, right: string][] = [
  ['tile in a tile', '<div class="tile-surface">a<div class="tile-surface">b</div></div>', '<div class="tile-surface">a</div><div class="tile-surface">b</div>'],
  ['the word "Average"', '<p>Average in height, the ferryman counts each traveler twice before he lets go of the rope.</p>', '<p>The average, not rolled</p>'],
  ['number with no − and +', '<label>Days <input inputmode="numeric"></label>', '<div><button>−</button><input inputmode="numeric"><button>+</button></div>'],
  [
    'ⓘ away from its words',
    '<div style="display: flex; width: 400px; justify-content: space-between"><span>Light</span><button aria-label="About light" style="width: 48px"></button></div>',
    '<div style="display: flex"><span>Light</span><button aria-label="About light" style="width: 48px"></button></div>',
  ],
  ['more than one main button', '<button class="main">Go</button><button class="main">Rest</button>', '<button class="main">Go</button><button>Rest</button>'],
];

for (const [rule, wrong, right] of LOOK_AT) {
  test(`the look check asks to look at: ${rule}; and leaves the right form alone`, async ({ page }) => {
    expect(await read(page, wrong)).toEqual({ off: [], lookAt: [rule] });
    expect(await read(page, right)).toEqual({ off: [], lookAt: [] });
  });
}

test('the look check says so when it cannot judge: a page without the red token, and a page with no words', async ({ page }) => {
  // Purpose: many drawings have no --book-label; black headings must not pass there, nor red ones be called wrong. And
  // a page that did not open must not read as a page with nothing off.
  await page.setContent('<body style="font-family: Bitter"><h2 style="color: rgb(160, 30, 20)">Gear</h2></body>');
  expect(await lookFaults(page)).toEqual([{ rule: 'heading colours not checked', sure: false, what: 'the page has no --book-label' }]);
  await page.setContent('<div style="width: 50px; height: 50px"></div>');
  expect(await lookFaults(page)).toBeNull();
});

test('the look check reads one part when it is named, and an open pop-up without the page behind it', async ({ page }) => {
  // Purpose: a drawing with an old "Today" half beside the new half, or a pop-up over an old page, is judged alone.
  const old = '<h2 style="color: #000">Old</h2>';
  expect((await read(page, `${old}<div data-frame="1-1"><h2>New</h2></div>`, '[data-frame="1-1"]')).off).toEqual([]);
  expect((await read(page, `${old}<div class="dialog"><h2>New</h2></div>`)).off).toEqual([]);
});
