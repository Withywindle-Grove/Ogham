// The hidden-names check (scripts/layout-hidden-names.mjs; menu put-away retro, change 8, #1245): a layout check that
// says a class or test id is hidden, or found zero times, passes on any page once that name leaves src/. Planted spec
// texts are invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { hiddenNames, missingHiddenNames, run } from './layout-hidden-names.mjs';

describe('hiddenNames: the names a spec says are hidden or absent', () => {
  // A class in toBeHidden() and in toHaveCount(0) is read, with its line; a visible check is not.
  it('reads classes from toBeHidden and toHaveCount(0), with their lines', () => {
    const text = [
      "await expect(page.locator('.lantern-row')).toBeVisible();",
      "await expect(page.locator('.bog-lurker .lurker-eye')).toBeHidden();",
      "await expect(page.locator('.reed-lamp')).toHaveCount(0);",
      "await expect(page.locator('.reed-wick')).toHaveCount(2);",
    ].join('\n');
    expect(hiddenNames(text)).toEqual([
      { line: 2, name: 'bog-lurker' },
      { line: 2, name: 'lurker-eye' },
      { line: 3, name: 'reed-lamp' },
    ]);
  });

  // A test id is read from getByTestId and from a data-testid selector.
  it('reads test ids', () => {
    const text = "await expect(page.getByTestId('fen-map')).toBeHidden();\nawait expect(page.locator('[data-testid=\"marsh-key\"]')).toHaveCount(0);";
    expect(hiddenNames(text).map((n) => n.name)).toEqual(['fen-map', 'marsh-key']);
  });

  // A locator held in a const is followed to its definition; a name built from a variable is not read.
  it('follows a const, and skips a name built from a variable', () => {
    const text = "const rows = page.locator('.mire-row');\nconst kind = 'x';\nawait expect(rows).toBeHidden();\nawait expect(page.locator(`.mire-${kind}`)).toBeHidden();";
    expect(hiddenNames(text)).toEqual([{ line: 3, name: 'mire-row' }]);
  });

  // `.not.toBeHidden()` means shown, and words a person reads (with a full stop) are not classes.
  it('skips not.toBeHidden and full stops in words', () => {
    const text = "await expect(page.locator('.wisp')).not.toBeHidden();\nawait expect(page.getByText('Lit. Gone.')).toBeHidden();";
    expect(hiddenNames(text)).toEqual([]);
  });
});

describe('missingHiddenNames: names no file under src/ holds', () => {
  // Each name the source text lacks is listed with its spec and line; a held one is not.
  it('lists the names the source lacks, with spec and line', () => {
    const specs = { 'tests/layout/fen.spec.ts': "await expect(page.locator('.lantern-row')).toBeHidden();\n\nawait expect(page.locator('.gone-lamp')).toHaveCount(0);" };
    expect(missingHiddenNames(specs, 'className="lantern-row"')).toEqual(['tests/layout/fen.spec.ts:3  gone-lamp']);
  });
});

describe('the repository', () => {
  // Every class and test id the layout specs check as hidden or absent is still in src/, so none passes on nothing.
  it('has no hidden-or-absent check on a name src/ no longer holds', () => {
    const lines = [];
    const code = run({ log: (l) => lines.push(l) });
    expect(lines.filter((l) => l.includes('tests/layout/'))).toEqual([]);
    expect(code).toBe(0);
  });
});
