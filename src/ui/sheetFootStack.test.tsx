// @vitest-environment jsdom
// How a pop-up's foot fits its words (prt-6; page 105, 105-2 and 105-2P; #2321): equal parts of one row at 20 px, then
// the whole foot at 16 px, then a list. jsdom draws no layout, so the foot's room and each button's width at 20 and at
// 16 px are given; the real browser's are measured in tests/layout/sheetFoot.spec.ts. Purposes:
//   * words that fit at 20 px stay a row at 20 px;
//   * words that fit only at 16 px make the whole foot 16 px, still a row; the widest word decides, not their sum;
//   * words that do not fit at 16 px make the list, which is at 20 px again;
//   * a foot that fits again after a wider screen goes back to a row at 20 px;
//   * a button alone is never a list;
//   * words beside a button take a part of the row but are not measured;
//   * a line over a button (the variant "Line over") takes no part: the button has the whole row, and is never a list;
//   * a foot that is not drawn (no width) is left alone;
//   * every Dialog measures its feet as it opens (the measure is wired to the card);
//   * a button that comes into a foot without the card changing size is measured too;
//   * a font that loads after the pop-up opened makes its feet measured again (Safari never fires `loadingdone`), but
//     not after one that changes no word;
//   * a card that gets wider has its feet measured again; one whose height alone changes does not (each measure lays the
//     whole page out again: the gallery's Safari check ran out of time on it, run 52400717374);
//   * a foot gives its buttons in the order written: the plain one, then the main one.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog, stackFeet } from './Dialog.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const rect = (width: number) => ({ top: 100, bottom: 156, height: 56, left: 0, right: width, width, x: 0, y: 100, toJSON: () => ({}) }) as DOMRect;

const LESS = 'dialog__actions--less';
const LIST = 'dialog__actions--stacked';

/** How the foot stands: 20 px in a row, 16 px in a row, or the list. */
function look(foot: HTMLElement): '20 px' | '16 px' | 'list' {
  const [less, list] = [LESS, LIST].map((name) => foot.classList.contains(name));
  expect(less && list, 'a foot is never both').toBe(false);
  return list ? 'list' : less ? '16 px' : '20 px';
}

/** A card with one foot `room` wide whose buttons' words need these widths, `[at 20 px, at 16 px]`. */
function cardWith(room: number, words: [number, number][], beside = false): { card: HTMLElement; foot: HTMLElement; setRoom: (next: number) => void } {
  const card = document.createElement('div');
  const foot = document.createElement('div');
  foot.className = 'dialog__actions';
  let now = room;
  foot.getBoundingClientRect = () => rect(now);
  if (beside) {
    const hint = document.createElement('span');
    hint.getBoundingClientRect = () => rect(900);
    foot.append(hint);
  }
  for (const [at20, at16] of words) {
    const b = document.createElement('button');
    b.getBoundingClientRect = () => rect(foot.classList.contains(LESS) ? at16 : at20);
    foot.append(b);
  }
  card.append(foot);
  return { card, foot, setRoom: (next) => (now = next) };
}

describe("how a foot fits its words (prt-6)", () => {
  it('keeps words that fit at 20 px in a row at 20 px', () => {
    const { card, foot } = cardWith(400, [
      [200, 160],
      [120, 96],
    ]);
    stackFeet(card);
    expect(look(foot)).toBe('20 px');
  });

  it('takes 16 px for the whole foot when the widest words do not fit their part at 20 px', () => {
    // 100 + 220 fits 400 as a sum, but not in two parts of 200.
    const { card, foot } = cardWith(400, [
      [100, 80],
      [220, 176],
    ]);
    stackFeet(card);
    expect(look(foot)).toBe('16 px');
  });

  it('makes the list when 16 px does not fit either', () => {
    const { card, foot } = cardWith(300, [
      [180, 144],
      [90, 72],
      [90, 72],
    ]);
    stackFeet(card);
    expect(look(foot)).toBe('list');
  });

  // Purpose (#2401, found in Safari at 375 px): words less than half a pixel wider than their part wrap all the same, so
  // the foot takes 16 px; the browser's own rounding of a width that fits exactly does not.
  it('takes 16 px for words a part of a pixel too wide, not for a rounding', () => {
    const over = cardWith(343, [
      [100, 80],
      [171.9, 137],
    ]);
    stackFeet(over.card);
    expect(look(over.foot)).toBe('16 px');
    const exact = cardWith(343, [
      [100, 80],
      [171.515625, 137],
    ]);
    stackFeet(exact.card);
    expect(look(exact.foot)).toBe('20 px');
  });

  // Purpose (#2401): a page's foot of three in two columns gives its last button the whole row, so only the first two
  // are held to a half; the same words in three equal parts would make the list.
  it('measures the last button of a foot in fewer columns against the whole row', () => {
    const words: [number, number][] = [
      [150, 120],
      [160, 128],
      [300, 240],
    ];
    const { card, foot } = cardWith(343, words);
    // On the page: jsdom reads a style only there.
    document.body.append(card);
    foot.style.setProperty('--foot-columns', '2');
    stackFeet(card);
    expect(look(foot)).toBe('20 px');
    card.remove();
    const plain = cardWith(343, words);
    stackFeet(plain.card);
    expect(look(plain.foot)).toBe('list');
  });

  // Purpose (#2401, X1): a foot that is not in equal parts (Decide later, Back's icon and Next on a phone) is left alone.
  it('leaves a foot alone that is not in equal parts', () => {
    const { card, foot } = cardWith(100, [
      [200, 160],
      [200, 160],
    ]);
    document.body.append(card);
    foot.style.display = 'flex';
    stackFeet(card);
    expect(look(foot)).toBe('20 px');
    card.remove();
  });

  it('goes back to a row at 20 px once the words fit again', () => {
    const { card, foot, setRoom } = cardWith(200, [
      [180, 144],
      [90, 72],
    ]);
    stackFeet(card);
    expect(look(foot)).toBe('list');
    setRoom(400);
    stackFeet(card);
    expect(look(foot)).toBe('20 px');
  });

  it('never makes a list of a button alone', () => {
    const { card, foot } = cardWith(100, [[300, 240]]);
    stackFeet(card);
    expect(look(foot)).toBe('16 px');
  });

  it('counts words beside a button as a part, and does not measure them', () => {
    const fits = cardWith(400, [[200, 160]], true);
    stackFeet(fits.card);
    expect(look(fits.foot)).toBe('20 px');
    const half = cardWith(400, [[220, 176]], true);
    stackFeet(half.card);
    expect(look(half.foot)).toBe('16 px');
  });

  it('counts no part for a line over the button: the button is judged against the whole row', () => {
    const fits = cardWith(400, [[220, 176]], true);
    fits.foot.classList.add('dialog__actions--line-over');
    stackFeet(fits.card);
    expect(look(fits.foot)).toBe('20 px');
    const wide = cardWith(400, [[500, 420]], true);
    wide.foot.classList.add('dialog__actions--line-over');
    stackFeet(wide.card);
    expect(look(wide.foot)).toBe('16 px');
  });

  it('leaves a foot that is not drawn alone', () => {
    const { card, foot } = cardWith(0, [
      [180, 144],
      [90, 72],
    ]);
    stackFeet(card);
    expect(look(foot)).toBe('20 px');
  });
});

