// The layout-loop lint rule in eslint.config.js (tome/layout-loop-runs; menu put-away retro, change 8, #1245): a loop
// in tests/layout over `await <locator>.all()` must be shown to run, or it passes on a page that shows nothing.
// Planted spec texts are invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));

// A planted file is in no TypeScript program, so it is linted without type information.
const UNTYPED = {
  files: ['**/*.{ts,tsx}'],
  languageOptions: { parserOptions: { projectService: false } },
  rules: { '@typescript-eslint/no-floating-promises': 'off', '@typescript-eslint/no-misused-promises': 'off' },
};

async function lint(code, filePath = 'tests/layout/plantedLantern.spec.ts') {
  const eslint = new ESLint({ cwd: repo, overrideConfig: UNTYPED });
  const [result] = await eslint.lintText(code, { filePath });
  // Only this rule's breaks: a planted text's other faults (an import it leaves unused) are not what is tried here.
  return result.messages.filter((m) => m.severity === 2 && m.ruleId === 'tome/layout-loop-runs').map((m) => m.message);
}

const spec = (body) =>
  "import { expect, test } from '@playwright/test';\nimport { allOf } from './checks.ts';\n" +
  `test('lanterns', async ({ page }) => {\n${body}\n});\n`;

describe('a layout loop over .all() is shown to run (#1245)', () => {
  // A loop over `await <locator>.all()` with nothing before it about the count fails, and the message says what to do.
  it('fails a bare loop over .all(), with the message', async () => {
    const code = spec(
      "  for (const lamp of await page.locator('.lantern-row').all()) await expect(lamp).toBeVisible();",
    );
    expect(await lint(code)).toEqual([expect.stringContaining('allOf(locator, { atLeast: 1 })')]);
  });

  // The same loop hidden inside Promise.all, mapping each part to its box, fails too: it also runs zero times.
  it('fails a loop over boxes taken from .all() inside Promise.all', async () => {
    const code = spec(
      "  const lamps = page.locator('.lantern-row');\n" +
        '  for (const b of await Promise.all((await lamps.all()).map((l) => l.boundingBox()))) expect(b!.height).toBeGreaterThan(0);',
    );
    expect(await lint(code)).toHaveLength(1);
  });

  // A loop through the helper passes: the helper fails when fewer parts than it names are found.
  it('passes a loop through allOf', async () => {
    const code = spec(
      "  for (const lamp of await allOf(page.locator('.lantern-row'), { atLeast: 1 })) await expect(lamp).toBeVisible();",
    );
    expect(await lint(code)).toEqual([]);
  });

  // An earlier line in the same block that asserts the same locator's count, at one or more, also passes.
  it('passes a loop after a count of at least one on the same locator', async () => {
    const code = spec(
      "  const lamps = page.locator('.lantern-row');\n" +
        '  await expect(lamps).toHaveCount(3);\n' +
        '  for (const lamp of await lamps.all()) await expect(lamp).toBeVisible();',
    );
    expect(await lint(code)).toEqual([]);
  });

  // A count of zero, or a count of another locator, does not show the loop runs.
  it('fails a loop after a count of zero, or of another locator', async () => {
    const zero = spec(
      "  const lamps = page.locator('.lantern-row');\n" +
        '  await expect(lamps).toHaveCount(0);\n' +
        '  for (const lamp of await lamps.all()) await expect(lamp).toBeVisible();',
    );
    const other = spec(
      "  const lamps = page.locator('.lantern-row');\n" +
        "  await expect(page.locator('.bog-row')).toHaveCount(2);\n" +
        '  for (const lamp of await lamps.all()) await expect(lamp).toBeVisible();',
    );
    expect(await lint(zero)).toHaveLength(1);
    expect(await lint(other)).toHaveLength(1);
  });

  // Promise.all itself is not a locator, and a spec outside tests/layout is not checked.
  it('leaves Promise.all alone, and files outside tests/layout', async () => {
    const promises = spec("  for (const n of await Promise.all([1, 2].map(async (x) => x))) expect(n).toBeGreaterThan(0);");
    expect(await lint(promises)).toEqual([]);
    const elsewhere = "export async function f(l: { all(): Promise<number[]> }) {\n  for (const x of await l.all()) console.log(x);\n}\n";
    expect(await lint(elsewhere, 'src/testing/plantedLantern.ts')).toEqual([]);
  });
});
