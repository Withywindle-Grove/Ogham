// #1625 (hard rule 3): once a character is approved, its owner's one change to the starting money of its creation record
// is the one-time starting-gear spend. TEST project or a local database only; invented content.
// The player and the GM write the table through their own client, as a changed device could, not through a command.
// In plain words:
//   1. The owner of an approved character can't add a starting coin to a record that holds none, without the spend.
//   2. The one-time spend stays theirs, with and without a starting coin in the same write; and the GM changes the
//      record as before.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const COIN = { key: 'gp', valueInBase: 10 };
const MADE = { method: 'rolled', rolled: { STR: 12 } };

/** A fresh approved character of player A's with this creation record. */
async function hero(creation: Record<string, unknown>) {
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1, creation })
      .select('id')
      .single(),
  );
  const id = row.id as string;
  return {
    /** Writes the whole record; says "saved" or the refusal's code. */
    write: async (person: Person, next: Record<string, unknown>) => {
      const { data, error } = await person.db.from('actors').update({ creation: next }).eq('id', id).select('id');
      return error ? error.code : data.length === 1 ? 'saved' : 'no row';
    },
    /** The whole record: the database keeps its coin apart while the character is approved, so it is read sent back. */
    saved: async () => {
      const as = async (approval: string) => must(await world.admin.from('actors').update({ approval }).eq('id', id).select('creation').single()).creation as unknown;
      await as('rejected');
      const whole = must(await world.admin.from('actors').select('creation').eq('id', id).single()).creation as unknown;
      await as('approved');
      return whole;
    },
  };
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. no starting coin without the spend', () => {
  // Purpose (#1625): the owner of an approved character can't add a starting coin to a record that holds none; the
  // record stays as it was.
  it('#1625:refuses a starting coin added alone', async () => {
    const sedge = await hero(MADE);
    const said = await sedge.write(world.playerA, { ...MADE, moneyCoin: COIN });
    expect({ said, saved: await sedge.saved() }).toEqual({ said: '42501', saved: MADE });
  });

  // Purpose (#1625): what the guard already refused stays refused: a spend that is no whole number of 0 or more, a coin
  // changed, and a second spend.
  it('refuses a spend that is no whole number, a coin changed, and a second spend', async () => {
    const said: Record<string, string> = {};
    for (const [name, was, next] of [
      ['a word for the spend', MADE, { ...MADE, spentBase: 'ten', moneyCoin: COIN }],
      ['an empty spend', MADE, { ...MADE, spentBase: null, moneyCoin: COIN }],
      ['a coin changed', { ...MADE, moneyCoin: COIN }, { ...MADE, moneyCoin: { key: 'pp', valueInBase: 1 } }],
      ['a coin changed with the spend', { ...MADE, moneyCoin: COIN }, { ...MADE, spentBase: 20, moneyCoin: { key: 'pp', valueInBase: 1 } }],
      ['a second spend', { ...MADE, spentBase: 20 }, { ...MADE, spentBase: 0 }],
      ['a coin after the spend', { ...MADE, spentBase: 20 }, { ...MADE, spentBase: 20, moneyCoin: COIN }],
    ] as [string, Record<string, unknown>, Record<string, unknown>][]) {
      const sedge = await hero(was);
      const code = await sedge.write(world.playerA, next);
      said[name] = code === 'saved' ? code : 'refused';
      expect(await sedge.saved()).toEqual(was);
    }
    expect([...new Set(Object.values(said))]).toEqual(['refused']);
  });

  // Purpose: a record saved without the coin takes no coin away, because the row of an approved character never shows it.
  it('keeps the coin when the owner saves the record without it', async () => {
    const sedge = await hero({ ...MADE, moneyCoin: COIN });
    await sedge.write(world.playerA, MADE);
    expect(await sedge.saved()).toEqual({ ...MADE, moneyCoin: COIN });
  });
});

describe('2. what stays as it was', () => {
  // Purpose (#1625): the owner of an approved character makes the one-time starting-gear spend, with no coin, with a
  // coin in the same write, and with the coin the record already held.
  it('lets the owner make the one-time spend, with and without a starting coin', async () => {
    for (const [was, next] of [
      [MADE, { ...MADE, spentBase: 120 }],
      [MADE, { ...MADE, spentBase: 120, moneyCoin: COIN }],
      [{ ...MADE, moneyCoin: COIN }, { ...MADE, spentBase: 0, moneyCoin: COIN }],
    ] as [Record<string, unknown>, Record<string, unknown>][]) {
      const sedge = await hero(was);
      expect(await sedge.write(world.playerA, next)).toBe('saved');
      expect(await sedge.saved()).toEqual(next);
    }
  });

  // Purpose (#1625): the GM adds a coin alone, and changes a spend already made, as before.
  it('lets the GM add a coin and change the spend', async () => {
    const sedge = await hero(MADE);
    expect(await sedge.write(world.gm, { ...MADE, moneyCoin: COIN })).toBe('saved');
    expect(await sedge.write(world.gm, { ...MADE, spentBase: 40 })).toBe('saved');
    expect(await sedge.write(world.gm, { ...MADE, spentBase: 30, rolled: { STR: 13 } })).toBe('saved');
    // The coin stays from the first write: the later ones do not name it.
    expect(await sedge.saved()).toEqual({ ...MADE, moneyCoin: COIN, spentBase: 30, rolled: { STR: 13 } });
  });
});
