import { describe, expect, it } from 'vitest';
import {
  bandSourceWords,
  bonusHpNow,
  bonusTakeOf,
  bonusWords,
  burstWords,
  burstWordsWithBonus,
  downAtOf,
  hpLine,
  hurtOf,
  readHpInput,
  shownHp,
  splitHpChange,
  splitWords,
  setHp,
  stepWithBonus,
  tookBonusWords,
  typedHp,
  type HpAndBonus,
} from './hp.ts';

describe('hit points', () => {
  it('an empty current HP shows as full, and stays empty when there is no max either', () => {
    expect(shownHp(null, 14)).toBe(14);
    expect(shownHp(9, 14)).toBe(9);
    expect(shownHp(null, null)).toBeNull();
  });

  it('reads "11 of 14", says when HP is over max, and shows just the number with no max', () => {
    expect(hpLine(11, 14)).toBe('11 of 14');
    expect(hpLine(-3, 14)).toBe('-3 of 14');
    expect(hpLine(16, 14)).toBe('16 of 14, over max');
    expect(hpLine(7, null)).toBe('7');
  });

  it('the keypad takes any whole number, negatives too, and nothing else', () => {
    expect(readHpInput(' 12 ')).toBe(12);
    expect(readHpInput('-4')).toBe(-4);
    expect(readHpInput('0')).toBe(0);
    for (const bad of ['', '3.5', 'ten', '1e2', '--1']) expect(readHpInput(bad)).toBeNull();
  });

  // Hit points in place (2026-11-08; #2380): − stops at 0 and never raises a figure already below it; + heals below the
  // most, and with no most it always does.
  it('− and + step by one, − stops at 0, and + heals up to the most, or on and on with none', () => {
    const hp = (now: number, max: number | null, step: 1 | -1) => stepWithBonus({ hp: now, bonus: 0 }, max, step);
    expect(hp(5, 8, -1)).toEqual({ hp: 4, bonus: 0 });
    expect(hp(0, 8, -1)).toEqual({ hp: 0, bonus: 0 });
    expect(hp(-2, 8, -1)).toEqual({ hp: -2, bonus: 0 });
    expect(hp(7, 8, 1)).toEqual({ hp: 8, bonus: 0 });
    expect(hp(-2, 14, 1)).toEqual({ hp: -1, bonus: 0 });
    expect(hp(999, null, 1)).toEqual({ hp: 1000, bonus: 0 });
  });

  // Purpose (#2380, point 3): the part of a typed number above the most joins the temporary points on the line; at or
  // under the most, or with none recorded, the number stays whole.
  it('a typed number above the most becomes the most, and the rest temporary', () => {
    expect(typedHp(17, 0, 14)).toEqual({ hp: 14, bonus: 3 });
    expect(typedHp(17, 2, 14)).toEqual({ hp: 14, bonus: 5 });
    expect(typedHp(14, 2, 14)).toEqual({ hp: 14, bonus: 2 });
    expect(typedHp(-2, 1, 14)).toEqual({ hp: -2, bonus: 1 });
    expect(typedHp(17, 1, null)).toEqual({ hp: 17, bonus: 1 });
  });

  // Purpose (#2380, points 4 to 6): one write holds both numbers. By hand with none held, they get a source of their own
  // and no end; added to an ability's, its source and end stay; fewer writes the amount alone; 0 clears all four columns.
  it('writes the temporary points with the hit points: by hand, joined to an ability’s, and none', () => {
    const character = { id: 'wren', campaignId: 'reed' } as never;
    const held = { amount: 2, source: { id: 'reed-luck', name: 'Reed luck' }, untilRest: true, endsAt: null };
    const columns = (input: { bonusLeft?: number; held?: typeof held | null }) => (setHp.change!({ character, hpCurrent: 5, ...input })!.payload as { columns: unknown }).columns;
    expect(columns({ bonusLeft: 3, held: null })).toEqual({ hp_current: 5, bonus_hp: 3, bonus_hp_source: { name: 'by hand' }, bonus_hp_until_rest: false, bonus_hp_ends_at: null });
    // Joined to an ability's: its source leads and its end is not written (the parts: hpParts.test.ts).
    expect(columns({ bonusLeft: 3, held })).toEqual({ hp_current: 5, bonus_hp: 3, bonus_hp_source: expect.objectContaining(held.source) });
    expect(columns({ bonusLeft: 1, held })).toEqual({ hp_current: 5, bonus_hp: 1 });
    expect(columns({ bonusLeft: 0, held })).toEqual({ hp_current: 5, bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false, bonus_hp_ends_at: null });
    expect(columns({})).toEqual({ hp_current: 5 });
  });

  // Purpose (#1989): Down only from the data, and the same mark the database uses: the rules sets come lowest first, and
  // the top one whose death rule names a whole number says it; one with no mark leaves it to the set below.
  it('reads the Down point from the top rules set that names one, or none', () => {
    expect(downAtOf([])).toBeNull();
    expect(downAtOf([{ id: 'a' }, { id: 'b', death: { at: 0 } }, { id: 'c', death: { at: -3 } }])).toBe(-3);
    expect(downAtOf([{ id: 'a', death: { at: -3 } }, { id: 'b', death: { at: 0 } }, { id: 'c' }])).toBe(0);
    expect(downAtOf([{ id: 'a', death: { at: -3 } }, { id: 'b', death: { at: 'zero' } }])).toBe(-3);
    expect(downAtOf([{ id: 'a', death: { at: 'zero' } }])).toBeNull();
  });

  // Purpose (#1284; mmo-1, mmo-2, mmo-6): who gets which mark on the marching order. Down is the rules' mark alone and wins
  // over half; exactly half counts, one above does not; with no most set there is no half.
  it('marks who is down, and who is at half of the most or less', () => {
    expect([hurtOf(0, 12, 0), hurtOf(-2, 12, 0), hurtOf(1, 12, 0)]).toEqual(['down', 'down', 'half']);
    expect([hurtOf(6, 12, 0), hurtOf(7, 12, 0), hurtOf(5, 11, 0), hurtOf(6, 11, 0), hurtOf(12, 12, 0)]).toEqual(['half', null, 'half', null, null]);
    // The rules' own mark, above 0 or below it, or none at all.
    expect([hurtOf(3, 4, 3), hurtOf(0, 12, -3), hurtOf(-3, 12, -3), hurtOf(0, 12, null)]).toEqual(['down', 'half', 'down', 'half']);
    // No most set, nothing set, and a most of 0.
    expect([hurtOf(1, null, 0), hurtOf(0, null, 0), hurtOf(null, 12, 0), hurtOf(null, null, null), hurtOf(0, 0, null)]).toEqual([null, 'down', null, null, null]);
  });

  it("words a burst's toast: damage, healing, the limits, Down only when the rules say so", () => {
    const words = (start: number, now: number, step: 1 | -1, max: number | null = 8, downAt: number | null = null) => burstWords({ name: 'Wren', start, now, max, downAt, step });
    expect(words(8, 5, -1)).toBe('Took 3 damage, 5 of 8');
    expect(words(5, 8, 1)).toBe('Healed 3, 8 of 8, at the most');
    expect(words(5, 0, -1)).toBe('Took 5 damage, 0 of 8, the lowest it goes');
    expect(words(5, 0, -1, 8, 0)).toBe('Took 5 damage, 0 of 8: Down');
    expect(words(0, 0, -1)).toBe('Wren is at the lowest already, 0 of 8');
    expect(words(0, 0, -1, 8, 0)).toBe('Wren is at the lowest already, 0 of 8: Down');
    expect(words(5, 5, 1)).toBe('No change, 5 of 8');
    expect(words(6, 5, -1, null)).toBe('Took 1 damage, HP 5');
  });
});

