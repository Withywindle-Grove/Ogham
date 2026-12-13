// The GM's place page's three reads of the pack say "could not read", never "nothing" (#969, #905's left-over lines;
// spec keep-pack-gaps, user story 29): a slow link is not mistaken for an empty place. Through the test database
// stand-in, its `failTable` failing the read. Invented entries only. Purposes:
//   A place's lines read as "could not read" when the read fails, and as an empty map only when the places have none.
//   A pack's tables read as "could not read" when the read fails, and as an empty map only when the pack has none.
//   A stat block's name reads as "could not read" when the read fails, and as '' only when the pack has none.
//   A failure of the hidden part's table is a failed read too, for the GM who asks for it.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { couldNotRead, loadPackTables, loadPlaceLines, loadStatBlockName } from './placePlay.ts';

let world: FakeWorld;
let db: Db;

beforeEach(() => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Lantern Road', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (id: string, kind: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data }, removed: false });
  entry('reed-jetty', 'location', 'The Reed Jetty', { type: 'location', identity: 'A jetty of tarred reeds.' });
  entry('jetty-finds', 'table', 'Jetty finds', { die: 'd6', rows: [{ roll: '1-6', result: 'An eel trap' }] });
  entry('bog-lurker', 'statBlock', 'Bog lurker', {});
  world.signInAs(gm);
  db = world.db as unknown as Db;
});

describe('the place page’s reads of the pack say "could not read"', () => {
  // Purpose: a place's lines read "could not read" when the read fails; an id the pack lacks reads as no line.
  it('loadPlaceLines', async () => {
    expect(await loadPlaceLines(db, 'pack-fen', ['reed-jetty'])).toEqual(new Map([['reed-jetty', 'A jetty of tarred reeds.']]));
    expect(await loadPlaceLines(db, 'pack-fen', ['no-such-place'])).toEqual(new Map());
    world.failTable('library_entries', 'Failed to fetch');
    expect(couldNotRead(await loadPlaceLines(db, 'pack-fen', ['reed-jetty']))).toBe(true);
  });

  // Purpose: a pack's tables read "could not read" when the read fails; an id the pack lacks reads as no table.
  it('loadPackTables', async () => {
    const read = await loadPackTables(db, 'pack-fen', ['jetty-finds']);
    expect(!couldNotRead(read) && [...read.keys()]).toEqual(['jetty-finds']);
    expect(await loadPackTables(db, 'pack-fen', ['no-such-table'])).toEqual(new Map());
    world.failTable('library_entries', 'Failed to fetch');
    expect(couldNotRead(await loadPackTables(db, 'pack-fen', ['jetty-finds']))).toBe(true);
  });

  // Purpose: a stat block's name reads "could not read" when the read fails; an id the pack lacks reads as ''.
  it('loadStatBlockName', async () => {
    expect(await loadStatBlockName(db, 'pack-fen', 'bog-lurker')).toBe('Bog lurker');
    expect(await loadStatBlockName(db, 'pack-fen', 'no-such-block')).toBe('');
    world.failTable('library_entries', 'Failed to fetch');
    expect(couldNotRead(await loadStatBlockName(db, 'pack-fen', 'bog-lurker'))).toBe(true);
  });

  // Purpose: the lines and tables are read with the GM's hidden part; a failure of that second read is a failed read too.
  it('a failed read of the hidden part is "could not read" too', async () => {
    world.failTable('library_entry_secrets', 'Failed to fetch');
    expect(couldNotRead(await loadPlaceLines(db, 'pack-fen', ['reed-jetty']))).toBe(true);
    expect(couldNotRead(await loadPackTables(db, 'pack-fen', ['jetty-finds']))).toBe(true);
  });
});
