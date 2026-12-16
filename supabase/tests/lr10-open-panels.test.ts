// Players read the GM reference panels a pack does not mark GM-only (LR-10, #1054; 11 G-247; 07 7c-18; spec
// pack-tab-lists-and-rules, B7; migration 20261211020000_lr10_1054_open_panels.sql). TEST project only; invented
// content (hard rule 2). Hard rule 5 is the heart of it: a panel marked `"gmOnly": true` never reaches a player, by any
// way of asking (the table, the campaign's library, the secrets table), at the pack's top level, in a rules set or in an
// optional rule's override; a rules set whose own gmOnly list names `gmReference` keeps all of it; someone outside the
// campaign reads no panel at all. The fake database's mirror is checked in src/app/openPanels.test.tsx.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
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

const OPEN_GEAR = 'A pack of reeds weighs as much as a lantern';
const SECRET_GEAR = 'The eel-sellers buy stolen lanterns after dark';
const OPEN_OVERRIDE = 'In the wet season every pack weighs double';
const SECRET_OVERRIDE = 'In the wet season the eel-sellers pay double';
const OPEN_TOP = 'Causeways are walked in single file';
const SECRET_TOP = 'The third causeway ends in a drowned chapel';
const LISTED = 'The ferry runs only for those who know the word';
const LISTED_OVERRIDE = 'In the wet season the word is heron';
const WHO = 'Written up by a friend of the table';
// A top-level panel whose mark is a list is open, its listed fields hidden; with a provenance the import must add
// `provenance` to that list (delta review of PR 1053, finding 1), or the open row carries who wrote it.
const LISTED_TOP = 'The seventh causeway is the only dry one';
const OPEN = [OPEN_GEAR, OPEN_OVERRIDE, OPEN_TOP, LISTED_TOP];
// A mark that is neither true nor false keeps a panel the GM's (read fail-closed).
const ODD = 'The toll-keeper can be paid in eels';
const ODD_TOP = 'The fourth causeway is not on any map';
// The same odd mark beside a provenance: the import must not swap the mark for a list that hides only the provenance
// (review finding 1 of PR 1053), or the panel opens.
const ODD_SIGNED = 'The fifth causeway floods at the new moon';
const SECRETS = [SECRET_GEAR, SECRET_OVERRIDE, SECRET_TOP, LISTED, LISTED_OVERRIDE, WHO, ODD, ODD_TOP, ODD_SIGNED];

const entry = (heading: string, text: string) => ({ heading, text });
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Open Fen Rules', version: '1' },
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      initiative: { note: 'Each side rolls.' },
      gmReference: [
        // Open, with a provenance: the panel reaches players, its provenance never does (F14; the fix-forward migration
        // 20261211021000_lr10_1054_panel_provenance.sql).
        { id: 'gear', title: 'Gear and coin', provenance: WHO, entries: [entry('Reeds', OPEN_GEAR)] },
        { id: 'stock', title: 'Hidden stock', gmOnly: true, entries: [entry('Eel-sellers', SECRET_GEAR)] },
        { id: 'toll', title: 'Tolls', gmOnly: 'yes', entries: [entry('Paying', ODD)] },
      ],
      byOption: {
        'wet=on': {
          initiative: { note: 'The wet side first.' },
          gmReference: [
            { id: 'wet-gear', title: 'Wet gear', entries: [entry('Weight', OPEN_OVERRIDE)] },
            { id: 'wet-stock', title: 'Wet stock', gmOnly: true, entries: [entry('Prices', SECRET_OVERRIDE)] },
          ],
        },
      },
    },
    {
      id: 'ferry-rules',
      name: 'Ferry rules',
      initiative: { note: 'The ferry moves last.' },
      gmOnly: ['gmReference'],
      gmReference: [{ id: 'ferry', title: 'The ferry', entries: [entry('The word', LISTED)] }],
      byOption: { 'wet=on': { gmReference: [{ id: 'wet-ferry', title: 'The wet ferry', entries: [entry('The word', LISTED_OVERRIDE)] }] } },
    },
  ],
  gmReference: [
    // Open, with a provenance: the panel reaches players, its provenance never does (F14).
    { id: 'roads', title: 'Roads', provenance: WHO, entries: [entry('Walking', OPEN_TOP)] },
    { id: 'chapel', title: 'The drowned chapel', gmOnly: true, entries: [entry('Below', SECRET_TOP)] },
    { id: 'fourth', title: 'The fourth causeway', gmOnly: 'yes', entries: [entry('Where', ODD_TOP)] },
    { id: 'fifth', title: 'The fifth causeway', gmOnly: 'true', provenance: WHO, entries: [entry('When', ODD_SIGNED)] },
    { id: 'sixth', title: 'The sixth causeway', gmOnly: 1, provenance: WHO, entries: [entry('When', ODD_SIGNED)] },
    { id: 'seventh', title: 'The seventh causeway', gmOnly: ['notes'], provenance: WHO, notes: 'Only the GM reads this', entries: [entry('Which', LISTED_TOP)] },
  ],
});