// Bonus hit points (pp-32, ticket #636): kept apart from hit points, lost first, never refilled by healing.
describe('bonus hit points', () => {
  // Purpose: damage of N against bonus B and hit points H takes B first and only the rest from H.
  it('damage takes the bonus first, then hit points', () => {
    expect(splitHpChange({ bonus: 3, hp: 8, change: -5 })).toEqual({ bonus: 0, hp: 6, fromBonus: 3, fromHp: 2 });
    expect(splitHpChange({ bonus: 4, hp: 8, change: -2 })).toEqual({ bonus: 2, hp: 8, fromBonus: 2, fromHp: 0 });
    expect(splitHpChange({ bonus: 0, hp: 8, change: -3 })).toEqual({ bonus: 0, hp: 5, fromBonus: 0, fromHp: 3 });
    expect(splitHpChange({ bonus: 999, hp: 1, change: -999 })).toEqual({ bonus: 0, hp: 1, fromBonus: 999, fromHp: 0 });
    expect(splitHpChange({ bonus: 2, hp: 1, change: -10 })).toEqual({ bonus: 0, hp: -7, fromBonus: 2, fromHp: 8 });
  });

  // Purpose: healing goes to hit points only; a spent bonus stays spent.
  it('healing never refills the bonus', () => {
    expect(splitHpChange({ bonus: 1, hp: 4, change: 3 })).toEqual({ bonus: 1, hp: 7, fromBonus: 0, fromHp: 0 });
    expect(splitHpChange({ bonus: 0, hp: 4, change: 3 })).toEqual({ bonus: 0, hp: 7, fromBonus: 0, fromHp: 0 });
    expect(splitHpChange({ bonus: 2, hp: 4, change: 0 })).toEqual({ bonus: 2, hp: 4, fromBonus: 0, fromHp: 0 });
  });

  const row = (extra: Partial<Parameters<typeof bonusHpNow>[0]> = {}) => ({
    bonus_hp: 4,
    bonus_hp_source: { id: 'reed-luck', name: 'Reed luck' },
    bonus_hp_until_rest: true,
    bonus_hp_ends_at: null,
    ...extra,
  });

  // Purpose: the row's four columns read back as one bonus, with its source and how it ends; none reads as none.
  it('reads the kept bonus, and none as none', () => {
    expect(bonusHpNow(row(), 0)).toEqual({ amount: 4, source: { id: 'reed-luck', name: 'Reed luck' }, untilRest: true, endsAt: null });
    expect(bonusHpNow(row({ bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false }), 0)).toBeNull();
    expect(bonusHpNow(row({ bonus_hp: 0 }), 0)).toBeNull();
    expect(bonusHpNow(row({ bonus_hp_source: { name: 'Lantern blessing' } }), null)).toMatchObject({ source: { name: 'Lantern blessing' } });
  });

  // Purpose (#2462): what the pack says of their end is kept with their source and read back; a mark of another shape is
  // no mark; the band says "until dawn" for those, and no count.
  it('keeps what the pack says of their end with the source', () => {
    const marked = row({ bonus_hp_source: { name: 'Reed luck', untilDawn: true, restEnds: 'yes', words: 'Until dawn.' }, bonus_hp_until_rest: false, bonus_hp_ends_at: 3600 });
    const bonus = bonusHpNow(marked, 0)!;
    expect(bonus.source).toEqual({ name: 'Reed luck', untilDawn: true, words: 'Until dawn.' });
    expect(bandSourceWords(bonus, 0, { turn: 600, hour: 3600 })).toContain('until dawn');
  });

  // Purpose: bonus hit points past their end on the clock count as none, wherever they are read (the end is applied at
  // the read, so no later write can bring them back into view while the clock is past it).
  it('an end on the clock: kept before it, none from it on', () => {
    const timed = row({ bonus_hp_until_rest: false, bonus_hp_ends_at: 3600 });
    expect(bonusHpNow(timed, 3599)).toMatchObject({ amount: 4, endsAt: 3600 });
    expect(bonusHpNow(timed, 3600)).toBeNull();
    expect(bonusHpNow(timed, 99999)).toBeNull();
    expect(bonusHpNow(timed, null)).toMatchObject({ amount: 4 });
  });
});

