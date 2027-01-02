// The printed character sheet (PRS4 of docs/specs/print-sheets.md, #1978; hard rule 5): the paper says what the
// character's player knows, also when the GM prints it. The GM's reads hold more (a class's hidden trait, a hidden field,
// an item nobody has held), so one character is printed as the GM and as its player on each database, and the two papers
// are compared word for word. The setting is the invented fen fixture with the invented pack's rings and secrets, and a
// sheet with a box for each thing that a sheet can show; the things carried are made with the app's `addItem` command, so
// the database's own copy rule (private.copy_item_details) makes an unidentified ring's face.
import { expect } from 'vitest';
import fen from '../../../scripts/fixtures/m5b-creation.fixture.json';
import { forgetCampaignSetting } from '../../app/campaignSetting.ts';
import { storeSettled, useCopyStore as setCopyStore, usePackStore as setPackStore } from '../../app/packCache.ts';
import { asItsPlayerReads, loadPrintReads, printedCharacter, printedSheetOf } from '../../app/printedCharacter.ts';
import { keepPrintedNotes, printReadsFromDevice } from '../../app/printFromDevice.ts';
import { NO_TABLE } from '../../app/traitWords.ts';
import { assignCompany } from '../../modules/characters/commands.ts';
import { campaignUnreached, createCompany } from '../../core/campaignCommands.ts';
import { addNote } from '../../core/notes.ts';
import { applySheetLayout, loadFieldDefinitions, updateField } from '../../modules/characters/fields.ts';
import { type FilledPage, filledPages } from '../../modules/characters/filledPages.ts';
import { prepareSpells } from '../../modules/characters/playState.ts';
import { addStatus } from '../../modules/expedition/statusPlay.ts';
import { lightLight, loadLight } from '../../modules/expedition/lightPlay.ts';
import { addItem, equipItem, type CarrierRef } from '../../modules/inventory/inventory.ts';
import { showMagicRow } from '../../modules/expedition/magicItemRows.ts';
import { markCondition } from '../../modules/inventory/markCondition.ts';
import { addCoin, loadPurse } from '../../modules/inventory/purse.ts';
import { attachPack, loadCampaignEntries, loadKnownItems } from '../../modules/library/campaignPacks.ts';
import { importPack } from '../../modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../modules/library/packFile.ts';
import { entriesAsPlayersRead } from '../../modules/library/playersEntries.ts';
import { memoryPackStore } from '../memoryPackStore.ts';
import { memoryStoreCopy } from '../memoryStoreCopy.ts';
import { behind, keepOnDevice } from '../printSheet/device.ts';
import { atTheLoft, COLD, FACE, GLOW, hand, KEEN, SLIVER } from './magicLoft.ts';
import { HERON_FEVER, MAGIC_RING, SECRETS, STILLED_HERON_RING } from './inventedPack.ts';
import { leaksIn, readText, type Scenario, type ScenarioContext, type Who } from './scenario.ts';

const mirrors = {
  rule: 'private.library_read and private.split_hidden_fields (what a player reads of a pack), private.copy_item_details (an unidentified item is its face)',
  test: 'supabase/tests/scenarios.test.ts, this file; supabase/tests/pack10b-fix3.test.ts F1 to F4',
};

/** Every thing that a sheet can show (07, `printed`), with a key of the fen setting where one is needed. */
const SHOWN = [
  ...['name', 'class', 'race', 'title', 'company', 'level', 'hp', 'hpMax', 'ac', 'acUnarmoured', 'attack', 'xp', 'xpNext', 'xpBonus', 'load', 'coinLoad'],
  ...['scores.LORE', 'abilityModifiers.LORE', 'abilityModifiers.LORE.saveBonus', 'abilityModifiers.WIT.extraLanguages', 'abilityModifiers.WIT.literacy', 'saves.mire', 'skills.hark', 'attackAgainst.5', 'movement.combat', 'coin.gp', 'motto'],
];
const LISTED = ['skills', 'traits', 'languages', 'spells', 'spellsReady', 'notes', 'worn', 'stowed', 'small', 'weapons', 'treasure', 'magicItems'];

