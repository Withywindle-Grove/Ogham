// The axe helper waits for CSS transitions (fades) to end, not for keyframe animations (tests-axe-settle). Purposes, in plain words:
//   A. A button whose text turns dark at once while its background stays dark red for the whole 1.5 s fade, then turns
//      pale, is read only after the fade ends: no contrast problem is reported (without the wait, axe saw dark text
//      on dark red).
//   B. A page whose only animation loops for ever does not make the helper wait or fail, and axe still runs: a
//      low-contrast paragraph beside the spinner is still reported.
//   C. A fade that ends low-contrast is still reported once it has ended: the wait never hides a real fault.
//   D. A fade longer than the two-second limit fails loudly, and the error names the animation and its element.
//   E. A long keyframe animation (a 6 s bar like the toast's drain) neither blocks the check nor hides a real fault.
import { expect, test } from '@playwright/test';
import { accessibilityProblems } from './checks.ts';

test('A. axe reads a button only after its background fade has ended', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>fade</title><style>
    body { margin: 0; background: #fff; }
    button { font-size: 20px; padding: 12px; border: 0; color: #fff; background: #8b0000; transition: background-color 1500ms steps(1, end), color 0s; }
    button.plain { color: #111; background: #fff; }
  </style></head><body><main><button type="button" id="b">Move on</button></main></body></html>`);
  await page.locator('#b').evaluate((el) => el.classList.add('plain'));
  expect(await accessibilityProblems(page)).toEqual([]);
});

test('B. a loop that never ends is not waited for, and axe still reports a lasting fault', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>loop</title><style>
    @keyframes spin { to { transform: rotate(360deg); } }
    i { display: inline-block; animation: spin 1s linear infinite; }
    .faint { color: #bbb; }
  </style></head><body><main><p>Working <i>o</i></p><p class="faint">Still faint</p></main></body></html>`);
  const problems = await accessibilityProblems(page);
  expect(problems.some((p) => p.startsWith('color-contrast'))).toBe(true);
});

test('C. a fade that ends low-contrast is still reported', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>fade</title><style>
    body { margin: 0; background: #fff; }
    button { font-size: 20px; padding: 12px; border: 0; color: #fff; background: #8b0000; transition: background-color 300ms linear; }
    button.faint { background: #bbb; }
  </style></head><body><main><button type="button" id="b">Move on</button></main></body></html>`);
  await page.locator('#b').evaluate((el) => el.classList.add('faint'));
  const problems = await accessibilityProblems(page);
  expect(problems.some((p) => p.startsWith('color-contrast'))).toBe(true);
});

test('D. a fade longer than the limit fails and names what is still running', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>slow</title><style>
    body { margin: 0; background: #fff; }
    button { font-size: 20px; padding: 12px; border: 0; color: #fff; background: #8b0000; transition: background-color 3500ms linear; }
    button.plain { background: #333; }
  </style></head><body><main><button type="button" id="b">Move on</button></main></body></html>`);
  await page.locator('#b').evaluate((el) => el.classList.add('plain'));
  await expect(accessibilityProblems(page)).rejects.toThrow(/background-color on <button>, 3500 ms/);
});

test('E. a long keyframe animation (like the toast drain) neither blocks nor hides the check', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>drain</title><style>
    @keyframes drain { from { width: 100%; } to { width: 0; } }
    .bar { height: 4px; background: #333; animation: drain 6000ms linear forwards; }
    .faint { color: #bbb; }
  </style></head><body><main><div class="bar"></div><p class="faint">Still faint</p></main></body></html>`);
  const started = Date.now();
  const problems = await accessibilityProblems(page);
  expect(Date.now() - started).toBeLessThan(1900);
  expect(problems.some((p) => p.startsWith('color-contrast'))).toBe(true);
});