// What a person sees of them (pp-33, ticket #637; page 66, approved 2026-12-06).
describe('bonus hit points on the screen', () => {
  // Purpose: the band reads "+4 temporary" (06; #2380), and the split's words take a comma, never a middle dot (page 66, Francis
  // 2026-12-06).
  it("the band's and the split's words", () => {
    expect(bonusWords(4)).toBe('+4 temporary');
    expect(bonusWords(999)).toBe('+999 temporary');
    expect(splitWords(4, 2)).toBe('4 from temporary HP, 2 from HP');
    expect(splitWords(3, 0)).not.toContain('·');
  });

  // Purpose (R1): − takes the bonus first, a point a tap, even at 0 hit points; once it is gone, − steps hit points as
  // before; + heals hit points below the most and leaves the bonus, and at the most it adds one to the bonus (#2380);
  // hit points stored above the most stay as they are under a +.
  it('a tap of − or + against temporary hit points', () => {
    expect(stepWithBonus({ hp: 22, bonus: 4 }, 27, -1)).toEqual({ hp: 22, bonus: 3 });
    expect(stepWithBonus({ hp: 0, bonus: 1 }, 27, -1)).toEqual({ hp: 0, bonus: 0 });
    expect(stepWithBonus({ hp: 22, bonus: 0 }, 27, -1)).toEqual({ hp: 21, bonus: 0 });
    expect(stepWithBonus({ hp: 0, bonus: 0 }, 27, -1)).toEqual({ hp: 0, bonus: 0 });
    expect(stepWithBonus({ hp: 20, bonus: 2 }, 27, 1)).toEqual({ hp: 21, bonus: 2 });
    expect(stepWithBonus({ hp: 27, bonus: 2 }, 27, 1)).toEqual({ hp: 27, bonus: 3 });
    expect(stepWithBonus({ hp: 6, bonus: 0 }, 6, 1)).toEqual({ hp: 6, bonus: 1 });
    expect(stepWithBonus({ hp: 6, bonus: 1 }, 6, -1)).toEqual({ hp: 6, bonus: 0 });
    expect(stepWithBonus({ hp: 16, bonus: 0 }, 14, 1)).toEqual({ hp: 16, bonus: 1 });
    expect(stepWithBonus({ hp: 999, bonus: 999 }, 999, 1)).toEqual({ hp: 999, bonus: 1000 });
  });

  // Purpose (66-D1, D2): a burst's toast counts the damage both took on its first line and gives the split as its second;
  // a burst the bonus had no part in reads as before, with no second line.
  it("a burst's toast with the split", () => {
    const words = (start: HpAndBonus, now: HpAndBonus, step: 1 | -1 = -1) => burstWordsWithBonus({ name: 'Bram', start, now, max: 27, downAt: null, step });
    expect(words({ hp: 22, bonus: 4 }, { hp: 20, bonus: 0 })).toEqual({ text: 'Took 6 damage, 20 of 27', split: '4 from temporary HP, 2 from HP' });
    expect(words({ hp: 22, bonus: 4 }, { hp: 22, bonus: 1 })).toEqual({ text: 'Took 3 damage, 22 of 27', split: '3 from temporary HP, 0 from HP' });
    expect(words({ hp: 22, bonus: 0 }, { hp: 19, bonus: 0 })).toEqual({ text: 'Took 3 damage, 19 of 27', split: null });
    // − − + with 4 held: the bonus loses 2, hit points gain 1, and the toast counts the 1 lost overall.
    expect(words({ hp: 22, bonus: 4 }, { hp: 23, bonus: 2 }, 1)).toEqual({ text: 'Took 1 damage, 23 of 27', split: '2 from temporary HP, 0 from HP' });
  });

  // Purpose (pp-28 "Who rolls"; R6): dice are asked, the stepper opening at the middle of what they roll; a figure is
  // taken at once; a formula the app can't work out can't be taken.
  it('how a grant is taken: dice asked, a figure taken, anything else not', () => {
    expect(bonusTakeOf('2d4')).toEqual({ kind: 'roll', dice: '2d4', min: 2, max: 8, start: 5 });
    expect(bonusTakeOf('1d4-1')).toEqual({ kind: 'roll', dice: '1d4-1', min: 1, max: 3, start: 2 });
    expect(bonusTakeOf('5')).toEqual({ kind: 'figure', amount: 5 });
    expect(bonusTakeOf('0')).toEqual({ kind: 'unread' });
    expect(bonusTakeOf('level / 2')).toEqual({ kind: 'unread' });
  });

  // Purpose (66-C1): the taking's toast names how many and from what, one hit point said as one.
  it("the taking's toast", () => {
    expect(tookBonusWords(4, 'Bark hide')).toBe('Took 4 temporary hit points from Bark hide');
    expect(tookBonusWords(1, 'Bark hide')).toBe('Took 1 temporary hit point from Bark hide');
  });
});

