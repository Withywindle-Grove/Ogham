// The top row slides away on every screen (#1461): what a scroll does to it, as pure steps (topRowAway.ts). The layout
// spec (tests/layout/topRowAway.spec.ts) checks them on the real screen.
import { describe, expect, it } from 'vitest';
import { BAND_BACK_AFTER, FOLD_AGAIN_AFTER, FOLD_START, foldOnAlert } from './headerFoldRules.ts';
import { awayOnScroll, isAway } from './topRowAway.ts';

const ROW = 72;

describe('awayOnScroll', () => {
  // Purpose: until the page has scrolled past the row's own height, the row stays, so a small page never loses it.
  it('stays until the page has scrolled past the row', () => {
    expect(isAway(awayOnScroll(FOLD_START, ROW, ROW, false))).toBe(false);
    expect(isAway(awayOnScroll(FOLD_START, ROW + 1, ROW, false))).toBe(true);
  });

  // Purpose: a scroll up of about 150 px brings it back and a shorter one does not, so a small move never makes it flicker.
  it('comes back on a scroll up of about 150 px, not less', () => {
    const away = awayOnScroll(FOLD_START, 900, ROW, false);
    expect(isAway(awayOnScroll(away, 900 - BAND_BACK_AFTER + 1, ROW, false))).toBe(true);
    const back = awayOnScroll(away, 900 - BAND_BACK_AFTER, ROW, false);
    expect(isAway(back)).toBe(false);
    // And a scroll down from there slides it away again.
    expect(isAway(awayOnScroll(back, 900 - BAND_BACK_AFTER + FOLD_AGAIN_AFTER, ROW, false))).toBe(true);
  });

  // Purpose: while a menu of the row is open or the keyboard's focus is in it, a scroll down never slides it away; the
  // first scroll down once it is let go does.
  it('stays while held, and slides away on the next scroll down once let go', () => {
    const held = awayOnScroll(FOLD_START, 900, ROW, true);
    expect(isAway(held)).toBe(false);
    expect(isAway(awayOnScroll(held, 950, ROW, true))).toBe(false);
    expect(isAway(awayOnScroll(held, 900 + FOLD_AGAIN_AFTER, ROW, false))).toBe(true);
  });

  // Purpose: the held rule comes before the scroll rules: held past the row it is back ('band'), so a let-go scroll up or a
  // small scroll down from there keeps it; were held to give 'top', the scroll down below would slide it away at once.
  it('held past the row keeps it back, not as at the top', () => {
    const held = awayOnScroll(FOLD_START, 900, ROW, true);
    expect(held.mode).toBe('band');
    expect(isAway(awayOnScroll(held, 900 + FOLD_AGAIN_AFTER - 1, ROW, false))).toBe(false);
    expect(isAway(awayOnScroll(held, 890, ROW, false))).toBe(false);
  });

  // Purpose: a move the app makes itself (a Rules group landing on its heading) keeps the row where it was, where the
  // scroll rule alone would bring it back (a move up) or slide it away (a move down); the next scroll is measured from
  // there, 149 px up still away and 150 px back. Near the top it is as built; from the top to past the row it is back,
  // so a small scroll up keeps it; and held still wins over the rule.
  it("keeps its place on the app's own move, and held wins over that", () => {
    const away = awayOnScroll(FOLD_START, 900, ROW, false);
    const upTo = 900 - BAND_BACK_AFTER - 100;
    expect(isAway(awayOnScroll(away, upTo, ROW, false))).toBe(false);
    const kept = awayOnScroll(away, upTo, ROW, false, true);
    expect(isAway(kept)).toBe(true);
    expect(isAway(awayOnScroll(kept, upTo - BAND_BACK_AFTER + 1, ROW, false))).toBe(true);
    expect(isAway(awayOnScroll(kept, upTo - BAND_BACK_AFTER, ROW, false))).toBe(false);
    const back = awayOnScroll(away, 900 - BAND_BACK_AFTER, ROW, false);
    expect(isAway(awayOnScroll(back, 900 + 200, ROW, false))).toBe(true);
    expect(isAway(awayOnScroll(back, 900 + 200, ROW, false, true))).toBe(false);
    expect(isAway(awayOnScroll(away, ROW, ROW, false, true))).toBe(false);
    // From the top of the page to past the row: in view, and back ('band'), so a small scroll up keeps it.
    const landed = awayOnScroll(FOLD_START, 600, ROW, false, true);
    expect(landed.mode).toBe('band');
    expect(isAway(awayOnScroll(landed, 590, ROW, false))).toBe(false);
    expect(isAway(awayOnScroll(away, 600, ROW, true, true))).toBe(false);
  });

  // Purpose: at the top of the page it is as built, even from away.
  it('is back at the top of the page', () => {
    const away = awayOnScroll(FOLD_START, 900, ROW, false);
    expect(isAway(awayOnScroll(away, 0, ROW, false))).toBe(false);
  });

  // Purpose: a new urgent or notice item (or the focus moving in) brings it back, the same step as the GM's band.
  it('comes back on a new item', () => {
    const away = awayOnScroll(FOLD_START, 900, ROW, false);
    expect(isAway(foldOnAlert(away, false))).toBe(false);
  });
});
