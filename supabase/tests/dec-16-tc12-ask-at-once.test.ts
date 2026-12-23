// Ask for… answered at once (town row TC12, the stack's W10a; tn-7, tn-8; docs/plans/dec-16-town-carry.md; migration
// 20261125180000_dec16_tc12_ask_answered_at_once.sql). TEST project or CI's local database; invented content. What it
// checks, in plain words:
//   * a thing the GM set in today is answered at once ("In stock" at its price) and one set out "Not here"; with no
//     stored answer an "always" thing is answered from its default; a chance thing, an undecided one, an unlisted one and
//     Something not listed… wait for the GM;
//   * the answer is one log line, town.askFor, the player's: the asker and the GM read it, the other player doesn't;
//   * a later flip in the stock table does not unsend it, and the GM can't answer it again;
//   * a player learns "Not here" only for the thing asked for: the other player reads nothing of it, and the asker reads
//     no other stock line that is out or undecided;
//   * forged ids are refused: another player's character, a character of another campaign, a campaign the asker is
//     not in; another campaign's shop answers never answer here; a past day is never answered at once;
//   * ticket #267 (migration 20261130110000_town_rest_b_availability_in_words.sql): a thing with availability in words
//     waits for the GM;
//   * the transaction setting the function uses can't be set by a player to answer their own send_request;
//   * review fix, round 1 (migration 20261126100000_dec16_tc12_ask_only_offered_shop.sql): a shop not shown, closed,
//     or not in the town the group is in answers nothing at once; the price said is the entry's, never the prompt's;
//   * ticket #619 (pp-3, migration 20261205210000_pp1_value_off_face.sql): a thing that starts unidentified (a cursed
//     ring) gets no price at once, even set in today: the request waits for the GM, and the stored request holds no price;
//   * ticket #2001 (migration 20261225180000_audit_6_75_83_shop_readers.sql): a price is written only for a thing open in
//     the campaign, or one the shop has in stock today; the answer and the price come from a live copy of the thing,
//     never from one its pack no longer has;
//   * #571's database part (migration 20261226020210_audit_571_price_words_comma.sql): a price has a comma between
//     thousands, as the app writes it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { setPlaceSafety } from '../../src/modules/expedition/placeSafety.ts';
import { loadGroupPlaces, setPlace } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { openTownPlace, showTownPlace } from '../../src/modules/expedition/townPlaces.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { answerRequest, sendRequest } from '../../src/modules/requests/requests.ts';
import { setStock } from '../../src/modules/requests/shopStock.ts';
import { askFor, type BuyPrompt } from '../../src/modules/requests/townRequests.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}

const SHOP = 'tc12-chandler';
// Review fix, round 1: shops the group can't use where it is. Shown but closed; listed but hidden; shown and open in the
// town the group has left.
const CLOSED = 'tc12-net-loft';
const HIDDEN = 'tc12-back-room';
const ELSEWHERE = 'tc12-far-stall';
// Thing ids no other test uses.
const OIL = 'tc12-lamp-oil';
const ROPE = 'tc12-rope';
const TRAP = 'tc12-eel-trap';
const GLASS = 'tc12-spyglass';
const HOOK = 'tc12-boat-hook';
const FAR = 'tc12-far-lamp';
// Its availability in plain words (tac-6, ticket #267).
const SHAWL = 'tc12-river-shawl';
// Cursed, so it starts unidentified (pp-3, #619).
const GREY_RING = 'tc12-grey-ring';
// Magic, so not for sale, and the party has never held it (#2001).
const WAND = 'tc12-fen-wand';
// Magic by what a player may read, for sale by the pack's hidden mark: only the shop can offer it (#2001).
const CHARM = 'tc12-under-counter-charm';
// In two packs: the higher pack's copy costs 1 heron, the lower pack's 3 (#2001).
const NET = 'tc12-cast-net';
// In one pack, which no longer has it (#2001).
const GONE = 'tc12-old-keg';
// Priced in the thousands, just under them, in two coins, and at an amount that is not whole (#571's database part).
const BARGE = 'tc12-river-barge';
const PUNT = 'tc12-flat-punt';
const FERRY = 'tc12-chain-ferry';
const TOLL = 'tc12-toll-share';