function Foot({ two }: { two: boolean }) {
  return (
    <Dialog label="Storm lantern" onClose={() => undefined}>
      <div className="dialog__actions" data-testid="foot">
        {two && (
          <button type="button" className="button-secondary">
            Leave it
          </button>
        )}
        <button type="button" className="button-primary">
          Buy it
        </button>
      </div>
    </Dialog>
  );
}

/** Every button needs 80 px and every foot has 100: one fits, two never do. */
function narrowFeet() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return rect(this.tagName === 'BUTTON' ? 80 : 100);
  });
}

describe("a Dialog's feet are measured (prt-6)", () => {
  it('measures its feet as it opens', () => {
    narrowFeet();
    render(<Foot two />);
    expect(look(screen.getByTestId('foot'))).toBe('list');
  });

  it('measures again when a button comes into a foot without the card changing size', async () => {
    narrowFeet();
    const { rerender } = render(<Foot two={false} />);
    expect(look(screen.getByTestId('foot'))).toBe('20 px');
    rerender(<Foot two />);
    await waitFor(() => expect(look(screen.getByTestId('foot'))).toBe('list'));
  });

  it('measures again after a font that starts to load once the pop-up is open, as Safari loads it, and not when it changes no word', async () => {
    // Safari's document.fonts: `ready` is settled as the pop-up opens, then `loading` and a new `ready`, no `loadingdone`.
    let arrive = () => {};
    const fonts = Object.assign(new EventTarget(), { ready: Promise.resolve() });
    Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
    try {
      let word = 80;
      let measures = 0;
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        if (this.tagName === 'BUTTON') measures += 1;
        return rect(this.tagName === 'BUTTON' ? word : 100);
      });
      // jsdom draws no words, so it has no box for them.
      Object.defineProperty(Range.prototype, 'getBoundingClientRect', { value: () => rect(word), configurable: true });
      render(<Foot two />);
      await fonts.ready;
      expect(look(screen.getByTestId('foot'))).toBe('list');
      measures = 0;
      fonts.dispatchEvent(new Event('loading'));
      await fonts.ready;
      expect(measures, 'the same words: nothing measured').toBe(0);
      fonts.ready = new Promise<void>((done) => (arrive = done));
      fonts.dispatchEvent(new Event('loading'));
      word = 40;
      arrive();
      await waitFor(() => expect(look(screen.getByTestId('foot'))).toBe('20 px'));
    } finally {
      cleanup();
      Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
      Reflect.deleteProperty(document, 'fonts');
    }
  });

  it('measures again when the card gets wider, and not when only its height changes', async () => {
    const resized: (() => void)[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(tell: () => void) {
          resized.push(tell);
        }
        observe() {}
        disconnect() {}
      },
    );
    let width = 100;
    let measures = 0;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.tagName === 'BUTTON') measures += 1;
      return rect(this.tagName === 'BUTTON' ? 80 : width);
    });
    try {
      render(<Foot two />);
      expect(look(screen.getByTestId('foot'))).toBe('list');
      measures = 0;
      // Each measure waits for the next frame.
      const nextFrame = () => new Promise((done) => requestAnimationFrame(done));
      resized.forEach((tell) => tell());
      await nextFrame();
      expect(measures, 'the same width: nothing measured').toBe(0);
      width = 400;
      resized.forEach((tell) => tell());
      await nextFrame();
      expect(look(screen.getByTestId('foot'))).toBe('20 px');
    } finally {
      cleanup();
      vi.unstubAllGlobals();
    }
  });

  it('gives the buttons in the order plain, main, as a row and as a list', () => {
    const names = () => within(screen.getByTestId('foot')).getAllByRole('button').map((b) => b.textContent);
    const { unmount } = render(<Foot two />);
    expect(names()).toEqual(['Leave it', 'Buy it']);
    unmount();
    narrowFeet();
    render(<Foot two />);
    expect(look(screen.getByTestId('foot'))).toBe('list');
    expect(names()).toEqual(['Leave it', 'Buy it']);
  });
});
