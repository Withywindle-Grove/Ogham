// The place words (spec docs/specs/place-words.md, ticket #357: E-D6 to E-D9, E-D1; lb-18; hard rules 4 and 5).
// Migration 20261202100000_place_words_357_stored_types.sql. From pack format version 4 a place's type is written in
// the screen's words (`area` an Area, `location` a Location); versions 1 to 3 keep theirs (`site`, `area`). The
// migration rewrites the types stored on campaigns' places, reads an Area by its pack's version in the players' ways on,
// and stores the type it reads from the library entry when a place is made from a pack.
// CI's local database (or the TEST project); invented content. Each test's purpose is its first comment line.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { PLACE_TYPE_CASES } from '../../src/testing/placeTypeCases.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/20261202100000_place_words_357_stored_types.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;

/** Runs one select through the Supabase CLI and returns its rows. */
const query = <Row>(sql: string): Row[] => JSON.parse(runSql(sqlTarget(), sql)) as Row[];

describe('private.place_type, the database’s twin of placeTypeOf (E-D8)', () => {
  it('gives what the app’s placeTypeOf gives, for every word in every version', () => {
    // Purpose: one rule on both sides: every case of the shared table (the old words, the new ones, words that are
    // no type, capitals and blanks it does not trim) read by the database function as the app reads it.
    const cases = JSON.stringify(PLACE_TYPE_CASES.map(({ word, formatVersion }) => ({ word, version: formatVersion }))).replaceAll("'", "''");
    const rows = query<{ word: string; version: number; type: string }>(
      `select c.word, c.version, private.place_type(c.word, c.version) as type from jsonb_to_recordset('${cases}'::jsonb) as c(word text, version integer)`,
    );
    const got = rows.map((r) => `${r.version}:${JSON.stringify(r.word)} → ${JSON.stringify(r.type)}`).sort();
    const want = PLACE_TYPE_CASES.map((c) => `${c.formatVersion}:${JSON.stringify(c.word)} → ${JSON.stringify(c.type)}`).sort();
    expect(got).toEqual(want);
    expect(query<{ type: string }>('select private.place_type(null, 3) as type')).toEqual([{ type: '' }]);
  });
});

describe('the stored types rewritten once (E-D6, E-D7)', () => {
  /** The migration's own rewrite, the statements between its two marker lines. */
  const rewrite = (() => {
    const from = MIGRATION.indexOf('-- The rewrite (E-D6');
    const to = MIGRATION.indexOf('-- The rewrite ends.');
    return MIGRATION.slice(from, to).split('\n').map((line) => line.trim()).filter((line) => line.startsWith('update '));
  })();

  /** Runs statements on the Mirefen campaign's places, copied into a scratch table, and fails unless each keeps what it is. */
  const replay = (statements: string[]) => {
    const onScratch = statements.map((s) => s.replace('public.places', 'pg_temp.pw357_places')).join('\n');
    // Before: a Region, an Area holding two Locations, and a Room, in the old words of a version 1 to 3 pack.
    // After: the same places, the same names, the same count, each what it was, in the new words.
    runSql(
      sqlTarget(),
      `do $$
       declare
         after jsonb;
         expected jsonb := '[[1, "Mirefen", "region"], [2, "Old Sluice", "area"], [3, "1. The Weir", "location"], [4, "2. Eel Cellar", "location"], [5, "The sluice room", "room"]]';
       begin
         create temp table pw357_places (id integer primary key, name text not null, pack_type text) on commit drop;
         insert into pg_temp.pw357_places values
           (1, 'Mirefen', 'region'), (2, 'Old Sluice', 'site'), (3, '1. The Weir', 'area'), (4, '2. Eel Cellar', 'area'), (5, 'The sluice room', 'room');
         ${onScratch}
         select jsonb_agg(jsonb_build_array(id, name, pack_type) order by id) into after from pg_temp.pw357_places;
         if after is distinct from expected then
           raise exception 'A place changed what it is: %', after;
         end if;
       end $$`,
    );
  };

  it('rewrites area to location, then site to area, and touches nothing but the places’ type', () => {
    // Purpose: the two steps Francis OK'd, in his order, and nothing else: each statement sets places' pack_type only.
    expect(rewrite).toEqual([
      "update public.places set pack_type = 'location' where pack_type = 'area';",
      "update public.places set pack_type = 'area' where pack_type = 'site';",
    ]);
  });

  it('keeps each place of a campaign what it is: no Location becomes an Area, names and the count unchanged', () => {
    // Purpose: the rewrite, replayed on Mirefen's places (a Region, the Area "Old Sluice" holding the Locations
    // "1. The Weir" and "2. Eel Cellar", and a Room), leaves the Region a Region, the Area an Area, both Locations
    // Locations and the Room a Room, with their names and their count; the same two steps the other way round would
    // pass the Area through both and make it a Location, and the check says so.
    expect(() => replay(rewrite)).not.toThrow();
    expect(() => replay([...rewrite].reverse())).toThrow(/changed what it is/);
  });
});

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const WEIR_PLAYERS_NAME = 'The old weir';
const MILL_PLAYERS_NAME = 'A leaning mill';
/** The words each version writes for an Area and a Location (lb-18). */
const WORDS = { 3: { area: 'site', location: 'area' }, 4: { area: 'area', location: 'location' } } as const;

