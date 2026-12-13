// Speed at the table ST2 (#1199; docs/specs/speed-table.md, ST2 and Testing Decisions, seam 3; ruling spd-6; hard
// rule 5): a found item no longer makes every device download every pack. A find moves the campaign's known-items
// stamp, not its seen stamp, and public.campaign_rules sends, beside the rest, the entries made known since the
// device's held known-items stamp, with the player's face. Tested on what the DATABASE sends (the raw answer: the
// device's mapping does not read the new keys yet). TEST project or CI's local database; invented names only.
//
// The fixture: the core world, and one invented pack ("Sedgemoor Rules", nothing for sale) attached to the world's
// campaign and to its other campaign: a plain item, an item that starts unidentified, an item with a GM-only field, a
// patch naming the plain item (behind an option the campaign turns on), and a stat block. Nothing is known at first.
// The latecomer plays in the other campaign.
// Purposes, each a test below:
//   * a find (the GM hands an item to a party member) moves the known-items stamp and not the seen stamp, so a device
//     holding the pack under its stamps is sent no pack again; it is sent the found item and the patch naming it;
//   * an item made known that starts unidentified reaches a player as its face only; the GM gets its truth, and the
//     hidden part of an item made known comes with it for the GM and never for a player;
//   * a current stamp, or none (a device that does not send one), is sent nothing known; a player of another campaign
//     on the same pack, and someone outside, are sent nothing known;
//   * another line of an item already known moves no stamp;
//   * a find undone still moves the seen stamp, so the held copy is sent again without the item; made known again,
//     it gets a new number and is sent again.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignPacks, setPackOptions } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { addItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const ITEMS = [
  { id: 'lamp-02', name: 'Peat lamp', category: 'trinket', description: 'Burns cut peat.', weightCoin: 10, forSale: false },
  { id: 'bell-02', name: 'Drowned bell', category: 'trinket', appearsAs: 'Dented cup', description: 'Rings under the water.', startsUnidentified: true, forSale: false },
  { id: 'pin-02', name: 'Reed pin', category: 'trinket', description: 'Holds a cloak shut.', maker: 'The sunken tinker', gmOnly: ['maker'], forSale: false },
];
const BELL_TRUTH = /Drowned bell|Rings under the water/;
const MAKER = 'The sunken tinker';

interface Entry { id: string; pack_id: string; kind: string; pack_entry_id: string; name: string; data: Record<string, unknown> }
interface Answer {
  seen_rev: number;
  sent: string[];
  entries: Entry[];
  secrets: { id: string; data: Record<string, unknown> }[];
  known_rev: number;
  known: Entry[];
  links: unknown[];
}

let packId = '';

/** The raw answer of the rules read for this person, the device holding these packs and this known-items stamp. */
async function rulesOf(person: Person, options: { held?: { pack: string; content_rev: number; seen_rev: number }[]; known?: number | null; campaign?: string } = {}): Promise<Answer> {
  const args: Record<string, unknown> = { campaign: options.campaign ?? world.campaignId, held: options.held ?? [] };
  if (options.known !== undefined && options.known !== null) args.known = options.known;
  const { data, error } = await person.db.rpc('campaign_rules', args);
  if (error) throw new Error(JSON.stringify(error));
  return data as Answer;
}

/** The device's holding after a whole read: the pack under the answer's stamps. */
const heldAfter = (whole: Answer) => [{
  pack: packId,
  content_rev: ((whole.links as { pack_id: string; packs: { content_rev: number } | null }[]).find((l) => l.pack_id === packId)?.packs?.content_rev) ?? 0,
  seen_rev: whole.seen_rev,
}];

