// Casting a glimmer (magic loop MG3, #667; mg-10, SB-1, SB-4, SB-5, SB-7; page 68, frame 68-A4). Invented: the Fen
// Rules, a Wren of the Fen-witch class whose list calls level 0 "Glimmers" (Spark of the Fen, Reed hum, Mud wink), and
// Mire lamp, a level 1 spell.
// Purposes, each a plain sentence:
//   1. The Magic tab's view gives an always-ready glimmer no dots and never crosses it out when the pack sets no uses a
//      day; with uses a day each row has that many, the cast ones hollow, and the last use crosses the row out.
//   2. The stand-in database casts an always-ready glimmer from the book that is not in the ready list, and Undo gives
//      it back; a spell above level 0 that is not ready, and a glimmer not in the book, are still refused.
//   3. With uses a day the stand-in stops a glimmer at its limit; a limit out of bounds, or passed above level 0, is
//      refused (SB-5); a prepared glimmer still counts against the ready list and crosses out (SB-7).
//   4. The caster's rest clears the glimmer's uses with the spells' casts (SB-4).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { CantripGroup } from './firstSpells.ts';
import { afterRest } from './afterRest.ts';
import { castKey, castSpell, uncastSpell } from './magicState.ts';
import { magicTabLevels } from './magicView.ts';
import { loadCharacterPlay } from './playState.ts';

const always = (usesPerDay: number | null): CantripGroup => ({ level: 0, ready: 'always', size: 2, usesPerDay });

describe('1. the Magic tab view (mg-10, 68-A4)', () => {
  it('no uses a day: no dots, never crossed out, whatever is counted', () => {
    const [glimmers] = magicTabLevels({ prepared: [], spellsCast: { [castKey(0, 'reed-hum')]: 5 } }, [1], undefined, { group: always(null), book: ['reed-hum'] });
    expect(glimmers!.rows.map((r) => [r.spell, r.dots, r.offersCast, r.spent])).toEqual([['reed-hum', [], true, false]]);
  });

  it('uses a day: that many dots, the cast ones hollow; the last use crosses the row out', () => {
    const play = { prepared: [], spellsCast: { [castKey(0, 'reed-hum')]: 1, [castKey(0, 'mud-wink')]: 3 } };
    const [glimmers] = magicTabLevels(play, [1], undefined, { group: always(3), book: ['spark-of-the-fen', 'reed-hum', 'mud-wink'] });
    expect(glimmers!.rows.map((r) => [r.spell, r.times, r.left, r.dots, r.offersCast, r.spent])).toEqual([
      ['spark-of-the-fen', 3, 3, [false, false, false], true, false],
      ['reed-hum', 3, 2, [false, false, true], true, false],
      ['mud-wink', 3, 0, [true, true, true], false, true],
    ]);
    // The row carries its limit, for the cast to pass on (SB-5).
    expect(glimmers!.rows.every((r) => r.usesPerDay === 3)).toBe(true);
  });

  it('once a day: one dot, and the one use crosses it out', () => {
    const [glimmers] = magicTabLevels({ prepared: [], spellsCast: { [castKey(0, 'reed-hum')]: 1 } }, [1], undefined, { group: always(1), book: ['spark-of-the-fen', 'reed-hum'] });
    expect(glimmers!.rows.map((r) => [r.spell, r.dots, r.spent])).toEqual([
      ['spark-of-the-fen', [false], false],
      ['reed-hum', [true], true],
    ]);
  });
});