/** One invented adventure, written in a version's words: an Area, the weir, holding the sluice and the mill (Locations); a room, the loft, in the mill. */
const weirPack = (version: 3 | 4) => {
  const { area, location } = WORDS[version];
  const row = [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }];
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: version,
      meta: { name: `Heron Weir ${version}`, version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'hw-weir', name: 'The Heron Weir', type: area, playerView: { name: WEIR_PLAYERS_NAME } },
        { id: 'hw-sluice', name: 'The sluice gate', type: location, parentId: 'hw-weir', key: '1', playerView: { text: 'Brown water roars under the boards.' } },
        { id: 'hw-mill', name: 'The tide mill', type: location, parentId: 'hw-weir', key: '2', playerView: { name: MILL_PLAYERS_NAME, text: 'The wheel hangs still.' } },
        { id: 'hw-loft', name: 'The mill loft', type: 'room', parentId: 'hw-mill', key: '2a' },
      ],
      routes: [
        { id: 'hw-route-sluice-mill', from: 'hw-sluice', to: 'hw-mill', type: 'river', hidden: false, oneWay: false, travel: row },
        { id: 'hw-route-sluice-loft', from: 'hw-sluice', to: 'hw-loft', type: 'river', hidden: false, oneWay: false, travel: row },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

type WayRow = { group_number: number; route_id: string; to_place_id: string | null; to_name: string | null; to_number: string | null; elsewhere: boolean; to_area_name: string | null };

describe.each([3, 4] as const)('a version %i pack, read and stored in the new words (E-D8, E-D9)', (version) => {
  let campaign = '';
  let pack = '';
  let tripId = '';
  let sluiceId = '';
  let millId = '';
  const placeOf = async (entryId: string) => {
    const entry = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).find((e) => e.kind === 'location' && e.packId === pack && e.packEntryId === entryId);
    if (!entry) throw new Error(`no location ${entryId}`);
    return (await ok(as(world.gm, placeFromPack, { campaignId: campaign, entry }))).id;
  };
  const storedType = async (placeId: string) => must(await world.admin.from('places').select('pack_type').eq('id', placeId).single()).pack_type as string | null;
  const groupOf = async (actorId: string) =>
    Number(must(await world.admin.from('party_group_members').select('group_number').eq('campaign_id', campaign).eq('actor_id', actorId).single()).group_number);
  const rowIdOf = async (entryId: string) =>
    must(await world.admin.from('library_entries').select('id').eq('pack_id', pack).eq('kind', 'route').eq('pack_entry_id', entryId).single()).id as string;

  beforeAll(async () => {
    world = await buildWorld();
    campaign = world.campaignId;
    pack = await ok(as(world.gm, importPack, { pack: weirPack(version) }));
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId: pack }));
    sluiceId = await placeOf('hw-sluice');
    millId = await placeOf('hw-mill');
    tripId = (await ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon', placeId: sluiceId }))).id;
  }, 300_000);

  afterAll(async () => {
    await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
    await tearDownWorld(world);
  }, 60_000);

  it('stores the pack as its version, and its Locations as `location`, whatever the app sends', async () => {
    // Purpose: E-D1 and E-D9: the pack is kept at its own version (4 now fits the check); a place made from a
    // Location stores `location` in either version, even from a version 3 entry typed `area` that the app (as before
    // the change) sends as `area`; and the type stored is the entry's, not the app's, so a device sending another word
    // for the loft (a room) cannot store it.
    expect(must(await world.admin.from('packs').select('format_version').eq('id', pack).single()).format_version).toBe(version);
    expect(await storedType(sluiceId)).toBe('location');
    expect(await storedType(millId)).toBe('location');
    expect(await storedType(await placeOf('hw-weir'))).toBe('area');
    const loft = must(
      await world.gm.db.rpc('make_place_from_pack', { campaign, pack, entry_id: 'hw-loft', details: { pack_type: 'site', players_name: '' } }),
    ) as { id: string; pack_type: string | null };
    expect(loft.pack_type).toBe('room');
    expect(await storedType(loft.id)).toBe('room');
  });

  it('names the Area on a visit alone, and never the Location, exactly as before the change', async () => {
    // Purpose: hard rule 5 and E-D8: with the group shown the sluice and having stood in the mill with nothing of it
    // shown, a player is sent the way to the mill under the weir's players' name (an Area, named on a visit), and the
    // way to the loft with no name over it, neither with its map number (#2045) (the mill is a Location, never named on a visit alone): what the read sent
    // for an old pack before the migration (sf-9's test), now for a version 4 pack too.
    const mine = await groupOf(world.wrenId);
    const visit = (await loadGroupPlaces(asDb(world.gm), campaign, tripId))!.get(mine)!;
    await ok(as(world.gm, showPiece, { campaignId: campaign, row: visit, piece: visit.pieces[0]! }));
    await ok(as(world.gm, setPlace, { campaignId: campaign, group: mine, name: '', placeId: millId }));
    await ok(as(world.gm, setPlace, { campaignId: campaign, group: mine, name: '', placeId: sluiceId }));
    const rows = (must(await world.playerA.db.rpc('campaign_ways_on', { campaign })) as WayRow[]).filter((r) => r.group_number === mine);
    const rowOf = async (route: string) => {
      const row = rows.find((r) => r.route_id === route)!;
      return { place: row.to_place_id, name: row.to_name, number: row.to_number, elsewhere: row.elsewhere, area: row.to_area_name };
    };
    expect(rows).toHaveLength(2);
    expect(await rowOf(await rowIdOf('hw-route-sluice-mill'))).toEqual({ place: null, name: null, number: null, elsewhere: false, area: WEIR_PLAYERS_NAME });
    expect(await rowOf(await rowIdOf('hw-route-sluice-loft'))).toEqual({ place: null, name: null, number: null, elsewhere: false, area: null });
    expect(JSON.stringify(rows)).not.toContain(MILL_PLAYERS_NAME);
  });

  it('refuses the old word `site` as a stored type', async () => {
    // Purpose: E-D7: after the rewrite the places' check takes only the six new words: `site` is refused, `location`
    // is taken.
    const refused = await world.admin.from('places').insert({ campaign_id: campaign, name: 'The eel trap', pack_id: pack, pack_entry_id: 'hw-trap', pack_type: 'site' });
    expect(refused.error?.message ?? '').toMatch(/places_pack_type_check/);
    must(await world.admin.from('places').insert({ campaign_id: campaign, name: 'The eel trap', pack_id: pack, pack_entry_id: 'hw-trap', pack_type: 'location' }).select('id'));
  });
});