const idsOf = (entries: Entry[]) => entries.map((e) => e.pack_entry_id).sort();
const named = (entries: Entry[], id: string) => entries.find((e) => e.pack_entry_id === id);
const entryIdOf = async (id: string) => must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', id).single()).id as string;
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const giveLamp = async () =>
  as(world.gm, addItem, {
    carrier: wren(),
    item: { libraryEntryId: await entryIdOf('lamp-02'), name: 'Peat lamp', category: 'trinket', weightCoin: 10, slots: null, stack: 1 },
    qty: 1,
    howGot: 'given' as const,
  });

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Sedgemoor Rules', version: '1' },
      rulesSets: [{ id: 'sedgemoor-rules', name: 'Sedgemoor rules', itemCategories: [{ id: 'trinket', name: 'Trinkets', singular: 'Trinket' }] }],
      options: [{ id: 'sedge-tide', name: 'Sedge tide', default: 'low', changeLater: 'allow', choices: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] }],
      items: ITEMS,
      patches: [{ byOption: 'sedge-tide=high', match: { kind: 'item', ids: ['lamp-02'] }, change: { weightCoin: { delta: 1 } } }],
      statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', hp: '3d8' }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await as(world.gm, importPack, { pack: read.pack });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  await as(world.gm, attachPack, { campaignId: world.otherCampaignId, packId });
  const link = ((await loadCampaignPacks(asDb(world.gm), world.campaignId)) ?? []).find((p) => p.packId === packId)!;
  await as(world.gm, setPackOptions, { campaignId: world.campaignId, campaignPackId: link.id, optionChoices: { 'sedge-tide': 'high' } });
  must(await world.admin.from('members').insert({ campaign_id: world.otherCampaignId, user_id: world.latecomer.id, base_role: 'player' }).select('id'));
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('a found item no longer makes every device download every pack (ST2, #1199)', () => {
  // Purpose: a find moves the known-items stamp and not the seen stamp, so a device holding the pack under its stamps
  // is sent no pack again; it is sent, with its stamp, the found item and the patch naming it, as the whole read sends
  // them.
  it('a find moves only the known-items stamp; the held pack is not sent again, the found item and its patch are', async () => {
    const whole = await rulesOf(world.playerB, { known: 0 });
    expect(whole.sent).toEqual([packId]);
    expect(named(whole.entries, 'lamp-02')).toBeUndefined();
    expect(whole.entries.filter((e) => e.kind === 'patch')).toEqual([]);
    expect(whole.known).toEqual([]);

    await giveLamp();

    const after = await rulesOf(world.playerB, { held: heldAfter(whole), known: whole.known_rev });
    expect(after.seen_rev).toBe(whole.seen_rev);
    expect(after.sent).toEqual([]);
    expect(after.entries).toEqual([]);
    expect(after.known_rev).toBeGreaterThan(whole.known_rev);
    expect(after.known.map((e) => e.kind).sort()).toEqual(['item', 'patch']);
    expect(named(after.known, 'lamp-02')).toMatchObject({ name: 'Peat lamp', pack_id: packId });
    // What it is sent is what a whole read sends for those entries now.
    const fresh = await rulesOf(world.playerB);
    const sentNow = new Map(fresh.entries.map((e) => [e.id, e]));
    for (const entry of after.known) expect(entry).toEqual(sentNow.get(entry.id));
  });

  // Purpose: an item made known that starts unidentified reaches a player as its face only; the GM gets its truth;
  // the hidden part of an item made known comes in the answer for the GM, never for a player.
  it('an item made known that starts unidentified stays its face for a player; hidden parts reach the GM only', async () => {
    const player = await rulesOf(world.playerA, { known: 0 });
    const gm = await rulesOf(world.gm, { known: 0 });
    const playerStamp = { held: heldAfter(player), known: player.known_rev };
    const gmStamp = { held: heldAfter(gm), known: gm.known_rev };
    must(await world.admin.from('known_items').insert([{ campaign_id: world.campaignId, item_id: 'bell-02' }, { campaign_id: world.campaignId, item_id: 'pin-02' }]).select('item_id'));

    const toPlayer = await rulesOf(world.playerA, playerStamp);
    expect(toPlayer.sent).toEqual([]);
    expect(idsOf(toPlayer.known)).toEqual(['bell-02', 'pin-02']);
    expect(named(toPlayer.known, 'bell-02')).toMatchObject({ name: 'Dented cup' });
    expect(JSON.stringify(toPlayer)).not.toMatch(BELL_TRUTH);
    expect(JSON.stringify(toPlayer)).not.toContain('startsUnidentified');
    expect(JSON.stringify(toPlayer)).not.toContain(MAKER);
    expect(toPlayer.secrets).toEqual([]);

    const toGm = await rulesOf(world.gm, gmStamp);
    expect(toGm.sent).toEqual([]);
    expect(named(toGm.known, 'bell-02')).toMatchObject({ name: 'Drowned bell' });
    const pin = named(toGm.known, 'pin-02')!;
    expect(toGm.secrets.find((s) => s.id === pin.id)?.data).toMatchObject({ maker: MAKER });
  });

  // Purpose: a device whose stamp is current, or that sends none, is sent nothing known; a player of another campaign
  // on the same pack, and someone outside, are sent nothing known.
  it('a current stamp or none sends nothing known; another campaign and an outsider get nothing known', async () => {
    const now = await rulesOf(world.playerA, { known: 0 });
    // A device holding the pack from before any find (stamp 0) is sent every item made known since.
    expect(idsOf((await rulesOf(world.playerA, { held: heldAfter(now), known: 0 })).known)).toEqual(['bell-02', 'lamp-02', 'patch-1', 'pin-02']);
    expect((await rulesOf(world.playerA, { held: heldAfter(now), known: now.known_rev })).known).toEqual([]);
    expect((await rulesOf(world.playerA, { held: heldAfter(now) })).known).toEqual([]);

    const otherWhole = await rulesOf(world.latecomer, { campaign: world.otherCampaignId, known: 0 });
    const other = await rulesOf(world.latecomer, { campaign: world.otherCampaignId, held: heldAfter(otherWhole), known: 0 });
    for (const answer of [otherWhole, other]) {
      expect(answer.known).toEqual([]);
      expect(answer.entries.filter((e) => e.kind === 'item')).toEqual([]);
      expect(JSON.stringify(answer)).not.toMatch(/Peat lamp|Dented cup|Reed pin/);
    }

    const outside = await rulesOf(world.outsider, { known: 0 });
    expect(outside).toMatchObject({ known: [], known_rev: 0, entries: [], sent: [], secrets: [] });
  });

  // Purpose: another line of an item the party already knows adds no known row, so it moves neither stamp.
  it('another line of an item already known moves no stamp', async () => {
    const before = await rulesOf(world.playerA, { known: 0 });
    await giveLamp();
    const after = await rulesOf(world.playerA, { held: heldAfter(before), known: before.known_rev });
    expect(after).toMatchObject({ known_rev: before.known_rev, seen_rev: before.seen_rev, sent: [], known: [] });
  });

  // Purpose: a find undone still moves the seen stamp, so a copy held from before is sent again without the item;
  // made known again, the item gets a new number and is sent to a device past its old one.
  it('a find undone sends the held pack again without the item; made known again, it is sent again', async () => {
    const before = await rulesOf(world.playerA, { known: 0 });
    expect(named(before.entries, 'bell-02')).toBeDefined();
    must(await world.admin.from('known_items').delete().eq('campaign_id', world.campaignId).eq('item_id', 'bell-02').select('item_id'));
    const undone = await rulesOf(world.playerA, { held: heldAfter(before), known: before.known_rev });
    expect(undone.seen_rev).toBeGreaterThan(before.seen_rev);
    expect(undone.sent).toEqual([packId]);
    expect(named(undone.entries, 'bell-02')).toBeUndefined();
    expect(undone.known).toEqual([]);

    must(await world.admin.from('known_items').insert({ campaign_id: world.campaignId, item_id: 'bell-02' }).select('item_id'));
    const again = await rulesOf(world.playerA, { held: heldAfter(undone), known: undone.known_rev });
    expect(again.seen_rev).toBe(undone.seen_rev);
    expect(again.sent).toEqual([]);
    expect(again.known_rev).toBeGreaterThan(undone.known_rev);
    expect(idsOf(again.known)).toEqual(['bell-02']);
    expect(named(again.known, 'bell-02')).toMatchObject({ name: 'Dented cup' });
  });
});
