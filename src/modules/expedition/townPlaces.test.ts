// The players' town list in the stand-in database (ticket #267, piece A; tsn-1, tsn-3, tsn-6, pn-1): a shown pack
// place in town carries its map number, from its own row or, with no row yet, from its pack location; the one helper
// names it "3. The Reed Market". Invented names.
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { townPlaceName } from './town.ts';
import { toPlace } from './placePlay.ts';
import { loadSceneTowns, showTownPlace } from './townPlaces.ts';

function setup() {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('Fen', gmId);
  fake.addMember(camp, playerId, 'player');
  fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.tables.packs.push({ id: 'pack-fen', kind: 'adventure', owner_user_id: gmId, campaign_id: null });
  fake.tables.campaign_packs.push({ id: 'cp-fen', campaign_id: camp, pack_id: 'pack-fen', priority: 0 });
  const location = (id: string, data: Record<string, unknown>) => ({ id: `loc-${id}`, pack_id: 'pack-fen', kind: 'location', pack_entry_id: id, name: id, data });
  fake.tables.library_entries.push(
    // A place with no row yet: its number and players' name come from its location.
    location('reed-market', { parentId: 'reedmouth', key: '3', playerView: { name: 'The Reed Market' } }),
    // Another town's place, listed here by mistake: nothing of it is read.
    location('far-mill', { parentId: 'saltford', key: '9' }),
    // The chapel's own entry, which holds its number for everyone: a number with no entry behind it is not told (#2042).
    location('lantern-chapel', { parentId: 'reedmouth', key: '1' }),
  );
  const entry = (name: string, kind = 'shop') => ({ name, kind, shown: true, open: true });
  fake.tables.places.push(
    {
      id: 'town', campaign_id: camp, name: 'Reedmouth', players_name: '', safety: 'safe', undone: false, pack_id: 'pack-fen', pack_entry_id: 'reedmouth',
      town: {
        'place:reed-market': entry('Reed market (GM)'),
        'place:lantern-chapel': entry('The Lantern Chapel of Saint Gloam', 'other'),
        'place:net-loft': entry('The Net Loft'),
        'place:far-mill': entry('The Far Mill'),
        'service:buy-gear': entry('The Chandler'),
        'lodging:the eel': entry('The Eel', 'lodging'),
        'place:hidden-cellar': { name: 'A cellar', kind: 'other', shown: false, open: true },
      },
    },
    // A place in town with its own row: its players' name and its own key.
    { id: 'chapel', campaign_id: camp, name: 'The Lantern Chapel of Saint Gloam', players_name: 'A small chapel', undone: false, pack_id: 'pack-fen', pack_entry_id: 'lantern-chapel', pack_parent_id: 'reedmouth', pack_key: '1' },
    // A row with no key.
    { id: 'loft', campaign_id: camp, name: 'The Net Loft', players_name: '', undone: false, pack_id: 'pack-fen', pack_entry_id: 'net-loft', pack_parent_id: 'reedmouth', pack_key: null },
    { id: 'cellar', campaign_id: camp, name: 'A cellar', players_name: '', undone: false, pack_id: 'pack-fen', pack_entry_id: 'hidden-cellar', pack_parent_id: 'reedmouth', pack_key: '7' },
  );
  fake.tables.place_pieces.push({ id: 'piece-town', campaign_id: camp, place_id: 'town', kind: 'description', body: 'Stalls by the quay.', undone: false });
  fake.tables.expeditions.push({ id: 'trip', campaign_id: camp, mode: 'dungeon', undone: false, created_at: '2026-11-30T10:00:00Z', ended_at: null });
  fake.tables.group_places.push({ id: 'visit', campaign_id: camp, expedition_id: 'trip', group_number: 1, place_id: 'town', undone: false, moved_on: false, created_at: '2026-11-30T10:00:00Z' });
  fake.tables.piece_shows.push({ id: 'show-town', campaign_id: camp, group_place_id: 'visit', piece_id: 'piece-town', group_number: 1, shown: true, undone: false });
  return { fake, camp, playerId };
}

// Purpose (#569, point 5): the eye of a renamed place opens nothing while the pack's places can't be read: under which id
// the place was made is not known, and a wrong one would list it twice. The GM reads what to do.
it('a renamed place is not shown while the pack’s places can’t be read', async () => {
  const { fake, camp } = setup();
  const gm = { id: String(fake.tables.campaigns[0]!.created_by), roles: { [camp]: 'gm' as const } };
  fake.signInAs(gm.id);
  const town = fake.tables.places.find((p) => p.id === 'town')!;
  const before = structuredClone(town.town);
  fake.failTable('library_entries', 'Failed to fetch');
  const entry = { key: 'place:new-loft', oldKeys: ['place:old-loft'], name: 'The New Loft', group: 'shop' as const };
  const answer = await showTownPlace.run(fake.db, gm, { campaignId: camp, place: toPlace(town, null), entry, shown: true });
  expect(answer).toMatchObject({ ok: false, message: "Couldn't read the town's places. Check your connection and try again." });
  expect(town.town).toEqual(before);
});

describe("the players' town list sends a shown pack place's map number (stand-in database)", () => {
  // Purpose: a shown pack place is sent with its number, from its own row or from its location when it has no row yet,
  // and under its players' name, never its own; a setting's shop, a lodging, a place with no key and another town's
  // place carry none; a hidden place is not sent at all.
  it('the number and the players’ name ride on each shown place; none elsewhere', async () => {
    const { fake, camp, playerId } = setup();
    fake.signInAs(playerId);
    const towns = await loadSceneTowns(fake.db, camp);
    const places = towns?.get(1)?.places ?? [];
    expect(places.map((p) => [p.key, p.name, p.mapNumber])).toEqual([
      ['place:lantern-chapel', 'A small chapel', '1'],
      ['service:buy-gear', 'The Chandler', null],
      ['lodging:the eel', 'The Eel', null],
      ['place:far-mill', 'The Far Mill', null],
      ['place:net-loft', 'The Net Loft', null],
      ['place:reed-market', 'The Reed Market', '3'],
    ]);
    expect(JSON.stringify(towns ? [...towns.values()] : [])).not.toContain('Saint Gloam');
    expect(JSON.stringify(towns ? [...towns.values()] : [])).not.toContain('cellar');
  });

  // Purpose: the one helper names a numbered place "3. The Reed Market" and a place with no number by its plain name.
  it('townPlaceName names it through keyedName', async () => {
    const { fake, camp, playerId } = setup();
    fake.signInAs(playerId);
    const places = (await loadSceneTowns(fake.db, camp))?.get(1)?.places ?? [];
    expect(places.map(townPlaceName)).toEqual(['1. A small chapel', 'The Chandler', 'The Eel', 'The Far Mill', 'The Net Loft', '3. The Reed Market']);
  });

  // Purpose: with the pack no longer attached, a place with no row sends no number, and still its players' name, never
  // the name the town's list keeps for the GM (#2077; pn-1).
  it('a detached pack gives no number to a place with no row, and still its players’ name', async () => {
    const { fake, camp, playerId } = setup();
    fake.tables.campaign_packs.splice(0, fake.tables.campaign_packs.length);
    fake.signInAs(playerId);
    const places = (await loadSceneTowns(fake.db, camp))?.get(1)?.places ?? [];
    expect(places.find((p) => p.key === 'place:reed-market')).toMatchObject({ name: 'The Reed Market', mapNumber: null });
    expect(places.find((p) => p.key === 'place:lantern-chapel')).toMatchObject({ mapNumber: '1' });
  });
});
