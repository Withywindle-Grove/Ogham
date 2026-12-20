// The GM's header fold rules (FB-6, #1372; ff-4, ff-5; page 94, 94-3 to 94-6, 94-P2), as pure steps: what a scroll or a
// new alert does to the fold. The layout spec (tests/layout/headerFold.spec.ts) checks them on the real screen.
import { describe, expect, it } from 'vitest';
import { BAND_BACK_AFTER, FOLD_AGAIN_AFTER, FOLD_START, foldOnAlert, foldOnIdle, foldOnScroll, IDLE_AFTER_MS, newArrived, shortTurn, type FoldState } from './headerFoldRules.ts';

const at = (mode: FoldState['mode'], lastY: number, peak = lastY): FoldState => ({ mode, lastY, peak });

describe('foldOnScroll', () => {
  // Purpose: while the band still shows under the Menu bar, the header is as built, however the page moved (94-3).
  it('stays as built until the page has scrolled past the band', () => {
    expect(foldOnScroll(FOLD_START, 120, false, false)).toEqual(at('top', 120));
    expect(foldOnScroll(at('band', 900, 1200), 80, false, false)).toEqual(at('top', 80));
  });

  // Purpose: scrolling down past the band turns the Menu bar into the slim strip (94-4).
  it('folds to the strip once the band has scrolled away', () => {
    expect(foldOnScroll(at('top', 300), 420, true, false)).toEqual(at('strip', 420));
  });

  // Purpose: a page that opens already past the band (or is read with no move) is folded too, not left as built.
  it('folds to the strip when read past the band with no move', () => {
    expect(foldOnScroll(at('top', 500), 500, true, false).mode).toBe('strip');
  });

  // Purpose: a small scroll up keeps the strip, so the band never flickers over the row the GM is reading (critique 2).
  it('keeps the strip for a scroll up shorter than the threshold', () => {
    expect(foldOnScroll(at('strip', 1000), 1000 - BAND_BACK_AFTER + 1, true, false)).toEqual(at('strip', 1000 - BAND_BACK_AFTER + 1, 1000));
  });

  // Purpose: a scroll up of about 150 px brings the band back over the page (94-5), measured from the lowest point.
  it('brings the band back after a scroll up of the threshold, in steps too', () => {
    const halfway = foldOnScroll(at('strip', 1000), 920, true, false);
    expect(halfway.mode).toBe('strip');
    expect(foldOnScroll(halfway, 1000 - BAND_BACK_AFTER, true, false)).toEqual(at('band', 1000 - BAND_BACK_AFTER));
  });

  // Purpose: scrolling down folds the band again (ff-4), measured from the highest point since it came back, and the
  // next scroll up is measured from the new low point.
  it('folds the band again on a scroll down', () => {
    const higher = foldOnScroll(at('band', 800), 760, true, false);
    expect(higher).toEqual(at('band', 760));
    const down = foldOnScroll(higher, 760 + FOLD_AGAIN_AFTER, true, false);
    expect(down).toEqual(at('strip', 760 + FOLD_AGAIN_AFTER));
    expect(foldOnScroll(down, 700, true, false).mode).toBe('strip');
  });

  // Purpose: a page growing by a line as something arrives moves it a few pixels down; that keeps the band an alert
  // brought back (the band and the threshold FOLD_AGAIN_AFTER).
  it('keeps the band for a move down under the threshold', () => {
    expect(foldOnScroll(at('band', 549), 551, true, false)).toEqual(at('band', 551, 549));
    expect(foldOnScroll(at('band', 549), 549 + FOLD_AGAIN_AFTER - 1, true, false).mode).toBe('band');
  });

  // Purpose: a phone shows the strip only (ff-5, 94-P2): no scroll up brings the band back.
  it('never brings the band back on a phone', () => {
    expect(foldOnScroll(at('strip', 2000), 100, true, true).mode).toBe('strip');
  });
});

describe('foldOnAlert', () => {
  // Purpose: a new alert or notice brings the folded band back (F-082, ruled 17 Dec; 94-6).
  it('brings the band back from the strip', () => {
    expect(foldOnAlert(at('strip', 900), false)).toEqual(at('band', 900));
  });

  // Purpose: at the top of the page the band already shows, and a phone keeps its strip: an alert changes nothing.
  it('changes nothing at the top or on a phone', () => {
    expect(foldOnAlert(at('top', 0), false)).toEqual(at('top', 0));
    expect(foldOnAlert(at('strip', 900), true)).toEqual(at('strip', 900));
  });
});

describe('foldOnIdle', () => {
  // Purpose: with the GM's switch on, the idle minute folds the band back over the page to the strip, as a scroll down
  // does (FB-14, ff-6), and the next scroll up is measured from where the page stands.
  it('folds the band back over the page to the strip', () => {
    expect(foldOnIdle(at('band', 700, 640))).toEqual(at('strip', 700));
  });

  // Purpose: at the top of the page the header is as built (94-3), and a strip is already folded: the minute changes
  // neither.
  it('changes nothing at the top or in the strip', () => {
    expect(foldOnIdle(at('top', 0))).toEqual(at('top', 0));
    expect(foldOnIdle(at('strip', 900, 1000))).toEqual(at('strip', 900, 1000));
  });

  // Purpose: "idle" is about a minute (page 94 ⚑6).
  it('waits a minute', () => {
    expect(IDLE_AFTER_MS).toBe(60_000);
  });
});

describe('newArrived', () => {
  // Purpose: the first read of what waits sets the baseline; only an id not seen before is a new alert.
  it('is new only for an id not seen before', () => {
    expect(newArrived(null, ['a'])).toBe(false);
    expect(newArrived(new Set(['a']), ['a'])).toBe(false);
    expect(newArrived(new Set(['a', 'b']), ['b'])).toBe(false);
    expect(newArrived(new Set(['a']), ['a', 'c'])).toBe(true);
  });
});

describe('shortTurn', () => {
  // Purpose: the phone's strip says the step alone with a capital ("Turn 1"; 94-P2), else the band's whole heading.
  it('says the step with a capital, else the heading', () => {
    expect(shortTurn('turn 1', 'Dungeon, turn 1')).toBe('Turn 1');
    expect(shortTurn(null, 'No session yet')).toBe('No session yet');
    expect(shortTurn('  ', 'The Bog lurker fen')).toBe('The Bog lurker fen');
  });
});
