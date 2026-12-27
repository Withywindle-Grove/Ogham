// Round ends (std-1; page 105, 105-1; #2320; it replaces the square chits of R3-6). Purposes:
//   Every ordinary button, and every chip, gets its round ends from one rule.
//   No other rule gives a button or a chip its corners, so a screen cannot bring the square ones back.
//   A chosen chip has the wash, the edge and bold words; the Equipment lists' chosen chip keeps its accent and plain words.
import { describe, expect, it } from 'vitest';
import { styleRules } from './partCopies.ts';

// Stylesheets read from disk (a CSS import is styles, not text, under the test runner), as designSystem.test.ts does.
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const rules = Object.keys(import.meta.glob('/src/**/*.css')).flatMap((file) => styleRules(fs.readFileSync(`.${file}`, 'utf8')).map((rule) => ({ ...rule, file })));

/** What the rule with exactly this selector gives a property, in one file. */
const given = (file: string, selector: string, property: string) =>
  rules
    .filter((rule) => rule.file === file && rule.selector === selector)
    .flatMap((rule) => rule.declarations)
    .find((d) => d.property === property)?.value;

describe('round ends', () => {
  it('the corner of a field stays 4 px', () => {
    expect(given('/src/ui/tokens.css', ':root', '--radius')).toBe('4px');
  });

  it('one rule gives every ordinary button its round ends', () => {
    expect(given('/src/ui/buttons.css', '.button-primary, .button-secondary', 'border-radius')).toBe('var(--radius-pill)');
  });

  it('one rule gives every chip its round ends: half of one line, so the curve keeps off a name that wraps', () => {
    expect(given('/src/ui/parts.css', '.chip', 'border-radius')).toBe('calc(var(--tap) / 2)');
  });

  it('no other rule gives a button or a chip its corners', () => {
    const homes = ['/src/ui/buttons.css .button-primary, .button-secondary', '/src/ui/parts.css .chip'];
    // A value alone on its line is a box, and its rule names the chip only to leave it out.
    const allowed = ['/src/ui/parts.css .tap-value:not(.chip)'];
    const own = rules
      .filter((rule) => /\.(button-primary|button-secondary|chip)(?!\w)/.test(rule.selector) && rule.declarations.some((d) => /radius/.test(d.property)))
      .map((rule) => `${rule.file} ${rule.selector}`);
    expect(own.filter((name) => !allowed.includes(name))).toEqual(homes);
  });

  // The parts of a word or two that are not a `.chip`: the Log's name, the travel card's "Lost", the offline line.
  it('the other round marks have round ends too', () => {
    expect(given('/src/app/LogView.css', '.log__chip', 'border-radius')).toBe('var(--radius-pill)');
    expect(given('/src/app/TravelCard.css', '.travel__lost', 'border-radius')).toBe('var(--radius-pill)');
    expect(given('/src/ui/parts.css', '.offline-pill', 'border-radius')).toBe('var(--radius-pill)');
  });

  it("a chosen chip's words are bold, with the wash and the edge; the Equipment lists' keeps its accent, its words plain", () => {
    const chosen = (property: string) => given('/src/ui/parts.css', ".chip[aria-pressed='true']", property);
    expect([chosen('background'), chosen('border-color'), chosen('font-weight')]).toEqual(['var(--selected)', 'var(--selected-edge)', 'var(--weight-book-name)']);
    const type = (property: string) => given('/src/app/EquipmentFilters.css', ".equipment-filters__chip[aria-pressed='true']", property);
    expect([type('background'), type('font-weight')]).toEqual(['var(--accent)', 'var(--weight-book-text)']);
  });
});