let packId = '';
beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(packFile);
  if (!read.ok) throw new Error(read.message);
  const made = await as(world.gm, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

const tableRead = async (person: Person) => must(await person.db.from('library_entries').select('kind, pack_entry_id, data').eq('pack_id', packId)) as { kind: string; pack_entry_id: string; data: Record<string, unknown> }[];
const libraryRead = async (person: Person) =>
  (must(await person.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) ?? []) as { kind: string; pack_entry_id: string; data: Record<string, unknown> }[];

describe('a player of the campaign', () => {
  // Purpose: a panel with no gmOnly reaches the player, at the top level, in a rules set and in an optional rule's
  // override, by the table and by the campaign's library; one marked "gmOnly": true does not, nor a GM reference the
  // rules set's gmOnly list names, nor an open panel's provenance; the secrets table gives the player nothing.
  it('reads every open panel and no GM-only one, by every way of asking', async () => {
    for (const rows of [await tableRead(world.playerA), await libraryRead(world.playerA)]) {
      expect(rows.filter((r) => r.kind === 'gmReferencePanel').map((r) => r.pack_entry_id).sort()).toEqual(['roads', 'seventh']);
      const fen = rows.find((r) => r.pack_entry_id === 'fen-rules');
      expect((fen?.data.gmReference as { id: string }[]).map((p) => p.id)).toEqual(['gear']);
      expect(fen?.data.byOption).toEqual({
        'wet=on': { initiative: { note: 'The wet side first.' }, gmReference: [{ id: 'wet-gear', title: 'Wet gear', entries: [entry('Weight', OPEN_OVERRIDE)] }] },
      });
      const ferry = rows.find((r) => r.pack_entry_id === 'ferry-rules');
      expect(ferry?.data).not.toHaveProperty('gmReference');
      expect(ferry?.data.byOption).toEqual({ 'wet=on': {} });
      const seen = JSON.stringify(rows);
      for (const words of OPEN) expect(seen).toContain(words);
      for (const secret of SECRETS) expect(seen).not.toContain(secret);
    }
    expect(must(await world.playerA.db.from('library_entry_secrets').select('id').eq('pack_id', packId))).toEqual([]);
  });

  // Purpose: what the player's device loads for the campaign (the app's own read) holds the open panels.
  it("gets them on the device through the app's read", async () => {
    const seen = JSON.stringify((await loadCampaignEntries(asDb(world.playerA), world.campaignId)) ?? []);
    for (const words of OPEN) expect(seen).toContain(words);
    for (const secret of SECRETS) expect(seen).not.toContain(secret);
  });
});

describe('someone outside the campaign', () => {
  // Purpose: no panel, open or GM-only, reaches someone who doesn't play in a campaign using the pack.
  it('reads no panel at all', async () => {
    const rows = [...(await tableRead(world.outsider)), ...(await libraryRead(world.outsider))];
    const seen = JSON.stringify(rows);
    for (const words of [...OPEN, ...SECRETS]) expect(seen).not.toContain(words);
  });
});

describe('the GM', () => {
  // Purpose: the GM still reads every panel whole, the GM-only ones and the provenance included.
  it('reads every panel whole', async () => {
    const seen = JSON.stringify((await loadCampaignEntries(asDb(world.gm), world.campaignId)) ?? []);
    for (const words of [...OPEN, ...SECRETS]) expect(seen).toContain(words);
  });
});
