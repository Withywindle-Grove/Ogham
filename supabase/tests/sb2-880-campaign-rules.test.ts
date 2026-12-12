// Speed batch SB-2 (#880; docs/specs/speed-batch.md, SB-2 and Testing Decisions, seam 1; hard rule 5): the setting
// rules in one read. public.campaign_rules sends, in one answer, what the chain of reads sent before: the packs (with
// the GM's exceptions and their stamps), the seen stamp, the entries of every pack the device does not hold under the
// same stamps (with the hidden parts this person may read), and the calendars. Tested on what the DATABASE sends,
// through the same mapping the device uses on both sides (src/modules/library/campaignPacks.ts), never on what a
// screen draws. TEST project or CI's local database; invented names only.
//
// The fixture: the core world, and one invented pack ("Mirefen Rules") attached to the world's campaign and to its
// other campaign: a plain item, an item that starts unidentified, an item with a GM-only field, an item kept and marked
// removed, a stat block (the GM's alone), and a calendar with a GM-only field. Every item is known to this campaign; none
// to the other. The latecomer plays in the other campaign; the newcomer was a player here and was removed.
// Purposes, each a test below:
//   * for the GM and for a player, the answer equals today's chain, entry by entry, field by field, calendar by calendar;
//   * an unidentified item sends its face only to a player; the GM reads its truth and its hidden field;
//   * an entry kept and marked removed keeps its mark;
//   * a player of another campaign on the same pack gets none of this campaign's reveals;
//   * a removed member, and someone outside, get nothing;
//   * with the device's stamps: a pack held under the same stamps sends no entries; one whose content stamp or seen
//     stamp moved sends all of its entries;
//   * a reveal taken back is gone from the next answer, and moves the seen stamp so a held copy is sent again.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCalendarRows, loadCampaignEntries, loadCampaignPacks, loadCampaignRules, loadSeenRev, type CampaignEntry, type CampaignRules } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

// None for sale (`forSale: false`), so a campaign opens an item to its players only by making it known.
const ITEMS = [
  { id: 'lantern-01', name: 'Reed lantern', category: 'trinket', description: 'Burns marsh oil.', forSale: false },
  { id: 'whistle-01', name: 'Heron whistle', category: 'trinket', appearsAs: 'Hollow reed', description: 'Calls the marsh herons.', startsUnidentified: true, forSale: false },
  { id: 'ring-01', name: 'Sluice ring', category: 'trinket', description: 'Opens the old sluice gates.', maker: 'The drowned smith', gmOnly: ['maker'], forSale: false },
  { id: 'net-01', name: 'Eel net', category: 'trinket', description: 'Catches eels.', forSale: false },
];
const WHISTLE_TRUTH = /Heron whistle|Calls the marsh herons/;
const MAKER = 'The drowned smith';
const OMENS = 'The heron moon brings the drowned folk ashore.';

let packId = '';

/** What today's chain of reads gives this person (the packs and the stamp, then the entries, then the calendars). */
async function chainOf(person: Person, campaignId = world.campaignId) {
  const db = asDb(person);
  const [packs, seenRev] = await Promise.all([loadCampaignPacks(db, campaignId), loadSeenRev(db, campaignId)]);
  const entries = await loadCampaignEntries(db, campaignId);
  const calendarRows = await loadCalendarRows(db, campaignId);
  return { packs, seenRev, entries: byId(entries ?? []), calendarRows: byRowId(calendarRows ?? []) };
}

/** What the one read gives this person, with the device holding these packs under these stamps. */
async function oneOf(person: Person, held: { packId: string; contentRev: number; seenRev: number }[] = [], campaignId = world.campaignId): Promise<CampaignRules> {
  const rules = await loadCampaignRules(asDb(person), campaignId, held);
  if (!rules || rules === 'unreached') throw new Error('campaign_rules gave no answer');
  return rules;
}

