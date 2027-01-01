// @vitest-environment jsdom
// The raised tile (spec scene-build, "Rules for the whole Scene"; #1654; page 97). jsdom lays nothing out, so the widths
// here are stand-ins: a tile gives its word `ROOM` pixels, and a word needs ten pixels a letter at the full size. The
// real widths, colours and wrapping are checked in tests/layout/raisedTile.spec.ts. Invented words only.
// Purposes, each a plain sentence:
//   1. A tile is one button with its word as its name, or a fuller spoken name; a tap runs its action.
//   2. A tile that opens its own small tiles says whether they show; one that opens none says nothing about it.
//   3. Where every word fits, the row keeps its full size.
//   4. The longest word sets the whole row's size, so every tile in the row shrinks alike.
//   5. The row never shrinks under 16 px, however long a word is: two thirds of 24, and less of a shrink from a phone's 19.
//   6. A word that changes after the row was drawn is measured again.
//   7. The row is measured again when the fonts arrive, in WebKit too, which fires no `loadingdone`.
//   8. Beside a portrait the tiles are a named group; a washed tile and a red or gold icon take their tone's class.
//   9. A word too wide by less than a pixel shrinks the row too, or its last letter falls on a second line.
//  10. An unavailable tile with a reason keeps its name and its tap, tells a screen reader why, and is never the accent.
//      Its icon loses its meaning's colour too, so that it is grey as its word is (#2466, #2455).
//  11. At the least size the row gives up its tiles' whole side padding only for a single word too wide for its room; a
//      name of several words wraps and stays clear of the tile's edges (#2357).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RaisedTile, RaisedTiles } from './RaisedTile.tsx';

const ROOM = 101;
let letter = 10;
// The stylesheet isn't loaded here: a row's least size and a word's full size, as RaisedTile.css gives them.
const sizes = document.createElement('style');
const fullSize = (px: number) => {
  sizes.textContent = `.raised-tiles { font-size: 16px } .raised-tile__word { font-size: ${px}px }`;
};
const saved: [object, string, PropertyDescriptor | undefined][] = [];

function stub(target: object, key: string, value: PropertyDescriptor) {
  saved.push([target, key, Object.getOwnPropertyDescriptor(target, key)]);
  Object.defineProperty(target, key, { configurable: true, ...value });
}

beforeEach(() => {
  letter = 10;
  fullSize(24);
  document.head.append(sizes);
  stub(HTMLElement.prototype, 'clientWidth', { get: () => ROOM });
  stub(Range.prototype, 'getBoundingClientRect', {
    value(this: Range) {
      return { width: this.toString().length * letter };
    },
  });
});

afterEach(() => {
  cleanup();
  for (const [target, key, before] of saved.reverse()) {
    if (before) Object.defineProperty(target, key, before);
    else delete (target as Record<string, unknown>)[key];
  }
  saved.length = 0;
});

const row = (words: string[]) => (
  <RaisedTiles>
    {words.map((word, i) => (
      <RaisedTile key={i} icon={<svg />} word={word} onClick={() => {}} />
    ))}
  </RaisedTiles>
);
const fitOf = (root: HTMLElement) => Number((root.querySelector('.raised-tiles') as HTMLElement).style.getPropertyValue('--tile-fit'));

describe('the raised tile', () => {
  it('is one button, named by its word or its fuller name, and a tap runs its action', () => {
    const tapped = vi.fn();
    render(
      <RaisedTiles>
        <RaisedTile icon={<svg />} word="Drizzle" onClick={() => {}} />
        <RaisedTile icon={<svg />} word="No caller" name="Caller: No caller" onClick={tapped} />
      </RaisedTiles>,
    );
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Drizzle', 'Caller: No caller']);
    fireEvent.click(screen.getByRole('button', { name: 'Caller: No caller' }));
    expect(tapped).toHaveBeenCalledOnce();
  });

  it('unavailable with a reason: its name stays its word, the reason is its description, it loses the accent, and a tap still runs', () => {
    const tapped = vi.fn();
    render(<RaisedTile icon={<svg />} look="accent" word="Drizzle" unavailable="The sky is asleep." onClick={tapped} />);
    const tile = screen.getByRole('button', { name: 'Drizzle' });
    expect(tile.getAttribute('aria-disabled')).toBe('true');
    expect(tile.hasAttribute('disabled')).toBe(false);
    expect(document.getElementById(tile.getAttribute('aria-describedby')!)?.textContent).toBe('The sky is asleep.');
    expect(tile.className).not.toContain('raised-tile--accent');
    fireEvent.click(tile);
    expect(tapped).toHaveBeenCalledOnce();
  });

  it('unavailable: its icon loses the colour of its meaning', () => {
    render(<RaisedTile icon={<svg />} tone="time" word="Next turn" unavailable onClick={() => {}} />);
    expect(screen.getByRole('button', { name: 'Next turn' }).className).not.toContain('raised-tile--time-icon');
  });

  it('says whether its own tiles show, only where it has some', () => {
    render(
      <RaisedTiles>
        <RaisedTile icon={<svg />} word="Region" open={false} onClick={() => {}} />
        <RaisedTile look="accent" icon={<svg />} word="Move on" open onClick={() => {}} />
        <RaisedTile icon={<svg />} word="Drizzle" onClick={() => {}} />
      </RaisedTiles>,
    );
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-expanded'))).toEqual(['false', 'true', null]);
  });
});

