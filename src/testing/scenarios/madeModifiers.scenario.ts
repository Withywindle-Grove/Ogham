// A made thing arrives with its modifiers and qualities (#2229; docs/specs/pack-tab.md, PKT13): checked and moved to its
// conditions in the same write, kept wherever the thing goes, brought by a homebrew item too, and told to no player while
// the item is unidentified. Every name is invented.
import { expect } from 'vitest';
import { runCommand } from '../../core/commands.ts';
import { loadLog, loadLogNames } from '../../core/events.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { characterDies } from '../../modules/characters/dies.ts';
import { toCharacterRef } from '../../modules/characters/commands.ts';
import { addItem, loadInventory, moveItem, removeItem, tellItem, untellItem, type CarrierRef, type ItemCopy, type LineRef } from '../../modules/inventory/inventory.ts';
import { homebrewItem, madeHomebrewItem } from '../../app/packHelpers.ts';
import { blankMake, checkMake, madeEdits, valuesOfLine, type MadeModifier, type MakeValues } from '../../modules/inventory/makeItem.ts';
import { endCondition, markCondition } from '../../modules/inventory/markCondition.ts';
import { divideStash } from '../../modules/inventory/stashDivide.ts';
import { NO_OWN_EFFECTS } from '../../modules/inventory/thingConditions.ts';
import { attachPack, loadCampaignEntries } from '../../modules/library/campaignPacks.ts';
import { findHomebrewItem, saveHomebrewEntry } from '../../modules/library/homebrew.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson } from '../../modules/library/packFile.ts';
import type { CampaignHandle, CharacterHandle, Row } from './sceneBuilder.ts';
import { leaksIn, newestLine, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const MIGRATION = 'supabase/migrations/20261230000150_pack_2229_own_modifiers.sql';
/** The round of fixes that wrote private.guard_conditions and private.with_modifiers anew. */
const FIXES = 'supabase/migrations/20261230000170_pack_2193_review_fixes.sql';
const mirrors = (rule: string, migration = MIGRATION) => ({ rule: `${rule} in ${migration}`, test: 'supabase/tests/scenarios.test.ts (this scenario); supabase/tests/pack-2229-own-modifiers.test.ts' });
const registry = createAppRegistry();

const HUM = { custom: true, name: 'Marsh hum', words: 'It hums near water.', effects: { attack: 2, value: 3 } };
const PACK = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'reed-rules', name: 'Reed rules', version: '1.0.0', kind: 'setting' },
  rulesSets: [{ id: 'reed-set', name: 'Reed set', itemCategories: [{ id: 'relic', name: 'Relics', singular: 'Relic', unidentified: true }, { id: 'odd-gear', name: 'Odd gear', singular: 'Odd thing', unidentified: true }] }],
  conditions: [
    { id: 'bent', name: 'Bent', appliesTo: 'item', notes: 'Hits less.' },
    { id: 'whispering', name: 'Whispering', appliesTo: 'item', notes: 'It lies.', gmOnly: ['notes'] },
    { id: 'weary', name: 'Weary', notes: 'A person’s, never a thing’s.' },
  ],
  items: [
    { id: 'hum-spear', name: 'Humming spear', category: 'gear', stack: 5, modifiers: [{ id: 'bent', name: 'Bent' }, HUM, { id: 'weary', name: 'Weary' }, { ...HUM, name: '' }] },
    {
      id: 'relic-3',
      name: 'Tooth of the Tide Abbot',
      category: 'relic',
      appearsAs: 'Pale tooth',
      cursed: true,
      modifiers: [HUM],
      ownQualities: [{ name: 'Tide bound', words: 'It pulls at the ebb.' }],
    },
  ],
};
/** What the unidentified relic keeps from its players. */
const SECRETS = ['Marsh hum', 'hums near water', 'Tide bound', 'pulls at the ebb', 'Tide Abbot'];

