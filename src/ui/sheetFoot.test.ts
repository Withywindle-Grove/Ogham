// A pop-up's foot (std-6, prt-6, prt-9; page 105, 105-2, 105-R1, 105-R3; #2321): one rule in the shared foot
// (`.dialog__actions`), so every pop-up has it. Read from the stylesheet: jsdom draws no layout; the gallery's "A
// sheet's foot" section measures it in a real browser (tests/layout/sheetFoot.spec.ts), and sheetFootStack.test.tsx
// tests which size the words take. Purposes:
//   * the buttons are equal parts of one row, 8 px apart;
//   * every kind of button in it has one size: 56 px high, words at 20 px, that may wrap;
//   * the whole foot's words go to 16 px, and the list is one column, in the same order;
//   * nothing reorders a foot, so reading order and Tab order are the order on the screen;
//   * Failed and Copied touch.
import { describe, expect, it } from 'vitest';
import { styleRules } from './partCopies.ts';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
const rules = styleRules(fs.readFileSync('./src/ui/Dialog.css', 'utf8'));

/** What the stylesheet sets on this selector. */
const look = (selector: string) => Object.fromEntries(rules.filter((r) => r.selector === selector).flatMap((r) => r.declarations.map((d) => [d.property, d.value])));

const BUTTONS = '> :is(.button-primary, .button-secondary)';

describe("a pop-up's foot (std-6, prt-6)", () => {
  it('is one row of equal parts, 8 px apart', () => {
    expect(look('.dialog__actions')).toMatchObject({ display: 'grid', 'grid-auto-flow': 'column', 'grid-auto-columns': 'minmax(0, 1fr)', gap: 'var(--space-2)' });
  });

  it('gives every kind of button one size: 56 px high, 20 px words that may wrap, no width of its own', () => {
    expect(look(`.dialog__actions ${BUTTONS}`)).toMatchObject({
      'align-self': 'stretch',
      width: 'auto',
      'min-inline-size': '0',
      'min-block-size': 'var(--tap-hp)',
      'font-size': 'var(--text-20)',
      'white-space': 'normal',
    });
  });

  it('takes 16 px for the whole foot, and a list is one column', () => {
    expect(look(`.dialog__actions--less ${BUTTONS}`)).toEqual({ 'font-size': 'var(--text-16)' });
    expect(look('.dialog__actions--stacked')).toEqual({ 'grid-auto-flow': 'row' });
  });

  it('never reorders its buttons', () => {
    const feet = rules.filter((r) => r.selector.includes('.dialog__actions')).flatMap((r) => r.declarations);
    expect(feet.filter((d) => d.property === 'order' || /reverse/.test(d.value))).toEqual([]);
  });

  it('lets Failed and Copied touch (mgt-58, prt-9)', () => {
    expect(look('.dialog__actions--touching').gap).toBe('0');
    expect(look('.dialog__actions--touching > :first-child')).toMatchObject({ 'border-start-end-radius': '0', 'border-end-end-radius': '0' });
    expect(look('.dialog__actions--touching > :last-child')).toMatchObject({ 'border-start-start-radius': '0', 'border-end-start-radius': '0' });
  });
});
