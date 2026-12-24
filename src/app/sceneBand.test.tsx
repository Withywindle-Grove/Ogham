// @vitest-environment jsdom
// The Scene's step and session buttons and its facts row as parts (plan dec-9-the-whole-scene rows S1, S4 and S9; page
// 16, approved 2026-11-14): what they draw, what a tap does, and that they hold no button that does nothing.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { BandTool, FactsRow, lastLineShifts, NextTurnButton, SessionButton } from './SceneBand.tsx';

afterEach(cleanup);

const fact = (f: Partial<Fact> & Pick<Fact, 'id' | 'label' | 'value'>): Fact => ({ sub: null, state: 'quiet', warn: false, die: null, ...f });

describe('the step and session buttons (S1, S2)', () => {
  // Purpose: Next turn carries the hourglass and its words; it is the accent only when told so.
  it('draws Next turn with its icon, plain or as the accent', () => {
    const onTap = vi.fn();
    const { rerender } = render(<NextTurnButton label="Next turn" accent={false} onTap={onTap} />);
    const button = screen.getByRole('button', { name: 'Next turn' });
    expect(button.className).toContain('button-secondary');
    expect(button.querySelector('svg')).toBeTruthy();
    fireEvent.click(button);
    expect(onTap).toHaveBeenCalledTimes(1);
    rerender(<NextTurnButton label="Next turn" accent onTap={onTap} />);
    expect(screen.getByRole('button', { name: 'Next turn' }).className).toContain('button-primary');
  });

  // Purpose (ic-4, S17; page 16, T3a, T3b): the session button reads "Start" or "Resume" with the campfire beside it,
  // and is read aloud by its whole name, "Start session" or "Resume session".
  it('draws the session button as Start or Resume with the campfire', () => {
    const { rerender } = render(<SessionButton resume accent onTap={() => undefined} />);
    const button = screen.getByRole('button', { name: 'Resume session' });
    expect(button.className).toContain('button-primary');
    expect(button.textContent).toBe('Resume');
    expect(button.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.campfire.d);
    rerender(<SessionButton resume={false} accent={false} onTap={() => undefined} />);
    const start = screen.getByRole('button', { name: 'Start session' });
    expect(start.textContent).toBe('Start');
    expect(start.className).toContain('button-secondary');
    expect(start.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.campfire.d);
  });
});

