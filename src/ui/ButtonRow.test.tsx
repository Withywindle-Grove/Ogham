// @vitest-environment jsdom
// The row of choices (std-7, std-12, prt-2, prt-11; page 105, 105-3 and 105-3P; #2322). The drawn part, read as a person
// reads it; its sizes are a real browser's to measure (tests/layout/choiceRow.spec.ts). Invented words only. Purposes:
//   1. A row whose words do not fit takes two rows, then the list, and comes back when there is room.
//   2. Five parts stay on one line by the length of their words, then take two rows (97-H32); two parts, and six, have no
//      two rows; three and four keep equal parts (105-3).
//   3. New words are measured again.
//   4. The picked part says so by its pressed state; with no answer no part looks picked (#2100).
//   5. A tap hands over the choice and its button; an option can have a spoken name of its own.
//   6. Answers act at once, so none is a pressed choice; a reaction's range and meaning are in its name.
//   7. A webfont that arrives late, and a new text size, make the words wider in a row that keeps its width: both are
//      measured again. WebKit says a font is `loading` and never `loadingdone`; a load that changes no word measures nothing.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ButtonRow } from './ButtonRow.tsx';
import { applyTextSize } from './textSize.ts';

/** The faked page: how wide the row is, and how wide a letter is drawn (jsdom draws nothing). */
let rowWidth = 600;
let resized: (() => void)[] = [];
let letter = 10;

const shapeOf = (row: Element) => row.getAttribute('data-shape');
/** How many parts share this part's line: of five in two rows, three on the first and two on the second. */
const onItsLine = (part: Element) => {
  const parts = [...part.parentElement!.children];
  if (shapeOf(part.parentElement!) === 'two') return parts.length === 5 && parts.indexOf(part) < 3 ? 3 : 2;
  return shapeOf(part.parentElement!) === 'list' ? 1 : parts.length;
};

beforeEach(() => {
  rowWidth = 600;
  letter = 10;
  resized = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(run: () => void) {
        resized.push(run);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => {
    run();
    return 0;
  });
  const drawn = (el: Element) => (el.textContent ?? '').length * letter;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.tagName !== 'BUTTON') return rowWidth;
    const line = this.parentElement!;
    // By the length of the words: each has its own while they all fit on the line.
    if (shapeOf(line) === 'words') return drawn(line) <= rowWidth ? drawn(this) : 0;
    return rowWidth / onItsLine(this);
  });
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.tagName === 'BUTTON' ? Math.max(this.clientWidth, drawn(this)) : rowWidth;
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const options = (...labels: string[]) => labels.map((label) => ({ value: label, label }));
const row = () => screen.getByRole('group');
const resize = (width: number) => {
  rowWidth = width;
  act(() => resized.forEach((run) => run()));
};