/** What the GM reads and the player does not, beside the invented pack's own secrets. */
const HIDDEN_TRAIT = 'Drowned bargain';
const HIDDEN_FIELD = 'Owes the heron king a name';
const NOT_HELD = 'Crown of the drowned bell';
/**
 * A trait that names two of the fen setting's tables: one that players read, and one that is the GM's. One word of it is
 * bold in the book: the paper has its plain words, never the mark (#2365). Its last words hold a link that the pack
 * wrote with one bracket too few: the paper has no id from it, also when the GM prints.
 */
const BROKEN_LINK_ID = 'heron-king';
const REED_SENSE = { name: 'Reed sense', note: { blocks: [{ p: 'Hears what the [[mark:b|reeds]] heard.' }, { tableRef: 'first-charms' }, { tableRef: 'fen-sky' }, { p: `Fears [[npc:${BROKEN_LINK_ID}|a man] by night.` }] } };
const HIDDEN_ROW = 'Drizzle';
const ALL_SECRETS = [HIDDEN_ROW, BROKEN_LINK_ID, ...SECRETS.ring, HIDDEN_TRAIT, HIDDEN_FIELD, 'heron king', NOT_HELD, 'drowned bell', 'Weeping hook', 'turns in the hand', ...SECRETS.heronFever];

const CROWN = { id: 'crown-01', name: NOT_HELD, category: 'magic-ring' };
/** Worn and not identified: its armour is on the paper, and its bonus is the GM's (armour class 7, and not 4). */
const COAT = { id: 'coat-07', name: 'Coat of the stilled heron', category: 'magic-coat', slot: 'armour', weightCoin: 100, appearsAs: 'Stiff grey coat', armour: { base: 7, type: 'light', magicBonus: 3 } };
/** A cursed blade that its player takes for a good one: a weapon on the paper, under its cover name. */
const BLADE = { id: 'blade-13', name: 'Weeping hook', category: 'weapon', slot: 'hand', weightCoin: 60, weapon: { damage: '1d6' }, cursed: true, appearsAs: 'Bright hook', description: 'It turns in the hand.' };
const GEM = { id: 'bog-opal', name: 'Bog opal', category: 'gem', weightCoin: 1, forSale: true };

/** A condition for things: the coat has it, and each figure of its armour class counts it. */
const HOLED = { id: 'holed', name: 'Holed', appliesTo: 'item', effects: { ac: -1 } };

/** A choice of the fen setting that is on from the start: a change under it is in play. */
const IN_PLAY = 'fen-second-wind=on';

/**
 * A name whose first word is a whole link (#2718): the paper has the words, never the id. Each kind of name on the paper
 * has one, so every test here that looks for a name's words looks for it, and a name that is matched with another still is.
 */
const linked = (name: string) => name.replace(/^[^ ]+/, (word) => `[[npc:${BROKEN_LINK_ID}|${word}]]`);
/**
 * A trait whose name links a thing that every player may open, so the player's own copy has the whole link. Its words hold
 * broken links: one round an open link (a thing, a spell, a rule that players are sent) keeps that link's words, and any
 * other loses the first word in it. Then a bold mark that nobody closed: a lead loses its first word, and a text keeps it.
 */
const OPAL_EYE = { name: '[[item:bog-opal|Opal]] eye', note: { blocks: [{ p: 'Sees [[npc:[[item:bog-opal|opal light]] burn] and [[npc:[[npc:mog|Mog in]] the reeds.' }, { p: 'Hums [[npc:[[spell:glimmer|low light]] on] at [[npc:[[rule:tides|high tide]] in] and [[npc:[[rule:omens|dark omen]] out].' }, { lead: '[[mark:b|The low hall', text: '[[mark:b|Dark and wet' }] } };

