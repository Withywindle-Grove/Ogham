// The layout helpers measure only once the page has settled: no CSS transition still running (#246). Purposes, in plain words:
//   A. A button that grows from 20 px to 48 px tall by a 600 ms transition (held at 20 px until the end) is measured
//      only after it has grown: no small tap target is reported (without the wait, it read 20 px tall).
//   B. A panel that slides in from past the right edge by a 600 ms transition (held outside until the end) is
//      measured only once it is in place: no sideways scrolling is reported (without the wait, the page was too wide).
//   C. A page whose only animation is a long keyframe one (a 6 s bar like the toast's drain) is not waited for, and a
//      lasting fault (a button 20 px tall) is still reported.
//   D. A transition longer than the two-second limit fails loudly, and the error names the helper, the transition and
//      its element.
import { expect, test } from '@playwright/test';
import { layoutProblems } from './checks.ts';

test('A. a button that grows by a transition is measured once it has grown', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>grow</title><style>
    body { margin: 0; font-size: 16px; }
    button { font-size: 16px; height: 20px; padding: 0 12px; border: 0; transition: height 600ms steps(1, end); }
    button.tall { height: 48px; }
  </style></head><body><main><button type="button" id="b">Move on</button></main></body></html>`);
  await page.locator('#b').evaluate((el) => el.classList.add('tall'));
  expect(await layoutProblems(page)).toEqual([]);
});

test('B. a panel that slides in by a transition is measured once it is in place', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.setContent(`<!doctype html><html lang="en"><head><title>slide</title><style>
    body { margin: 0; font-size: 16px; }
    .panel { width: 300px; height: 60px; transform: translateX(600px); transition: transform 600ms steps(1, end); }
    .panel.in { transform: none; }
  </style></head><body><main><div class="panel" id="p">Sent before</div></main></body></html>`);
  await page.locator('#p').evaluate((el) => el.classList.add('in'));
  expect(await layoutProblems(page)).toEqual([]);
});

test('C. a long keyframe animation (like the toast drain) neither blocks nor hides the check', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>drain</title><style>
    @keyframes drain { from { width: 100%; } to { width: 0; } }
    body { margin: 0; font-size: 16px; }
    .bar { height: 4px; background: #333; animation: drain 6000ms linear forwards; }
    button { font-size: 16px; height: 20px; padding: 0 12px; border: 0; }
  </style></head><body><main><div class="bar"></div><button type="button">Move on</button></main></body></html>`);
  const started = Date.now();
  const problems = await layoutProblems(page);
  expect(Date.now() - started).toBeLessThan(1900);
  expect(problems.some((p) => p.startsWith('small tap target (20px tall)'))).toBe(true);
});

test('D. a transition longer than the limit fails and names what is still running', async ({ page }) => {
  await page.setContent(`<!doctype html><html lang="en"><head><title>slow</title><style>
    body { margin: 0; font-size: 16px; }
    button { font-size: 16px; height: 20px; padding: 0 12px; border: 0; transition: height 3500ms linear; }
    button.tall { height: 48px; }
  </style></head><body><main><button type="button" id="b">Move on</button></main></body></html>`);
  await page.locator('#b').evaluate((el) => el.classList.add('tall'));
  await expect(layoutProblems(page)).rejects.toThrow(/^layoutProblems: the page did not settle in 2 s; still running: height on <button>, 3500 ms/);
});
