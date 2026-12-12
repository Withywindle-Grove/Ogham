// The fake database's one rules read (SB-2, #880; supabase/migrations/20261211070000_sb2_880_campaign_rules.sql) sends
// what its chain of reads sends, as the database's does (supabase/tests/sb2-880-campaign-rules.test.ts): every Vitest
// test and the layout page read the setting rules through it. Invented content only.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCurrentUser } from '../core/currentUser.ts';
import { attachPack, loadCalendarRows, loadCampaignEntries, loadCampaignPacks, loadCampaignRules, loadSeenRev, type CampaignEntry } from '../modules/library/campaignPacks.ts';
import { importPack } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { createFakeDb } from './fakeDb.ts';

async function world() {
  const fake = createFakeDb();
  const gm = fake.addPerson('priya@lantern.example', 'Priya');
  const player = fake.addPerson('wren@lantern.example', 'Sam');
  const outsider = fake.addPerson('ash@lantern.example', 'Ash');
  const campaign = fake.addCampaign('The Ash Barrows', gm);
  fake.addMember(campaign, player, 'player');
  fake.signInAs(gm);
  const registry = createAppRegistry();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Library', version: '1', kind: 'setting' },
      items: [{ id: 'eel-psalter', name: 'The eel psalter', category: 'gear', maker: 'Brother Mudwick', gmOnly: ['maker'] }],
      statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', hp: '3d8' }],
      calendars: [{ id: 'river-reckoning', name: 'Reckoning of the river towns', months: [{ name: 'Thawmonth', days: 28, season: 'spring' }] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const user = (await loadCurrentUser(fake.db)) as CurrentUser;
  const made = await runCommand(registry, fake.db, user, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  const attached = await runCommand(registry, fake.db, user, attachPack, { campaignId: campaign, packId: made.value });
  if (!attached.ok) throw new Error(attached.message);
  return { fake, gm, player, outsider, campaign, packId: made.value };
}

const byId = (entries: CampaignEntry[]) => [...entries].sort((a, b) => String(a.entryId).localeCompare(String(b.entryId)));

describe("the fake database's one rules read (SB-2)", () => {
  // Purpose: for the GM, a player and someone outside, the one read gives what the fake's chain gives them.
  it('sends each person what the chain sends them', async () => {
    const { fake, gm, player, outsider, campaign, packId } = await world();
    for (const person of [gm, player, outsider]) {
      fake.signInAs(person);
      const one = await loadCampaignRules(fake.db, campaign, []);
      if (!one || one === 'unreached') throw new Error('no answer');
      expect(one.packs).toEqual(await loadCampaignPacks(fake.db, campaign));
      expect(one.seenRev).toBe(await loadSeenRev(fake.db, campaign));
      expect(byId(one.entries)).toEqual(byId((await loadCampaignEntries(fake.db, campaign)) ?? []));
      expect(one.calendarRows).toEqual(await loadCalendarRows(fake.db, campaign));
      expect(one.sent).toEqual(person === outsider ? [] : [packId]);
    }
    fake.signInAs(gm);
    const all = await loadCampaignRules(fake.db, campaign, []);
    if (!all || all === 'unreached') throw new Error('no answer');
    expect(all.entries.find((e) => e.packEntryId === 'eel-psalter')?.data).toMatchObject({ maker: 'Brother Mudwick' });
  });

  // Purpose: a pack the device holds under the answer's stamps sends no entries; a moved stamp sends it whole.
  it('sends no entries for a pack held under the same stamps, and all of them for a moved one', async () => {
    const { fake, gm, campaign, packId } = await world();
    fake.signInAs(gm);
    const whole = await loadCampaignRules(fake.db, campaign, []);
    if (!whole || whole === 'unreached') throw new Error('no answer');
    const contentRev = whole.packs[0]!.contentRev ?? 0;
    const held = await loadCampaignRules(fake.db, campaign, [{ packId, contentRev, seenRev: whole.seenRev }]);
    expect(held).toMatchObject({ sent: [], entries: [] });
    const moved = await loadCampaignRules(fake.db, campaign, [{ packId, contentRev: contentRev + 1, seenRev: whole.seenRev }]);
    if (!moved || moved === 'unreached') throw new Error('no answer');
    expect(byId(moved.entries)).toEqual(byId(whole.entries));
  });
});
