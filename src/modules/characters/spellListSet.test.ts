// character.setSpellList (#2575), on the stand-in database: the GM sets the spell list of an approved character whose
// class offers a choice and who has none. Every name is invented (hard rule 2). Purposes stand over each test.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { undoLatest } from '../../core/undo.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import type { CharacterRef } from './commands.ts';
import { setSpellList } from './spellListSet.ts';

const registry = createAppRegistry();
const OFFERED = ['lamp-lore', 'marsh-rites'];
const RECORD = { scores: { STR: 9 }, bought: [{ label: 'Rope', price: 1, lines: [{ id: 'a', qty: 1 }] }] };
let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let player: CurrentUser;
let wren: CharacterRef;

const row = () => world.tables.actors.find((a) => a.id === wren.id)!;
const set = (user: CurrentUser, list: string, offered: readonly string[] = OFFERED) => runCommand(registry, world.db, user, setSpellList, { character: wren, list, offered });

beforeEach(() => {
  world = createFakeDb();
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.addMember(campaign, me, 'player');
  const id = world.addCharacter(campaign, 'Wren', { ownerId: me });
  wren = { id, campaignId: campaign, ownerType: 'user', ownerUserId: me, approval: 'approved', archived: false };
  Object.assign(row(), { creation: structuredClone(RECORD), spell_book: ['glimmer', 'mire-grip'], updated_at: '2026-12-31T08:00:00Z' });
  gm = { id: gmId, roles: { [campaign]: 'gm' } };
  player = { id: me, roles: { [campaign]: 'player' } };
  world.signInAs(gmId);
});

describe('character.setSpellList', () => {
  // Purpose: only the pick is added to the record, the spells in the book stay, and the shared Undo takes it back.
  it('writes the pick and nothing else, and Undo takes it off', async () => {
    const done = await set(gm, 'marsh-rites');
    expect(done).toMatchObject({ ok: true, target: { table: 'actors', id: wren.id } });
    expect(row().creation).toEqual({ ...RECORD, spellList: 'marsh-rites' });
    expect(row().spell_book).toEqual(['glimmer', 'mire-grip']);
    const undone = await undoLatest(registry, world.db, gm, campaign, setSpellList.name, { table: 'actors', id: wren.id });
    expect(undone).toMatchObject({ kind: 'undone', result: { ok: true } });
    expect(row().creation).toEqual(RECORD);
    expect(row().spell_book).toEqual(['glimmer', 'mire-grip']);
  });

  // Purpose: a list the class doesn't offer is refused, and so is any list for a class with only one.
  it('refuses a list the class does not offer', async () => {
    expect(await set(gm, 'eel-songs')).toMatchObject({ ok: false, reason: 'failed' });
    expect(await set(gm, 'lamp-lore', ['lamp-lore'])).toMatchObject({ ok: false, reason: 'failed' });
    expect(row().creation).toEqual(RECORD);
  });

  // Purpose: a list already picked stays (Francis, 30 Dec 2026); a saved pick that the class no longer offers counts as none.
  it('refuses a character that has a list already', async () => {
    row().creation = { ...RECORD, spellList: 'lamp-lore' };
    expect(await set(gm, 'marsh-rites')).toMatchObject({ ok: false, message: 'This character has a spell list already.' });
    expect(row().creation).toEqual({ ...RECORD, spellList: 'lamp-lore' });
    row().creation = { ...RECORD, spellList: 'eel-songs' };
    expect(await set(gm, 'marsh-rites')).toMatchObject({ ok: true });
    expect(row().creation).toEqual({ ...RECORD, spellList: 'marsh-rites' });
  });

  // Purpose: the character's own player may not set it, and before approval it is creation's pick, not this one.
  it('is the GM’s, on an approved character', async () => {
    world.signInAs(player.id);
    expect(await set(player, 'marsh-rites')).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(row().creation).toEqual(RECORD);
    world.signInAs(gm.id);
    for (const change of [{ approval: 'pending' as const }, { archived: true }])
      expect(await runCommand(registry, world.db, gm, setSpellList, { character: { ...wren, ...change }, list: 'marsh-rites', offered: OFFERED })).toMatchObject({ ok: false, reason: 'not-allowed' });
  });

  // Purpose: a write that changes no row is read again. With no save in between, the database refuses this person; with
  // one in between, the pick goes on the record as that save left it.
  it('tells a refusal by the database from a save in between', async () => {
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    let between: () => void = () => undefined;
    let writes = 0;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { update: (v: Record<string, unknown>) => { eq: (column: string, value: string) => unknown } };
      const update = query.update.bind(query);
      if (table === 'actors')
        query.update = (v) => {
          writes += 1;
          if (writes > 1 && between !== refuses) return update(v);
          between();
          return update(v).eq('id', 'no-such-row') as ReturnType<typeof update>;
        };
      return query;
    }) as never);
    const refuses = () => undefined;
    between = refuses;
    expect(await set(gm, 'marsh-rites')).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(writes).toBe(1);
    writes = 0;
    between = () => Object.assign(row(), { creation: { ...RECORD, startingMoney: 40 }, updated_at: '2026-12-31T08:00:05Z' });
    expect(await set(gm, 'marsh-rites')).toMatchObject({ ok: true });
    expect(row().creation).toEqual({ ...RECORD, startingMoney: 40, spellList: 'marsh-rites' });
    vi.restoreAllMocks();
  });

  // Purpose: a device that still reads the character as approved changes nothing once it is sent back or archived.
  it('goes by the character as it stands, not as the device last read it', async () => {
    for (const change of [{ approval: 'rejected' }, { approval: 'approved', status: 'archived' }]) {
      Object.assign(row(), change);
      expect(await set(gm, 'marsh-rites')).toMatchObject({ ok: false, reason: 'not-allowed' });
      expect(row().creation).toEqual(RECORD);
    }
  });
});
