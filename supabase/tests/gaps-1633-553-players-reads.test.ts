// What players read of a rules set's overrides (#1633) and of a pack's tables (#553; ds4-Fd, Francis, 4 Dec 2026); hard
// rule 5 (supabase/migrations/20270102002240_gaps_1633_553_players_reads.sql). TEST project or a local stack only;
// invented content.
//
// Purposes, each a test below:
//   T1 A player reads a table in a rules part, straight from the table and through the campaign's library; a table marked for
//      the GM at its top or in a row, one with treasure, a thing's own, one that a GM-only panel names, one of rumours, and one in a toolkit part, an adventure part or no part stay the
//      GM's; an outsider reads none.
//   T2 An Update that moves the table to a toolkit part closes it again.
//   B1 A rules set whose gmOnly list names `byOption` gives a player none of it, at the entry and at the library; the GM has it.
//   B2 One whose list does not name it gives players the overrides without the GM's sections, as before.
//   R  The filing of what was stored before, replayed: it opens the tables that the reader opens and no other, takes the
//      overrides away from the one rules set, writes no log line, tells the devices to read again, and a second run changes nothing.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(import.meta.glob<string>('../migrations/20270102002240_gaps_1633_553_players_reads.sql', { query: '?raw', import: 'default', eager: true }))[0]!;
/** The migration's own filing, the block between its two marker lines. */
const FILING = MIGRATION.slice(MIGRATION.indexOf('-- The filing (#1633, #553)'), MIGRATION.indexOf('-- The filing ends.'));

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const TREASURE = [{ min: 1, max: 2, result: 'A sunk chest', treasure: [{ text: 'Pins of eel bone', qty: 4 }] }];
const table = (id: string, more: Record<string, unknown> = {}) => ({ id, name: id, die: 'd2', rows: [{ min: 1, max: 2, result: `The row of ${id}` }], ...more });
const BY_OPTION = { 'hard-nights=on': { healing: { perDay: 7331 }, monsters: { note: 'They come at the seventh bell' } } };
const TABLES = (firstPart: string) => [
  table('reed-ways', { part: firstPart }),
  table('kept-ways', { part: 'callings', gmOnly: true }),
  table('our-ways', { part: 'callings', provenance: 'Ours' }),
  table('titled-ways', { part: 'callings', playerView: { name: 'Ways' } }),
  table('sunk-hoard', { part: 'callings', rows: TREASURE }),
  table('quay-talk', { part: 'callings', uses: ['world.rumours'] }),
  table('half-kept', { part: 'callings', rows: [{ min: 1, max: 2, result: 'A reed boat', note: 'It leaks', gmOnly: ['note'] }] }),
  table('horn-sounds', { part: 'callings', uses: ['treasure.itemUse'] }),
  table('horn-finds', { part: 'callings', use: 'treasure.itemFound' }),
  ...['panel-top', 'panel-entries', 'panel-set', 'panel-both', 'panel-odd', 'panel-option', 'panel-listed', 'panel-listed-option', 'panel-ref'].map((id) => table(id, { part: 'callings' })),
  table('marsh-finds', { part: 'marsh-tools' }),
  table('crypt-noises', { part: 'chapel' }),
  table('bog-meetings'),
];
/** A GM reference panel whose entry names a table. */
const panel = (tableId: string, more: Record<string, unknown> = {}) => ({ id: `of-${tableId}`, title: `Of ${tableId}`, entries: [{ heading: 'How', text: 'Roll it.', tableId }], ...more });
function packOf(version: string, firstPart = 'callings') {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { name: 'Heronmere Callings', version },
      parts: [{ id: 'callings', name: 'Callings', kind: 'rules' }, { id: 'marsh-tools', name: 'Marsh tools', kind: 'toolkit' }, { id: 'chapel', name: 'The sunk chapel', kind: 'adventure' }],
      rulesSets: [
        { id: 'heron-rules', name: 'Heron rules', gmOnly: ['byOption'], healing: { perDay: 1 }, byOption: BY_OPTION },
        { id: 'wren-rules', name: 'Wren rules', healing: { perDay: 1 }, byOption: BY_OPTION },
        {
          id: 'coot-rules', name: 'Coot rules',
          gmReference: [panel('panel-set', { gmOnly: true }), panel('panel-both', { gmOnly: true }), panel('panel-odd', { gmOnly: 'yes' }), panel('reed-ways'), { id: 'ref', title: 'Ref', gmOnly: true, entries: [{ heading: 'H', text: [{ tableRef: 'heron-pack:panel-ref' }] }] }],
          // The first override has no panels: the walk over them must not end there.
          byOption: { 'a=on': { healing: { perDay: 2 } }, 'hard-nights=on': { gmReference: [panel('panel-option', { gmOnly: true })] } },
        },
        { id: 'rail-rules', name: 'Rail rules', gmOnly: ['byOption'], byOption: { 'hard-nights=on': { gmReference: [panel('panel-listed-option')] } } },
        { id: 'tern-rules', name: 'Tern rules', gmOnly: ['gmReference'], gmReference: [panel('panel-listed')] },
      ],
      // The last two reach players, less their hidden part, so the table they name opens.
      gmReference: [
        panel('panel-top', { gmOnly: true }), panel('panel-entries', { gmOnly: ['entries'] }), panel('panel-both', { id: 'both-too' }),
        panel('reed-ways', { id: 'open-too', provenance: 'Ours' }), panel('reed-ways', { id: 'open-three', gmOnly: ['source'], source: { page: 3 } }),
      ],
      tables: TABLES(firstPart),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

let packId = '';
beforeAll(async () => {
  world = await buildWorld();
  packId = await as(world.gm, importPack, { pack: packOf('1') });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

type Entry = { id: string; kind: string; pack_entry_id: string; data: Record<string, unknown> };
const straight = async (person: Person) => must(await person.db.from('library_entries').select('id, kind, pack_entry_id, data').eq('pack_id', packId).order('pack_entry_id')) as Entry[];
const library = async (person: Person) => (await loadCampaignEntries(asDb(person), world.campaignId)) ?? [];
/** The tables a person reads, each way; the two ways must agree. */
async function tablesOf(person: Person): Promise<string[]> {
  const own = (await straight(person)).filter((e) => e.kind === 'table').map((e) => e.pack_entry_id);
  expect((await library(person)).filter((e) => e.kind === 'table').map((e) => e.packEntryId).sort()).toEqual(own);
  return own;
}
/** The overrides a person reads of a rules set, each way. */
const overridesOf = async (person: Person, id: string) => [
  (await straight(person)).find((e) => e.pack_entry_id === id)?.data.byOption,
  (await library(person)).find((e) => e.packEntryId === id)?.data.byOption,
];

describe('who reads a table by its part (#553)', () => {
  it('T1 a player reads the one in a rules part, and no other; an outsider reads none', async () => {
    for (const player of [world.playerA, world.playerB]) expect(await tablesOf(player)).toEqual(['reed-ways']);
    expect(JSON.stringify(await straight(world.playerA))).toContain('The row of reed-ways');
    expect(await tablesOf(world.gm)).toEqual(TABLES('callings').map((t) => t.id).sort());
    expect(JSON.stringify(await library(world.gm))).toContain('Pins of eel bone');
    expect(await straight(world.outsider)).toEqual([]);
  });

  it('T2 an Update that moves it to a toolkit part closes it', async () => {
    await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packOf('2', 'marsh-tools') });
    expect(await tablesOf(world.playerA)).toEqual([]);
    await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packOf('3') });
    expect(await tablesOf(world.playerA)).toEqual(['reed-ways']);
  });
});

