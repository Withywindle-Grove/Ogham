// Conditions on things (KM1, #1869; docs/specs/pack-tab.md, PKT1): put on, ended and undone, by whom, on part of a stack
// and back into it, and kept through a give, a move, a take, a division and each Undo of these. Every name is invented.
import { expect } from 'vitest';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../core/events.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { addItem, equipItem, giveAway, loadInventory, moveItem, removeItem, type CarrierRef, type LineRef } from '../../modules/inventory/inventory.ts';
import { endCondition, markCondition, type ConditionToMark } from '../../modules/inventory/markCondition.ts';
import { divideStash } from '../../modules/inventory/stashDivide.ts';
import { attachPack, setPackOptions } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, Row } from './sceneBuilder.ts';
import { newestLine, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261230000020_km1_1869_conditions_stored.sql';
/** The newest public.mark_condition: a marked part stays in its stack's container. */
const MARK_IN_BAG = 'supabase/migrations/20261230000090_km1_marks_stay_in_container.sql';
const mirrors = (rule: string, migration = MIGRATION) => ({ rule: `${rule} in ${migration}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/km1-1869-conditions-stored.test.ts' });

const PACK = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'reed-rules', name: 'Reed rules', version: '1.0.0', kind: 'setting' },
  options: [{ id: 'wear', name: 'Wear', default: 'on', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] }],
  conditions: [
    { id: 'bent', name: 'Bent', appliesTo: 'item', notes: 'Hits less.', next: 'broken' },
    { id: 'broken', name: 'Broken', appliesTo: 'item', notes: 'Of no use.' },
    { id: 'rusty', name: 'Rusty', appliesTo: 'item', notes: 'Brown.', option: 'wear=on' },
    { id: 'whispering', name: 'Whispering', appliesTo: 'item', notes: 'It lies.', gmOnly: ['notes'] },
    { id: 'weary', name: 'Weary', notes: 'A person’s, never a thing’s.' },
  ],
  items: [{ id: 'sling-stone', name: 'Sling stone', category: 'ammunition', stack: 20 }],
};

interface Camp {
  campaign: CampaignHandle;
  wren: CharacterHandle;
  ash: CharacterHandle;
  wrens: CarrierRef;
  ashs: CarrierRef;
  stash: CarrierRef;
  packId: string;
}

const carrierOf = (c: CharacterHandle): CarrierRef => ({ campaignId: c.campaignId, actorId: c.id, locationId: null, ownerUserId: c.ownerId, archived: false });

/** Wren (Player A's) and Ash (Player B's), the Party stash, and setting rules with conditions for things. */
async function camp(ctx: ScenarioContext): Promise<Camp> {
  const read = readPackJson(JSON.stringify(PACK));
  if (!read.ok) throw new Error(read.message);
  const campaign = await ctx.build.campaign();
  const wren = await ctx.build.character(campaign, { owner: 'playerA', name: 'Wren of the Lantern Wardens' });
  const ash = await ctx.build.character(campaign, { owner: 'playerB', name: 'Ash of the Reedmouth' });
  const packId = await ctx.as('gm', importPack, { pack: read.pack });
  await ctx.as('gm', attachPack, { campaignId: campaign.id, packId });
  const [stash] = await ctx.stored('locations', { campaign_id: campaign.id, kind: 'stash' });
  return { campaign, wren, ash, packId, wrens: carrierOf(wren), ashs: carrierOf(ash), stash: { campaignId: campaign.id, actorId: null, locationId: String(stash!.id), ownerUserId: null, archived: false } };
}

/** Twenty sling stones of the setting rules on Wren, as her player adds them. */
async function stones(ctx: ScenarioContext, c: Camp, qty = 20): Promise<LineRef> {
  const [entry] = await ctx.stored('library_entries', { pack_id: c.packId, pack_entry_id: 'sling-stone' });
  const item = { libraryEntryId: String(entry!.id), name: 'Sling stone', category: 'ammunition', weightCoin: null, slots: null, stack: 20 };
  const line = await ctx.as('gm', addItem, { carrier: c.wrens, item, qty, howGot: 'found' });
  return { id: line.id, carrier: c.wrens };
}
const sword = async (ctx: ScenarioContext, c: Camp): Promise<LineRef> => ({ id: (await ctx.build.item(c.wren, { name: 'Eel spear' })).id, carrier: c.wrens });

const BENT: ConditionToMark = { id: 'bent' };
const mark = (ctx: ScenarioContext, who: Who, line: LineRef, condition: ConditionToMark = BENT, qty = 1) => ctx.as(who, markCondition, { line, qty, condition });
const end = (ctx: ScenarioContext, who: Who, line: LineRef, conditionId: string) => ctx.as(who, endCondition, { line, conditionId });

/** What a line stores: its count and its conditions' names; null once it is gone. */
async function on(ctx: ScenarioContext, id: string): Promise<{ qty: number; marks: string[] } | null> {
  const [row] = await ctx.stored('inventory_lines', { id });
  return row ? { qty: Number(row.qty), marks: (row.conditions as Row[]).map((m) => String(m.name)) } : null;
}
const undoOn = async (ctx: ScenarioContext, who: Who, c: Camp, id: string, type: string) =>
  ctx.undo(who, { campaignId: c.campaign.id, eventId: await newestLine(ctx, { campaignId: c.campaign.id, table: 'inventory_lines', id }, type) });
/** The newest line of a person's log, in words. */
const newestSentence = (ctx: ScenarioContext, who: Who, c: Camp) =>
  ctx.read(who, async (db, user) => {
    const [log, names] = await Promise.all([loadLog(db, c.campaign.id, { verbose: true }), loadLogNames(db, c.campaign.id, user.id)]);
    return describeEntry(groupEntries(log!.events)[0]!, names!, createAppRegistry());
  });

export const scenarios: Scenario[] = [
  {
    // Purpose: a condition goes on a thing, its reader's device gets it with the line, and it ends; each has an Undo that
    // puts back what was there, and the log says each in words.
    says: 'puts a condition on a thing and takes it off, each with an Undo',
    mirrors: mirrors('public.mark_condition; public.end_condition'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await sword(ctx, c);
      expect(await mark(ctx, 'playerA', line)).toBe(line.id);
      const seen = await ctx.read('playerB', (db) => loadInventory(db, c.campaign.id));
      expect(seen!.lines.find((l) => l.id === line.id)!.conditions).toEqual([{ kind: 'pack', id: 'bent', name: 'Bent' }]);
      expect(await newestSentence(ctx, 'playerA', c)).toBe('You marked Eel spear “Bent”.');
      await undoOn(ctx, 'playerA', c, line.id, 'inventory.markCondition');
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: [] });
      await mark(ctx, 'gm', line);
      expect(await end(ctx, 'playerA', line, 'bent')).toBe(line.id);
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: [] });
      expect(await newestSentence(ctx, 'playerA', c)).toBe('You took “Bent” off Eel spear.');
      await undoOn(ctx, 'gm', c, line.id, 'inventory.endCondition');
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: ['Bent'] });
    },
  },
  {
    // Purpose: the owner and the GM mark a thing and end it; in the Party stash only the GM; nobody else, anywhere.
    says: 'lets the owner and the GM mark a thing, and in the Party stash only the GM',
    mirrors: mirrors('private.may_mark_thing'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await sword(ctx, c);
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, markCondition, { line, qty: 1, condition: BENT });
      await mark(ctx, 'playerA', line);
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, endCondition, { line, conditionId: 'bent' });
      await ctx.as('playerA', moveItem, { line, to: c.stash, qty: 1, of: 1 });
      const inStash = { id: line.id, carrier: c.stash };
      await ctx.refused('playerA', endCondition, { line: inStash, conditionId: 'bent' });
      await ctx.refused('playerA', markCondition, { line: inStash, qty: 1, condition: { name: 'Damp', words: '' } });
      await end(ctx, 'gm', inStash, 'bent');
      await mark(ctx, 'gm', inStash, { name: 'Damp', words: '' });
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: ['Damp'] });
    },
  },
  {
    // Purpose: a second mark puts the next condition in the first one's place, once; with no next, or the next's own second
    // mark, it is refused and nothing changes. The Undo gives the first one back.
    says: 'puts the next condition in place of one marked again',
    mirrors: mirrors('public.mark_condition'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await sword(ctx, c);
      await mark(ctx, 'playerA', line);
      await mark(ctx, 'playerA', line, { id: 'rusty' });
      await mark(ctx, 'playerA', line);
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: ['Broken', 'Rusty'] });
      expect(await newestSentence(ctx, 'playerA', c)).toBe('You marked Eel spear “Broken”, no longer “Bent”.');
      await expect(mark(ctx, 'playerA', line, { id: 'broken' })).rejects.toThrow('It has that condition already.');
      await undoOn(ctx, 'playerA', c, line.id, 'inventory.markCondition');
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: ['Bent', 'Rusty'] });
      // Bent again beside a Broken put on by itself: one Broken stays, not two.
      await mark(ctx, 'playerA', line, { id: 'broken' });
      await mark(ctx, 'playerA', line);
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: ['Broken', 'Rusty'] });
    },
  },
  {
    // Purpose: a written condition keeps its name and words, two of one name stand side by side and each ends by itself; a
    // name of 0 or 61 characters and words of 501 are refused, 60 and 500 are not.
    says: 'keeps a condition a person wrote, within its sizes',
    mirrors: mirrors('public.mark_condition'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await sword(ctx, c);
      await mark(ctx, 'playerA', line, { name: '  Smells of eel ', words: 'Cats follow.' });
      await mark(ctx, 'playerA', line, { name: 'Smells of eel', words: '' });
      const [row] = await ctx.stored('inventory_lines', { id: line.id });
      const [first, second] = row!.conditions as Row[];
      expect(first).toMatchObject({ custom: true, name: 'Smells of eel', words: 'Cats follow.' });
      await end(ctx, 'playerA', line, String(first!.id));
      expect((await ctx.stored('inventory_lines', { id: line.id }))[0]!.conditions).toEqual([second]);
      await expect(mark(ctx, 'playerA', line, { name: ' ', words: '' })).rejects.toThrow('1 to 60 characters');
      await expect(mark(ctx, 'playerA', line, { name: 'n'.repeat(61), words: '' })).rejects.toThrow('1 to 60 characters');
      await expect(mark(ctx, 'playerA', line, { name: 'Torn', words: 'w'.repeat(501) })).rejects.toThrow('500 characters at most');
      await mark(ctx, 'playerA', line, { name: 'n'.repeat(60), words: 'w'.repeat(500) });
      expect((await on(ctx, line.id))!.marks).toEqual(['Smells of eel', 'n'.repeat(60)]);
    },
  },
  {
    // Purpose: only a condition for things that is on, and that the pack keeps no part of for the GM, can be put on. One
    // that is on a thing stays when its option goes off, and can still be ended.
    says: 'offers only the conditions for things that are switched on, and keeps one whose option goes off',
    mirrors: mirrors('private.thing_condition'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await sword(ctx, c);
      for (const id of ['weary', 'whispering', 'nowhere']) await expect(mark(ctx, 'gm', line, { id })).rejects.toThrow("That condition isn't one for things here.");
      await mark(ctx, 'playerA', line, { id: 'rusty' });
      const [link] = await ctx.stored('campaign_packs', { campaign_id: c.campaign.id });
      await ctx.as('gm', setPackOptions, { campaignId: c.campaign.id, campaignPackId: String(link!.id), optionChoices: { wear: 'off' } });
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: ['Rusty'] });
      const other = await sword(ctx, c);
      await expect(mark(ctx, 'gm', other, { id: 'rusty' })).rejects.toThrow("That condition isn't one for things here.");
      await end(ctx, 'playerA', line, 'rusty');
      expect(await on(ctx, line.id)).toEqual({ qty: 1, marks: [] });
    },
  },
  {
    // Purpose: one of twenty is marked in one change: it is a line of its own, and one Undo puts it back among the twenty.
    // Ended, it joins them again, and the Undo of that gives the marked one back.
    says: 'marks part of a stack as a line of its own, and joins it again when its last condition ends',
    mirrors: mirrors('public.mark_condition; public.end_condition; private.undo_marked_part'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await stones(ctx, c);
      const first = await mark(ctx, 'playerA', line);
      expect([await on(ctx, line.id), await on(ctx, first)]).toEqual([{ qty: 19, marks: [] }, { qty: 1, marks: ['Bent'] }]);
      await undoOn(ctx, 'playerA', c, first, 'inventory.markCondition');
      expect([await on(ctx, line.id), await on(ctx, first)]).toEqual([{ qty: 20, marks: [] }, null]);

      const id = await mark(ctx, 'playerA', line, BENT, 3);
      const part = { id, carrier: c.wrens };
      expect(await newestSentence(ctx, 'playerA', c)).toBe('You marked Sling stone ×3 “Bent”.');
      await mark(ctx, 'playerA', part, { id: 'rusty' }, 3);
      expect(await end(ctx, 'playerA', part, 'bent')).toBe(id);
      expect(await end(ctx, 'playerA', part, 'rusty')).toBe(line.id);
      expect([await on(ctx, line.id), await on(ctx, id)]).toEqual([{ qty: 20, marks: [] }, null]);
      expect(await newestSentence(ctx, 'playerA', c)).toBe('You took “Rusty” off Sling stone ×3.');
      await undoOn(ctx, 'playerA', c, line.id, 'inventory.endCondition');
      expect([await on(ctx, line.id), await on(ctx, id)]).toEqual([{ qty: 17, marks: [] }, { qty: 3, marks: ['Rusty'] }]);
    },
  },
  {
    // Purpose: a part marked off a stack in a bag stays in that bag, on a character and in the Party stash (where the GM
    // marks it); its Undo puts it back in the stack there; ended, it joins the stack in the bag and not the same stones
    // carried loose; and the Undo of that end makes it again in the bag.
    says: 'keeps a marked part in the bag its stack is in, and joins it again there',
    mirrors: mirrors('public.mark_condition; public.end_condition', MARK_IN_BAG),
    run: async (ctx) => {
      const c = await camp(ctx);
      const bag = { id: (await ctx.build.item(c.wren, { name: 'Eel skin bag' })).id, carrier: c.wrens };
      const line = await stones(ctx, c);
      await ctx.as('playerA', moveItem, { line, to: c.wrens, containerLineId: bag.id, qty: 20, of: 20 });
      const loose = await stones(ctx, c, 6);
      expect(loose.id).not.toBe(line.id);
      const placeOf = async (id: string) => {
        const [row] = await ctx.stored('inventory_lines', { id });
        return row ? { qty: Number(row.qty), bag: row.container_line_id } : null;
      };
      for (const [who, carrier] of [['playerA', c.wrens], ['gm', c.stash]] as const) {
        if (carrier === c.stash) await ctx.as('playerA', moveItem, { line: bag, to: c.stash, qty: 1, of: 1 });
        const stack = { id: line.id, carrier };
        const undone = await mark(ctx, who, stack, BENT, 3);
        expect([await placeOf(line.id), await placeOf(undone)]).toEqual([{ qty: 17, bag: bag.id }, { qty: 3, bag: bag.id }]);
        await undoOn(ctx, who, c, undone, 'inventory.markCondition');
        expect([await placeOf(line.id), await placeOf(undone)]).toEqual([{ qty: 20, bag: bag.id }, null]);

        const id = await mark(ctx, who, stack, BENT, 3);
        expect(await end(ctx, who, { id, carrier }, 'bent')).toBe(line.id);
        expect([await placeOf(line.id), await placeOf(id)]).toEqual([{ qty: 20, bag: bag.id }, null]);
        await undoOn(ctx, who, c, line.id, 'inventory.endCondition');
        expect([await placeOf(line.id), await placeOf(id)]).toEqual([{ qty: 17, bag: bag.id }, { qty: 3, bag: bag.id }]);
        await end(ctx, who, { id, carrier }, 'bent');
      }
      expect(await placeOf(loose.id)).toEqual({ qty: 6, bag: null });
    },
  },
  {
    // Purpose: all twenty marked stay one line; more than there are is refused; and a thing written by hand, which joins no
    // stack by itself, still goes back to the stack its part was marked off.
    says: 'marks a whole stack where it is, and sends a part back to the stack it came from',
    mirrors: mirrors('public.mark_condition; private.marked_off_from'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await stones(ctx, c);
      expect(await mark(ctx, 'playerA', line, BENT, 20)).toBe(line.id);
      expect(await on(ctx, line.id)).toEqual({ qty: 20, marks: ['Bent'] });
      await expect(mark(ctx, 'playerA', line, { id: 'rusty' }, 21)).rejects.toThrow('How many must be a whole number from 1 to 20.');
      const spears = { id: (await ctx.build.item(c.wren, { name: 'Eel spear', qty: 2 })).id, carrier: c.wrens };
      const twin = await ctx.build.item(c.wren, { name: 'Eel spear' });
      const bent = await mark(ctx, 'playerA', spears);
      expect(await end(ctx, 'playerA', { id: bent, carrier: c.wrens }, 'bent')).toBe(spears.id);
      expect([await on(ctx, spears.id), await on(ctx, twin.id)]).toEqual([{ qty: 2, marks: [] }, { qty: 1, marks: [] }]);
    },
  },
  {
    // Purpose: the Undo of a mark on part of a stack is refused once either line changed, and changes nothing: the count it
    // would put back is not there any more.
    says: 'refuses the Undo of a marked part once the part or its stack changed',
    mirrors: mirrors('private.undo_marked_part'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await stones(ctx, c);
      const id = await mark(ctx, 'playerA', line, BENT, 5);
      await ctx.as('playerA', removeItem, { line, qty: 1, of: 15 });
      await expect(undoOn(ctx, 'playerA', c, id, 'inventory.markCondition')).rejects.toThrow('changed since');
      expect([await on(ctx, line.id), await on(ctx, id)]).toEqual([{ qty: 14, marks: [] }, { qty: 5, marks: ['Bent'] }]);
      const other = await mark(ctx, 'playerA', line, { id: 'rusty' }, 4);
      await mark(ctx, 'playerA', line, { name: 'Damp', words: '' }, 10);
      await expect(undoOn(ctx, 'gm', c, other, 'inventory.markCondition')).rejects.toThrow('changed since');
      await expect(undoOn(ctx, 'playerB', c, other, 'inventory.markCondition')).rejects.toThrow();
      expect([await on(ctx, line.id), await on(ctx, other)]).toEqual([{ qty: 10, marks: ['Damp'] }, { qty: 4, marks: ['Rusty'] }]);
    },
  },
  {
    // Purpose: each way into a stack. Stones without a condition that are added, given or moved in never join bent ones,
    // and bent ones never join them; bent ones never join other bent ones either.
    says: 'never joins a thing with a condition to a stack',
    mirrors: mirrors('private.stack_joinable'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const bent = await stones(ctx, c, 5);
      await mark(ctx, 'playerA', bent, BENT, 5);
      const plain = await stones(ctx, c, 6);
      expect(plain.id).not.toBe(bent.id);
      expect(await on(ctx, bent.id)).toEqual({ qty: 5, marks: ['Bent'] });
      await ctx.as('playerA', moveItem, { line: plain, to: c.ashs, qty: 2, of: 6 });
      const moved = await ctx.as('playerA', moveItem, { line: bent, to: c.ashs, qty: 5, of: 5 });
      expect(moved.id).toBe(bent.id);
      const back = await ctx.as('playerA', moveItem, { line: plain, to: c.ashs, qty: 1, of: 4 });
      expect([await on(ctx, back.id), await on(ctx, bent.id)]).toEqual([{ qty: 3, marks: [] }, { qty: 5, marks: ['Bent'] }]);
    },
  },
  {
    // Purpose: a condition goes where its thing goes, whole or in part, and is still there after each Undo: a give, a put
    // in the Party stash, a take, a drop and a give out of the party.
    says: 'keeps a condition through a give, a move, a take and a drop, and the Undo of each',
    mirrors: mirrors('public.split_inventory_line'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await stones(ctx, c);
      await mark(ctx, 'playerA', line, BENT, 20);
      const part = await ctx.as('playerA', moveItem, { line, to: c.ashs, qty: 4, of: 20 });
      expect(part.conditions).toEqual([{ kind: 'pack', id: 'bent', name: 'Bent' }]);
      expect([await on(ctx, line.id), await on(ctx, part.id)]).toEqual([{ qty: 16, marks: ['Bent'] }, { qty: 4, marks: ['Bent'] }]);
      await undoOn(ctx, 'playerA', c, line.id, 'inventory.move');
      expect([await on(ctx, line.id), await on(ctx, part.id)]).toEqual([{ qty: 20, marks: ['Bent'] }, null]);

      await ctx.as('playerA', moveItem, { line, to: c.stash, qty: 20, of: 20 });
      await ctx.as('playerB', moveItem, { line: { id: line.id, carrier: c.stash }, to: c.ashs, qty: 20, of: 20 });
      expect(await on(ctx, line.id)).toEqual({ qty: 20, marks: ['Bent'] });
      await undoOn(ctx, 'playerB', c, line.id, 'inventory.move');
      await ctx.as('gm', moveItem, { line: { id: line.id, carrier: c.stash }, to: c.wrens, qty: 20, of: 20 });

      await ctx.as('playerA', giveAway, { line, qty: 2, of: 20, to: 'the ferryman' });
      await undoOn(ctx, 'playerA', c, line.id, 'inventory.giveAway');
      await ctx.as('playerA', removeItem, { line, qty: 20, of: 20 });
      expect(await on(ctx, line.id)).toBeNull();
      await undoOn(ctx, 'playerA', c, line.id, 'inventory.remove');
      expect(await on(ctx, line.id)).toEqual({ qty: 20, marks: ['Bent'] });
    },
  },
  {
    // Purpose: a division of the Party stash hands a thing on with its condition, and its Undo brings both back.
    says: 'keeps a condition through a division of the Party stash and its Undo',
    mirrors: mirrors('public.mark_condition'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await sword(ctx, c);
      await mark(ctx, 'playerA', line);
      await ctx.as('playerA', moveItem, { line, to: c.stash, qty: 1, of: 1 });
      const stash = { campaignId: c.campaign.id, actorId: null, locationId: c.stash.locationId, ownerUserId: null, archived: false, down: false };
      await ctx.as('playerA', divideStash, { stash, sharers: [c.wren.id, c.ash.id], things: [{ lineId: line.id, to: c.ash.id }], seenCoins: {} });
      expect((await ctx.stored('inventory_lines', { id: line.id }))[0]).toMatchObject({ actor_id: c.ash.id, conditions: [{ id: 'bent', name: 'Bent' }] });
      await undoOn(ctx, 'playerA', c, line.id, 'stash.divide');
      expect((await ctx.stored('inventory_lines', { id: line.id }))[0]).toMatchObject({ location_id: c.stash.locationId, conditions: [{ id: 'bent', name: 'Bent' }] });
    },
  },
  {
    // Purpose: a part whose condition ends while it is in hand, or after it went to somebody else, stays a line of its own.
    says: 'joins no stack while the thing is in hand or somewhere else',
    mirrors: mirrors('public.end_condition'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await stones(ctx, c);
      const held = { id: await mark(ctx, 'playerA', line), carrier: c.wrens };
      await ctx.as('playerA', equipItem, { line: held, equipped: true });
      expect(await end(ctx, 'playerA', held, 'bent')).toBe(held.id);
      const given = { id: await mark(ctx, 'playerA', line, BENT, 2), carrier: c.wrens };
      await ctx.as('playerA', moveItem, { line: given, to: c.ashs, qty: 2, of: 2 });
      expect(await end(ctx, 'playerB', { ...given, carrier: c.ashs }, 'bent')).toBe(given.id);
      expect([await on(ctx, line.id), await on(ctx, held.id), await on(ctx, given.id)]).toEqual([{ qty: 17, marks: [] }, { qty: 1, marks: [] }, { qty: 2, marks: [] }]);
    },
  },
];