describe('the facts row (S4)', () => {
  // Purpose: each fact shows its label, its one-line value and its small line, and a tap opens that fact.
  it('draws each fact, and a tap opens it', () => {
    const onOpen = vi.fn();
    render(
      <FactsRow
        facts={[fact({ id: 'weather', label: 'Weather', value: 'Drizzle', sub: 'Wet.' }), fact({ id: 'check', label: 'Encounter check', value: 'On every move', sub: '1 in 6', die: 'd6' })]}
        onOpen={onOpen}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Weather/ }));
    expect(onOpen).toHaveBeenCalledWith('weather');
    expect(screen.getByText('On every move')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Encounter check/ }).querySelector('.die-glyph, svg')).toBeTruthy();
  });

  // Purpose: a due fact and a dark fact are told apart by their words and the warning sign, not by colour alone.
  it('marks a due fact and a dark one by class and by words', () => {
    render(
      <FactsRow
        facts={[fact({ id: 'rest', label: 'Rest', value: 'Rest due', state: 'due' }), fact({ id: 'light', label: 'Light', value: 'No light', state: 'dark', warn: true })]}
        onOpen={() => undefined}
      />,
    );
    const rest = screen.getByRole('button', { name: /Rest due/ });
    const light = screen.getByRole('button', { name: /No light/ });
    expect(rest.className).toContain('scene-fact--due');
    expect(light.className).toContain('scene-fact--dark');
    expect(light.textContent).toContain('No light');
    expect(light.querySelector('.scene-fact__warn svg')).toBeTruthy();
  });

  // Purpose: with no facts there is no row at all (before the first session).
  it('draws nothing with no facts', () => {
    const { container } = render(<FactsRow facts={[]} onOpen={() => undefined} />);
    expect(container.innerHTML).toBe('');
  });

  // Purpose (Q4): during an expedition one, two or three facts take the centred variant; four facts, and the row
  // between expeditions (already centred), do not.
  it('names the few-facts variant for one to three facts during an expedition only', () => {
    const facts = (n: number) => (['weather', 'light', 'rest', 'check'] as const).slice(0, n).map((id) => fact({ id, label: id, value: 'Fair' }));
    for (const n of [1, 2, 3]) {
      const { container, unmount } = render(<FactsRow facts={facts(n)} onOpen={() => undefined} />);
      expect(container.querySelector('.scene-facts')!.className).toContain('scene-facts--few');
      unmount();
    }
    const four = render(<FactsRow facts={facts(4)} onOpen={() => undefined} />);
    expect(four.container.querySelector('.scene-facts')!.className).not.toContain('scene-facts--few');
    four.unmount();
    const between = render(<FactsRow facts={facts(2)} onOpen={() => undefined} centred />);
    expect(between.container.querySelector('.scene-facts')!.className).toBe('scene-facts scene-facts--centred');
  });

  // Purpose (Q4, the review of #110): when a fact comes or goes, the row still watches every tile it now holds (not a
  // tile that has gone), so a later text-size change re-counts the tracks and no tile is placed past the row's end.
  it('watches the tiles it holds after a fact comes or goes', () => {
    // Every live observer and what it watches (a tile's own value line has observers too; only the row's counts).
    const live = new Set<Set<Element>>();
    class FakeObserver {
      private mine = new Set<Element>();
      observe(el: Element) {
        this.mine.add(el);
        live.add(this.mine);
      }
      disconnect() {
        live.delete(this.mine);
      }
      unobserve() {}
    }
    vi.stubGlobal('ResizeObserver', FakeObserver);
    try {
      const two = [fact({ id: 'weather', label: 'Weather', value: 'Fair' }), fact({ id: 'light', label: 'Light', value: 'No light' })];
      const { container, rerender } = render(<FactsRow facts={two} onOpen={() => undefined} />);
      rerender(<FactsRow facts={[fact({ id: 'light', label: 'Light', value: 'No light' }), fact({ id: 'rest', label: 'Rest', value: 'Fair' })]} onOpen={() => undefined} />);
      const row = container.querySelector('.scene-facts')!;
      const rowWatch = [...live].find((watched) => watched.has(row));
      expect(rowWatch).toBeTruthy();
      expect(row.children).toHaveLength(2);
      for (const tile of row.children) expect(rowWatch!.has(tile)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('the last line of a few facts (Q4)', () => {
  // Purpose: in a row of four tracks, one, two and three tiles move half the free tracks each, so their middle is the
  // row's middle; four move nothing.
  it('centres a short line in four tracks', () => {
    expect(lastLineShifts(1, 4)).toEqual([1.5]);
    expect(lastLineShifts(2, 4)).toEqual([1, 1]);
    expect(lastLineShifts(3, 4)).toEqual([0.5, 0.5, 0.5]);
    expect(lastLineShifts(4, 4)).toEqual([0, 0, 0, 0]);
  });

  // Purpose: where the column fits fewer across, only the last line that is not full moves; a full line stays.
  it('moves only the last line that is not full', () => {
    expect(lastLineShifts(2, 3)).toEqual([0.5, 0.5]);
    expect(lastLineShifts(3, 3)).toEqual([0, 0, 0]);
    expect(lastLineShifts(3, 2)).toEqual([0, 0, 0.5]);
    expect(lastLineShifts(1, 1)).toEqual([0]);
  });

  // Purpose: where the browser gives no tracks (no layout), nothing moves.
  it('moves nothing with no tracks', () => {
    expect(lastLineShifts(2, 0)).toEqual([0, 0]);
  });
});

describe('the icon button beside the step (S2)', () => {
  // Purpose: an icon button is named by its whole words, is never the accent, and runs on a tap.
  it('is named by its words, plain, and tappable', () => {
    const onTap = vi.fn();
    render(<BandTool label="Encounter check" icon={<svg />} onTap={onTap} />);
    const button = screen.getByRole('button', { name: 'Encounter check' });
    expect(button.className).toContain('button-secondary');
    fireEvent.click(button);
    expect(onTap).toHaveBeenCalledTimes(1);
  });
});

describe("a fact's value and small line on one line each (tv-1 as corrected, mc-39b)", () => {
  const LONG = 'Freezing fog rolling in off the drowned marshes';
  const LONG_SUB = 'Wet. Lighting a campfire is hard, and every lantern gutters in the damp.';
  const css = async () => {
    const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };
    return fs.readFileSync('./src/app/SceneBand.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  };
  const rule = (text: string, selector: string) => {
    const at = text.indexOf(`${selector} {`);
    return at < 0 ? '' : text.slice(at, text.indexOf('}', at));
  };

  // Purpose: the tile may cut its value and small line, so its accessible name always holds both whole, for the
  // shortest weather and the longest alike.
  it('names the tile with the whole value and small line', () => {
    render(<FactsRow facts={[fact({ id: 'weather', label: 'Weather', value: LONG, sub: LONG_SUB }), fact({ id: 'rest', label: 'Rest', value: 'Fair' })]} onOpen={() => undefined} />);
    expect(screen.getByRole('button', { name: `Weather: ${LONG}. ${LONG_SUB}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rest: Fair.' })).toBeTruthy();
  });

  // Purpose: a value that overruns its one line at the large size is marked to drop one step; one that fits is not.
  it('marks a value that overruns its line, and only that one', () => {
    const widths = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return (this.textContent ?? '').length > 20 ? 400 : 40;
    });
    const client = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(160);
    try {
      render(<FactsRow facts={[fact({ id: 'weather', label: 'Weather', value: LONG }), fact({ id: 'rest', label: 'Rest', value: 'Fair' })]} onOpen={() => undefined} />);
      const values = [...document.querySelectorAll<HTMLElement>('.scene-fact__value-text')];
      expect(values.map((v) => v.dataset.fit ?? null)).toEqual(['smaller', null]);
    } finally {
      widths.mockRestore();
      client.mockRestore();
    }
  });

  // Purpose: the stylesheet keeps the value and the small line to one line each, cut with an ellipsis, never wrapped;
  // the smaller step is one step down the scale and never under 16 (the phone's check keeps T8a's own 14).
  it('keeps one line, cut with an ellipsis, one step smaller, never under 16', async () => {
    const text = await css();
    for (const part of ['.scene-fact__value-text', '.scene-fact__sub-text']) {
      const r = rule(text, part);
      expect(r).toMatch(/white-space:\s*nowrap/);
      expect(r).toMatch(/text-overflow:\s*ellipsis/);
      expect(r).toMatch(/overflow:\s*hidden/);
    }
    expect(text).not.toMatch(/overflow-wrap:\s*break-word/);
    expect(rule(text, ".scene-fact__value-text[data-fit='smaller']")).toMatch(/font-size:\s*var\(--fact-value-smaller\)/);
    const at = text.indexOf('@media (max-width: 599px) {\n  .scene-fact {') >= 0 ? text.indexOf('@media (max-width: 599px) {\n  .scene-fact {') : text.indexOf('@media (max-width: 599px) {\r\n  .scene-fact {');
    const [wide, phone] = [text.slice(0, at), text.slice(at)];
    expect(rule(wide, '.scene-fact__value')).toMatch(/--fact-value:\s*var\(--text-24\);\s*--fact-value-smaller:\s*var\(--text-20\)/);
    expect(rule(wide, '.scene-fact--check .scene-fact__value')).toMatch(/--fact-value:\s*var\(--text-20\);\s*--fact-value-smaller:\s*var\(--text-16\)/);
    expect(rule(phone, '.scene-fact__value')).toMatch(/--fact-value:\s*var\(--text-16\);\s*--fact-value-smaller:\s*var\(--text-16\)/);
  });
});