describe('the tiles beside a portrait (#2141; 104-A1)', () => {
  it('stand in a named group, and the washed one takes its tone', () => {
    render(
      <RaisedTiles columns="portrait" label="Magic today">
        <button type="button">Portrait</button>
        <RaisedTile look="washed" tone="arcane" icon={<svg />} word="Memorise" onClick={() => {}} />
        <RaisedTile tone="disfavour" icon={<svg />} word="Patron" onClick={() => {}} />
      </RaisedTiles>,
    );
    expect(screen.getByRole('group', { name: 'Magic today' }).className).toBe('raised-tiles raised-tiles--portrait');
    expect(screen.getByRole('button', { name: 'Memorise' }).className).toBe('raised-tile raised-tile--washed raised-tile--arcane-icon');
    expect(screen.getByRole('button', { name: 'Patron' }).className).toBe('raised-tile raised-tile--quiet raised-tile--disfavour-icon');
  });
});

describe("a row's words shrink together", () => {
  it('keeps the full size where every word fits', () => {
    expect(fitOf(render(row(['Wren', 'Drizzle'])).container)).toBe(1);
  });

  it('takes the size the longest word needs, for the whole row', () => {
    // Twelve letters need 120 of the 100 there are to spare: 100 / 120.
    expect(fitOf(render(row(['Wren', 'Freezing fog', 'Bog lurkers'])).container)).toBeCloseTo(100 / 120, 5);
  });

  it('shrinks for a word that is wider than its tile by less than a pixel', () => {
    // The tile may have half a pixel less than the 101 it reads as: ten letters of 10.07 need 100.7.
    letter = 10.07;
    expect(fitOf(render(row(['Encounters'])).container)).toBeCloseTo(100 / 100.7, 5);
  });

  it('stops at two thirds, however long the word', () => {
    expect(fitOf(render(row(['Bartholomew Underhill of the Reed Causeway'])).container)).toBeCloseTo(16 / 24, 5);
  });

  it('stops at 16 px where the full size is smaller too, as on a phone', () => {
    fullSize(19);
    expect(fitOf(render(row(['Bartholomew Underhill of the Reed Causeway'])).container)).toBeCloseTo(16 / 19, 5);
  });

  it('gives up the whole padding for a single word too wide for its room, not for a name that can wrap', () => {
    const wholeWidth = (word: string) => {
      cleanup();
      return render(row([word])).container.querySelector('.raised-tiles')!.getAttribute('data-smallest');
    };
    // At two thirds a letter is 6.7 px: "Bartholomew" needs 73 of the 100, "Thunderstorm-bringer" 133.
    expect(wholeWidth('Bartholomew Underhill of the Reed Causeway')).toBe('');
    expect(wholeWidth('Thunderstorm-bringer')).toBe('whole');
    expect(wholeWidth('Drizzle')).toBeNull();
  });

  it('measures again when a word changes, and grows back', async () => {
    const { container, rerender } = render(row(['Freezing fog']));
    expect(fitOf(container)).toBeLessThan(1);
    await act(async () => rerender(row(['Drizzle'])));
    expect(fitOf(container)).toBe(1);
  });

  it('measures again once the fonts are in, with no loadingdone', async () => {
    let arrive = () => {};
    const ready = new Promise<void>((done) => (arrive = done));
    stub(document, 'fonts', { value: { ready, addEventListener: () => {}, removeEventListener: () => {} } });
    const { container } = render(row(['Encounter']));
    expect(fitOf(container)).toBe(1);
    letter = 12;
    await act(async () => arrive());
    expect(fitOf(container)).toBeCloseTo(100 / 108, 5);
  });
});