describe('2. to 4. casting on the stand-in database (SB-1, SB-5, SB-7)', () => {
  const registry = createAppRegistry();
  let world: FakeWorld;
  let sam: string;
  let wren: { id: string; campaignId: string; ownerUserId: string };
  const as = (id: string): CurrentUser => {
    world.signInAs(id);
    return { id, roles: { [wren.campaignId]: 'player' } };
  };
  const cast = (spell: string, level: number, usesPerDay?: number) => runCommand(registry, world.db, as(sam), castSpell, { character: wren, spell, level, name: 'Reed hum', ...(usesPerDay !== undefined ? { usesPerDay } : {}) });
  const uncast = (spell: string, level: number, usesPerDay?: number) => runCommand(registry, world.db, as(sam), uncastSpell, { character: wren, spell, level, name: 'Reed hum', ...(usesPerDay !== undefined ? { usesPerDay } : {}) });
  const casts = async () => (await loadCharacterPlay(world.db, wren.id))?.spellsCast;

  beforeEach(() => {
    world = createFakeDb();
    const gm = world.addPerson('priya@fen.example', 'Priya');
    sam = world.addPerson('sam@fen.example', 'Sam');
    const campaign = world.addCampaign('The Fen Barrows', gm);
    world.addMember(campaign, sam, 'player');
    wren = { id: world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' }), campaignId: campaign, ownerUserId: sam };
    world.tables.actors.find((a) => a.id === wren.id)!.spell_book = ['reed-hum', 'mud-wink', 'mire-lamp'];
    world.tables.character_play.push({ actor_id: wren.id, campaign_id: campaign, prepared: [{ spell: 'mire-lamp', level: 1 }], uses_spent: {}, chosen: null, spells_cast: {}, rested_once: true });
  });

  it('an always-ready glimmer from the book casts and is logged, and Undo gives it back', async () => {
    expect(await cast('reed-hum', 0)).toMatchObject({ ok: true });
    expect(await cast('reed-hum', 0)).toMatchObject({ ok: true });
    expect(world.tables.events.filter((e) => e.type === 'character.castSpell')).toHaveLength(2);
    expect(await uncast('reed-hum', 0)).toMatchObject({ ok: true });
    expect(world.tables.events.filter((e) => e.type === 'character.uncastSpell')).toHaveLength(1);
    expect(await cast('reed-hum', 0)).toMatchObject({ ok: true });
  });

  it('a spell above level 0 that is not ready, and a glimmer not in the book, are still refused', async () => {
    expect(await cast('mud-wink', 1)).toMatchObject({ ok: false, message: "Reed hum isn't ready." });
    expect(await cast('spark-of-the-fen', 0)).toMatchObject({ ok: false, message: "Reed hum isn't ready." });
  });

  it('uses a day stop at the limit; Undo fills one again', async () => {
    expect(await cast('reed-hum', 0, 2)).toMatchObject({ ok: true });
    expect(await cast('reed-hum', 0, 2)).toMatchObject({ ok: true, value: { [castKey(0, 'reed-hum')]: 2 } });
    expect(await cast('reed-hum', 0, 2)).toMatchObject({ ok: false, message: 'Every casting of Reed hum is spent.' });
    expect(await uncast('reed-hum', 0, 2)).toMatchObject({ ok: true, value: { [castKey(0, 'reed-hum')]: 1 } });
  });

  it('a limit out of bounds, or passed above level 0, is refused (SB-5)', async () => {
    for (const limit of [0, 100, 1.5]) expect(await cast('reed-hum', 0, limit)).toMatchObject({ ok: false });
    expect(await runCommand(registry, world.db, as(sam), castSpell, { character: wren, spell: 'mire-lamp', level: 1, usesPerDay: 2 })).toMatchObject({ ok: false });
    expect(await casts()).toEqual({});
  });

  it('a prepared glimmer counts against the ready list and crosses out (SB-7)', async () => {
    world.tables.character_play[0]!.prepared = [{ spell: 'mud-wink', level: 0 }];
    expect(await cast('mud-wink', 0)).toMatchObject({ ok: true });
    expect(await cast('mud-wink', 0)).toMatchObject({ ok: false, message: 'Every casting of Reed hum is spent.' });
    const [glimmers] = magicTabLevels({ prepared: [{ spell: 'mud-wink', level: 0 }], spellsCast: (await casts())! }, [1], undefined, { group: { level: 0, ready: 'prepared', size: 1, usesPerDay: null }, book: ['mud-wink'] });
    expect(glimmers!.rows[0]).toMatchObject({ spell: 'mud-wink', spent: true });
  });

  it("the caster's rest clears the glimmer's uses with the spells' casts (SB-4)", async () => {
    await cast('reed-hum', 0, 2);
    await cast('reed-hum', 0, 2);
    const play = (await loadCharacterPlay(world.db, wren.id))!;
    expect(afterRest(play).spellsCast).toEqual({});
  });
});
