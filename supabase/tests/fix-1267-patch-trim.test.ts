// #1267 (hard rule 5): who reads a rule change (a patch) is worked out from its words as the app reads them. The app
// trims a patch's category and paths, and an entry's category, of every blank JavaScript's .trim() takes, reads a path's
// step `list[id=x]` as the list, and drops an id that is not words. Imported through the app's commands, read through
// each person's own client. CI's local database or the TEST project; invented content.
//
// Purposes, one sentence each:
//   1. As a player, not allowed: a patch that changes a part kept from players, however its category, its path or the
//      entry's category is padded, whichever way the path names the part, and whatever id that is no words it names.
//   2. As a player, not allowed: the same patches in the log line of a pack's update.
//   3. As a player, allowed: a patch written in the same ways that changes no hidden part.
//   4. The GM reads every one of them.
//   5. As a player, not allowed: a log line stored before the migration that tells of such a patch, of the homebrew or of a
//      pack's update.
//   6. As a player, allowed: the stored line of a patch on an open part, of the homebrew or of a pack's update; and no
//      line's words change.
//   7. The campaign that uses such a patch, and no other, is told to fetch its copy again.
//   8. The sheet that the GM prints, and the one a player prints, is worked out from the patches that a player reads, and
//      from no other.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries, loadKnownItems } from '../../src/modules/library/campaignPacks.ts';
import { saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { entriesAsPlayersRead } from '../../src/modules/library/playersEntries.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function asGm<I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), (await loadCurrentUser(asDb(world.gm))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const NBSP = String.fromCodePoint(0xa0);
const SECRET = 'It smells of eel';
const ITEMS = [
  { id: 'reed-lamp', name: 'Reed lamp', category: 'lamps', notes: 'Wet oil', fields: { Maker: 'Fenna', Where: 'Under the jetty' }, gmOnly: ['notes', 'fields.Where', null] },
  { id: 'eel-hook', name: 'Eel hook', category: '\thooks', notes: 'Bent', gmOnly: ['notes'] },
  { id: 'mud-harp', name: 'Mud harp', category: 'harps', strings: [{ id: 'low', name: 'Low' }], gmOnly: ['strings'] },
  // An id of digits alone, and names of parts that hold a blank of their own.
  { id: '5', name: 'Fifth peg', category: 'pegs' },
  { id: 'bog-bell', name: 'Bog bell', category: 'bells', 'tone\t': { low: 'Dull' }, fields: { '\tWhere': 'In the well' }, gmOnly: ['tone\t', 'fields.\tWhere'] },
  // A hidden label that holds a list, and a hidden part whose name holds a dot between brackets.
  { id: 'peat-press', name: 'Peat press', category: 'presses', 'odd[1.5]': 'Squeaks', fields: { Parts: [{ id: 'low', name: 'Low' }] }, gmOnly: ['odd[1.5]', 'fields.Parts'] },
  // A category that the item has under a choice only.
  { id: 'reed-raft', name: 'Reed raft', category: 'boats', notes: 'Leaks', byOption: { 'damp=on': { category: '\trafts' } }, gmOnly: ['notes'] },
  // Items that start unidentified (a curse): what a patch tells of their true part is the GM's.
  { id: 'mud-idol', name: 'Mud idol', category: '\tidols', replaces: ['old-idol'], cursed: true, fields: { Powers: [{ id: 'hum', name: 'Hum' }] } },
  { id: 'silt-charm', name: 'Silt charm', category: 'trinkets', cursed: true, byOption: { 'damp=on': { category: 'charms' } } },
];
const patch = (id: string, match: Record<string, unknown>, change: Record<string, unknown>) => ({ id, name: id, byOption: 'damp=on', match: { kind: 'item', ...match }, change });
const HIDDEN = [
  patch('category-tab', { category: '\tlamps' }, { notes: SECRET }),
  patch('category-nbsp', { category: `lamps${NBSP}` }, { notes: SECRET }),
  patch('path-tab', { category: 'lamps' }, { '\tnotes': SECRET }),
  patch('path-nbsp', { category: 'lamps' }, { [`notes${NBSP}`]: SECRET }),
  patch('label-nbsp', { category: 'lamps' }, { [`${NBSP}fields.Where\t`]: SECRET }),
  patch('entry-category', { category: 'hooks' }, { notes: SECRET }),
  patch('member', { category: 'harps' }, { 'strings[id=low].name': SECRET }),
  patch('member-dot', { category: 'harps' }, { 'strings[name=St. Low].name': SECRET }),
  patch('number-id', { ids: [5] }, { notes: SECRET }),
  patch('own-blank-key', { category: 'bells' }, { 'tone\t.low': SECRET }),
  patch('own-blank-label', { category: 'bells' }, { 'fields.\tWhere': SECRET }),
  patch('label-member', { category: 'presses' }, { 'fields.Parts[id=low].name': SECRET }),
  patch('bracket-key', { category: 'presses' }, { 'odd[1.5]': SECRET }),
  patch('choice-category', { category: 'rafts' }, { notes: SECRET }),
  patch('masked-category', { category: 'idols' }, { description: SECRET }),
  patch('masked-member', { ids: ['mud-idol'] }, { 'fields.Powers[id=hum].name': SECRET }),
  patch('masked-old-id', { ids: ['old-idol'] }, { description: SECRET }),
  patch('masked-choice', { category: 'charms' }, { description: SECRET }),
  // No id at all, as the app reads it: a list that holds blanks alone, and words that are no list.
  patch('masked-blank-id', { category: 'idols', ids: ['', '\t'] }, { description: SECRET }),
  patch('masked-no-list', { category: 'idols', ids: 'mud-idol' }, { description: SECRET }),
];
const OPEN = [
  patch('open-category', { category: `\tlamps${NBSP}` }, { weightCoin: 3 }),
  patch('open-path', { category: 'lamps' }, { [`\tweightCoin${NBSP}`]: 4 }),
  patch('open-label', { category: 'lamps' }, { '\tfields.Maker': 'Osk' }),
  patch('open-member', { category: 'lamps' }, { 'weapon.uses[id=oil].name': 'Oil' }),
  patch('open-label-member', { category: 'presses' }, { 'fields.Makers[id=low].name': 'Osk' }),
  patch('open-choice', { category: 'rafts' }, { weightCoin: 5 }),
  // On an unidentified item, but a part that its face shows.
  patch('open-masked', { category: 'charms' }, { weightCoin: 6 }),
  // A path that names no part, on an item whose list of hidden parts holds a null: the null is no part either.
  patch('open-no-part', { category: 'lamps' }, { '[id=low].name': 'Low' }),
];
const idsOf = (list: { id: string }[]) => list.map((p) => p.id).sort();

function pack(version: string, patches: object[]): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Damp reeds', version, kind: 'homebrew' },
      options: [{ id: 'damp', name: 'Damp', default: 'on', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
      items: ITEMS,
      patches,
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

let packId = '';
beforeAll(async () => {
  world = await buildWorld();
  packId = await asGm(importPack, { pack: pack('1', []) });
  await asGm(attachPack, { campaignId: world.campaignId, packId });
  // Every item is known, and the idol by its old id too, so that what decides is the part a patch changes, never the
  // item's name.
  must(await world.admin.from('known_items').insert([...ITEMS.map((item) => item.id), 'old-idol'].map((id) => ({ campaign_id: world.campaignId, item_id: id }))).select('item_id'));
  await asGm(updatePack, { packId, ownerUserId: world.gm.id, pack: pack('2', [...HIDDEN, ...OPEN]) });
  // Two patches of the campaign's own homebrew on the pack's items.
  for (const data of [patch('home-hidden', { category: '\tlamps' }, { notes: SECRET }), patch('home-open', { category: '\tlamps' }, { weightCoin: 7 })]) {
    await asGm(saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind: 'patch', data });
  }
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

const patchesReadBy = async (person: Person) =>
  must(await person.db.from('library_entries').select('pack_entry_id').eq('pack_id', packId).eq('kind', 'patch'))
    .map((row) => row.pack_entry_id as string)
    .sort();
const throughLibrary = async (person: Person) =>
  (must(await person.db.rpc('campaign_library', { campaign: world.campaignId })) as { kind: string; pack_id: string; pack_entry_id: string }[])
    .filter((row) => row.kind === 'patch' && row.pack_id === packId)
    .map((row) => row.pack_entry_id)
    .sort();
/** The patches a person's printed sheet is worked out from: the app's own rule, over all that this person reads. */
const onThePaper = async (person: Person) => {
  const [db, asPlayer] = [asDb(person), person !== world.gm];
  const [entries, known] = [await loadCampaignEntries(db, world.campaignId, undefined, async () => {}, asPlayer), await loadKnownItems(db, world.campaignId)];
  return entriesAsPlayersRead(entries!, known!, asPlayer)
    .filter((e) => e.kind === 'patch' && e.packId === packId)
    .map((e) => e.packEntryId)
    .sort();
};
const updateLines = async (person: Person) =>
  JSON.stringify(must(await person.db.from('events').select('before, after').eq('campaign_id', world.campaignId).eq('type', 'library.update')));

const MIGRATIONS = import.meta.glob<string>(
  [
    '../migrations/20261111110000_*.sql',
    '../migrations/20261130200000_*.sql',
    '../migrations/20261226020620_*.sql',
    '../migrations/20261226021528_*.sql',
    '../migrations/*_fix_1267_patch_trim.sql',
  ],
  { query: '?raw', import: 'default', eager: true },
);
const migration = (stamp: string) => Object.entries(MIGRATIONS).find(([path]) => path.includes(stamp))![1].replaceAll('\r\n', '\n');
/** Each form of a function as a migration writes it, as `create or replace`. */
const written = (stamp: string, name: string) =>
  [...migration(stamp).matchAll(/^create (?:or replace )?function (\S+?)\([\s\S]*?^\$\$;/gm)]
    .filter((m) => m[1] === name)
    .map((m) => `execute $fn$${m[0].replace(/^create function/, 'create or replace function')}$fn$;`)
    .join('\n');

/**
 * What the migration does to this campaign's stored lines and to the seen stamps of the world's two campaigns; taken back
 * at the end. With `alone`, no campaign uses the pack any more, and its update's line names that one patch.
 */
function report(alone?: string): { lines: Record<string, string>; sameWords: boolean; told: string[] } {
  const mine = `from public.events e where e.campaign_id = '${world.campaignId}' and (e.type = 'library.update' or e.target_id in (select x.id from public.library_entries x where x.pack_entry_id in ('home-hidden', 'home-open')))`;
  const words = `(select md5(string_agg((to_jsonb(e) - 'audience')::text, '|' order by e.id)) from public.events e where e.campaign_id = '${world.campaignId}')`;
  try {
    runSql(
      sqlTarget(),
      `do $program$
      declare ours constant uuid[] := array['${world.campaignId}', '${world.otherCampaignId}']; was jsonb; words text; lines jsonb; told jsonb;
      begin
        ${written('20261111110000', 'private.patch_heads')}
        ${written('20261130200000', 'private.patch_paths')}
        ${written('20261226020620', 'private.patch_touches_face')}
        ${written('20261226021528', 'private.patch_hides_target_field')}
        update public.events e set audience = 'all' where e.id in (select e.id ${mine});
        ${
          alone
            ? `delete from public.campaign_packs where pack_id = '${packId}';
        update public.events e set after = e.after || '{"added":["${alone}"],"changed":[],"removed":[]}'::jsonb where e.campaign_id = '${world.campaignId}' and e.type = 'library.update';`
            : ''
        }
        insert into public.campaign_rules_revs (campaign_id, seen_rev) select c, 1 from unnest(ours) c on conflict (campaign_id) do nothing;
        select jsonb_object_agg(r.campaign_id, r.seen_rev) into was from public.campaign_rules_revs r where r.campaign_id = any (ours);
        words := ${words};
        execute $migration$${migration('_fix_1267_patch_trim')}$migration$;
        -- An update writes two lines, one that names the hidden patches and one that names the others.
        select jsonb_object_agg(l.line, l.audiences) into lines from (
          select coalesce((select x.pack_entry_id from public.library_entries x where x.id = e.target_id), case when e.after::text like '%"category-tab"%' then 'update, hidden' else 'update' end) as line,
            string_agg(distinct e.audience, ' ' order by e.audience) as audiences
          ${mine} group by 1) l;
        select jsonb_agg(r.campaign_id) into told from public.campaign_rules_revs r where r.campaign_id = any (ours) and r.seen_rev <> (was ->> r.campaign_id::text)::bigint;
        raise exception 'FOUND %', jsonb_build_object('lines', lines, 'told', told, 'sameWords', words = ${words});
      end $program$;`,
    );
  } catch (error) {
    const said = String(error);
    const at = said.indexOf('FOUND ');
    if (at < 0) throw error;
    return JSON.parse(said.slice(at + 6).split('\n')[0]!) as ReturnType<typeof report>;
  }
  throw new Error('The program ended without its report.');
}

describe('a patch is judged by its words as the app reads them (#1267)', () => {
  it('a player reads no patch on a hidden part, and still reads the others', async () => {
    // Purposes 1 and 3.
    expect(await patchesReadBy(world.playerA)).toEqual(idsOf(OPEN));
    expect(await throughLibrary(world.playerA)).toEqual(idsOf(OPEN));
  });

  it("the GM's printed sheet and a player's are worked out from the patches that a player reads", async () => {
    // Purpose 8.
    expect(await onThePaper(world.gm)).toEqual(idsOf(OPEN));
    expect(await onThePaper(world.playerA)).toEqual(idsOf(OPEN));
  });

  it("a player's line of the pack's update names none of them", async () => {
    // Purposes 2 and 3.
    const lines = await updateLines(world.playerA);
    expect(idsOf(HIDDEN).filter((id) => lines.includes(`"${id}"`))).toEqual([]);
    expect(idsOf(OPEN).filter((id) => lines.includes(`"${id}"`))).toEqual(idsOf(OPEN));
  });

  it('the log lines stored under the old rule become the GM’s, and the devices are told', () => {
    // Purposes 5 to 7. The functions of before are put back, the lines are everyone's as they were, the whole migration
    // runs, and all of it is taken back.
    const said = report();
    expect(said.lines).toEqual({ 'home-hidden': 'gm', 'home-open': 'all', 'update, hidden': 'gm', update: 'all' });
    expect(said.sameWords).toBe(true);
    expect(said.told).toEqual([world.campaignId]);
  });

  it.each(['masked-category', 'masked-choice', 'masked-blank-id', 'masked-no-list'])('the stored line of an update that names %s alone becomes the GM’s, though no campaign uses the pack any more', (name) => {
    // Purpose 5.
    expect(report(name).lines.update).toBe('gm');
  });

  it.each(['open-choice', 'open-masked'])('the stored line of an update that names %s alone stays everyone’s, though no campaign uses the pack any more', (name) => {
    // Purpose 6.
    expect(report(name).lines.update).toBe('all');
  });

  it('the GM reads every one', async () => {
    // Purpose 4.
    expect(await patchesReadBy(world.gm)).toEqual(idsOf([...HIDDEN, ...OPEN]));
  });
});
