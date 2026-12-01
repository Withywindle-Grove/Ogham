// The tap-target check measures every element a person can tap, not only buttons and links (retro loop 6, change 5).
// Purposes, in plain words:
//   A. A span with role=button that is 30 px tall is reported as a small tap target (before, only real buttons,
//      links and form boxes were measured, so it passed unseen).
//   B. A row with role=switch, one with role=checkbox and a row in the tab order (tabindex=0), each 30 px tall, are
//      each reported too.
//   C. An element that matches the check twice (a button with role=switch) is reported once, not twice.
//   D. A 48 px role=button span, and a 30 px span taken out of the tab order (tabindex=-1), give no problem.
import { expect, test } from '@playwright/test';
import { layoutProblems } from './checks.ts';

const page30 = (body: string) => `<!doctype html><html lang="en"><head><title>taps</title><style>
  body { margin: 0; font-size: 16px; }
  .short { display: block; height: 30px; font-size: 16px; }
  .tall { display: block; height: 48px; font-size: 16px; }
</style></head><body><main>${body}</main></body></html>`;

test('A. a 30 px role=button span is a small tap target', async ({ page }) => {
  await page.setContent(page30('<span class="short" role="button" tabindex="-1">Bog lurker</span>'));
  expect(await layoutProblems(page)).toEqual(['small tap target (30px tall): span "Bog lurker"']);
});

test('B. role=switch, role=checkbox and tabindex=0 rows are measured', async ({ page }) => {
  await page.setContent(
    page30(
      '<div class="short" role="switch" aria-checked="false">Lantern lit</div>' +
        '<div class="short" role="checkbox" aria-checked="true">Lantern Warden</div>' +
        '<div class="short" tabindex="0">Marsh path</div>',
    ),
  );
  expect(await layoutProblems(page)).toEqual([
    'small tap target (30px tall): div "Lantern lit"',
    'small tap target (30px tall): div "Lantern Warden"',
    'small tap target (30px tall): div "Marsh path"',
  ]);
});

test('C. an element matched twice is reported once', async ({ page }) => {
  await page.setContent(page30('<button type="button" class="short" role="switch" aria-checked="false" tabindex="0">Torch</button>'));
  expect(await layoutProblems(page)).toEqual(['small tap target (30px tall): button "Torch"']);
});

test('D. a tall role=button and a span out of the tab order pass', async ({ page }) => {
  await page.setContent(page30('<span class="tall" role="button" tabindex="0">Reed boat</span><span class="short" tabindex="-1">Mist</span>'));
  expect(await layoutProblems(page)).toEqual([]);
});
