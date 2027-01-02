// Who reads a rule change (a patch) with nothing left to change, and one on a category of items (#1788, #1777, #461; hard
// rule 5). Read through each person's own client, in the table and through the campaign's library. CI's local database or
// the TEST project; invented content. Two campaigns of one GM use the same library pack; Player A plays in both, Player B
// in the first, the latecomer in the second.
//
// Purposes, one sentence each:
//   1. As a player, not allowed: a patch on an entry that is gone from this campaign's packs, though another campaign's
//      pack still has it, by its id or an old id (#1788).
//   2. As a player, allowed: the same patch in the campaign that has the entry (#1788).
//   3. As a player, not allowed: a patch by kind or category that no entry of this campaign's packs is left to meet; it is
//      theirs again when one comes, also when only a choice gives the entry that category (#1777).
//   4. As a player, allowed: a patch on a category is read for the identified items they know, by their ids, while another
//      item of the category is unidentified; the ids never name the unidentified item or one they do not know (#461).
//   5. A patch on a category has the same form where nothing in it is unidentified, so that the form tells nothing (#461).
//   6. As a player, not allowed: a patch on a category whose known items are all unidentified; it is theirs for an item
//      once the GM has told it (#461).
//   7. As a player, not allowed: a patch on a category where one item keeps the changed part hidden, whoever else it meets.
//   8. An item that two packs have is left out while one of the two copies is unidentified (#461).
//   9. A device that holds the pack is sent the patch again with an item that is made known (#461).
//  10. As a player, not allowed: the log line of a homebrew patch that meets nothing, or an unidentified item; the line of
//      one that meets plain items alone is everyone's.
//  11. The stored line of a patch that now has nothing to change becomes the GM's with the migration, no words change, and
//      the devices of its campaign are told to read again.
//  12. The GM reads every patch as it is written.
//  13. The ids leave out every unidentified item, whether or not it has the part that the patch changes; an item with that
//      part is named once all of it is told (#461).
//  14. An item whose category its pack hides is not named by a patch on that category (#461).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let rulesPack = '';
let fenPack = '';
let homePack = '';

interface Read {
  kind: string;
  pack_entry_id: string;
  data: { match?: { ids?: string[]; category?: string } };
}

const pack = async (name: string, more: Record<string, unknown> = {}) =>
  must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name, version: '1', kind: 'setting', format_version: 2, ...more }).select('id').single()).id as string;
const attach = async (campaign: string, packId: string) => must(await world.admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: packId }).select('id').single());
const add = async (packId: string, kind: string, id: string, data: Record<string, unknown>) =>
  must(await world.admin.from('library_entries').insert({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } }).select('id').single()).id as string;
const patch = (packId: string, id: string, match: Record<string, unknown>, change: Record<string, unknown> = { description: 'It hums of reeds.' }) => add(packId, 'patch', id, { byOption: 'damp=on', match, change });
const know = async (...ids: string[]) => must(await world.admin.from('known_items').insert(ids.map((item_id) => ({ campaign_id: world.campaignId, item_id }))).select('item_id'));

const library = async (person: Person, campaign = world.campaignId) => must(await person.db.rpc('campaign_library', { campaign })) as Read[];
/** The patch's match as the person's campaign library has it; null when the person is not sent the patch. */
const sent = async (person: Person, id: string, campaign = world.campaignId) => (await library(person, campaign)).find((e) => e.kind === 'patch' && e.pack_entry_id === id)?.data.match ?? null;
const inTable = async (person: Person, id: string) => must(await person.db.from('library_entries').select('pack_entry_id').eq('kind', 'patch').eq('pack_entry_id', id)).length > 0;
const audiences = async (entry: string) =>
  must(await world.admin.from('events').select('audience').eq('target_table', 'library_entries').eq('target_id', entry).order('seq')).map((e) => e.audience as string);