// FX2-4 (#715; B8, ruled 2026-12-07; page 72, frame 72-E1, approved 2026-12-07). Seam 1, the band's words.
describe("the bonus band's words for the time left (B8)", () => {
  // Invented lengths: a turn of 10 minutes, an hour of 60.
  const units = { minute: 60, turn: 600, hour: 3600, day: 86400 };
  const bark = { source: { name: 'Bark hide' }, untilRest: false };

  it('a bonus a clock ends reads in turns below one hour, rounded up: "6 turns left", "1 turn left"', () => {
    expect(bandSourceWords(bark, 3300, units)).toBe('Bark hide, 6 turns left');
    expect(bandSourceWords(bark, 3599, units)).toBe('Bark hide, 6 turns left');
    expect(bandSourceWords(bark, 600, units)).toBe('Bark hide, 1 turn left');
    expect(bandSourceWords(bark, 1, units)).toBe('Bark hide, 1 turn left');
  });

  it('from one hour up it reads in hours, rounded up: "1 hour left", "2 hours left"', () => {
    expect(bandSourceWords(bark, 3600, units)).toBe('Bark hide, 1 hour left');
    expect(bandSourceWords(bark, 3601, units)).toBe('Bark hide, 2 hours left');
    expect(bandSourceWords(bark, 7200, units)).toBe('Bark hide, 2 hours left');
  });

  it('a bonus a rest ends keeps "until you rest", as built', () => {
    expect(bandSourceWords({ ...bark, untilRest: true }, null, units)).toBe('Bark hide, until you rest');
    expect(bandSourceWords({ ...bark, untilRest: true })).toBe('Bark hide, until you rest');
  });

  // Purpose (#2380): points added by hand say no source; a trait that happens to be named so still says its name.
  it('points added by hand say nothing', () => {
    expect(bandSourceWords({ source: { name: 'by hand' }, untilRest: false }, null, units)).toBe('');
    expect(bandSourceWords({ source: { id: 'gift-7', name: 'by hand' }, untilRest: true })).toBe('by hand, until you rest');
  });

  it('with the time left or the campaign\'s lengths not known, the source alone, as built; with no source, the time alone', () => {
    expect(bandSourceWords(bark, null, units)).toBe('Bark hide');
    expect(bandSourceWords(bark, 3300, null)).toBe('Bark hide');
    expect(bandSourceWords(bark, 3300, { hour: 3600 })).toBe('Bark hide');
    expect(bandSourceWords({ source: { name: '' }, untilRest: false }, 3300, units)).toBe('6 turns left');
  });
});

