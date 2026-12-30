// Healing at dawn and Prepare spells in a town, in the app (#2274): what the read becomes, what the tile holds, what each answer
// becomes, and what is sent. The rules themselves are in townHeal.scenario.ts and its sisters. Invented names.
import { describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { DICE_CASES } from '../../testing/townHealCases.ts';
import { diceRange } from '../characters/creationRules.ts';
import { healInTown, loadWaking, prepareInTown, readWaking, wakingFor, type Waking } from './townHeal.ts';

const user = { id: 'sam', roles: { c: 'player' as const } };
const guest = { id: 'wren', campaignId: 'c', ownerUserId: 'sam' };
const answered = (data: unknown, error: { code: string; message: string } | null, play: unknown = null) => {
  const sent: unknown[] = [];
  const row = { select: () => row, eq: () => row, maybeSingle: async () => ({ data: play, error: null }) };
  const db = { rpc: async (name: string, args: unknown) => (sent.push([name, args]), { data, error }), from: () => row } as unknown as Db;
  return { sent, db };
};
const LAMP = { spell: 'mire-lamp', level: 1 };

describe('what waits', () => {
  // Purpose: the tile gets each night and day with its die's bounds; words that are no dice have none, and nothing is nothing.
  it('is read with its dice', () => {
    expect(readWaking({ hp: 2, max: 6, prepare: true, heals: [{ id: 'g1', what: 'night', at: 10, heal: 1, least: null, most: null }, { id: 'g2', what: 'day', at: 20, heal: '1d4', least: 1, most: 4 }] })).toEqual({
      hp: 2, max: 6, prepare: true, heals: [{ id: 'g1', what: 'night', at: 10, heal: 1, range: null }, { id: 'g2', what: 'day', at: 20, heal: '1d4', range: { least: 1, most: 4 } }],
    });
    expect([readWaking({ hp: null, max: null, heals: null }), readWaking(null)]).toEqual([{ hp: null, max: null, heals: [], prepare: false }, null]);
  });
  // Purpose: with nothing to heal there is a tile for a caster alone; with something to heal, one with no spells is not asked to prepare.
  it('makes a tile only while something is left for this character', () => {
    const waking = (heals: number, prepare: boolean): Waking => ({ hp: 2, max: 6, prepare, heals: Array.from({ length: heals }, (_, i) => ({ id: `g${i}`, what: 'night', at: i, heal: 1, range: null })) });
    expect([wakingFor(waking(0, true), true)?.prepare, wakingFor(waking(0, true), false), wakingFor(waking(0, false), true), wakingFor(null, true)]).toEqual([true, null, null, null]);
    expect([wakingFor(waking(1, true), false)?.prepare, wakingFor(waking(1, true), true)?.prepare, wakingFor(waking(1, false), true)?.prepare]).toEqual([false, true, false]);
  });
  // Purpose: a read that failed is told apart from nothing, so a lost connection doesn't take the tile away.
  it('is told apart from a failed read', async () => {
    const none = answered(null, null);
    expect([await loadWaking(none.db, { campaignId: 'c', who: 'wren' }), none.sent]).toEqual([{ waking: null }, [['town_waking', { campaign: 'c', who: 'wren' }]]]);
    expect(await loadWaking(answered(null, { code: 'P0001', message: 'offline' }).db, { campaignId: 'c', who: 'wren' })).toBeNull();
  });
  // Purpose: the app and the database read the same dice (the database's half: supabase/tests/town-2274-heal.test.ts).
  it.each(DICE_CASES)('"%s" can give what the table says', (dice, range) => {
    const found = diceRange(dice);
    expect(found && [found.min, found.max]).toEqual(range);
  });
});

describe('the two commands', () => {
  // Purpose: the rolls go as entered, with no sum, and the toast's Undo is on the night's own row.
  it('send the rolls, and name the row that an Undo is on', async () => {
    const { db, sent } = answered('g1', null);
    const input = { guest, rolls: { g1: null, g2: 3 } };
    expect([await healInTown.run(db, user, input), sent]).toEqual([{ ok: true, value: { done: true, gainId: 'g1' } }, [['heal_in_town', { campaign: 'c', actor: 'wren', rolls: { g1: null, g2: 3 } }]]]);
    expect([healInTown.wrote!(input, { done: true, gainId: 'g1' }), healInTown.wrote!(input, { done: false, message: 'Gone.' })]).toEqual([{ table: 'town_rest_gains', id: 'g1' }, null]);
  });
  // Purpose: what is not possible now is an answer that the tile can show; any other failure stays an error.
  it('give a refusal in words, and keep an error an error', async () => {
    const input = { guest, rolls: { g1: null } };
    expect(await healInTown.run(answered(null, { code: 'GR427', message: 'Nothing changed.' }).db, user, input)).toEqual({ ok: true, value: { done: false, message: 'Nothing changed.' } });
    expect((await healInTown.run(answered(null, { code: 'P0001', message: 'offline' }).db, user, input)).ok).toBe(false);
  });
  // Purpose: a choice given wins over the one kept; with none given, the kept choice, else today's list, is what becomes ready.
  it('make the choice ready, or the list as it stands', async () => {
    const play = { prepared: [LAMP], chosen: null, spells_cast: { '1:mire-lamp': 1 } };
    const hush = { spell: 'reed-hush', level: 1 };
    const ready = async (chosen: { spell: string; level: number }[] | null, stored: unknown) => {
      const { db, sent } = answered('g1', null, stored);
      await prepareInTown.run(db, user, { guest, chosen, slots: [1] });
      return sent;
    };
    const call = (list: unknown) => [['prepare_in_town', { campaign: 'c', actor: 'wren', ready: list }]];
    expect([await ready([hush], { ...play, chosen: [LAMP] }), await ready(null, { ...play, chosen: [hush] }), await ready(null, play), await ready(null, null)]).toEqual([call([hush]), call([hush]), call([LAMP]), call([])]);
    // One too many for the slots is refused before anything is asked.
    expect(await ready([hush, LAMP], play)).toEqual([]);
  });
});