const own = (name: string, words = '', effects: Partial<typeof NO_OWN_EFFECTS> = {}): MadeModifier => ({ kind: 'custom', name, words, effects: { ...NO_OWN_EFFECTS, ...effects } });
const BENT: MadeModifier = { kind: 'pack', id: 'bent', name: 'Bent' };
const KEEN = own('Keen', 'Sings when drawn.', { attack: 1, damage: 2, ac: -1, weight: -3, value: 4 });
const KEEN_STORED = { custom: true, name: 'Keen', words: 'Sings when drawn.', effects: { attack: 1, damage: 2, ac: -1, weight: -3, value: 4 } };

const rules = { mode: 'coin' as const, denominations: [], ascending: true, categories: new Map<string, unknown>([['odd-gear', {}]]), named: ['Floats'] };
/** What the custom item's form makes of these values. */
function made(over: Partial<MakeValues>): ItemCopy {
  const checked = checkMake({ ...blankMake('Eel hook'), type: 'weapon', damage: '1d6', weight: '10', ...over }, rules as Parameters<typeof checkMake>[1]);
  if (!checked.ok) throw new Error(checked.problem);
  return checked.item;
}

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

const lineOf = async (ctx: ScenarioContext, id: string): Promise<Row | undefined> => (await ctx.stored('inventory_lines', { id }))[0];
/** A line's conditions without the ids that the database gives a person's own, and without the mark of what a tell brought. */
const marksOf = async (ctx: ScenarioContext, id: string) =>
  ((await lineOf(ctx, id))?.conditions as Row[] | undefined)?.map((m) => Object.fromEntries(Object.entries(m).filter(([key]) => key !== 'brought' && !(m.custom && key === 'id'))));
/** Saves an item in the campaign's homebrew, or changes it there, and gives it as the lists do. */
async function homebrew(ctx: ScenarioContext, c: Camp, data: Row): Promise<ItemCopy> {
  const id = await ctx.as('gm', saveHomebrewEntry, { campaignId: c.campaign.id, campaignName: 'The Reedmouth Delve', kind: 'item', data });
  const entry = await ctx.read('gm', (db) => findHomebrewItem(db, c.campaign.id, id));
  return { libraryEntryId: entry, name: String(data.name), category: String(data.category), weightCoin: null, slots: null, stack: 1 };
}
const add = (ctx: ScenarioContext, who: Who, carrier: CarrierRef, item: ItemCopy, qty = 1) => ctx.as(who, addItem, { carrier, item, qty, howGot: 'found' });
/** What the refused add of a thing said, and that it made nothing. */
async function refusal(ctx: ScenarioContext, c: Camp, modifiers: unknown): Promise<string> {
  const item: ItemCopy = { libraryEntryId: null, name: 'Eel hook', category: 'gear', weightCoin: null, slots: null, stack: 1, details: { modifiers } };
  const said = await ctx.read('playerA', async (db, user) => {
    const done = await runCommand(registry, db, user, addItem, { carrier: c.wrens, item, qty: 1, howGot: 'found' });
    return done.ok ? 'done' : done.message;
  });
  expect(await ctx.stored('inventory_lines', { campaign_id: c.campaign.id }), `nothing was made (${ctx.side})`).toEqual([]);
  return said;
}
async function fromLists(ctx: ScenarioContext, c: Camp, entryId: string): Promise<ItemCopy> {
  const [entry] = await ctx.stored('library_entries', { pack_id: c.packId, pack_entry_id: entryId });
  const data = entry!.data as Row;
  return { libraryEntryId: String(entry!.id), name: String(entry!.name), category: String(data.category), weightCoin: null, slots: null, stack: Number(data.stack ?? 1), details: { modifiers: data.modifiers } };
}
const undoOn = async (ctx: ScenarioContext, who: Who, c: Camp, id: string, type: string) =>
  ctx.undo(who, { campaignId: c.campaign.id, eventId: await newestLine(ctx, { campaignId: c.campaign.id, table: 'inventory_lines', id }, type) });