describe('the row of choices', () => {
  it('takes two rows where its words do not fit, then the list, and comes back when there is room', () => {
    render(<ButtonRow label="Way of exploring" options={options('Dungeon', 'Point to point', 'Wilderness', 'Waterborne')} value="Dungeon" onChange={() => undefined} />);
    expect(shapeOf(row())).toBe('row');
    resize(400);
    expect(shapeOf(row())).toBe('two');
    resize(200);
    expect(shapeOf(row())).toBe('list');
    resize(400);
    expect(shapeOf(row())).toBe('two');
    resize(600);
    expect(shapeOf(row())).toBe('row');
  });

  it('keeps five on one line by the length of their words, then takes two rows, then the list', () => {
    // 37 letters in all, 13 in the longest: 370 and 130 wide.
    render(<ButtonRow label="How long" options={options('Turns', 'Hours', 'Days', 'Until rest', 'Until removed')} value={null} onChange={() => undefined} />);
    expect(shapeOf(row())).toBe('words');
    resize(700);
    expect(shapeOf(row())).toBe('row');
    resize(360);
    expect(shapeOf(row())).toBe('two');
    resize(240);
    expect(shapeOf(row())).toBe('list');
  });

  it('gives two parts, and six, the list where they do not fit one line; four never take widths of their own', () => {
    rowWidth = 180;
    const { rerender } = render(<ButtonRow label="Read" options={options('Common tongue', 'Arcane')} value={null} onChange={() => undefined} />);
    expect(shapeOf(row())).toBe('list');
    rerender(<ButtonRow label="Read" options={options('One', 'Two', 'Three', 'Four', 'Five', 'Six')} value={null} onChange={() => undefined} />);
    expect(shapeOf(row())).toBe('list');
    rowWidth = 400;
    rerender(<ButtonRow label="Read" options={options('A', 'B', 'C', 'Point to point')} value={null} onChange={() => undefined} />);
    expect(shapeOf(row())).toBe('two');
  });

  it('is measured again when its words change', () => {
    rowWidth = 180;
    const { rerender } = render(<ButtonRow label="Read" options={options('The drowned mill', 'Salt')} value={null} onChange={() => undefined} />);
    expect(shapeOf(row())).toBe('list');
    rerender(<ButtonRow label="Read" options={options('Mill', 'Salt')} value={null} onChange={() => undefined} />);
    expect(shapeOf(row())).toBe('row');
  });

  it('is measured again when a later font arrives, with no loadingdone (WebKit), and not when it changes no word', async () => {
    let arrive = () => {};
    const fonts = Object.assign(new EventTarget(), { ready: Promise.resolve() });
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    // jsdom draws no words, so it has no box for them.
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
      value(this: Range) {
        return { width: this.toString().length * letter };
      },
      configurable: true,
    });
    try {
      render(<ButtonRow label="Read" options={options('Common', 'Arcane')} value={null} onChange={() => undefined} />);
      await act(async () => {});
      expect(shapeOf(row())).toBe('row');
      // Each measure tries the shapes on the row; a load that changes no word tries none.
      const tried = new MutationObserver(() => undefined);
      tried.observe(row(), { attributes: true });
      await act(async () => fonts.dispatchEvent(new Event('loading')));
      expect(tried.takeRecords()).toHaveLength(0);
      fonts.ready = new Promise<void>((done) => (arrive = done));
      fonts.dispatchEvent(new Event('loading'));
      letter = 60;
      await act(async () => arrive());
      expect(shapeOf(row())).toBe('list');
    } finally {
      cleanup();
      Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
      Reflect.deleteProperty(document, 'fonts');
    }
  });

  it('is measured again at a new text size', async () => {
    applyTextSize('standard');
    render(<ButtonRow label="Read" options={options('Common', 'Arcane')} value={null} onChange={() => undefined} />);
    expect(shapeOf(row())).toBe('row');
    letter = 60;
    await act(async () => applyTextSize('larger'));
    expect(shapeOf(row())).toBe('list');
    letter = 10;
    await act(async () => applyTextSize('standard'));
    expect(shapeOf(row())).toBe('row');
  });

  it('presses the picked part alone, and none while there is no answer', () => {
    const { rerender } = render(<ButtonRow label="Load" options={options('Coins', 'Slots')} value="Slots" onChange={() => undefined} />);
    const pressed = () => within(row()).getAllByRole('button').map((b) => b.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['false', 'true']);
    rerender(<ButtonRow label="Load" options={options('Coins', 'Slots')} value={null} onChange={() => undefined} />);
    expect(pressed()).toEqual(['false', 'false']);
  });

  it('hands over the choice and the button that was tapped, and speaks an option’s own name', async () => {
    const onChange = vi.fn();
    render(<ButtonRow label="Ways from here" options={[{ value: 'up', label: 'The mill', said: 'Up to The mill', icon: 'chevron-up' }]} value={null} onChange={onChange} />);
    const up = screen.getByRole('button', { name: 'Up to The mill' });
    await userEvent.click(up);
    expect(onChange).toHaveBeenCalledWith('up', up);
  });

  it('never presses an answer, and names a reaction by its range, result and meaning', () => {
    const { rerender } = render(<ButtonRow answers label="Who won?" options={options('Party', 'Tie')} value={null} onChange={() => undefined} />);
    expect(within(row()).getAllByRole('button').some((b) => b.hasAttribute('aria-pressed'))).toBe(false);
    rerender(<ButtonRow answers reaction label="The reaction" options={[{ value: '0', label: 'Wary', range: '6–8', meaning: 'They wait.' }]} value={null} onChange={() => undefined} />);
    expect(screen.getByRole('button', { name: '6–8, Wary, They wait.' })).toBeTruthy();
    expect(shapeOf(row())).toBe('list');
  });
});
