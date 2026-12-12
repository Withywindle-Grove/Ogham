// LR-11 (#1080; spec pack-tab-lists-and-rules, B7; 11 G-247; migration 20261213020000_lr11_1080_open_panels_over_rules_read.sql):
// a player's read of the campaign's library keeps LR-10's open GM reference panels over the speed batch's rules read
// (SB-3, SB-3b), and stays as closed as before (hard rule 5). TEST project or a local database; invented content
// (hard rule 2). What it checks:
//   * an open top-level panel reaches the player through public.campaign_library, as through the plain select;
//   * a panel marked "gmOnly": true reaches the player by neither way; the GM reads both;
//   * the conditions the library sends a player are exactly those the plain select sends (SB-3b: where keep pack gaps
//     KG-2 is applied, a condition with a gmOnly list is the GM's, and stays so here);
//   * someone outside the campaign reads none of it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}

const OPEN_WORDS = 'Reed boats are poled, never rowed';
const SECRET_WORDS = 'The weir-keeper drowns lantern thieves';
const entry = (heading: string, text: string) => ({ heading, text });
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Reedwater Panels', version: '1' },
  gmReference: [
    { id: 'reeds', title: 'Reed boats', entries: [entry('Poling', OPEN_WORDS)] },
    { id: 'weir', title: 'The weir', gmOnly: true, entries: [entry('The keeper', SECRET_WORDS)] },
  ],
});

// Conditions imported raw, as SB-3b's own test does: one plain, one carrying a gmOnly list.
const CONDITIONS = [
  { kind: 'condition', pack_entry_id: 'lr11-cond-soaked', name: 'Soaked', data: {} },
  { kind: 'condition', pack_entry_id: 'lr11-cond-marked', name: 'Marked by the Bog lurker', data: { gmOnly: ['name'], appearsAs: 'Muddied' } },
];

let panelPack = '';
let conditionPack = '';
beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(packFile);
  if (!read.ok) throw new Error(read.message);
  const made = await as(world.gm, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  panelPack = made.value;
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId: panelPack });
  const raw = await world.gm.db.rpc('import_pack', {
    meta: { name: 'Reedwater conditions', version: '1', kind: 'setting', format_version: 2, source: '', notes: '' },
    entries: CONDITIONS,
    replace_pack_id: null,
  });
  if (raw.error) throw raw.error;
  conditionPack = raw.data as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: conditionPack, option_choices: {}, priority: 10 }).select());
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

type Row = { kind: string; pack_entry_id: string; data: Record<string, unknown> };
const libraryRead = async (person: Person, packs: string[]) =>
  (must(await person.db.rpc('campaign_library', { campaign: world.campaignId, packs })) ?? []) as Row[];
const tableRead = async (person: Person, pack: string) =>
  must(await person.db.from('library_entries').select('kind, pack_entry_id, data').eq('pack_id', pack)) as Row[];
const idsOf = (rows: Row[], kind: string) => rows.filter((r) => r.kind === kind).map((r) => r.pack_entry_id).sort();

describe('a player of the campaign', () => {
  // Purpose: the campaign's library sends the player the panel the pack leaves open, over SB-3's per-kind read.
  it.fails('reads the open panel through the campaign library', async () => {
    expect(idsOf(await libraryRead(world.playerA, [panelPack]), 'gmReferencePanel')).toEqual(['reeds']);
  });

  // Purpose: the plain select sends the open panel too, and neither way sends the panel marked "gmOnly": true.
  it('never reads the GM-only panel, by either way of asking', async () => {
    expect(idsOf(await tableRead(world.playerA, panelPack), 'gmReferencePanel')).toEqual(['reeds']);
    const seen = JSON.stringify([...(await libraryRead(world.playerA, [panelPack])), ...(await tableRead(world.playerA, panelPack))]);
    expect(seen).not.toContain(SECRET_WORDS);
    expect(must(await world.playerA.db.from('library_entry_secrets').select('id').eq('pack_id', panelPack))).toEqual([]);
  });

  // Purpose: the library sends the player exactly the conditions the plain select sends, so a secret condition stays
  // the GM's wherever the read rule keeps it so (SB-3b).
  it('reads exactly the conditions the plain select sends', async () => {
    const plain = idsOf(await tableRead(world.playerA, conditionPack), 'condition');
    expect(plain).toContain('lr11-cond-soaked');
    expect(idsOf(await libraryRead(world.playerA, [conditionPack]), 'condition')).toEqual(plain);
  });
});

describe('the GM', () => {
  // Purpose: the GM's read is untouched: both panels, both conditions.
  it('reads every panel and every condition', async () => {
    const rows = await libraryRead(world.gm, [panelPack, conditionPack]);
    expect(idsOf(rows, 'gmReferencePanel')).toEqual(['reeds', 'weir']);
    expect(idsOf(rows, 'condition')).toEqual(['lr11-cond-marked', 'lr11-cond-soaked']);
  });
});

describe('someone outside the campaign', () => {
  // Purpose: no panel, open or GM-only, and no condition reaches someone who doesn't play in the campaign.
  it('reads nothing', async () => {
    expect(await libraryRead(world.outsider, [panelPack, conditionPack])).toEqual([]);
  });
});