beforeAll(async () => {
  world = await buildWorld();
  must(await world.admin.from('members').insert([world.playerA, world.latecomer].map((p) => ({ campaign_id: world.otherCampaignId, user_id: p.id, base_role: 'player' }))).select('user_id'));
  rulesPack = await pack('Damp reeds');
  fenPack = await pack('Fen calls');
  await attach(world.campaignId, rulesPack);
  await attach(world.otherCampaignId, rulesPack);
  // Only the second campaign has the calls.
  await attach(world.otherCampaignId, fenPack);
  homePack = await pack('Homebrew', { kind: 'homebrew', campaign_id: world.campaignId });
  await attach(world.campaignId, homePack);
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('a patch on an entry that is gone from this campaign (#1788)', () => {
  it.each([
    ['its id', 'pike-call'],
    ['an old id', 'old-pike-call'],
  ])('is the GM’s here, and the players’ in the campaign that has the entry, by %s', async (_, named) => {
    // Purposes 1, 2 and 12.
    if (named === 'pike-call') await add(fenPack, 'spell', 'pike-call', { replaces: ['old-pike-call'] });
    const id = `mark-${named}`;
    await patch(rulesPack, id, { kind: 'spell', ids: [named] });
    expect({ a: await sent(world.playerA, id), b: await sent(world.playerB, id) }).toEqual({ a: null, b: null });
    expect({ a: await inTable(world.playerA, id), b: await inTable(world.playerB, id) }).toEqual({ a: false, b: false });
    const match = { kind: 'spell', ids: [named] };
    expect({ a: await sent(world.playerA, id, world.otherCampaignId), late: await sent(world.latecomer, id, world.otherCampaignId) }).toEqual({ a: match, late: match });
    expect(await inTable(world.latecomer, id)).toBe(true);
    expect(await sent(world.gm, id)).toEqual(match);
  });
});

describe('a patch by kind or category with nothing left to meet (#1777)', () => {
  it('is the GM’s until an entry of this campaign has the category', async () => {
    // Purposes 3 and 12. The second campaign has such a spell all the time.
    await add(fenPack, 'spell', 'eel-song', { category: 'songs' });
    const match = { kind: 'spell', category: ' songs' };
    await patch(rulesPack, 'songs-mark', match);
    expect({ here: await sent(world.playerB, 'songs-mark'), table: await inTable(world.playerB, 'songs-mark') }).toEqual({ here: null, table: false });
    expect(await sent(world.latecomer, 'songs-mark', world.otherCampaignId)).toEqual(match);
    expect(await sent(world.gm, 'songs-mark')).toEqual(match);
    await add(homePack, 'spell', 'reed-song', { category: 'songs' });
    expect({ here: await sent(world.playerB, 'songs-mark'), table: await inTable(world.playerB, 'songs-mark') }).toEqual({ here: match, table: true });
  });

  it('is the players’ where only a choice gives an entry the category', async () => {
    // Purpose 3.
    await patch(rulesPack, 'chants-mark', { kind: 'spell', category: 'chants' });
    expect(await sent(world.playerB, 'chants-mark')).toBeNull();
    await add(homePack, 'spell', 'mud-chant', { category: 'rites', byOption: { 'damp=on': { category: 'chants\t' } } });
    expect(await sent(world.playerB, 'chants-mark')).not.toBeNull();
  });

  it('is the GM’s by a kind alone that no entry has', async () => {
    // Purpose 3.
    await patch(rulesPack, 'lists-mark', { kind: 'spellList' });
    expect(await sent(world.playerB, 'lists-mark')).toBeNull();
    await add(homePack, 'spellList', 'reed-list', {});
    expect(await sent(world.playerB, 'lists-mark')).toEqual({ kind: 'spellList' });
  });
});

describe('a patch on a category of items (#461)', () => {
  it('is read for the identified items a player knows, and names no other', async () => {
    // Purposes 4, 5 and 12.
    for (const [id, more] of Object.entries({ 'bog-knife': {}, 'weeping-knife': { cursed: true }, 'far-knife': {} })) await add(homePack, 'item', id, { category: 'knives', forSale: false, ...more });
    await add(homePack, 'item', 'reed-hat', { category: 'hats', forSale: false });
    await know('bog-knife', 'weeping-knife', 'reed-hat');
    await patch(rulesPack, 'knives-mark', { kind: 'item', category: 'knives' });
    await patch(rulesPack, 'hats-mark', { kind: 'item', category: 'hats' });
    await patch(rulesPack, 'knives-weight', { kind: 'item', category: 'knives' }, { weightCoin: 3 });
    expect(await sent(world.playerB, 'knives-mark')).toEqual({ kind: 'item', category: 'knives', ids: ['bog-knife'] });
    expect(await sent(world.playerB, 'hats-mark')).toEqual({ kind: 'item', category: 'hats', ids: ['reed-hat'] });
    // What an unidentified item shows anyway: as it is written.
    expect(await sent(world.playerB, 'knives-weight')).toEqual({ kind: 'item', category: 'knives' });
    // The table does not split: the whole patch stays the GM's there.
    expect(await inTable(world.playerB, 'knives-mark')).toBe(false);
    expect(await sent(world.gm, 'knives-mark')).toEqual({ kind: 'item', category: 'knives' });
  });

  it('is the GM’s while its known items are all unidentified, and is read for one that is told', async () => {
    // Purpose 6.
    const entry = await add(homePack, 'item', 'mud-idol', { category: 'idols', forSale: false, cursed: true, description: 'It drowns its keeper.' });
    await add(homePack, 'item', 'plain-idol', { category: 'idols', forSale: false });
    await know('mud-idol');
    await patch(rulesPack, 'idols-mark', { kind: 'item', category: 'idols' });
    expect(await sent(world.playerA, 'idols-mark')).toBeNull();
    const line = must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, library_entry_id: entry, name: 'Mud idol', category: 'idols', stack: 1, qty: 1, how_got: 'found' }).select('id').single());
    expect(await sent(world.playerA, 'idols-mark')).toBeNull();
    must(await world.gm.db.rpc('tell_item', { line: line.id, facts: ['everything'] }));
    expect(await sent(world.playerA, 'idols-mark')).toEqual({ kind: 'item', category: 'idols', ids: ['mud-idol'] });
  });

  it('stays the GM’s whole where one item keeps the changed part hidden', async () => {
    // Purpose 7.
    await add(homePack, 'item', 'eel-lamp', { category: 'lamps', forSale: false });
    await add(homePack, 'item', 'deep-lamp', { category: 'lamps', forSale: false, notes: 'Under the jetty', gmOnly: ['notes'] });
    await know('eel-lamp');
    await patch(rulesPack, 'lamps-mark', { kind: 'item', category: 'lamps' }, { notes: 'In the well' });
    expect(await sent(world.playerB, 'lamps-mark')).toBeNull();
  });

  it('leaves out every unidentified item, with or without the part that changes', async () => {
    // Purpose 13.
    const wards = { category: 'wards', forSale: false, startsUnidentified: true };
    const cursed = await add(homePack, 'item', 'reed-ward', { ...wards, fields: { Curse: 'It weeps.', Maker: 'Old Low' } });
    await add(homePack, 'item', 'mud-ward', { ...wards, fields: { Maker: 'Old Low' } });
    await add(homePack, 'item', 'tin-ward', { category: 'wards', forSale: false });
    await know('reed-ward', 'mud-ward', 'tin-ward');
    await patch(rulesPack, 'wards-mark', { kind: 'item', category: 'wards' }, { 'fields.Curse': 'It weeps twice.' });
    expect((await sent(world.playerA, 'wards-mark'))?.ids).toEqual(['tin-ward']);
    const line = must(await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, library_entry_id: cursed, name: 'Reed ward', category: 'wards', stack: 1, qty: 1, how_got: 'found' }).select('id').single());
    expect((await sent(world.playerA, 'wards-mark'))?.ids).toEqual(['tin-ward']);
    must(await world.gm.db.rpc('tell_item', { line: line.id, facts: ['everything'] }));
    expect((await sent(world.playerA, 'wards-mark'))?.ids).toEqual(['reed-ward', 'tin-ward']);
  });

  it('does not name an item whose category its pack hides', async () => {
    // Purpose 14.
    await add(homePack, 'item', 'eel-horn', { category: 'horns', forSale: false });
    await add(homePack, 'item', 'deep-horn', { category: 'horns', forSale: false, gmOnly: ['category'] });
    await know('eel-horn', 'deep-horn');
    await patch(rulesPack, 'horns-mark', { kind: 'item', category: 'horns' });
    expect((await sent(world.playerB, 'horns-mark'))?.ids).toEqual(['eel-horn']);
  });

  it('leaves out an item while one pack’s copy of it is unidentified', async () => {
    // Purpose 8.
    await add(rulesPack, 'item', 'twin-ring', { category: 'rings', forSale: false });
    await add(homePack, 'item', 'twin-ring', { category: 'rings', forSale: false, cursed: true });
    await add(homePack, 'item', 'tin-ring', { category: 'rings', forSale: false });
    await know('twin-ring', 'tin-ring');
    await patch(rulesPack, 'rings-mark', { kind: 'item', category: 'rings' });
    expect((await sent(world.playerB, 'rings-mark'))?.ids).toEqual(['tin-ring']);
  });

  it('reaches a device that holds the pack, with the item that is made known', async () => {
    // Purpose 9.
    for (const id of ['oak-oar', 'ash-oar']) await add(homePack, 'item', id, { category: 'oars', forSale: false });
    await know('oak-oar');
    await patch(rulesPack, 'oars-mark', { kind: 'item', category: 'oars' });
    type Answer = { seen_rev: number; known_rev: number; links: { pack_id: string; packs: { content_rev: number } }[]; sent: string[]; known: Read[] };
    const ask = async (more: Record<string, unknown> = {}) => must(await world.playerB.db.rpc('campaign_rules', { campaign: world.campaignId, ...more })) as Answer;
    const whole = await ask();
    await know('ash-oar');
    const next = await ask({ held: whole.links.map((l) => ({ pack: l.pack_id, content_rev: l.packs.content_rev, seen_rev: whole.seen_rev })), known: whole.known_rev });
    expect(next.sent).toEqual([]);
    expect(next.known.find((e) => e.pack_entry_id === 'oars-mark')?.data.match?.ids).toEqual(['ash-oar', 'oak-oar']);
  });
});