const byId = (entries: CampaignEntry[]) => [...entries].sort((a, b) => String(a.entryId).localeCompare(String(b.entryId)));
const byRowId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
const named = (rules: { entries: CampaignEntry[] }, id: string) => rules.entries.find((e) => e.packEntryId === id);

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Mirefen Rules', version: '1' },
      rulesSets: [{ id: 'mirefen-rules', name: 'Mirefen rules', itemCategories: [{ id: 'trinket', name: 'Trinkets', singular: 'Trinket' }] }],
      items: ITEMS,
      statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', hp: '3d8' }],
      calendars: [{ id: 'river-reckoning', name: 'Reckoning of the river towns', months: [{ name: 'Thawmonth', days: 28, season: 'spring' }], omens: OMENS, gmOnly: ['omens'] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await as(world.gm, importPack, { pack: read.pack });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  await as(world.gm, attachPack, { campaignId: world.otherCampaignId, packId });
  // Every item known to this campaign, none to the other.
  must(await world.admin.from('known_items').insert(ITEMS.map((item) => ({ campaign_id: world.campaignId, item_id: item.id }))).select('item_id'));
  // The eel net: kept, marked removed (#316), as an Update that left it out while something here used it leaves it.
  must(await world.admin.from('library_entries').update({ removed: true }).eq('pack_id', packId).eq('pack_entry_id', 'net-01').select('id'));
  // The latecomer plays in the other campaign; the newcomer played here and was removed.
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: world.otherCampaignId, user_id: world.latecomer.id, base_role: 'player' },
        { campaign_id: world.campaignId, user_id: world.newcomer.id, base_role: 'player' },
      ])
      .select('id'),
  );
  must(await world.admin.from('members').delete().eq('campaign_id', world.campaignId).eq('user_id', world.newcomer.id).select('id'));
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('the setting rules in one read (SB-2, #880)', () => {
  // Purpose: the one read sends each person exactly what the chain sends them today (hard rule 5), and both send rows.
  it('for the GM and for a player, the answer equals the chain, entry by entry, field by field, calendar by calendar', async () => {
    for (const person of [world.gm, world.playerA]) {
      const chain = await chainOf(person);
      const one = await oneOf(person);
      expect(one.packs).toEqual(chain.packs);
      expect(one.seenRev).toBe(chain.seenRev);
      expect(byId(one.entries)).toEqual(chain.entries);
      expect(byRowId(one.calendarRows)).toEqual(chain.calendarRows);
      expect(one.sent).toEqual([packId]);
      expect(chain.entries.length).toBeGreaterThan(0);
      expect(chain.calendarRows).toHaveLength(1);
    }
    // The GM reads more than a player: the stat block, and the hidden field laid over.
    const gm = await oneOf(world.gm);
    const player = await oneOf(world.playerA);
    expect(named(gm, 'bog-lurker')).toBeDefined();
    expect(named(player, 'bog-lurker')).toBeUndefined();
    expect(named(gm, 'ring-01')?.data).toMatchObject({ maker: MAKER });
    expect(JSON.stringify(player)).not.toContain(MAKER);
    expect(JSON.stringify(player)).not.toContain(OMENS);
  });

  // Purpose: an item that starts unidentified reaches a player only as its face; the GM reads what it is.
  it('an unidentified item sends its face only to a player', async () => {
    const player = await oneOf(world.playerB);
    expect(named(player, 'whistle-01')).toMatchObject({ name: 'Hollow reed' });
    expect(JSON.stringify(player)).not.toMatch(WHISTLE_TRUTH);
    expect(JSON.stringify(player)).not.toContain('startsUnidentified');
    expect(named(await oneOf(world.gm), 'whistle-01')).toMatchObject({ name: 'Heron whistle' });
  });

  // Purpose: an entry kept and marked removed (#316) keeps its mark, for the GM and for a player.
  it('a kept-and-removed entry keeps its mark', async () => {
    for (const person of [world.gm, world.playerA]) {
      expect(named(await oneOf(person), 'net-01')).toMatchObject({ name: 'Eel net', removed: true });
      expect(named(await oneOf(person), 'lantern-01')?.removed).toBeUndefined();
    }
  });

  // Purpose: a player of another campaign on the same pack gets none of this campaign's reveals (hd-2).
  it("another campaign on the same pack sees none of this campaign's reveals", async () => {
    const other = await oneOf(world.latecomer, [], world.otherCampaignId);
    const chain = await chainOf(world.latecomer, world.otherCampaignId);
    expect(other.packs).toEqual(chain.packs);
    expect(byId(other.entries)).toEqual(chain.entries);
    expect(byRowId(other.calendarRows)).toEqual(chain.calendarRows);
    expect(other.packs.map((p) => p.packId)).toEqual([packId]);
    expect(other.entries.filter((e) => e.kind === 'item')).toEqual([]);
    expect(JSON.stringify(other)).not.toMatch(/Reed lantern|Hollow reed|Sluice ring/);
  });

  // Purpose: someone removed from the campaign, or never in it, gets nothing.
  it('a removed member, and someone outside, get nothing', async () => {
    for (const person of [world.newcomer, world.outsider]) {
      const one = await oneOf(person);
      expect(one).toMatchObject({ packs: [], sent: [], entries: [], calendarRows: [] });
      const chain = await chainOf(person);
      expect(one.packs).toEqual(chain.packs);
      expect(chain.entries).toEqual([]);
    }
  });

  // Purpose: a device holding a pack under the stamps of the answer gets no entries for it; a moved content stamp or
  // seen stamp sends the pack whole.
  it("with the device's stamps: a held pack sends nothing; a moved content or seen stamp sends it whole", async () => {
    const whole = await oneOf(world.playerA);
    const contentRev = whole.packs.find((p) => p.packId === packId)!.contentRev ?? 0;
    const held = await oneOf(world.playerA, [{ packId, contentRev, seenRev: whole.seenRev }]);
    expect(held).toMatchObject({ sent: [], entries: [], seenRev: whole.seenRev });
    expect(held.packs).toEqual(whole.packs);
    expect(byRowId(held.calendarRows)).toEqual(byRowId(whole.calendarRows));
    for (const stale of [
      { packId, contentRev: contentRev - 1, seenRev: whole.seenRev },
      { packId, contentRev, seenRev: whole.seenRev - 1 },
    ]) {
      const sent = await oneOf(world.playerA, [stale]);
      expect(sent.sent).toEqual([packId]);
      expect(byId(sent.entries)).toEqual(byId(whole.entries));
    }
  });

  // Purpose: a reveal taken back is gone from the next answer, and moves the seen stamp, so a copy held from before
  // is sent again.
  it('a reveal taken back is gone, and the held copy is sent again', async () => {
    const before = await oneOf(world.playerA);
    expect(named(before, 'lantern-01')).toBeDefined();
    const contentRev = before.packs.find((p) => p.packId === packId)!.contentRev ?? 0;
    must(await world.admin.from('known_items').delete().eq('campaign_id', world.campaignId).eq('item_id', 'lantern-01').select('item_id'));
    const after = await oneOf(world.playerA, [{ packId, contentRev, seenRev: before.seenRev }]);
    expect(after.seenRev).toBeGreaterThan(before.seenRev);
    expect(after.sent).toEqual([packId]);
    expect(named(after, 'lantern-01')).toBeUndefined();
    expect(byId(after.entries)).toEqual((await chainOf(world.playerA)).entries);
  });
});