async function makePack(person: Person, name: string, items: Record<string, unknown>[]) {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version: '0.1' }, items }));
  if (!read.ok) throw new Error(read.message);
  const made = await as(person, importPack, { pack: read.pack });
  if (!made.ok) throw new Error(made.message);
  return made.value;
}

let highPackId = '';
beforeAll(async () => {
  world = await buildWorld();
  const chance = (id: string, c: string) => ({ id, name: id, category: 'gear', value: { herons: 2 }, availability: { chance: c } });
  const packId = await makePack(world.gm, 'TC12 fen goods', [chance(OIL, '3-in-6'), chance(ROPE, '3-in-6'), chance(TRAP, 'always'), chance(GLASS, '1-in-6'), chance(HOOK, '2-in-6'), { id: SHAWL, name: SHAWL, category: 'gear', value: { herons: 2 }, availability: 'towns only' }, { id: GREY_RING, name: 'Ring of Still Water', appearsAs: 'Grey ring', category: 'gear', value: { herons: 9 }, cursed: true, availability: { chance: '3-in-6' } }]);
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const lowPackId = await makePack(world.gm, 'TC12 lower goods', [
    { id: WAND, name: WAND, category: 'magic-wand', value: { herons: 40 } },
    { id: CHARM, name: CHARM, category: 'magic-charm', value: { herons: 30 }, forSale: true, gmOnly: ['forSale'], availability: { chance: '1-in-6' } },
    { id: NET, name: NET, category: 'gear', value: { herons: 3 }, availability: { chance: 'always' } },
    { id: GONE, name: GONE, category: 'gear', value: { herons: 5 }, availability: { chance: 'always' } },
    { id: BARGE, name: BARGE, category: 'gear', value: { herons: 1200 }, availability: { chance: 'always' } },
    { id: PUNT, name: PUNT, category: 'gear', value: { herons: 999 }, availability: { chance: 'always' } },
    { id: FERRY, name: FERRY, category: 'gear', value: { bits: 40, crowns: 1234567 }, availability: { chance: 'always' } },
    { id: TOLL, name: TOLL, category: 'gear', value: { herons: 1234.5678 }, availability: { chance: 'always' } },
  ]);
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId: lowPackId });
  highPackId = await makePack(world.gm, 'TC12 higher goods', [{ id: NET, name: NET, category: 'gear', value: { herons: 1 }, availability: { chance: 'always' } }]);
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId: highPackId });
  for (const [id, priority] of [[lowPackId, 1000], [highPackId, 1001]] as const) {
    must(await world.admin.from('campaign_packs').update({ priority }).eq('campaign_id', world.campaignId).eq('pack_id', id).select('id').single());
  }
  const otherPackId = await makePack(world.gm, 'TC12 barrow goods', [chance(FAR, '3-in-6')]);
  await as(world.gm, attachPack, { campaignId: world.otherCampaignId, packId: otherPackId });
  // The group's town: an expedition starts at Saltmarsh Cross (Safe), where the far stall is shown and open; the group
  // moves on to Reedmouth Quay (Safe), where the Chandler is shown and open, the net loft shown but closed, and the back
  // room listed but hidden.
  const campaignId = world.campaignId;
  const done = async <T>(r: Promise<{ ok: true; value: T } | { ok: false; message: string }>) => {
    const x = await r;
    if (!x.ok) throw new Error(x.message);
    return x.value;
  };
  const trip = await done(as(world.gm, startExpedition, { campaignId, mode: 'dungeon', place: 'Saltmarsh Cross' }));
  const here = async () => (await loadGroupPlaces(asDb(world.gm), campaignId, trip.id))!.get(1)!.place!;
  const shop = (id: string, name: string) => ({ key: `service:${id}`, name, group: 'shop' as const });
  await done(as(world.gm, setPlaceSafety, { campaignId, place: await here(), safety: 'safe' }));
  await done(as(world.gm, showTownPlace, { campaignId, place: await here(), entry: shop(ELSEWHERE, 'The Far Stall'), shown: true }));
  await done(as(world.gm, setPlace, { campaignId, group: 1, name: 'Reedmouth Quay' }));
  await done(as(world.gm, setPlaceSafety, { campaignId, place: await here(), safety: 'safe' }));
  await done(as(world.gm, showTownPlace, { campaignId, place: await here(), entry: shop(SHOP, 'The Chandler'), shown: true }));
  await done(as(world.gm, showTownPlace, { campaignId, place: await here(), entry: shop(CLOSED, 'The Net Loft'), shown: true }));
  await done(as(world.gm, openTownPlace, { campaignId, place: await here(), entry: shop(CLOSED, 'The Net Loft'), open: false }));
  await done(as(world.gm, showTownPlace, { campaignId, place: await here(), entry: shop(HIDDEN, 'The Back Room'), shown: false }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

const wren = () => ({ id: world.wrenId, campaignId: world.campaignId, ownerUserId: world.playerA.id });
const prompt = (itemId: string | null, price = '2 herons', serviceId = SHOP): BuyPrompt => ({ serviceId, shop: 'The Chandler', itemId, item: itemId ?? 'A brass bell', price });
const set = (itemId: string, answer: 'in' | 'out', day = 1, campaignId = world.campaignId, serviceId = SHOP) => as(world.gm, setStock, { campaignId, serviceId, itemId, day, answer });
async function ask(p: BuyPrompt, day = 1) {
  const done = await as(world.playerA, askFor, { character: wren(), text: `${p.item}, The Chandler`, day, prompt: p });
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

describe('answered at once from the day\'s stock (tn-7)', () => {
  // Purpose: a thing set in today is answered at once, In stock at its price; one set out, Not here.
  it('a thing set in or out today is answered at once', async () => {
    expect(await set(OIL, 'in')).toMatchObject({ ok: true });
    expect(await set(ROPE, 'out')).toMatchObject({ ok: true });
    const oil = await ask(prompt(OIL));
    expect([oil.status, oil.answer]).toEqual(['answered', { kind: 'buy', result: 'inStock', price: '2 herons', note: '' }]);
    const rope = await ask(prompt(ROPE));
    expect([rope.status, rope.answer]).toEqual(['answered', { kind: 'buy', result: 'notHere', price: '', note: '' }]);
  });

  // Purpose: with no stored answer an "always" thing is answered from its default; a chance thing, an unlisted thing,
  // and Something not listed… wait for the GM. (An in thing's price is now its entry's: the price test below.)
  it('the default decides; the undecided and the unlisted wait', async () => {
    expect((await ask(prompt(TRAP))).status).toBe('answered');
    expect((await ask(prompt(GLASS))).status).toBe('waiting');
    expect((await ask(prompt('tc12-no-such-thing'))).status).toBe('waiting');
    expect((await ask(prompt(null, ''))).status).toBe('waiting');
  });

  // Purpose (ticket #267, tac-6): a thing whose availability is written in plain words waits for the GM at a setting's
  // shop, never "In stock" at once; once the GM sets it in today, it is answered at once like any other.
  it('availability in words waits for the GM', async () => {
    const asked = await ask(prompt(SHAWL));
    expect([asked.status, asked.answer]).toEqual(['waiting', null]);
    expect(await set(SHAWL, 'in')).toMatchObject({ ok: true });
    expect((await ask(prompt(SHAWL))).status).toBe('answered');
  });

  // Purpose (review fix): the price said is the entry's, never the device's: a tampered prompt price reaches neither
  // the answer nor the log line; with no device price at all the entry's price is still said.
  it("a tampered prompt price doesn't reach the answer or the log", async () => {
    expect(await set(OIL, 'in')).toMatchObject({ ok: true });
    const tampered = await ask(prompt(OIL, '0 herons'));
    expect(tampered.answer).toEqual({ kind: 'buy', result: 'inStock', price: '2 herons', note: '' });
    const line = must(await world.playerA.db.from('events').select('after').eq('campaign_id', world.campaignId).eq('target_id', tampered.id).eq('type', 'town.askFor'));
    expect(JSON.stringify(line)).not.toContain('"price":"0 herons"');
    expect((line[0]!.after as { answer: { price: string } }).answer.price).toBe('2 herons');
    const unpriced = await ask(prompt(OIL, ''));
    expect([unpriced.status, unpriced.answer]).toEqual(['answered', { kind: 'buy', result: 'inStock', price: '2 herons', note: '' }]);
  });
});

describe('a thing that starts unidentified gets no price at once (pp-3, #619)', () => {
  // Purpose: a player's ask for a cursed ring the GM set in today waits for the GM with no price said, and the request
  // the player reads holds none; a plain thing set in today is still answered at its price.
  it('waits for the GM, with no price on the answer or the stored request', async () => {
    expect(await set(GREY_RING, 'in')).toMatchObject({ ok: true });
    const asked = await ask({ ...prompt(GREY_RING, '9 herons'), item: 'Grey ring' });
    expect([asked.status, asked.answer]).toEqual(['waiting', null]);
    const stored = must(await world.playerA.db.from('requests').select('*').eq('id', asked.id));
    expect(stored[0]).toMatchObject({ prompt: { price: '' } });
    expect(JSON.stringify(stored)).not.toContain('9 herons');
    expect(await set(OIL, 'in')).toMatchObject({ ok: true });
    expect((await ask(prompt(OIL))).answer).toEqual({ kind: 'buy', result: 'inStock', price: '2 herons', note: '' });
  });
});

describe('a price only for a thing open in the campaign, or in stock at the shop (#2001, hard rule 5)', () => {
  // Purpose: an ask for a thing that is not open to the players waits for the GM with no price on it, in the request
  // and in the log line, at an offered shop and at none; once the party has held the thing, its price is written.
  it('writes no price for a thing not open to the players', async () => {
    for (const shop of [SHOP, HIDDEN]) {
      const asked = await ask(prompt(WAND, '', shop));
      expect([shop, asked.status, asked.answer]).toEqual([shop, 'waiting', null]);
      const stored = must(await world.playerA.db.from('requests').select('*').eq('id', asked.id).single());
      expect(stored).toMatchObject({ prompt: { itemId: WAND, price: '' } });
      const lines = must(await world.playerA.db.from('events').select('type, before, after').eq('campaign_id', world.campaignId).eq('target_id', asked.id));
      expect(lines).toHaveLength(1);
      expect(JSON.stringify([stored, lines])).not.toContain('40 herons');
    }
    must(await world.admin.from('known_items').insert({ campaign_id: world.campaignId, item_id: WAND }).select());
    const known = await ask(prompt(WAND, ''));
    expect(must(await world.playerA.db.from('requests').select('prompt').eq('id', known.id).single())).toMatchObject({ prompt: { price: '40 herons' } });
  });

  // Purpose: a thing the players can't read as for sale, but which the GM set in at the shop they are in, is answered at
  // its price; the same ask on a day the shop has said nothing waits with no price.
  it('writes the price of a thing the shop has in stock today', async () => {
    const before = await ask(prompt(CHARM, ''));
    expect([before.status, before.answer]).toEqual(['waiting', null]);
    expect(must(await world.playerA.db.from('requests').select('prompt').eq('id', before.id).single())).toMatchObject({ prompt: { price: '' } });
    expect(await set(CHARM, 'in')).toMatchObject({ ok: true });
    expect((await ask(prompt(CHARM, ''))).answer).toEqual({ kind: 'buy', result: 'inStock', price: '30 herons', note: '' });
  });
});

describe("a price's thousands (#571)", () => {
  // Purpose: a price said at once has a comma between thousands, as the app writes it beside the request; one under a
  // thousand has none, two coins keep their order and one space between them, and an amount that is not whole is said as
  // the pack writes it.
  it.each([
    [TOLL, '1234.5678 herons'],
    [BARGE, '1,200 herons'],
    [PUNT, '999 herons'],
    [FERRY, '40 bits 1,234,567 crowns'],
  ])('the price of %s is said as "%s"', async (id, price) => {
    expect((await ask(prompt(id, ''))).answer).toEqual({ kind: 'buy', result: 'inStock', price, note: '' });
  });
});

describe('the live copy of a thing (#2001, #316)', () => {
  const inStock = (price: string) => ({ kind: 'buy', result: 'inStock', price, note: '' });
  const drop = async (id: string) => must(await world.admin.from('library_entries').update({ removed: true }).eq('kind', 'item').eq('pack_entry_id', id).eq('pack_id', id === NET ? highPackId : await packOf(id)).select('id').single());
  const packOf = async (id: string) => must(await world.admin.from('library_entries').select('pack_id').eq('kind', 'item').eq('pack_entry_id', id).single()).pack_id as string;

  // Purpose: with a thing in two packs, the higher pack's copy gives the price while its pack has it; once the pack
  // drops it, the price comes from the lower pack's live copy, also when the GM's exception names the higher pack.
  it('the price comes from the live copy, whatever the order and the exception', async () => {
    expect((await ask(prompt(NET))).answer).toEqual(inStock('1 herons'));
    await drop(NET);
    expect((await ask(prompt(NET))).answer).toEqual(inStock('3 herons'));
    const link = must(await world.admin.from('campaign_packs').select('id').eq('campaign_id', world.campaignId).eq('pack_id', highPackId).single());
    must(await world.admin.from('campaign_pack_secrets').upsert({ id: link.id, campaign_id: world.campaignId, overrides: { [`item:${NET}`]: NET } }).select());
    expect((await ask(prompt(NET))).answer).toEqual(inStock('3 herons'));
    const { data } = await world.admin.rpc('shop_stock_in', { campaign: world.campaignId, service: SHOP, on_day: 1, offered: [NET, GONE] });
    expect((data as { item_id: string }[]).map((r) => r.item_id)).toEqual([GONE, NET].sort());
  });

  // Purpose: a thing whose only copy its pack no longer has is offered nowhere: no answer at once, no price, and not in
  // the shop's list.
  it('a thing with only a dropped copy waits for the GM with no price', async () => {
    expect((await ask(prompt(GONE))).answer).toEqual(inStock('5 herons'));
    await drop(GONE);
    const asked = await ask(prompt(GONE));
    expect([asked.status, asked.answer]).toEqual(['waiting', null]);
    expect(must(await world.playerA.db.from('requests').select('prompt').eq('id', asked.id).single())).toMatchObject({ prompt: { price: '' } });
    const { data } = await world.admin.rpc('shop_stock_in', { campaign: world.campaignId, service: SHOP, on_day: 1, offered: [NET, GONE] });
    expect((data as { item_id: string }[]).map((r) => r.item_id)).not.toContain(GONE);
  });
});

describe('only a shop offered where the group is (review fix, hard rule 5)', () => {
  // Purpose: a shop not shown, closed, or not in the town the group is in answers nothing at once: a forged shop key
  // never reads back the GM's answers (in or out) nor whether a thing is decided there.
  it('a shop not shown, closed, or not in this town answers nothing at once', async () => {
    for (const shop of [HIDDEN, CLOSED, ELSEWHERE]) {
      expect(await set(ROPE, 'out', 1, world.campaignId, shop)).toMatchObject({ ok: true });
      expect(await set(OIL, 'in', 1, world.campaignId, shop)).toMatchObject({ ok: true });
      for (const thing of [ROPE, OIL, TRAP]) {
        const asked = await ask(prompt(thing, '2 herons', shop));
        expect([shop, thing, asked.status, asked.answer]).toEqual([shop, thing, 'waiting', null]);
      }
    }
    // The shop the group can use still answers at once.
    expect((await ask(prompt(TRAP))).status).toBe('answered');
  });
});

describe('logged, kept, and told only to the asker (tn-8)', () => {
  // Purpose: the answer is one log line, town.askFor, which the asker and the GM read and the other player doesn't.
  it('one log line, read by the asker and the GM', async () => {
    const asked = await ask(prompt(ROPE));
    const lineOf = async (person: Person) => must(await person.db.from('events').select('type, after').eq('campaign_id', world.campaignId).eq('target_id', asked.id));
    expect((await lineOf(world.playerA)).map((e) => e.type)).toEqual(['town.askFor']);
    expect((await lineOf(world.gm)).map((e) => e.type)).toEqual(['town.askFor']);
    expect(await lineOf(world.playerB)).toEqual([]);
    expect(must(await world.playerB.db.from('requests').select('id').eq('id', asked.id))).toEqual([]);
  });

  // Purpose: a later flip in the stock table does not unsend the answer, and the GM can't answer it again.
  it('a later flip does not unsend it', async () => {
    const asked = await ask(prompt(OIL));
    expect(await set(OIL, 'out')).toMatchObject({ ok: true });
    const kept = must(await world.playerA.db.from('requests').select('status, answer').eq('id', asked.id))[0]!;
    expect(kept).toMatchObject({ status: 'answered', answer: { result: 'inStock' } });
    const again = await as(world.gm, answerRequest, { request: asked, answer: { kind: 'buy', result: 'notHere', price: '', note: '' } });
    expect(again.ok).toBe(false);
    expect(await set(OIL, 'in')).toMatchObject({ ok: true });
  });

  // Purpose: the asker reads no stock line out or undecided, and nothing of another thing: only their own answer.
  it("the asker reads no other thing's answer", async () => {
    expect(await set(HOOK, 'out')).toMatchObject({ ok: true });
    await ask(prompt(OIL));
    const rows = JSON.stringify(must(await world.playerA.db.from('shop_stock').select('*').eq('campaign_id', world.campaignId)));
    expect(rows).not.toContain(HOOK);
    expect(rows).not.toContain(ROPE);
    const mine = JSON.stringify(must(await world.playerA.db.from('requests').select('*').eq('campaign_id', world.campaignId)));
    expect(mine).not.toContain(HOOK);
  });
});

describe('forged ids (hard rule 5)', () => {
  // Purpose: another player's character, another campaign's character and a campaign the asker isn't in are refused.
  it('refuses a character that is not the asker\'s, and a campaign they are not in', async () => {
    const asB = await world.playerB.db.rpc('ask_for_thing', { campaign: world.campaignId, actor: world.wrenId, body: 'Rope', on_day: 1, prompt: prompt(ROPE) as never });
    expect(asB.error).not.toBeNull();
    const elsewhere = await world.playerA.db.rpc('ask_for_thing', { campaign: world.otherCampaignId, actor: world.wrenId, body: 'Rope', on_day: 1, prompt: prompt(ROPE) as never });
    expect(elsewhere.error?.code).toBe('42501');
    const outsider = await world.outsider.db.rpc('ask_for_thing', { campaign: world.campaignId, actor: world.wrenId, body: 'Rope', on_day: 1, prompt: prompt(ROPE) as never });
    expect(outsider.error?.code).toBe('42501');
    const bad = await world.playerA.db.rpc('ask_for_thing', { campaign: world.campaignId, actor: world.wrenId, body: 'Rope', on_day: 0, prompt: prompt(ROPE) as never });
    expect(bad.error).not.toBeNull();
  });

  // Purpose: another campaign's shop answers never answer a request here (its thing is not this campaign's).
  it("another campaign's stock answers nothing here", async () => {
    expect(await set(FAR, 'in', 1, world.otherCampaignId)).toMatchObject({ ok: true });
    expect((await ask(prompt(FAR))).status).toBe('waiting');
  });

  // Purpose: a device can't name a past day to learn its answers: before the newest stocked day it waits.
  it('a past day is never answered at once', async () => {
    expect(await set(GLASS, 'in', 3)).toMatchObject({ ok: true });
    expect((await ask(prompt(ROPE), 2)).status).toBe('waiting');
    expect((await ask(prompt(GLASS), 3)).status).toBe('answered');
  });

  // Purpose: a plain send_request is never answered by the stock: only ask_for_thing sets the answer, for its own row.
  // (A guard: it holds before the function is built too, so it is never marked to fail.)
  it('send_request is not answered by the stock', async () => {
    const sent = await as(world.playerA, sendRequest, { character: wren(), kind: 'buy', text: 'Rope, The Chandler', prompt: { ...prompt(ROPE) } });
    expect(sent).toMatchObject({ ok: true, value: { status: 'waiting' } });
  });
});