export const scenarios: Scenario[] = [
  {
    // Purpose: a made thing has its modifiers as conditions from its first moment, with one log line; dropped, it goes with
    // all of them, and one Undo of the drop brings them back; its own quality stays in its data with its words, where
    // everyone reads both. (An add has no Undo in the log, as before: the drop is its way back.)
    says: 'makes a thing with its modifiers and qualities in one change, drops it with them, and one Undo brings it all back',
    mirrors: mirrors('private.guard_conditions; private.with_modifiers; private.own_effects'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const item = made({ modifiers: [BENT, KEEN, own('Plain')], qualities: [{ name: 'Melee', words: '' }, { name: 'Eel bane', words: 'Eels flee.' }] });
      const line = await add(ctx, 'playerA', c.wrens, item);
      expect(await marksOf(ctx, line.id)).toEqual([{ id: 'bent', name: 'Bent' }, KEEN_STORED, { custom: true, name: 'Plain', words: '' }]);
      expect((await lineOf(ctx, line.id))!.item_data).toEqual({ weapon: { damage: '1d6', qualities: ['Melee'] }, ownQualities: [{ name: 'Eel bane', words: 'Eels flee.' }] });
      expect(await ctx.stored('events', { target_id: line.id })).toHaveLength(1);
      const seen = (await ctx.read('playerB', (db) => loadInventory(db, c.campaign.id)))!.lines.find((l) => l.id === line.id)!;
      expect(seen.conditions).toMatchObject([{ kind: 'pack', id: 'bent' }, { kind: 'custom', name: 'Keen', effects: KEEN_STORED.effects }, { kind: 'custom', name: 'Plain' }]);
      expect(seen.details.ownQualities).toEqual([{ name: 'Eel bane', words: 'Eels flee.' }]);
      await ctx.as('playerA', removeItem, { line: { id: line.id, carrier: c.wrens }, qty: 1, of: 1 });
      expect(await lineOf(ctx, line.id)).toBeUndefined();
      await undoOn(ctx, 'playerA', c, line.id, 'inventory.remove');
      expect(await marksOf(ctx, line.id)).toEqual([{ id: 'bent', name: 'Bent' }, KEEN_STORED, { custom: true, name: 'Plain', words: '' }]);
    },
  },
  {
    // Purpose: a wrong modifier on a person's own thing refuses the whole thing, in words; what changes nothing is not kept.
    says: 'refuses a made thing with a wrong modifier, and keeps only the effects that change something',
    mirrors: mirrors('private.with_modifiers; private.own_effects'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const mine = (over: Row) => [{ custom: true, name: 'Keen', words: '', ...over }];
      for (const effects of [{ attack: 1.5 }, { attack: 100 }, { damage: -100 }, { ac: '2' }, { weight: 10_000 }, { value: 0 }, { value: 101 }, 'much']) {
        expect(await refusal(ctx, c, mine({ effects })), JSON.stringify(effects)).toBe('What a modifier changes must be whole numbers.');
      }
      for (const name of [' ', 'n'.repeat(61)]) expect(await refusal(ctx, c, mine({ name }))).toBe("A modifier's name is 1 to 60 characters.");
      expect(await refusal(ctx, c, mine({ words: 'w'.repeat(501) }))).toBe("A modifier's words are 500 characters at most.");
      for (const id of ['weary', 'whispering', 'nowhere']) expect(await refusal(ctx, c, [{ id, name: 'Bent' }])).toBe("That condition isn't one for things here.");
      expect(await refusal(ctx, c, Array.from({ length: 21 }, (_, i) => ({ custom: true, name: `Notch ${i}`, words: '' })))).toBe('A thing has 20 modifiers at most.');

      const item = made({});
      const kept = await add(ctx, 'playerA', c.wrens, {
        ...item,
        details: { ...item.details, modifiers: mine({ effects: { attack: 0, damage: -99, value: 1, weight: 9999, luck: 7 } }) },
      });
      expect(await marksOf(ctx, kept.id)).toEqual([{ custom: true, name: 'Keen', words: '', effects: { damage: -99, weight: 9999 } }]);
    },
  },
  {
    // Purpose: whoever may add a thing may give it modifiers: the GM anywhere, a player on that player's own character and
    // in the Party stash; on another's character nobody but the GM.
    says: 'lets whoever may add a thing give it modifiers, and nobody else',
    mirrors: mirrors('private.guard_conditions'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const item = made({ modifiers: [KEEN] });
      for (const who of ['playerB', 'outsider'] as const) await ctx.refused(who, addItem, { carrier: c.wrens, item, qty: 1, howGot: 'found' });
      await ctx.refused('outsider', addItem, { carrier: c.stash, item, qty: 1, howGot: 'found' });
      for (const [who, carrier] of [['playerA', c.wrens], ['playerB', c.stash], ['gm', c.ashs]] as const) {
        const line = await add(ctx, who, carrier, item);
        expect(await marksOf(ctx, line.id), who).toEqual([KEEN_STORED]);
      }
    },
  },
  {
    // Purpose: a modifier goes where its thing goes, with what it does: a part given, the stash, a take, a division and a
    // death, and the Undo of a death.
    says: 'keeps a thing’s own modifiers through a give, a take, a division and a death',
    mirrors: mirrors('private.guard_conditions'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await add(ctx, 'playerA', c.wrens, made({ modifiers: [KEEN] }), 4);
      const part = await ctx.as('playerA', moveItem, { line: { id: line.id, carrier: c.wrens }, to: c.ashs, qty: 1, of: 4 });
      expect(await marksOf(ctx, part.id)).toEqual([KEEN_STORED]);
      await ctx.as('playerA', moveItem, { line: { id: line.id, carrier: c.wrens }, to: c.stash, qty: 3, of: 3 });
      const taken = await ctx.as('playerB', moveItem, { line: { id: line.id, carrier: c.stash }, to: c.ashs, qty: 1, of: 3 });
      expect(await marksOf(ctx, taken.id)).toEqual([KEEN_STORED]);
      const stash = { campaignId: c.campaign.id, actorId: null, locationId: c.stash.locationId, ownerUserId: null, archived: false, down: false };
      await ctx.as('playerA', divideStash, { stash, sharers: [c.wren.id, c.ash.id], things: [{ lineId: line.id, to: c.wren.id }], seenCoins: {} });
      expect(await lineOf(ctx, line.id)).toMatchObject({ actor_id: c.wren.id });
      expect(await marksOf(ctx, line.id)).toEqual([KEEN_STORED]);
      const [actor] = await ctx.stored('actors', { id: c.wren.id });
      await ctx.as('gm', characterDies, { character: toCharacterRef(actor as unknown as Parameters<typeof toCharacterRef>[0]) });
      expect(await lineOf(ctx, line.id)).toMatchObject({ location_id: c.stash.locationId });
      expect(await marksOf(ctx, line.id)).toEqual([KEEN_STORED]);
      await ctx.undo('gm', { campaignId: c.campaign.id, eventId: await newestLine(ctx, { campaignId: c.campaign.id, table: 'actors', id: c.wren.id }, 'character.die') });
      expect(await marksOf(ctx, line.id)).toEqual([KEEN_STORED]);
    },
  },
  {
    // Purpose: an item of the lists brings its modifiers each time it is added, its wrong ones left out; it stands by
    // itself, also beside the same thing whose modifiers were taken off; and a modifier ends as a condition does.
    says: 'brings the modifiers of an item of the lists each time, and joins it to no stack',
    mirrors: mirrors('private.guard_conditions; private.with_modifiers'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const spear = await fromLists(ctx, c, 'hum-spear');
      const first = await add(ctx, 'playerA', c.wrens, spear);
      expect(await marksOf(ctx, first.id)).toEqual([{ id: 'bent', name: 'Bent' }, HUM]);
      expect((await lineOf(ctx, first.id))!.item_data).not.toHaveProperty('modifiers');
      const ref: LineRef = { id: first.id, carrier: c.wrens };
      for (const mark of (await lineOf(ctx, first.id))!.conditions as Row[]) await ctx.as('playerA', endCondition, { line: ref, conditionId: String(mark.id) });
      expect(await marksOf(ctx, first.id)).toEqual([]);
      const second = await add(ctx, 'playerA', c.wrens, spear);
      expect(second.id).not.toBe(first.id);
      expect(await marksOf(ctx, second.id)).toEqual([{ id: 'bent', name: 'Bent' }, HUM]);
    },
  },
  {
    // Purpose (hard rule 5): the modifiers and the own qualities of an unidentified item reach no player, on the line, in
    // the log or in its names, until the GM has told everything; hidden again they go, a mark a player made stays; told
    // again they are back once.
    says: 'tells no player the modifiers and qualities of an unidentified item until all of it is told',
    mirrors: mirrors('private.guard_conditions'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const line = await add(ctx, 'gm', c.wrens, await fromLists(ctx, c, 'relic-3'));
      const ref: LineRef = { id: line.id, carrier: c.wrens };
      const leaks = async (who: Who) =>
        leaksIn(
          readText(await ctx.read(who, async (db, user) => [await loadInventory(db, c.campaign.id), await loadLog(db, c.campaign.id, { verbose: true }), await loadLogNames(db, c.campaign.id, user.id)])),
          SECRETS,
        );
      const quiet = async (step: string) => {
        for (const who of ['playerA', 'playerB'] as const) expect(await leaks(who), `${who}, ${step} (${ctx.side})`).toEqual([]);
      };
      expect(await marksOf(ctx, line.id)).toEqual([]);
      await quiet('added');
      await ctx.as('playerA', markCondition, { line: ref, qty: 1, condition: { name: 'Damp', words: '' } });
      const damp = { custom: true, name: 'Damp', words: '' };
      await ctx.as('gm', tellItem, { line: ref, fact: 'name' });
      expect(await marksOf(ctx, line.id), `its curse is hidden still (${ctx.side})`).toEqual([damp]);
      await ctx.as('gm', tellItem, { line: ref, fact: 'everything' });
      expect(await marksOf(ctx, line.id)).toEqual([damp, HUM]);
      expect((await lineOf(ctx, line.id))!.item_data).toMatchObject({ ownQualities: [{ name: 'Tide bound', words: 'It pulls at the ebb.' }] });
      await ctx.as('gm', untellItem, { line: ref, fact: 'everything' });
      expect(await marksOf(ctx, line.id)).toEqual([damp]);
      await quiet('hidden again');
      await ctx.as('gm', tellItem, { line: ref, fact: 'everything' });
      expect(await marksOf(ctx, line.id)).toEqual([damp, HUM]);
    },
  },
  {
    // Purpose (hard rule 5): the bare name of a quality that a person typed, on the form or in the GM's Edit, reaches no player on
    // an unidentified thing until all of it is told; the setting's own quality and Melee are on it from the start. Hidden
    // again, the name goes.
    says: 'tells no player the name of a typed quality of an unidentified thing until all of it is told',
    mirrors: mirrors('private.item_face_data', 'supabase/migrations/20261226020620_fix_2047_face_parts.sql'),
    run: async (ctx) => {
      const c = await camp(ctx);
      const typed: MakeValues['qualities'] = ['Melee', 'Floats', 'Bane of the Tide'].map((name) => ({ name, words: '' }));
      const plain = made({ type: 'gear', qualities: [] });
      const line = await add(ctx, 'playerA', c.wrens, plain);
      const checked = checkMake({ ...valuesOfLine(line, rules), qualities: typed }, rules);
      if (!checked.ok) throw new Error(checked.problem);
      const edited = madeHomebrewItem(line, madeEdits(line, checked, rules));
      const byForm = made({ type: 'gear', qualities: typed });
      for (const [how, data] of [['made', homebrewItem({ ...byForm, details: byForm.details! })], ['edited', edited]] as const) {
        const copy = await add(ctx, 'gm', c.wrens, await homebrew(ctx, c, data));
        const ref: LineRef = { id: copy.id, carrier: c.wrens };
        const leaks = async () => {
          const reads: unknown[] = [];
          for (const who of ['playerA', 'playerB'] as const) {
            const read = await ctx.read(who, async (db, user) => ({ inventory: await loadInventory(db, c.campaign.id), entries: await loadCampaignEntries(db, c.campaign.id), log: await loadLog(db, c.campaign.id, { verbose: true }), names: await loadLogNames(db, c.campaign.id, user.id) }));
            // The homebrew's own log lines are left out: the stand-in does not keep them from players (#1584), the database
            // does, and pack-2229-own-modifiers.test.ts and the hidden-values canary hold it there.
            reads.push({ ...read, log: read.log!.events.filter((e) => e.type !== 'homebrew.save') });
          }
          return leaksIn(readText(reads), ['Bane of the Tide']);
        };
        expect(await leaks(), `${how} (${ctx.side})`).toEqual([]);
        expect((await lineOf(ctx, copy.id))!.item_data, how).toMatchObject({ qualities: ['Melee', 'Floats'] });
        await ctx.as('gm', tellItem, { line: ref, fact: 'everything' });
        expect(await leaks(), `${how}, told (${ctx.side})`).toEqual(['Bane of the Tide']);
        await ctx.as('gm', untellItem, { line: ref, fact: 'everything' });
        expect(((await lineOf(ctx, copy.id))!.item_data as Row).ownQualities, `${how}, hidden again (${ctx.side})`).toBeUndefined();
        expect(await leaks(), `${how}, hidden again (${ctx.side})`).toEqual([]);
      }
    },
  },
  {
    // Purpose (hard rule 5): what a tell brought goes at the hide, also when the item was changed in between; a mark that a
    // player put on stays, also when the item brings the same one.
    says: 'hides again the modifiers that a tell brought, also when the item changed since, and keeps a player’s own marks',
    mirrors: mirrors('private.guard_conditions and private.with_modifiers', FIXES),
    run: async (ctx) => {
      const c = await camp(ctx);
      const bell= { id: 'tide-bell', name: 'Bell of the Ebb', category: 'relic', cursed: true, modifiers: [HUM, { id: 'bent', name: 'Bent' }] };
      const line = await add(ctx, 'gm', c.wrens, await homebrew(ctx, c, bell));
      const ref: LineRef = { id: line.id, carrier: c.wrens };
      await ctx.as('playerA', markCondition, { line: ref, qty: 1, condition: { id: 'bent' } });
      await ctx.as('gm', tellItem, { line: ref, fact: 'everything' });
      const bent = { id: 'bent', name: 'Bent' };
      expect(await marksOf(ctx, line.id), ctx.side).toEqual([bent, HUM]);
      await homebrew(ctx, c, { ...bell, modifiers: [{ ...HUM, name: 'Ebb hum' }] });
      await ctx.as('gm', untellItem, { line: ref, fact: 'everything' });
      expect(await marksOf(ctx, line.id), ctx.side).toEqual([bent]);
      await ctx.as('gm', tellItem, { line: ref, fact: 'everything' });
      expect(await marksOf(ctx, line.id), ctx.side).toEqual([bent, { ...HUM, name: 'Ebb hum' }]);
    },
  },
  {
    // Purpose: an item that would bring a thing past 20 modifiers never stops the GM's tell: the rest is left out.
    says: 'tells everything of a thing with more modifiers than fit, and leaves the rest out',
    mirrors: mirrors('private.with_modifiers', FIXES),
    run: async (ctx) => {
      const c = await camp(ctx);
      const notches = Array.from({ length: 20 }, (_, i) => ({ custom: true, name: `Notch ${i}`, words: '' }));
      const line = await add(ctx, 'gm', c.wrens, await homebrew(ctx, c, { id: 'notched-idol', name: 'Notched idol', category: 'relic', modifiers: notches }));
      const ref: LineRef = { id: line.id, carrier: c.wrens };
      await ctx.as('playerA', markCondition, { line: ref, qty: 1, condition: { name: 'Damp', words: '' } });
      await ctx.as('gm', tellItem, { line: ref, fact: 'everything' });
      expect((await marksOf(ctx, line.id))!.map((m) => m.name), ctx.side).toEqual(['Damp', ...notches.slice(0, 19).map((n) => n.name)]);
    },
  },
];
