// The toast's rule for a finger's hold (tr-22; #1123), read from the stylesheet: no browser the layout checks run knows
// `-webkit-touch-callout`, so only its source can show that the rule is there. Purpose:
//   A long press on a toast selects nothing and opens no menu of an iPhone's own.
import { expect, it } from 'vitest';
import { styleRules } from './partCopies.ts';

// Stylesheets read from disk (a CSS import is styles, not text, under the test runner), as designSystem.test.ts does.
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

it('a toast selects nothing and opens no menu under a long press', () => {
  const toast = styleRules(fs.readFileSync('./src/ui/parts.css', 'utf8')).filter((rule) => rule.selector === '.toast');
  const given = (property: string) => toast.flatMap((rule) => rule.declarations).find((d) => d.property === property)?.value;
  expect(given('-webkit-touch-callout')).toBe('none');
  expect(given('-webkit-user-select')).toBe('none');
  expect(given('user-select')).toBe('none');
});
