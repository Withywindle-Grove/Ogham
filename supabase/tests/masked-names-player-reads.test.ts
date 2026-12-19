// An unidentified item's true name never reaches a player (retro of the level-up loop, finding 3; hard rule 5;
// docs/04-data-model.md, InventoryLine, "An unidentified item's face"). Four loops in a row found a hidden-fact leak
// only in review; in the level-up loop, fix C named a garb gain by its items' names in the level's words
// (`levelGains`), so when the GM took a level for a player, the player read an unidentified garb item's true name on
// `level_ups` and in the log line (fixed by fix D: a garb tier is named by its patron and tier). This test runs the
// GM's paths that write words a player reads, with the words the GM's own device makes from its true names, then reads
// as the player and fails on any true name or hidden description in any answer. The same shape as
// link-marks-player-reads.test.ts (the Scene loop's test for link marks).
// Tested on what the DATABASE sends, never on what a screen draws. TEST project or CI's local database; invented packs,
// patrons and items only. Written in a cloud thread; Home One runs it (`npm run test:db`).
//
// The fixture: a fresh campaign with the GM and player B, whose Odo is a level 3 caster. The pack has a patron, the Eel
// Father, whose tier 2 garb is the "Silt-wrapped cowl" (startsUnidentified: its face is the "Grey hood"), and a cursed
// "Drowning-weight torc" (face: the "Heavy torc"), no patron's garb. The GM's paths:
//   * the GM hands the torc to Odo, sending the name the GM's device reads (the true one), as the item sheet does;
//   * the GM takes level 4 for Odo, with the picks and words the GM's device makes (`levelUpPreviewOf` with the GM's
//     true item names, `levelGains`, `levelConfirmOf`), and the cowl as the level's garb.
// What player B reads: Odo's inventory lines, Odo's level records, the campaign's log lines (simple and verbose), and
// the campaign's library as the player's device loads it. What it checks:
//   * each read sends the player rows (so no read passes by sending nothing), and the faces reach the player;
//   * the GM's device does hold the true names (so the words it sends could carry them);
//   * no string in any answer holds a true name or a hidden description.
// A new GM path that writes words a player reads about an item (a toast's record, a log line's words, a note) belongs
// here.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { levelConfirmOf, levelGains, type LevelUpPicks } from '../../src/app/levelUpConfirm.ts';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { confirmLevel, type LevellingCharacter } from '../../src/modules/characters/levelUpData.ts';
import { levelUpPreviewOf, type LevelUpPreview } from '../../src/modules/characters/levelUpPreview.ts';
import { readPatron } from '../../src/modules/characters/patrons.ts';
import { addItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';
let campaignId = '';
let odo: LevellingCharacter;
let gmPreview: LevelUpPreview;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

/** The true names and the hidden words; none may reach the player. */
const TRUTH = /Silt-wrapped|Drowning-weight|breathes for its wearer|drags its wearer under/;
/** The faces; they reach the player. */
const FACES = ['Grey hood', 'Heavy torc'];

const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Eel shrines', version: '1', kind: 'homebrew' },
  patrons: [{ id: 'eel-father', name: 'The Eel Father', holyGarb: [{ atSpellLevel: 2, text: 'A grey hood', itemIds: ['hood-01'] }] }],
  items: [
    {
      id: 'hood-01',
      name: 'Silt-wrapped cowl',
      category: 'clothing',
      appearsAs: 'Grey hood',
      description: 'It breathes for its wearer under water.',
      startsUnidentified: true,
      forSale: false,
    },
    {
      id: 'torc-01',
      name: 'Drowning-weight torc',
      category: 'treasure',
      appearsAs: 'Heavy torc',
      description: 'It drags its wearer under in deep water.',
      cursed: true,
      gmOnly: ['cursed'],
      forSale: false,
    },
  ],
});

/** No picks made: the level brings the garb and nothing to choose (the sheet's own starting picks). */
const NO_PICKS: LevelUpPicks = { hp: { text: '', touched: false }, traits: {}, spells: [], cantrips: [], expertise: null };

/** Everything player B reads of Odo and the campaign, by read. An error fails the test. */
async function playerReads(): Promise<Record<string, unknown[]>> {
  const p = world.playerB;
  return {
    inventory_lines: must(await p.db.from('inventory_lines').select('*').eq('actor_id', odo.id)) as unknown[],
    level_ups: must(await p.db.from('level_ups').select('*').eq('actor_id', odo.id)) as unknown[],
    events: must(await p.db.from('events').select('*').eq('campaign_id', campaignId)) as unknown[],
    library: ((await loadCampaignEntries(asDb(p), campaignId, [packId])) ?? []) as unknown[],
  };
}

