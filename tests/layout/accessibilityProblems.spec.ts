// The axe helper waits for fades to end (tests-axe-settle). Purposes, in plain words:
//   A. A button whose text turns dark at once while its background fades slowly from dark red to pale is read only after
//      the fade ends: no contrast problem is reported (without the wait, axe saw dark text on dark red).
//   B. A page whose only animation loops for ever does not make the helper wait or fail.
import { expect, test } from '@playwright/test';
import { accessibilityProblems } from './checks.ts';

test('A. axe reads a button only after its background fade has ended', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>fade</title><style>
    body { margin: 0; background: #fff; }
    button { font-size: 20px; padding: 12px; border: 0; color: #fff; background: #8b0000; transition: background-color 600ms linear, color 0s; }
    button.plain { color: #111; background: #fff; }
  </style></head><body><main><button type="button" id="b">Move on</button></main></body></html>`);
  await page.locator('#b').evaluate((el) => el.classList.add('plain'));
  expect(await accessibilityProblems(page)).toEqual([]);
});

test('B. a loop that never ends is not waited for', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>loop</title><style>
    @keyframes spin { to { transform: rotate(360deg); } }
    i { display: inline-block; animation: spin 1s linear infinite; }
  </style></head><body><main><p>Working <i>o</i></p></main></body></html>`);
  expect(await accessibilityProblems(page)).toEqual([]);
});