/** The fen setting with a sheet, a caster's slots, a treasure and a magic category, and the things that players are not sent. */
function printedPack(): ReadPack {
  const [rules] = fen.rulesSets;
  const witch = fen.classes.find(({ id }) => id === 'reed-witch')!;
  const [layout] = fen.fieldTemplates;
  const box = (show: string, at: number, lines: 'one' | 'many') => ({ page: 1, box: [100, 100 + at * 200, 2700, 180], show, lines, title: `The ${show}` });
  const printed = { pages: [{ imageId: 'fen-front', paper: 'a4' }], boxes: [...SHOWN.map((show, at) => box(show, at, 'one')), ...LISTED.map((show, at) => box(show, SHOWN.length + at, 'many'))] };
  const read = readPackJson(
    JSON.stringify({
      ...fen,
      rulesSets: [
        {
          ...rules!,
          skills: rules!.skills.map((skill) => ({ ...skill, name: linked(skill.name) })),
          languages: { ...rules!.languages, list: rules!.languages.list.map((language) => ({ ...language, name: linked(language.name) })) },
          gmReference: [{ id: 'tides', title: 'Tides', blocks: [{ p: 'Twice a day.' }] }, { id: 'omens', title: 'Omens', gmOnly: true, blocks: [{ p: 'Once a year.' }] }],
          abilityModifierColumns: { extraLanguages: 'value' },
          attack: { style: 'descending', unarmouredAC: 10 },
          itemCategories: [...rules!.itemCategories, MAGIC_RING, { id: 'magic-coat', name: 'Coats of power', singular: 'Coat of power', unidentified: true }, { id: 'gem', name: 'Gems', order: 9 }],
          encumbrance: { ...rules!.encumbrance, mode: 'slot', treasureWeights: { gem: 1 } },
        },
      ],
      classes: [
        ...fen.classes.filter(({ id }) => id !== 'reed-witch'),
        { ...witch, name: linked(witch.name), levelTitles: witch.levelTitles!.map(linked), progression: witch.progression.map((row) => ({ ...row, spellSlots: [2] })), abilities: [{ ...REED_SENSE, name: linked(REED_SENSE.name) }, OPAL_EYE] },
      ],
      spells: fen.spells.map((spell) => ({ ...spell, name: linked(spell.name) })),
      tables: fen.tables.map((table) => (table.id === 'first-charms' ? { ...table, name: linked(table.name) } : table)),
      // A hidden trait: the GM's sheet shows it, and the player's does not.
      races: fen.races.map((race) => (race.id === 'stone-kin' ? { ...race, name: linked(race.name), abilities: [{ name: HIDDEN_TRAIT, note: 'The heron king holds the price.' }], gmOnly: ['abilities'], byOption: { ...race.byOption, [IN_PLAY]: { category: 'stout' } } } : race)),
      xpTables: [{ id: 'witch-xp', name: 'Witch XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1200 }, { level: 3, xp: 2400 }, { level: 4, xp: 4800 }] }],
      images: [{ id: 'fen-front', name: 'Fen sheet, front', type: 'sheet', file: 'images/fen-front.png' }],
      fieldTemplates: [{ ...layout!, printed }],
      items: [...fen.items, STILLED_HERON_RING, COAT, BLADE, CROWN, GEM],
      conditions: [HERON_FEVER, HOLED],
      patches: [
        // It reaches a hidden part: players are not sent it.
        { id: 'bargain-mark', name: 'The bargain', match: { kind: 'race', ids: ['stone-kin'] }, change: { abilities: [{ name: HIDDEN_TRAIT, note: 'Twice the price for the heron king.' }] } },
        // The same part, by a category that the kindred has only under the choice in play.
        { id: 'stout-mark', name: 'The stout', byOption: IN_PLAY, match: { kind: 'race', category: 'stout' }, change: { abilities: [{ name: HIDDEN_TRAIT, note: 'Thrice the price for the heron king.' }] } },
        // It names an item that nobody has held.
        { id: 'crown-mark', name: 'The crown', match: { kind: 'item', ids: [CROWN.id] }, change: { weightCoin: 3 } },
        // Players are sent this one.
        { id: 'spear-mark', name: 'The spear', match: { kind: 'item', ids: ['reed-spear'] }, change: { weightCoin: 20 } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

interface Printed {
  campaignId: string;
  characterId: string;
}

/** A campaign that uses the pack, with Player A's stone kin witch, her things, her spells, her light and her notes. `languages`: as her sheet keeps them. */
async function witchWithEverything(ctx: ScenarioContext, languages = 'Fen common, Reedspeak'): Promise<Printed> {
  const campaign = await ctx.build.campaign({ settings: { encumbrance: { mode: 'coin' } } });
  const campaignId = campaign.id;
  const packId = await ctx.as('gm', importPack, { pack: printedPack() });
  await ctx.as('gm', attachPack, { campaignId, packId });
  await ctx.as('gm', applySheetLayout, { campaignId, fields: [...fen.fieldTemplates[0]!.fields, { key: 'debt', label: 'Debt', type: 'text' }] });
  const wren = await ctx.build.character(campaign, {
    owner: 'playerA',
    name: 'Wren of the Reeds',
    level: 3,
    hp_current: 5,
    hp_max: 9,
    classes: [{ classRef: 'reed-witch', level: 3, xp: 2650 }],
    race_ref: 'stone-kin',
    fields: { mus: 8, nim: 12, grt: 10, wit: 13, lore: 15, charm: 9, motto: 'The reeds remember.', languages, debt: HIDDEN_FIELD },
    spell_book: ['glimmer', 'reed-whisper', 'mire-grip'],
    notes: 'Keeps a dry wick in her hat.',
  });
  const debt = (await ctx.read('gm', (db) => loadFieldDefinitions(db, campaignId)))?.find(({ key }) => key === 'debt');
  if (!debt) throw new Error(`No field "debt" (${ctx.side})`);
  await ctx.as('gm', updateField, { field: debt, changes: { hidden: true } });
  const company = await ctx.as('gm', createCompany, { campaignId, name: 'The Reedmouth Wardens' });
  const ownerUserId = ctx.who('playerA').userId;
  const carrier: CarrierRef = { campaignId, actorId: wren.id, locationId: null, ownerUserId, archived: false };
  await ctx.as('gm', assignCompany, { character: { id: wren.id, campaignId, ownerType: 'user', ownerUserId, approval: 'approved', archived: false }, companyId: company.id });

  const add = async (id: string, qty = 1): Promise<string> => {
    const [entry] = await ctx.stored('library_entries', { pack_id: packId, pack_entry_id: id });
    if (!entry) throw new Error(`No entry ${id} in the pack (${ctx.side})`);
    const data = entry.data as { category: string; weightCoin?: number; slots?: number; stack?: number };
    const item = { libraryEntryId: String(entry.id), name: String(entry.name), category: data.category, weightCoin: data.weightCoin ?? null, slots: data.slots ?? null, stack: data.stack ?? 1 };
    return (await ctx.as('gm', addItem, { carrier, item, qty, howGot: 'found' })).id;
  };
  const spear = await add('reed-spear');
  await ctx.as('playerA', equipItem, { line: { id: spear, carrier }, equipped: true });
  const coat = await add(COAT.id);
  await ctx.as('playerA', equipItem, { line: { id: coat, carrier }, equipped: true });
  await ctx.as('playerA', markCondition, { line: { id: coat, carrier }, qty: 1, condition: { id: HOLED.id } });
  const lantern = await add('storm-lantern');
  for (const [id, qty] of [['reed-whistle', 1], ['dry-rations', 3], [GEM.id, 2], [STILLED_HERON_RING.id, 1], [BLADE.id, 1]] as const) await add(id, qty);
  // A bag with a thing in it: the paper lists the bag after the loose things, and what is in it after the bag.
  await ctx.build.item(wren, { name: 'Bone needle', weight_coin: 1, container_line_id: await add('reed-basket') });
  // As the app does, the purse and the light are read before a change to them.
  const kept = await ctx.read('playerA', async (db) => ({ purse: await loadPurse(db, campaignId, wren.id), light: await loadLight(db, wren.id) }));
  if (!kept.purse || !kept.light || kept.light === 'error') throw new Error(`No purse or no light to change (${ctx.side})`);
  await ctx.as('gm', addCoin, { to: carrier, coins: { gp: 14, sp: 6 } });
  const player = { id: wren.id, campaignId, ownerUserId };
  const type = { id: 'storm-lantern', name: 'Storm lantern', seconds: 3600, warnSeconds: 600, consumed: false, fuel: null };
  const line = { id: lantern, name: 'Storm lantern', qty: 1, version: 1, needsFuel: false, fuelLeftSeconds: null };
  await ctx.as('playerA', lightLight, { character: player, light: kept.light, option: { line, type, unit: null, radius: null } });
  const grip = { spell: 'mire-grip', level: 1 };
  await ctx.as('playerA', prepareSpells, { character: player, prepared: [grip, grip], slots: [2] });
  await ctx.as('playerA', addNote, { campaignId, aboutActorId: wren.id, text: 'Owes the ferryman two nights of light.' });
  // A condition whose true name and time are the GM's.
  const fever = { id: HERON_FEVER.id, name: HERON_FEVER.name, icon: HERON_FEVER.icon, stacks: false, levels: HERON_FEVER.levels, defaultRounds: null, note: HERON_FEVER.notes };
  await ctx.as('gm', addStatus, { target: { campaignId, characters: [player], secret: false }, status: { name: HERON_FEVER.name, condition: fever, timer: null, secret: false } });
  return { campaignId, characterId: wren.id };
}

/** How wide the words are does not matter here: both papers use the same rule. */
const measure = (text: string, size: number) => text.length * size * 0.5;

/** The paper as one person prints it, and what it was made from. */
async function print(ctx: ScenarioContext, who: Who, { characterId }: Printed) {
  const reads = await ctx.read(who, (db, user) => loadPrintReads(db, user.id, characterId));
  if (!reads) throw new Error(`${who} could not read the character (${ctx.side})`);
  const known = asItsPlayerReads(reads);
  const found = printedSheetOf(known.setting);
  if (!found) throw new Error(`${who} found no sheet (${ctx.side})`);
  const character = printedCharacter(known);
  return { reads, character, pages: filledPages(found.sheet, character, measure, () => true) };
}

const wordsOf = (pages: readonly FilledPage[]) => pages.flatMap((page) => page.words.map(({ text }) => text)).join('\n');

/**
 * What a person's device keeps of the character once the campaign's tabs were open and one print was made (its notes are
 * kept then), read with no connection; `look` sees what is stored before it goes.
 */
async function withNoConnection(ctx: ScenarioContext, who: Who, { campaignId, characterId }: Printed, look: (copy: ReturnType<typeof memoryStoreCopy>) => void = () => {}) {
  const copy = memoryStoreCopy();
  setPackStore(memoryPackStore());
  setCopyStore(copy);
  forgetCampaignSetting();
  try {
    const kept = await ctx.read(who, async (db, { id }) => {
      await keepOnDevice(db, id, campaignId);
      keepPrintedNotes(id, (await loadPrintReads(db, id, characterId))!);
      await storeSettled();
      const { db: silent, net } = behind(db);
      net('offline');
      forgetCampaignSetting();
      return { unreached: [await campaignUnreached(db, campaignId), await campaignUnreached(silent, campaignId)], reads: await printReadsFromDevice(silent, id, campaignId, characterId) };
    });
    look(copy);
    return kept;
  } finally {
    setPackStore(null);
    setCopyStore(null);
    forgetCampaignSetting();
  }
}

export const scenarios: Scenario[] = [
  {
    says: "a character's printed sheet is the same word for word when the GM prints it and when its player does, and it holds nothing that the player isn't told",
    mirrors,
    async run(ctx) {
      const made = await witchWithEverything(ctx);
      const gm = await print(ctx, 'gm', made);
      const player = await print(ctx, 'playerA', made);
      // The test is worth something only if the GM's device holds the secrets to begin with.
      expect(leaksIn(readText(gm.reads), [HIDDEN_TRAIT, HIDDEN_FIELD, NOT_HELD, BLADE.name, HIDDEN_ROW]), `the GM's own reads hold what is hidden (${ctx.side})`).toEqual([HIDDEN_TRAIT, HIDDEN_FIELD, NOT_HELD, BLADE.name, HIDDEN_ROW]);
      expect(gm.character, `what the paper is made from (${ctx.side})`).toEqual(player.character);
      expect(gm.pages, `the paper itself (${ctx.side})`).toEqual(player.pages);
      expect(leaksIn(readText(gm.character) + wordsOf(gm.pages), ALL_SECRETS), `the GM's paper holds nothing hidden (${ctx.side})`).toEqual([]);
    },
  },
  {
    says: "a player's device keeps enough of a character to print the same sheet with no connection, and keeps nothing for the GM",
    mirrors,
    async run(ctx) {
      const made = await witchWithEverything(ctx);
      const online = await print(ctx, 'playerA', made);
      // A field that the GM hides leaves the forms and the paper; its value still reaches its owner's device (09a, 2026-10-20, "Hidden fields aren't secret").
      const secrets = ALL_SECRETS.filter((words) => !HIDDEN_FIELD.includes(words));
      const player = await withNoConnection(ctx, 'playerA', made, (copy) => {
        expect(leaksIn(readText([...copy.records.values()]), secrets), `nothing else that is hidden is on the device (${ctx.side})`).toEqual([]);
        expect([...copy.records.keys()].filter((key) => key.includes('printed_notes')), `the notes of the print are (${ctx.side})`).toHaveLength(1);
      });
      expect(player.unreached, `which database gives no answer (${ctx.side})`).toEqual([false, true]);
      if (!player.reads) throw new Error(`The player's device could not print (${ctx.side})`);
      // Each read says who made it: only a player's own is taken as already without what is hidden.
      expect([online.reads.asPlayer, player.reads.asPlayer, (await print(ctx, 'gm', made)).reads.asPlayer], `read as a player (${ctx.side})`).toEqual([true, true, false]);
      expect(printedCharacter(asItsPlayerReads(player.reads)), `the same words (${ctx.side})`).toEqual(online.character);
      const gm = await withNoConnection(ctx, 'gm', made, (copy) => {
        expect([...copy.records.keys()].filter((key) => key.includes('printed_notes')), `no notes of a print on the GM's device (${ctx.side})`).toEqual([]);
      });
      expect(gm.reads, `the GM's device has no copy (${ctx.side})`).toBeNull();
    },
  },
  {
    // Purpose: the paper follows the rows that the GM shows of a magic item, as the Pack tab does: the plain name until
    // the name row is shown, then the real one, among the magic things once anything is shown; the same for the GM, for
    // the player, and for the player's device with no connection. A property is never on the paper.
    says: 'a magic item is on the paper as its player knows it: by its plain name until the GM shows the real one, the same for the GM, the player, and a device with no connection',
    mirrors: { rule: 'public.magic_rows_shown', test: 'supabase/tests/scenarios.test.ts, this file' },
    async run(ctx) {
      const m = await atTheLoft(ctx);
      const packId = await ctx.as('gm', importPack, { pack: printedPack() });
      await ctx.as('gm', attachPack, { campaignId: m.campaign.id, packId });
      await hand(ctx, m, m.wren, 0);
      const made = { campaignId: m.campaign.id, characterId: m.wren.id };
      const papers = async () => {
        const { character: gm } = await print(ctx, 'gm', made);
        const { character: player } = await print(ctx, 'playerA', made);
        const { reads } = await withNoConnection(ctx, 'playerA', made);
        expect(gm, `the GM's paper is the player's (${ctx.side})`).toEqual(player);
        expect(reads && printedCharacter(asItsPlayerReads(reads)), `and the one with no connection (${ctx.side})`).toEqual(player);
        expect(leaksIn(readText(gm), [KEEN.text, GLOW.text, COLD.text]), `no property is on it (${ctx.side})`).toEqual([]);
        return player.things.map(({ name, kinds }) => ({ name, magic: kinds.includes('magicItems') }));
      };
      expect(await papers(), `nothing shown (${ctx.side})`).toEqual([{ name: FACE, magic: false }]);
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: GLOW.id });
      expect(await papers(), `a property shown (${ctx.side})`).toEqual([{ name: FACE, magic: true }]);
      await ctx.as('gm', showMagicRow, { ...m.dagger, rowId: '' });
      expect(await papers(), `the name shown (${ctx.side})`).toEqual([{ name: SLIVER, magic: true }]);
    },
  },
  {
    says: 'each thing that a printed sheet can show has its words on the paper: the figures, the skills, traits, languages, spells and notes, and the things carried, each in its own kind',
    mirrors,
    async run(ctx) {
      // One language is kept as the pack wrote it, as when the GM picks it: it is still that language, in plain words.
      const { character, pages } = await print(ctx, 'gm', await witchWithEverything(ctx, `fen common, ${linked('Reedspeak')}`));
      expect(leaksIn(readText(character) + wordsOf(pages), [BROKEN_LINK_ID]), `no id on the paper (${ctx.side})`).toEqual([]);
      expect(SHOWN.filter((show) => !character.figures[show]), `boxes with no words (${ctx.side})`).toEqual([]);
      // Armour class: the coat gives 7 and nimbleness betters it to 6; the coat is holed, one worse. Its magic is not told.
      expect(character).toMatchObject({
        figures: { name: 'Wren of the Reeds', class: 'Reed Witch', race: 'Stone kin', title: 'Witch', company: 'The Reedmouth Wardens', level: '3', hp: '5', hpMax: '9', xp: '2,650', xpNext: '4,800', xpBonus: '+10%', 'coin.gp': '14', ac: '7', acUnarmoured: '9', motto: 'The reeds remember.' },
        // Each row of the table that players read, a line where the GM's own stands, and of the broken link no id.
        traits: [{ name: 'Reed sense', text: 'Hears what the reeds heard.', lines: [{ lead: 'First charms', text: 'd2', row: true }, ...['1: Light and dark', '2: Mire grip', NO_TABLE].map((text) => ({ lead: '', text, row: true })), { lead: '', text: 'Fears  man] by night.' }] }, { name: 'Opal eye', text: 'Sees opal light burn] and  in the reeds.', lines: [{ lead: '', text: 'Hums low light on] at high tide in] and  omen out].' }, { lead: 'low hall', text: 'Dark and wet' }] }],
        languages: ['Fen common', 'Reedspeak'],
        spellsReady: ['Mire grip', 'Mire grip'],
        notes: ['Owes the ferryman two nights of light.', 'Keeps a dry wick in her hat.'],
      });
      // A score's column: a modifier with its sign, a value the pack marks without one, a text as written. A way of
      // moving is a number alone: the page prints the unit ("ft per round") beside its box.
      expect(character.figures, `the figures as the page needs them (${ctx.side})`).toMatchObject({
        'abilityModifiers.LORE.saveBonus': '+1',
        'abilityModifiers.WIT.extraLanguages': '2',
        'abilityModifiers.WIT.literacy': 'Reads',
        'movement.combat': expect.stringMatching(/^\d+$/),
      });
      // The campaign counts in coins; the pack, attached later, says slots. The paper follows the campaign.
      expect(character.loadBy, `the way of counting load (${ctx.side})`).toBe('coin');
      expect(character.spells).toEqual(expect.arrayContaining(['Glimmer', 'Reed whisper', 'Mire grip']));
      expect(character.things.map(({ name, place, small, kinds }) => ({ name, place, small, kinds }))).toEqual([
        { name: COAT.appearsAs, place: 'worn', small: false, kinds: [] },
        { name: 'Reed spear, in hand', place: 'worn', small: false, kinds: ['weapons'] },
        { name: 'Bog opal × 2', place: 'stowed', small: false, kinds: ['treasure'] },
        { name: BLADE.appearsAs, place: 'stowed', small: false, kinds: ['weapons'] },
        { name: 'Dry rations × 3', place: 'stowed', small: false, kinds: [] },
        { name: 'Reed whistle', place: 'stowed', small: true, kinds: [] },
        { name: 'Storm lantern, lit', place: 'stowed', small: false, kinds: [] },
        { name: STILLED_HERON_RING.appearsAs, place: 'stowed', small: false, kinds: [] },
        { name: 'Reed basket', place: 'stowed', small: false, kinds: [] },
        { name: 'Bone needle', place: 'stowed', small: false, kinds: [] },
      ]);
      const words = wordsOf(pages);
      for (const { name } of character.things) expect(words, `${name} is on the paper (${ctx.side})`).toContain(name);
    },
  },
  {
    says: "the setting that the GM's paper is worked out from is the one on the player's device: the same entries, each with the same parts",
    mirrors,
    async run(ctx) {
      const { campaignId } = await witchWithEverything(ctx);
      const read = (who: Who) =>
        ctx.read(who, async (db) => {
          const entries = await loadCampaignEntries(db, campaignId, undefined, async () => {}, who !== 'gm');
          const known = await loadKnownItems(db, campaignId);
          if (!entries || !known) throw new Error(`${who} could not read the setting (${ctx.side})`);
          return { entries, asPlayers: entriesAsPlayersRead(entries, known, who !== 'gm') };
        });
      const byId = (entries: readonly { kind: string; packEntryId: string; name: string; data: Record<string, unknown> }[]) => Object.fromEntries(entries.map(({ kind, packEntryId, name, data }) => [`${kind} ${packEntryId}`, { name, data }]));
      const gm = await read('gm');
      const player = await read('playerA');
      // An item that is not identified is its face on the player's device; the GM's paper takes less of it, and nothing more.
      const faces = [STILLED_HERON_RING, COAT, BLADE].map(({ id }) => `item ${id}`);
      const [gms, players] = [byId(gm.asPlayers), byId(player.asPlayers)];
      for (const id of faces) if (gms[id] && players[id]) expect(players[id], `${id} (${ctx.side})`).toMatchObject(gms[id]);
      const without = (all: Record<string, Record<string, unknown>>, left: readonly string[]) => Object.fromEntries(Object.entries(all).filter(([id]) => !left.includes(id)));
      // The database sends no player an item that nobody knows, nor the patch on it; the stand-in sends its face
      // (campaign_library, src/testing/fakeDb.ts). So those two never count as the player's: on the GM's side they fail.
      const unknown = [`item ${CROWN.id}`, 'patch crown-mark'];
      expect(without(gms, faces), `the GM's entries as players read them (${ctx.side})`).toEqual(without(players, [...faces, ...unknown]));
      // From what the player's device holds, the rule takes away no entry of these kinds but the items nobody knows (and
      // the patch on one), which the database never sends it (private.items_open_in).
      const kinds = new Set(player.asPlayers.map(({ kind }) => kind));
      const kept = byId(player.asPlayers);
      const takenAway = Object.keys(byId(player.entries.filter(({ kind }) => kinds.has(kind)))).filter((id) => !(id in kept));
      expect([`item ${CROWN.id}`, ...faces, 'patch crown-mark'],`what is left out (${ctx.side})`).toEqual(expect.arrayContaining(takenAway));
      // (The rules' list of categories is every player's, so "Rings of power" is no secret here.)
      expect(leaksIn(readText(gm.asPlayers), [...SECRETS.heronFever, 'stilled heron', HIDDEN_TRAIT, 'heron king', NOT_HELD]), `no secret in them (${ctx.side})`).toEqual([]);
    },
  },
];