describe("a rules set's overrides (#1633)", () => {
  it('B1 stay the GM\'s when its gmOnly list names them', async () => {
    expect(await overridesOf(world.playerA, 'heron-rules')).toEqual([undefined, undefined]);
    expect((await overridesOf(world.gm, 'heron-rules'))[1]).toEqual(BY_OPTION);
  });

  it('B2 reach players without the GM\'s sections when it does not', async () => {
    const open = { 'hard-nights=on': { healing: { perDay: 7331 } } };
    expect(await overridesOf(world.playerA, 'wren-rules')).toEqual([open, open]);
    expect((await overridesOf(world.gm, 'wren-rules'))[1]).toEqual(BY_OPTION);
  });
});

describe('the filing of what was stored before', () => {
  it('R opens the tables that the reader opens, closes the overrides, and runs again with no change', async () => {
    expect(FILING).toMatch(/^-- The filing \(#1633, #553\)\r?\ndo \$filing\$/);
    const stored = () => straight(world.gm);
    const secrets = async () => must(await world.gm.db.from('library_entry_secrets').select('id, data').eq('pack_id', packId).order('id'));
    const [asRead, kept] = [await stored(), await secrets()];
    // As the database held them before this file: no mark on the table, and the players' copy of the overrides.
    runSql(
      sqlTarget(),
      `do $seed$ begin
  alter table public.library_entries disable trigger user;
  update public.library_entries set data = data - 'gmOnly' where pack_id = '${packId}' and pack_entry_id = 'reed-ways';
  update public.library_entries set data = data || '{"byOption": {"hard-nights=on": {"healing": {"perDay": 7331}}}}'::jsonb where pack_id = '${packId}' and pack_entry_id = 'heron-rules';
  alter table public.library_entries enable trigger user;
end $seed$;`,
    );
    expect(await tablesOf(world.playerA)).toEqual([]);
    expect((await overridesOf(world.playerA, 'heron-rules'))[0]).toBeDefined();
    const rev = async () => Number(must(await world.gm.db.from('packs').select('content_rev').eq('id', packId))[0]!.content_rev);
    const lines = async () => must(await world.gm.db.from('events').select('id').eq('campaign_id', world.campaignId)).length;
    const [revBefore, linesBefore] = [await rev(), await lines()];

    runSql(sqlTarget(), FILING);

    expect(await stored()).toEqual(asRead);
    expect(await secrets()).toEqual(kept);
    expect(await tablesOf(world.playerA)).toEqual(['reed-ways']);
    expect(await overridesOf(world.playerA, 'heron-rules')).toEqual([undefined, undefined]);
    expect(await lines()).toBe(linesBefore);
    const revAfter = await rev();
    expect(revAfter).toBeGreaterThan(revBefore);

    runSql(sqlTarget(), FILING);
    expect(await stored()).toEqual(asRead);
  });
});
