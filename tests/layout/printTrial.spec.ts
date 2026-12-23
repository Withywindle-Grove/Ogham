// The print trial page (gallery-print.html; docs/specs/print-sheets.md, PRS1; #1975). Purposes, in plain words:
//   A. The page makes a PDF of two pages from the invented sheet and gives it to a PC as a download with the
//      character's name.
//   B. It fits an iPad and a phone: no sideways scroll, a target of 44 px or more, axe clean.
import { expect, test } from '@playwright/test';
import { accessibilityProblems } from './checks.ts';

test('A. the button gives a PDF of two pages', async ({ page }) => {
  // The file that the page hands to the browser, kept so that the test can read it.
  await page.addInitScript(() => {
    const real = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (file: Blob) => {
      (window as unknown as { given: Blob }).given = file;
      return real(file);
    };
  });
  await page.goto('/gallery-print.html');
  const button = page.getByRole('button', { name: 'Print or save' });
  await expect(button).toBeVisible({ timeout: 20_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(download.suggestedFilename()).toBe('Brannoch.pdf');
  const pdf = await page.evaluate(async () => new TextDecoder('latin1').decode(await (window as unknown as { given: Blob }).given.arrayBuffer()));
  expect(pdf.startsWith('%PDF-1.4')).toBe(true);
  expect(pdf).toContain('/Count 2');
  expect(pdf.match(/\/Width 2480 \/Height 3508/g)).toHaveLength(2);
  await expect(page.getByText('The PDF is downloaded.')).toBeVisible();
});

for (const [name, width, height] of [
  ['tablet', 1180, 820],
  ['phone', 375, 812],
] as const) {
  test(`B. it fits a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/gallery-print.html');
    const button = page.getByRole('button', { name: 'Print or save' });
    await expect(button).toBeVisible({ timeout: 20_000 });
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect(await accessibilityProblems(page)).toEqual([]);
  });
}