/** The paths of strings in the answers that hold a true name or a hidden word, and the strings that hold a face. */
function walk(answers: Record<string, unknown[]>) {
  const leaks = new Set<string>();
  const seen: string[] = [];
  const visit = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      if (TRUTH.test(value)) leaks.add(path);
      seen.push(value);
    } else if (Array.isArray(value)) value.forEach((item) => visit(item, `${path}[]`));
    else if (value && typeof value === 'object') for (const [key, item] of Object.entries(value)) visit(item, `${path}.${key}`);
  };
  for (const [name, rows] of Object.entries(answers)) visit(rows, name);
  return { leaks: [...leaks].sort(), seen };
}

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(packFile);
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Eel Fen', created_by: world.gm.id }).select('id').single()).id as string;
  campaignId = campaign;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  await ok(as(world.gm, attachPack, { campaignId: campaign, packId }));
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: campaign, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active', level: 3, classes: [{ classRef: 'hedge-caster', level: 3, xp: 5000 }], hp_max: 8, hp_current: 8, spell_book: [], creation: {}, expertise: {} })
      .select('id, campaign_id, owner_user_id')
      .single(),
  ) as { id: string; campaign_id: string; owner_user_id: string | null };
  odo = { id: row.id, campaignId: row.campaign_id, ownerUserId: row.owner_user_id };

  // What the GM's device reads: the true names, the patron, and the library entries' ids.
  const gmEntries = ((await loadCampaignEntries(asDb(world.gm), campaign, [packId])) ?? []).filter((e) => e.packId === packId);
  const gmItem = (id: string) => gmEntries.find((e) => e.kind === 'item' && e.packEntryId === id)!;
  const patronEntry = gmEntries.find((e) => e.kind === 'patron' && e.packEntryId === 'eel-father');
  if (!patronEntry) throw new Error('no patron');
  const entryIds = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item')) as { id: string; pack_entry_id: string }[];
  const entryId = (id: string) => entryIds.find((e) => e.pack_entry_id === id)!.id;

  // The GM hands the torc to Odo, with the name the GM's device reads.
  const carrier: CarrierRef = { campaignId: campaign, actorId: odo.id, locationId: null, ownerUserId: world.playerB.id, archived: false };
  const torc = gmItem('torc-01');
  await ok(
    as(world.gm, addItem, {
      carrier,
      item: { libraryEntryId: entryId('torc-01'), name: torc.name, category: 'treasure', weightCoin: null, slots: null, stack: 1 },
      qty: 1,
      howGot: 'found',
    }),
  );

  // The GM takes level 4 for Odo: the second spell level reaches the Eel Father's tier 2 garb. The preview, its words
  // and the confirm are the GM's device's own (the true names in `itemName`).
  gmPreview = levelUpPreviewOf({
    from: 3,
    to: 4,
    klass: null,
    race: null,
    hpMax: 8,
    filled: { from: { spellSlots: [2] }, to: { spellSlots: [2, 1] } },
    nameOf: (key) => key,
    abilityName: (key) => key,
    traitLists: [],
    choices: {},
    patron: readPatron(patronEntry),
    itemName: (id) => gmEntries.find((e) => e.kind === 'item' && e.packEntryId === id)?.name,
  });
  const confirm = levelConfirmOf({
    who: odo,
    preview: gmPreview,
    picks: NO_PICKS,
    gains: levelGains(gmPreview, []),
    trainingId: null,
    garb: [entryId('hood-01')],
    left: { rollLeft: false, choicesLeft: 0, needsMet: true },
  });
  await ok(as(world.gm, confirmLevel, confirm));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe("an unidentified item's true name never reaches a player (level-up retro, finding 3; hard rule 5)", () => {
  // Purpose: the GM's device does hold the garb item's true name in the preview it builds the level's words from, so
  // a level's words could carry it (fix C's fault); the test below reads what it sent.
  it("builds the GM's level from a preview that holds the true name", () => {
    const garb = gmPreview.abilities.find((a) => a.from === 'garb');
    expect(garb?.name).toMatch(TRUTH);
  });

  // Purpose: every read sends the player rows, and the faces reach the player, so the leak check reads real answers:
  // two lines on Odo, one level record, the log's lines, the library's two items.
  it('sends the player rows from every read, with the faces', async () => {
    const answers = await playerReads();
    for (const [name, rows] of Object.entries(answers)) expect(rows.length, name).toBeGreaterThan(0);
    const { seen } = walk(answers);
    for (const face of FACES) expect(seen.some((s) => s.includes(face)), face).toBe(true);
  });

  // Purpose: no string the player reads, in Odo's lines, the level's record and its words, the log's lines or the
  // library, holds a true name or a hidden description. Every leak is listed by read and field, so one run names them
  // all.
  it('sends the player no true name and no hidden word, in any read', async () => {
    const { leaks } = walk(await playerReads());
    expect(leaks, 'the reads and fields that sent a true name').toEqual([]);
  });
});
