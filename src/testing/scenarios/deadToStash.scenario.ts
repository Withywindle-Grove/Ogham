// A dead character's things go to the Party Stash (KM2, #1870; docs/specs/pack-tab.md, PKT2; pkb-27): the move is part of the
// death, its Undo brings back what the stash still has and says what it does not, and nothing goes to a dead character.
// Every name is invented.
import { expect } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand, type Command } from '../../core/commands.ts';
import { describeEntry, groupEntries, loadLogNames } from '../../core/events.ts';
import { cameBackText, undoLatest } from '../../core/undo.ts';
import { toCharacterRef } from '../../modules/characters/commands.ts';
import { characterDies } from '../../modules/characters/dies.ts';
import { addItem, living, loadCarriers, moveItem, setItemQty, type CarrierRef, type LineRef } from '../../modules/inventory/inventory.ts';
import { markCondition } from '../../modules/inventory/markCondition.ts';
import { addCoin, giveCoin, takeCoin } from '../../modules/inventory/purse.ts';
import { divideStash, loadSharerRows } from '../../modules/inventory/stashDivide.ts';
import type { CampaignHandle, CharacterHandle, Row } from './sceneBuilder.ts';
import { leaksIn, logRead, newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261230000070_km2_1870_dead_to_stash.sql';
const mirrors = (rule: string) => ({ rule: `${rule} in ${MIGRATION}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/km2-1870-dead-to-stash.test.ts' });
const registry = createAppRegistry();
const DEAD = 'Brannoch is dead and can\'t carry anything.';

interface Camp {
  campaign: CampaignHandle;
  brannoch: CharacterHandle;
  wren: CharacterHandle;
  brannochs: CarrierRef;
  wrens: CarrierRef;
  stash: CarrierRef;
}

const carrierOf = (c: CharacterHandle): CarrierRef => ({ campaignId: c.campaignId, actorId: c.id, locationId: null, ownerUserId: c.ownerId, archived: false });

/** Brannoch (Player A's), Wren (Player B's) and the Party Stash. */
async function camp(ctx: ScenarioContext): Promise<Camp> {
  const campaign = await ctx.build.campaign();
  const brannoch = await ctx.build.character(campaign, { owner: 'playerA', name: 'Brannoch' });
  const wren = await ctx.build.character(campaign, { owner: 'playerB', name: 'Wren' });
  const [stash] = await ctx.stored('locations', { campaign_id: campaign.id, kind: 'stash' });
  return { campaign, brannoch, wren, brannochs: carrierOf(brannoch), wrens: carrierOf(wren), stash: { campaignId: campaign.id, actorId: null, locationId: String(stash!.id), ownerUserId: null, archived: false } };
}

const one = async (ctx: ScenarioContext, table: Parameters<ScenarioContext['stored']>[0], match: Row): Promise<Row | undefined> => (await ctx.stored(table, match))[0];
const line = async (ctx: ScenarioContext, id: string) => one(ctx, 'inventory_lines', { id });
const coinsOf = async (ctx: ScenarioContext, of: CarrierRef) => (await one(ctx, 'purses', of.actorId ? { actor_id: of.actorId } : { location_id: of.locationId }))?.coins ?? {};
const statusOf = async (ctx: ScenarioContext, c: Camp) => (await one(ctx, 'actors', { id: c.brannoch.id }))!.status;
const refOf = async (ctx: ScenarioContext, who: CharacterHandle) => toCharacterRef((await one(ctx, 'actors', { id: who.id })) as unknown as Parameters<typeof toCharacterRef>[0]);
const dies = async (ctx: ScenarioContext, who: CharacterHandle) => ctx.as('gm', characterDies, { character: await refOf(ctx, who) });
/** The toast's Undo, and what it says did not come back (null: all of it did). */
async function undoDeath(ctx: ScenarioContext, c: Camp): Promise<string | null> {
  const undone = await ctx.read('gm', (db, user) => undoLatest(registry, db, user, c.campaign.id, 'character.die', { table: 'actors', id: c.brannoch.id }));
  if (undone.kind !== 'undone' || !undone.result.ok) throw new Error(`the Undo (${ctx.side}): ${JSON.stringify(undone)}`);
  return cameBackText(undone.result.value);
}
/** What a refused command said. */
const said = <I, T, O>(ctx: ScenarioContext, who: Who, command: Command<I, T, O>, input: I) =>
  ctx.read(who, async (db, user) => {
    const done = await runCommand(registry, db, user, command, input);
    return done.ok ? 'done' : done.message;
  });
async function newestWords(ctx: ScenarioContext, who: Who, c: Camp): Promise<string> {
  const { events } = await logRead(ctx, who, c.campaign.id);
  const names = await ctx.read(who, (db, user) => loadLogNames(db, c.campaign.id, user.id));
  return describeEntry(groupEntries(events)[0]!, names!, registry);
}
const takes = async (ctx: ScenarioContext, c: Camp, id: string, qty: number, of: number) => ctx.as('playerB', moveItem, { line: { id, carrier: c.stash }, to: c.wrens, qty, of });
/** Everything a character has, as it is stored, but for what every write moves on. */
async function belongings(ctx: ScenarioContext, c: Camp) {
  const plain = (row: Row) => ({ ...row, version: null, updated_at: null });
  // The builder's rows leave these two out on the stand-in; the database fills them in.
  const filled = (row: Row) => ({ ...plain(row), mode_id: row.mode_id ?? null, at_hand_hidden: row.at_hand_hidden ?? false });
  const lines = (await ctx.stored('inventory_lines', { actor_id: c.brannoch.id })).map(filled).sort((a, b) => String((a as Row).id).localeCompare(String((b as Row).id)));
  return { status: await statusOf(ctx, c), lines, coins: await coinsOf(ctx, c.brannochs), light: plain((await one(ctx, 'character_lights', { actor_id: c.brannoch.id })) ?? {}) };
}

/** A full pack: a chest with a pouch with gems in it, a marked spear in hand and pinned, a thing that waits, a lit lantern, coin. */
async function fullPack(ctx: ScenarioContext, c: Camp) {
  const chest = await ctx.build.item(c.brannoch, { name: 'Bog oak chest' });
  const pouch = await ctx.build.item(c.brannoch, { name: 'Eel skin pouch', container_line_id: chest.id });
  const gems = await ctx.build.item(c.brannoch, { name: 'Marsh garnet', qty: 3, container_line_id: pouch.id });
  const spear = await ctx.build.item(c.brannoch, { name: 'Reed spear', equipped: true, pinned: true });
  const waits = await ctx.build.item(c.brannoch, { name: 'Odd whistle', approval: 'pending' });
  const lantern = await ctx.build.item(c.brannoch, { name: 'Tin lantern', equipped: true });
  await ctx.as('playerA', markCondition, { line: { id: spear.id, carrier: c.brannochs }, qty: 1, condition: { name: 'Damp', words: 'It drips.' } });
  await ctx.as('gm', addCoin, { to: c.brannochs, coins: { heron: 7341, bit: 5 } });
  await ctx.as('gm', addCoin, { to: c.stash, coins: { heron: 2 } });
  const lit = await ctx.read('playerA', async (db) =>
    db.rpc('light_light', { actor: c.brannoch.id, line: lantern.id, light_type: 'lantern', light_name: 'Tin lantern', burn_seconds: 3600, warn_seconds: 600, consumed: false, fuel_item: null }),
  );
  if (lit.error) throw new Error(`the lantern (${ctx.side}): ${lit.error.message}`);
  return { chest, pouch, gems, spear, waits, lantern };
}

export const scenarios: Scenario[] = [
  {
    // Purpose: a death moves all of it in one change: containers whole, nothing worn, held or pinned, the light out, each
    // thing otherwise as it was, all the coin; everyone reads the one line, which names no amount.
    says: 'everything a character carries goes to the Party Stash when it dies, with the coin, and the log says so in one line with no amount',
    mirrors: mirrors('public.character_dies'),
    async run(ctx) {
      const c = await camp(ctx);
      const pack = await fullPack(ctx, c);
      const before = groupEntries((await logRead(ctx, 'gm', c.campaign.id)).events).length;
      await dies(ctx, c.brannoch);

      const inStash = { actor_id: null, location_id: c.stash.locationId, equipped: false, pinned: false };
      expect(await line(ctx, pack.chest.id), ctx.side).toMatchObject({ ...inStash, container_line_id: null });
      expect(await line(ctx, pack.pouch.id), ctx.side).toMatchObject({ ...inStash, container_line_id: pack.chest.id });
      expect(await line(ctx, pack.gems.id), ctx.side).toMatchObject({ ...inStash, container_line_id: pack.pouch.id, qty: 3 });
      expect(await line(ctx, pack.spear.id), ctx.side).toMatchObject({ ...inStash, conditions: [{ name: 'Damp', words: 'It drips.' }] });
      expect(await line(ctx, pack.waits.id), ctx.side).toMatchObject({ ...inStash, approval: 'pending' });
      expect(await ctx.stored('inventory_lines', { actor_id: c.brannoch.id }), ctx.side).toEqual([]);
      expect(await one(ctx, 'character_lights', { actor_id: c.brannoch.id }), ctx.side).toMatchObject({ lit_at: null, left_seconds: 3600 });
      expect([await coinsOf(ctx, c.brannochs), await coinsOf(ctx, c.stash)], ctx.side).toEqual([{}, { heron: 7343, bit: 5 }]);

      for (const who of ['gm', 'playerA', 'playerB'] as Who[]) {
        const words = await newestWords(ctx, who, c);
        expect(words, `${who} (${ctx.side})`).toBe('Brannoch has died. What Brannoch carried is in the Party Stash.');
        expect(leaksIn(words, ['7341', '7343', 'heron'])).toEqual([]);
      }
      expect(groupEntries((await logRead(ctx, 'gm', c.campaign.id)).events).length - before, `one line (${ctx.side})`).toBe(1);
    },
  },
  {
    // Purpose: with nothing taken, each door of Undo leaves what stood before the death, to the pin and the lit light.
    says: 'Undo of a death puts everything back where it was, the same from the toast and from the log',
    mirrors: mirrors('private.undo_death'),
    async run(ctx) {
      const c = await camp(ctx);
      await fullPack(ctx, c);
      const before = await belongings(ctx, c);
      await dies(ctx, c.brannoch);
      expect(await undoDeath(ctx, c), ctx.side).toBeNull();
      expect(await belongings(ctx, c), `the toast's (${ctx.side})`).toEqual(before);
      expect(await coinsOf(ctx, c.stash), ctx.side).toEqual({ heron: 2 });
      expect(await newestWords(ctx, 'playerB', c), ctx.side).toMatch(/ undid a change to Brannoch’s status\.$/);

      // From the log, on whichever line of the death leads: here the light's.
      await dies(ctx, c.brannoch);
      const [light] = await ctx.stored('character_lights', { actor_id: c.brannoch.id });
      await ctx.undo('gm', { campaignId: c.campaign.id, eventId: await newestLine(ctx, { campaignId: c.campaign.id, table: 'character_lights', id: String(light!.id) }, 'character.die') });
      expect(await belongings(ctx, c), `the log's (${ctx.side})`).toEqual(before);
    },
  },
  {
    // Purpose: the death goes back whatever was taken; the rest comes back, and the answer names what did not and who has it.
    says: 'Undo of a death brings back what the stash still has, and says what did not come back and who took it',
    mirrors: mirrors('private.undo_death; private.line_takers; private.coin_takers'),
    async run(ctx) {
      const c = await camp(ctx);
      const pack = await fullPack(ctx, c);
      const arrows = await ctx.build.item(c.brannoch, { name: 'Reed arrow', qty: 20 });
      await dies(ctx, c.brannoch);
      await takes(ctx, c, pack.spear.id, 1, 1);
      await takes(ctx, c, arrows.id, 8, 20);
      await ctx.as('playerB', takeCoin, { from: c.stash, to: c.wrens, coins: { heron: 343 } });

      expect(await undoDeath(ctx, c), ctx.side).toBe('Reed arrow ×8, Reed spear and 341 heron did not come back. Wren took them.');
      expect(await statusOf(ctx, c), ctx.side).toBe('active');
      expect(await line(ctx, pack.spear.id), ctx.side).toMatchObject({ actor_id: c.wren.id });
      expect(await line(ctx, arrows.id), ctx.side).toMatchObject({ actor_id: c.brannoch.id, qty: 12 });
      expect(await line(ctx, pack.gems.id), ctx.side).toMatchObject({ actor_id: c.brannoch.id, container_line_id: pack.pouch.id });
      expect([await coinsOf(ctx, c.brannochs), await coinsOf(ctx, c.stash), await coinsOf(ctx, c.wrens)], ctx.side).toEqual([{ heron: 7000, bit: 5 }, {}, { heron: 343 }]);
    },
  },
  {
    // Purpose: Undo never hands Brannoch what others put in the stash since: more of a stack, a thing in his chest; and a
    // thing taken out of a chest that Wren took comes back loose.
    says: "Undo of a death leaves what others put in the stash since, and what was in a taken container but isn't any more comes back loose",
    mirrors: mirrors('private.undo_death; private.line_as_of'),
    async run(ctx) {
      const c = await camp(ctx);
      const pack = await fullPack(ctx, c);
      const sack = await ctx.build.item(c.brannoch, { name: 'Wet sack' });
      const rope = await ctx.build.item(c.brannoch, { name: 'Wet rope', container_line_id: sack.id });
      const wax = await ctx.build.item(c.brannoch, { name: 'Lump of wax', container_line_id: sack.id });
      const comb = await ctx.build.item(c.wren, { name: 'Bone comb' });
      await dies(ctx, c.brannoch);
      const inStash = (id: string): LineRef => ({ id, carrier: c.stash });
      await ctx.as('playerB', moveItem, { line: { id: comb.id, carrier: c.wrens }, to: c.stash, containerLineId: pack.chest.id, qty: 1, of: 1 });
      await ctx.as('playerA', moveItem, { line: inStash(rope.id), to: c.stash, containerLineId: null, qty: 1, of: 1 });
      await takes(ctx, c, sack.id, 1, 1);

      expect(await undoDeath(ctx, c), ctx.side).toBe('Wet sack did not come back. Wren took it.');
      expect(await line(ctx, comb.id), ctx.side).toMatchObject({ actor_id: null, location_id: c.stash.locationId, container_line_id: null });
      expect(await line(ctx, pack.chest.id), ctx.side).toMatchObject({ actor_id: c.brannoch.id });
      expect(await line(ctx, rope.id), ctx.side).toMatchObject({ actor_id: c.brannoch.id, container_line_id: null });
      expect(await line(ctx, wax.id), ctx.side).toMatchObject({ actor_id: c.wren.id, container_line_id: sack.id });
    },
  },
  {
    // Purpose: after a division the death still goes back; what was shared out stays with those who got it, named.
    says: 'Undo of a death after a Divide brings back what was left in the stash, and the dead had no share',
    mirrors: mirrors('public.divide_stash; private.undo_death'),
    async run(ctx) {
      const c = await camp(ctx);
      const ash = await ctx.build.character(c.campaign, { owner: 'playerA', name: 'Ash' });
      const oar = await ctx.build.item(c.brannoch, { name: 'Split oar' });
      const net = await ctx.build.item(c.brannoch, { name: 'Eel net' });
      await ctx.as('gm', addCoin, { to: c.brannochs, coins: { heron: 9 } });
      await dies(ctx, c.brannoch);
      expect((await ctx.read('playerB', (db) => loadSharerRows(db, c.campaign.id)))!.map((r) => r.name), ctx.side).toEqual(['Ash', 'Wren']);
      const purse = { ...c.stash };
      const share = { stash: purse, things: [{ lineId: oar.id, to: c.wren.id }], seenCoins: { heron: 9 } };
      expect(await said(ctx, 'playerB', divideStash, { ...share, sharers: [c.wren.id, c.brannoch.id] }), ctx.side).toBe(DEAD);
      await ctx.as('playerB', divideStash, { ...share, sharers: [c.wren.id, ash.id] });

      expect(await undoDeath(ctx, c), ctx.side).toBe('Split oar did not come back. Wren took it. 8 heron did not come back. Ash and Wren took them.');
      expect(await line(ctx, net.id), ctx.side).toMatchObject({ actor_id: c.brannoch.id });
      expect(await coinsOf(ctx, c.brannochs), ctx.side).toEqual({ heron: 1 });
    },
  },
  {
    // Purpose: nobody, the GM neither, gets a thing or coin onto a dead character, and each hears why; the lists that offer
    // people leave the dead out, while the dead one's page still finds it. Another player who tries to
    // add coin there reads only that they may not.
    says: 'nothing goes to a dead character: an added thing, a gift and coin are refused with the reason, for the GM too',
    mirrors: mirrors('private.no_things_for_the_dead; private.no_coin_for_the_dead'),
    async run(ctx) {
      const c = await camp(ctx);
      const comb = await ctx.build.item(c.wren, { name: 'Bone comb' });
      await ctx.as('gm', addCoin, { to: c.wrens, coins: { heron: 10 } });
      await dies(ctx, c.brannoch);
      const item = { libraryEntryId: null, name: 'Dry biscuit', category: 'gear', weightCoin: null, slots: null, stack: 1 };
      for (const who of ['gm', 'playerA'] as Who[]) {
        expect(await said(ctx, who, addItem, { carrier: c.brannochs, item, qty: 1, howGot: 'found' }), `${who} adds (${ctx.side})`).toBe(DEAD);
        expect(await said(ctx, who, addCoin, { to: c.brannochs, coins: { heron: 1 } }), `${who} adds coin (${ctx.side})`).toBe(DEAD);
      }
      expect(await said(ctx, 'playerB', addCoin, { to: c.brannochs, coins: { heron: 1 } }), `another player adds coin (${ctx.side})`).toBe('You don\'t have permission to do that.');
      expect(await said(ctx, 'playerB', moveItem, { line: { id: comb.id, carrier: c.wrens }, to: c.brannochs, qty: 1, of: 1 }), `a gift (${ctx.side})`).toBe(DEAD);
      expect(await said(ctx, 'playerB', giveCoin, { from: c.wrens, to: c.brannochs, coins: { heron: 1 } }), `coin given (${ctx.side})`).toBe(DEAD);
      expect(await said(ctx, 'gm', takeCoin, { from: c.wrens, to: c.brannochs, coins: { heron: 1 } }), `coin the GM moves (${ctx.side})`).toBe(DEAD);
      expect(await line(ctx, comb.id), ctx.side).toMatchObject({ actor_id: c.wren.id });
      expect([await coinsOf(ctx, c.brannochs), await coinsOf(ctx, c.wrens)], ctx.side).toEqual([{}, { heron: 10 }]);

      const carriers = (await ctx.read('playerB', (db) => loadCarriers(db, c.campaign.id)))!;
      expect(carriers.map((x) => x.name), ctx.side).toEqual(['Brannoch', 'Wren', 'Party Stash']);
      expect(living(carriers).map((x) => x.name), ctx.side).toEqual(['Wren', 'Party Stash']);
    },
  },
  {
    // Purpose: a thing still on a character who died before deaths moved things can go down, never up.
    says: 'a dead character’s stack can’t be made more',
    mirrors: { ...mirrors(''), rule: 'private.no_things_for_the_dead in supabase/migrations/20261230000170_pack_2193_review_fixes.sql' },
    async run(ctx) {
      const c = await camp(ctx);
      await dies(ctx, c.brannoch);
      const nails = await ctx.build.item(c.brannoch, { name: 'Coffin nails', qty: 3 });
      const at = { id: nails.id, carrier: c.brannochs };
      expect(await said(ctx, 'gm', setItemQty, { line: at, qty: 4 }), ctx.side).toBe(DEAD);
      expect(await line(ctx, nails.id), ctx.side).toMatchObject({ qty: 3 });
      expect(await said(ctx, 'gm', setItemQty, { line: at, qty: 2 }), ctx.side).toBe('done');
    },
  },
  {
    // Purpose: an earlier gift can't be undone onto a dead character, by either kind of Undo; once the death is undone, it can.
    says: 'an Undo brings a dead character nothing until the death itself is undone',
    mirrors: mirrors('private.no_things_for_the_dead; private.no_coin_for_the_dead; public.undo_request'),
    async run(ctx) {
      const c = await camp(ctx);
      const comb = await ctx.build.item(c.brannoch, { name: 'Bone comb' });
      await ctx.as('gm', addCoin, { to: c.brannochs, coins: { heron: 4 } });
      await ctx.as('playerA', moveItem, { line: { id: comb.id, carrier: c.brannochs }, to: c.wrens, qty: 1, of: 1 });
      await ctx.as('playerA', giveCoin, { from: c.brannochs, to: c.wrens, coins: { heron: 4 } });
      const gave = await newestLine(ctx, { campaignId: c.campaign.id, table: 'inventory_lines', id: comb.id }, 'inventory.move');
      const [purse] = await ctx.stored('purses', { actor_id: c.brannoch.id });
      const paid = await newestLine(ctx, { campaignId: c.campaign.id, table: 'purses', id: String(purse!.id) }, 'purse.give');
      await dies(ctx, c.brannoch);
      for (const eventId of [gave, paid]) await expect(ctx.undo('playerA', { campaignId: c.campaign.id, eventId }), ctx.side).rejects.toThrow(DEAD);
      expect(await undoDeath(ctx, c), ctx.side).toBeNull();
      for (const eventId of [gave, paid]) await ctx.undo('playerA', { campaignId: c.campaign.id, eventId });
      expect(await line(ctx, comb.id), ctx.side).toMatchObject({ actor_id: c.brannoch.id });
      expect([await coinsOf(ctx, c.brannochs), await coinsOf(ctx, c.wrens)], ctx.side).toEqual([{ heron: 4 }, {}]);
    },
  },
  {
    // Purpose: a death is undone once, and its Undo is not undone in turn: the GM marks the character dead again.
    says: "a death is undone once, and the Undo of a death can't be undone",
    mirrors: mirrors('private.undo_death; public.undo_request'),
    async run(ctx) {
      const c = await camp(ctx);
      await fullPack(ctx, c);
      await dies(ctx, c.brannoch);
      const eventId = await newestLine(ctx, { campaignId: c.campaign.id, table: 'actors', id: c.brannoch.id }, 'character.die');
      await ctx.undo('gm', { campaignId: c.campaign.id, eventId });
      await expect(ctx.undo('gm', { campaignId: c.campaign.id, eventId }), ctx.side).rejects.toThrow('That was already undone.');
      const undone = await newestLine(ctx, { campaignId: c.campaign.id, table: 'actors', id: c.brannoch.id }, 'event.undo');
      await expect(ctx.undo('gm', { campaignId: c.campaign.id, eventId: undone }), ctx.side).rejects.toThrow("The Undo of a death can't be undone. Mark the character dead again instead.");
      expect(await statusOf(ctx, c), ctx.side).toBe('active');
    },
  },
  {
    // Purpose: a hireling that dies keeps its things for now: this ticket is about characters.
    says: "a dead hireling's things stay where they are",
    mirrors: mirrors('public.character_dies'),
    async run(ctx) {
      const c = await camp(ctx);
      const porter = await ctx.build.character(c.campaign, { owner: 'playerA', name: 'Tob the Porter', kind: 'hireling' });
      const pole = await ctx.build.item(porter, { name: 'Long pole' });
      await dies(ctx, porter);
      expect(await line(ctx, pole.id), ctx.side).toMatchObject({ actor_id: porter.id });
      expect(await newestWords(ctx, 'playerB', c), ctx.side).toBe('Tob the Porter has died.');
    },
  },
  {
    // Purpose: a player takes back coin they added to their own purse, once; not another player, and not once it was spent.
    says: "a player undoes their own added coin while it is still there, and another player can't",
    mirrors: mirrors('public.undo_request (private.undo_own_coin_add)'),
    async run(ctx) {
      const c = await camp(ctx);
      const [purse] = await ctx.stored('purses', { actor_id: c.brannoch.id });
      const added = async () => {
        await ctx.as('playerA', addCoin, { to: c.brannochs, coins: { heron: 9 } });
        const row = purse ?? (await one(ctx, 'purses', { actor_id: c.brannoch.id }));
        return newestLine(ctx, { campaignId: c.campaign.id, table: 'purses', id: String(row!.id) }, 'purse.add');
      };
      const first = await added();
      await expect(ctx.undo('playerB', { campaignId: c.campaign.id, eventId: first }), ctx.side).rejects.toThrow();
      await ctx.undo('playerA', { campaignId: c.campaign.id, eventId: first });
      expect(await coinsOf(ctx, c.brannochs), ctx.side).toEqual({});
      const second = await added();
      await ctx.as('playerA', giveCoin, { from: c.brannochs, to: c.wrens, coins: { heron: 2 } });
      await expect(ctx.undo('playerA', { campaignId: c.campaign.id, eventId: second }), ctx.side).rejects.toThrow("That's changed since. Undo the later change first.");
      expect(await coinsOf(ctx, c.brannochs), ctx.side).toEqual({ heron: 7 });
    },
  },
];