// One rule for a heal or damage of N (FX3-13, #835): the camp rest, the scene's rest pad and the HP box share it.
describe('hit points after a heal or damage of N (FX3-13)', () => {
  // A variable, not a literal, so the call reads `max` whatever the build (the fix adds it to `splitHpChange`).
  const after = (hp: number, max: number | null, bonus: number, change: number) => {
    const input = { hp, max, bonus, change };
    return splitHpChange(input);
  };

  // Purpose: a heal adds N with no maximum, stops at the maximum, never lowers HP above it, and never refills the
  // bonus; damage takes the bonus band first, then hit points, below 0 too.
  it('heals with no maximum, at the maximum, above it; damage goes through the bonus band first', () => {
    // No maximum: the amount is added.
    expect(after(4, null, 0, 3)).toEqual({ bonus: 0, hp: 7, fromBonus: 0, fromHp: 0 });
    // Below the maximum: up to it, never past it.
    expect(after(6, 8, 0, 1)).toEqual({ bonus: 0, hp: 7, fromBonus: 0, fromHp: 0 });
    expect(after(6, 8, 0, 5)).toEqual({ bonus: 0, hp: 8, fromBonus: 0, fromHp: 0 });
    // At the maximum: stays.
    expect(after(8, 8, 0, 3)).toEqual({ bonus: 0, hp: 8, fromBonus: 0, fromHp: 0 });
    // Above the maximum (set by hand): a heal never lowers it.
    expect(after(11, 8, 0, 3)).toEqual({ bonus: 0, hp: 11, fromBonus: 0, fromHp: 0 });
    // The bonus band: a heal leaves it; damage takes it first, then hit points, with no floor.
    expect(after(5, 8, 2, 4)).toEqual({ bonus: 2, hp: 8, fromBonus: 0, fromHp: 0 });
    expect(after(5, 8, 2, -1)).toEqual({ bonus: 1, hp: 5, fromBonus: 1, fromHp: 0 });
    expect(after(5, 8, 2, -9)).toEqual({ bonus: 0, hp: -2, fromBonus: 2, fromHp: 7 });
    expect(after(5, null, 999, -999)).toEqual({ bonus: 0, hp: 5, fromBonus: 999, fromHp: 0 });
  });
});