describe('the log line of such a patch', () => {
  it('is the GM’s where the patch meets nothing or an unidentified item, else everyone’s', async () => {
    // Purpose 10.
    await add(homePack, 'item', 'peat-fork', { category: 'forks' });
    await add(homePack, 'item', 'peat-bell', { category: 'bells' });
    await add(homePack, 'item', 'drowned-bell', { category: 'bells', cursed: true });
    expect(await audiences(await patch(homePack, 'forks-home', { kind: 'item', category: 'forks' }))).toEqual(['all']);
    expect(await audiences(await patch(homePack, 'bells-home', { kind: 'item', category: 'bells' }))).toEqual(['gm']);
    expect(await audiences(await patch(homePack, 'nets-home', { kind: 'item', category: 'nets' }))).toEqual(['gm']);
  });

  it('becomes the GM’s with the migration where it was stored for everyone, and the devices are told', async () => {
    // Purpose 11. The migration's last two parts run on lines put back to everyone's, and all of it is taken back.
    const gone = await patch(homePack, 'weirs-home', { kind: 'item', category: 'weirs' });
    await add(homePack, 'item', 'reed-sieve', { category: 'sieves' });
    const there = await patch(homePack, 'sieves-home', { kind: 'item', category: 'sieves' });
    const parts = Object.values(import.meta.glob<string>('../migrations/20270102002130_*.sql', { query: '?raw', import: 'default', eager: true }))[0]!.split('\n-- 4. ')[1]!;
    const words = `(select md5(string_agg((to_jsonb(e) - 'audience')::text, '|' order by e.id)) from public.events e where e.campaign_id = '${world.campaignId}')`;
    let said = '';
    try {
      runSql(
        sqlTarget(),
        `do $program$
        declare words text; was bigint; found jsonb;
        begin
          update public.events e set audience = 'all' where e.target_id in ('${gone}', '${there}');
          insert into public.campaign_rules_revs (campaign_id, seen_rev) values ('${world.campaignId}', 1) on conflict (campaign_id) do nothing;
          select r.seen_rev into was from public.campaign_rules_revs r where r.campaign_id = '${world.campaignId}';
          words := ${words};
          execute $migration$-- ${parts}$migration$;
          select jsonb_build_object(
            'gone', (select jsonb_agg(distinct e.audience) from public.events e where e.target_id = '${gone}'),
            'there', (select jsonb_agg(distinct e.audience) from public.events e where e.target_id = '${there}'),
            'told', (select r.seen_rev > was from public.campaign_rules_revs r where r.campaign_id = '${world.campaignId}'),
            'sameWords', words = ${words}) into found;
          raise exception 'FOUND %', found;
        end $program$;`,
      );
    } catch (error) {
      said = String(error);
    }
    expect(said).toContain('FOUND ');
    expect(JSON.parse(said.slice(said.indexOf('FOUND ') + 6).split('\n')[0]!)).toEqual({ gone: ['gm'], there: ['all'], told: true, sameWords: true });
  });
});
