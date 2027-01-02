// What a printed sheet says of a character (PRS4 of docs/specs/print-sheets.md; prs-4; hard rule 5): the character as its
// player reads it, also when the GM prints. Three steps:
//   1. `loadPrintReads` asks for what the Player, Pack and Magic tabs ask for, as the person who prints.
//   2. `asItsPlayerReads` names each thing that goes on. What it does not name has no way onto the paper: a status, a
//      true time left, a thing's true kind, a GM's note, a hidden field, a hidden part of the setting.
//   3. `printedCharacter` turns that into words, each from the function that the app's own screens use.
// src/testing/scenarios/printedSheet.scenario.ts prints one character as the GM and as its player and compares the two.
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { type EncumbranceMode, encumbranceModeOf } from '../core/campaignSettings.ts';
import { loadCharacterSheet, type SheetCharacter } from '../core/characterSheet.ts';
import { loadCompanies } from '../core/companies.ts';
import { loadOpenNotesAbout } from '../core/notes.ts';
import type { Db } from '../core/supabase.ts';
import { advancementOf } from '../modules/characters/advancement.ts';
import { traitsOf } from '../modules/characters/bonuses.ts';
import { abilityKeys, raceAsPlayed } from '../modules/characters/creation.ts';
import { languageList } from '../modules/characters/creationGuide.ts';
import { type FieldDefinition, loadFieldDefinitions } from '../modules/characters/fields.ts';
import type { CarriedThing, PrintedCharacter, ThingKind } from '../modules/characters/filledPages.ts';
import { stillAPlayer } from '../modules/characters/giving.ts';
import { languageEntries } from '../modules/characters/listEntries.ts';
import { classLiteracyAt, isLiteracyFill } from '../modules/characters/literacy.ts';
import { magicOf } from '../modules/characters/magic.ts';
import { readySpells } from '../modules/characters/magicState.ts';
import { reversedForm } from '../modules/characters/magicTabView.ts';
import { columnFigure, columnKinds, scoreModifier } from '../modules/characters/modifierColumns.ts';
import { movementOf } from '../modules/characters/movement.ts';
import { acShown, combatFields, everySkill, savesOf, skillsOf } from '../modules/characters/play.ts';
import { typedFigureOf } from '../modules/characters/savedFigures.ts';
import { type CharacterPlay, loadCharacterPlay, slotsOf } from '../modules/characters/playState.ts';
import { attackFigures, nextLevelXp } from '../modules/characters/sheetCombat.ts';
import { spellsKnown } from '../modules/characters/spellBook.ts';
import { classAsCast } from '../modules/characters/spellListPick.ts';
import { traitGroups } from '../modules/characters/traitChips.ts';
import { layoutHints, pickedTraitAbilities, traitListsOf, traitLookup, traitSteps } from '../modules/characters/traitLists.ts';
import { type CharacterLight, lightState, loadClockNow, loadLight } from '../modules/expedition/lightPlay.ts';
import { loadInventoryAsShown } from '../modules/expedition/magicItemRows.ts';
import { tableEntriesOf } from '../modules/expedition/placeRules.ts';
import { characterLoad, readCarried } from '../modules/inventory/carriedReading.ts';
import { isTreasure, loadSpeed } from '../modules/inventory/encumbrance.ts';
import { isWeaponCategory } from '../modules/inventory/equipWarnings.ts';
import { type InventoryLine, loadInventorySettings } from '../modules/inventory/inventory.ts';
import { carrierLines, isContainer, isTiny, rowWeight, shownName, sparkShown, wornText } from '../modules/inventory/packView.ts';
import { asPlayerSees } from '../modules/inventory/playerFace.ts';
import { type Coins, readPurse } from '../modules/inventory/purse.ts';
import { readTreasureSwitch, type TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import { loadKnownItems } from '../modules/library/campaignPacks.ts';
import { plainLinks, playersWords } from '../modules/library/linkMarks.ts';
import { entriesInPlay, fieldsInPlay, fieldsOffFor, optionSpecOn } from '../modules/library/optionGate.ts';
import { entriesAsPlayersRead } from '../modules/library/playersEntries.ts';
import { boxesInForce, type PrintedBox, type PrintedSheet, readPrintedSheet } from '../modules/library/printedSheet.ts';
import { type CampaignSetting, settingInPlay } from '../modules/library/settingInPlay.ts';
import { entryByRef, idsOfRef } from '../modules/library/stack.ts';
import { loadCampaignPacksAndEntries, type PacksAndEntries } from './campaignSetting.ts';
import { acStyleOf, attackStyleOption, characterFigures, scoresOf, titleOf } from './fromSetting.ts';
import { traitWords } from './traitWords.ts';
import { campaignChoices } from './weaponSetup.ts';
import { wornGearOf } from './wornGear.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What the app read of a character, as the person who prints may read it: the GM's rows hold what the GM knows. */
export interface PrintReads {
  character: SheetCharacter;
  fieldDefs: FieldDefinition[];
  company: string;
  rules: Pick<PacksAndEntries, 'packs' | 'entries'>;
  knownItems: ReadonlySet<string>;
  /** Read by a player: the database has kept back what is hidden. False for the GM. */
  asPlayer: boolean;
  settings: Record<string, unknown> | null;
  play: CharacterPlay;
  lines: InventoryLine[];
  mode: EncumbranceMode;
  treasureSwitch: TreasureSwitch;
  purse: Coins | null;
  light: CharacterLight | null;
  clock: number;
  /** Already those that everyone reads (loadOpenNotesAbout). */
  notes: string[];
}

/** Everything that the printed sheet is made from, or null when a part of it could not be read. */
export async function loadPrintReads(db: Db, userId: string, characterId: string): Promise<PrintReads | null> {
  const character = await loadCharacterSheet(db, characterId, true);
  if (!character) return null;
  const { campaignId, companyId } = character;
  const [fieldDefs, companies, rules, knownItems, settings, play, inventory, packSettings, treasureSwitch, purse, light, clock, notes, asPlayer] = await Promise.all([
    loadFieldDefinitions(db, campaignId),
    loadCompanies(db, campaignId),
    loadCampaignPacksAndEntries(db, userId, campaignId),
    loadKnownItems(db, campaignId),
    loadCampaignSettings(db, campaignId),
    loadCharacterPlay(db, characterId),
    loadInventoryAsShown(db, campaignId),
    loadInventorySettings(db, campaignId),
    readTreasureSwitch(db, characterId),
    readPurse(db, campaignId, characterId),
    loadLight(db, characterId),
    loadClockNow(db, campaignId),
    loadOpenNotesAbout(db, campaignId, characterId),
    stillAPlayer(db, campaignId, userId),
  ]);
  if (!fieldDefs || !companies || !rules || !knownItems || !settings || !play || !inventory || !packSettings || treasureSwitch === 'error' || purse === 'error' || light === 'error' || clock === null || !notes || asPlayer === null) return null;
  const company = companies.find(({ id }) => id === companyId)?.name ?? '';
  return { character, fieldDefs, company, rules, knownItems, asPlayer, settings, play, lines: inventory.lines, mode: packSettings.mode, treasureSwitch, purse, light, clock, notes };
}

/** The character as its player reads it: what the paper may say, and nothing else. */
export interface PlayersCharacter {
  character: Pick<SheetCharacter, 'id' | 'name' | 'level' | 'hpCurrent' | 'hpMax' | 'classRef' | 'raceRef' | 'creation' | 'expertise' | 'xp' | 'spellBook' | 'editedFields' | 'portraitAssetId'> & { fields: Record<string, unknown> };
  fieldDefs: FieldDefinition[];
  company: string;
  setting: CampaignSetting;
  play: Pick<CharacterPlay, 'prepared' | 'spellsCast' | 'acOverride'>;
  lines: InventoryLine[];
  mode: EncumbranceMode;
  treasureSwitch: TreasureSwitch;
  purse: Coins | null;
  /** The thing whose light burns now. */
  litLineId: string | null;
  notes: string[];
}

/** The list of what goes on to the paper. Add to it only what the character's own player reads in the app. */
export function asItsPlayerReads(reads: PrintReads): PlayersCharacter {
  const { character, play, light } = reads;
  const setting = settingInPlay(reads.rules.packs, entriesAsPlayersRead(reads.rules.entries, reads.knownItems, reads.asPlayer), reads.settings);
  // A field that is hidden, or whose choice is off, is not there; nor is a value that no field shows.
  const fieldDefs = fieldsInPlay(reads.fieldDefs, fieldsOffFor(setting, character)).filter((field) => !field.hidden);
  const fields = isRecord(character.fields) ? character.fields : {};
  return {
    character: {
      id: character.id,
      name: character.name,
      level: character.level,
      hpCurrent: character.hpCurrent,
      hpMax: character.hpMax,
      classRef: character.classRef,
      raceRef: character.raceRef,
      creation: character.creation,
      expertise: character.expertise,
      xp: character.xp ?? null,
      spellBook: character.spellBook,
      editedFields: character.editedFields ?? [],
      portraitAssetId: character.portraitAssetId,
      // A name picked from the setting is kept as the pack wrote it: in plain words it is still the setting's name
      // (#2718). Not so for a name with a broken link round one that players may open: that one prints as it is kept, without the id.
      fields: Object.fromEntries(fieldDefs.flatMap(({ key }) => (Object.hasOwn(fields, key) ? [[key, typeof fields[key] === 'string' ? playersWords(fields[key], { name: true }) : fields[key]]] : []))),
    },
    fieldDefs,
    company: reads.company,
    setting,
    play: { prepared: play.prepared, spellsCast: play.spellsCast, acOverride: play.acOverride },
    // The kind first: a thing not identified goes into the boxes by the kind that its player sees.
    lines: reads.lines.filter((line) => line.actorId === character.id).map(asPlayerSees),
    mode: reads.mode,
    treasureSwitch: reads.treasureSwitch,
    purse: reads.purse,
    litLineId: ['lit', 'low'].includes(lightState(light, reads.clock)) ? light!.lineId : null,
    notes: [...reads.notes, ...(character.notes.trim() ? [character.notes] : [])],
  };
}

/**
 * The sheet that a character of the campaign is printed on, and the pack that its pages are in: the setting's own, and
 * another pack's only when the setting has none. Null when no pack in play has one.
 */
export function printedSheetOf(setting: Pick<CampaignSetting, 'all' | 'packs'>): { packId: string; sheet: PrintedSheet } | null {
  const found = entriesInPlay(setting.all).flatMap(({ kind, packId, data }) => {
    const sheet = kind === 'fieldTemplate' && (data.appliesTo ?? 'pc') === 'pc' ? readPrintedSheet(data) : null;
    return sheet ? [{ packId, sheet }] : [];
  });
  const own = new Set(setting.packs.filter((pack) => pack.kind === 'setting' && !pack.prefers && !pack.requires?.length).map(({ packId }) => packId));
  return found.find(({ packId }) => own.has(packId)) ?? found[0] ?? null;
}

/** That sheet's boxes that count with the campaign's choices and its way of counting load (`settings`); null with no sheet. */
export function printedBoxesInPlay(setting: CampaignSetting, settings: unknown): PrintedBox[] | null {
  const found = printedSheetOf(setting);
  return found && boxesInForce(found.sheet, encumbranceModeOf(settings), (option) => optionSpecOn(option, campaignChoices(setting)));
}

/** The words of a printed sheet's boxes. Each figure is the one that the app shows; the function is named beside it. */
export function printedCharacter({ character, fieldDefs, company, setting, play, lines, mode, treasureSwitch, purse, litLineId, notes }: PlayersCharacter): PrintedCharacter {
  const { rulesSets } = setting;
  const { level, fields } = character;
  const figures = characterFigures(setting, character, fieldDefs);
  const { filled, klass, race, values } = figures;
  const scores = scoresOf(setting, fields, character.creation);
  const shortName = (key: string) => figures.abilityName(key).short;
  const said: Record<string, string> = {};
  /** A figure with a value; a dash is the app's word for none. */
  const say = (show: string, value: string | number | null | undefined) => {
    const words = String(value ?? '').trim();
    if (words && words !== '—') said[show] = words;
  };
  const number = (value: number | null | undefined) => (typeof value === 'number' ? value.toLocaleString('en') : null);

  // The layout's own fields first, so that a field never takes the place of one of the app's words.
  const listName = traitLookup(traitListsOf(setting.all));
  for (const field of fieldDefs) {
    const value = values[field.key];
    say(field.key, typeof value === 'boolean' ? (value ? 'Yes' : '') : value === null || value === undefined ? '' : (listName(field, String(value)) ?? String(value)));
  }

  say('name', character.name);
  say('class', figures.className);
  say('race', figures.shownRace);
  say('title', titleOf(figures));
  say('company', company);
  say('level', level);
  say('hp', character.hpCurrent);
  say('hpMax', character.hpMax);

  const kinds = columnKinds(rulesSets);
  const ownLiteracy = classLiteracyAt(klass, level);
  for (const key of abilityKeys(rulesSets)) {
    say(`scores.${key}`, scores[key]);
    const row = filled[`abilityModifiers.${key}`];
    say(`abilityModifiers.${key}`, scores[key] === undefined ? '' : scoreModifier(rulesSets, row)?.shown);
    for (const [column, value] of Object.entries(isRecord(row) ? row : {})) {
      if (column !== 'range') say(`abilityModifiers.${key}.${column}`, columnFigure(value, kinds[column]));
    }
    // The class's own literacy, whatever the score or with none set, for each score whose table gives a literacy.
    if (ownLiteracy && rulesSets.some(({ abilityModifiers: tables }) => isRecord(tables) && Array.isArray(tables[key]) && tables[key].some((line) => isRecord(line) && 'literacy' in line))) say(`abilityModifiers.${key}.literacy`, ownLiteracy);
  }
  // A literacy that the layout has a field for reads as that field does on the sheet: a word typed by hand stays.
  for (const { key, fill } of fieldDefs) if (fill && isLiteracyFill(fill)) say(fill.trim(), String(values[key] ?? ''));
  for (const { key, value } of savesOf(filled, rulesSets, figures.notes, figures.typed)) say(`saves.${key}`, value);

  // The fight: armour class and attack as the Player tab's two tiles (acShown, attackFigures).
  const combat = combatFields(fieldDefs);
  const acValue = combat.ac && values[combat.ac.key] !== undefined && values[combat.ac.key] !== '' ? String(values[combat.ac.key]) : null;
  const worn = wornGearOf(lines.filter((line) => line.equipped), setting);
  say('ac', acShown(acValue, figures.ac(worn), play.acOverride));
  say('acUnarmoured', acShown(null, figures.ac([])));
  const attack = attackFigures({
    filled,
    direction: figures.acDirectionStated,
    rulesSets,
    chosenStyle: acStyleOf(setting),
    fieldLabel: null,
    typed: typedFigureOf(combat.attack, fields, figures.byRules),
    shortName,
    klassName: figures.className,
    level,
    styleOption: attackStyleOption(setting),
  });
  say('attack', attack.value);
  for (const { ac, roll } of attack.toHit ?? []) say(`attackAgainst.${ac}`, roll);

  // Experience: advancementOf, and the level table that its bar reads.
  const { xpTable } = figures.explaining;
  const advancement = advancementOf({ xp: character.xp ?? null, level, xpTable, klass, rulesSets, scores, shortName, title: filled.title, xpBonuses: figures.xpBonuses });
  say('xp', number(character.xp));
  say('xpNext', number(nextLevelXp(level, xpTable)));
  say('xpBonus', advancement.experience?.value);

  // The things, the load and the speed: the Pack tab's functions.
  const { encumbrance } = setting;
  const { load } = readCarried({ campaign: characterLoad(encumbrance, mode, character.id, treasureSwitch), lines, carrierId: character.id, purse, scores: character });
  if (load.mode !== 'none') {
    say('load', number(load.load));
    say('coinLoad', number(load.coins ?? 0));
  }
  for (const [coin, count] of Object.entries(purse ?? {})) say(`coin.${coin}`, number(count));
  const movement = movementOf({
    rulesSets,
    race,
    raceName: figures.raceName,
    filled,
    load: loadSpeed(load),
    fields: fieldDefs.filter((field) => /^movement(\.|$)/.test(field.fill?.trim() ?? '')),
    typed: fields,
    edited: character.editedFields ?? [],
  });
  // The number alone, as the speed has it: the page has the unit beside the box.
  for (const { key, value, unit } of [...movement.more, ...movement.rows]) say(key, unit ? value.slice(0, -unit.length) : value);

  // The skills: one list, and each skill's number for a box of its own ("2" of "2-in-6").
  const skills = skillsOf(filled, klass, figures.skillTargets, rulesSets, { race, raceRef: figures.chanceRaceRef, bests: figures.bests, typed: figures.typed, traits: figures.skillTraits });
  for (const { code, shown } of everySkill(skills)) say(`skills.${code}`, /\d+%?/.exec(shown)?.[0] ?? shown);

  const steps = traitSteps(fieldDefs, traitListsOf(setting.all), { layout: layoutHints(setting.all), raceId: idsOfRef(setting.all, 'race', character.raceRef), choices: campaignChoices(setting) });
  // A table that a trait names by its id: the pack's own first, then another pack's.
  const tablesIn = (kind: 'race' | 'class', ref: string | null) => tableEntriesOf(setting.all, entryByRef(setting.all, kind, ref)?.packId ?? null);
  const isOff = (id: string) => !!entryByRef(setting.all, 'table', id)?.optionOff;
  const [kindredTables, classTables] = [tablesIn('race', character.raceRef), tablesIn('class', character.classRef)];
  const traits = [
    // The traits that the character has at its level, in the full sheet's order.
    ...traitGroups(traitsOf(race, klass), { level, race, klass, raceTitle: '', classTitle: '' }).flatMap(({ chips }) => chips.filter((chip) => chip.laterLevel === null).map(({ trait }) => traitWords(trait, trait.from === 'kindred' ? kindredTables : classTables, isOff))),
    ...pickedTraitAbilities(steps, fields).map(({ name, note }) => ({ name, text: plainLinks(note) })),
  ];

  const languagesField = fieldDefs.find((field) => field.key.toLowerCase() === 'languages');
  const words = { all: setting.all, rulesSets, packName: () => '', scores, label: shortName, raceRef: character.raceRef, classRef: character.classRef };
  const languages = languagesField ? languageList(values[languagesField.key]).map((name) => languageEntries(words, languagesField.key, name)[0]?.name ?? name) : [];

  return { name: character.name, figures: said, skills: skills.map(({ code, name, shown }) => ({ code, name, roll: shown })), traits, languages, ...spellsOf(character, setting, play, slotsOf(filled)), notes, things: thingsOf(lines, character.id, setting, mode, litLineId), loadBy: mode };
}

/** The spells in the book, and those ready now: the ones cast today are used up. As the Magic section names them (magicOf). */
function spellsOf(character: PlayersCharacter['character'], setting: CampaignSetting, play: PlayersCharacter['play'], slots: number[]): Pick<PrintedCharacter, 'spells' | 'spellsReady'> {
  const classEntry = entryByRef(setting.all, 'class', character.classRef) ?? null;
  const magic = magicOf({
    klass: classAsCast(classEntry, character.creation),
    race: raceAsPlayed(entryByRef(setting.all, 'race', character.raceRef) ?? null, classEntry),
    level: character.level,
    book: spellsKnown(character.spellBook),
    prepared: play.prepared,
    slots,
    spells: setting.all.filter((e) => e.kind === 'spell'),
    lists: entriesInPlay(setting.all).filter((e) => e.kind === 'spellList'),
  });
  const tabs = magic?.tabs ?? [];
  const prepared = tabs.find((tab) => tab.id === 'prepared')?.rows ?? [];
  const ready = readySpells(play).flatMap(({ spell, level, reversed, times, cast }) => {
    const row = prepared.find(({ key }) => key === `${level}:${spell}`);
    const data = entryByRef(setting.all, 'spell', spell)?.data;
    const name = (reversed && row && data ? reversedForm(data, row.keys).name : '') || row?.name;
    return name ? Array.from({ length: times - cast }, () => name) : [];
  });
  return { spells: tabs.filter((tab) => tab.id !== 'prepared').flatMap((tab) => tab.rows.map((row) => row.name)), spellsReady: ready };
}

/**
 * The things that count as carried (carrierLines: none that waits for the GM, no animal or vehicle), in the paper's order:
 * worn, in hand, loose, then each container with its contents after it; A to Z in each.
 */
function thingsOf(all: readonly InventoryLine[], characterId: string, setting: CampaignSetting, mode: EncumbranceMode, litLineId: string | null): CarriedThing[] {
  const { encumbrance } = setting;
  const lines = carrierLines(all, characterId, encumbrance).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id));
  const inBag = (line: InventoryLine) => !line.equipped && lines.some((bag) => bag.id === line.containerLineId);
  /** A thing and, for a container, what is in it. `seen`: a bag in itself, which the app never makes, ends there. */
  const withContents = (line: InventoryLine, seen: readonly string[] = []): InventoryLine[] =>
    seen.includes(line.id) ? [] : [line, ...lines.filter((inside) => !inside.equipped && inside.containerLineId === line.id).flatMap((inside) => withContents(inside, [...seen, line.id]))];
  const worn = [...lines.filter((line) => wornText(line) === 'Worn'), ...lines.filter((line) => wornText(line) === 'In hand')];
  const loose = lines.filter((line) => !line.equipped && !inBag(line));
  const stowed = [...loose.filter((line) => !isContainer(line)), ...loose.filter(isContainer).flatMap((bag) => withContents(bag)), ...worn.flatMap((bag) => withContents(bag).slice(1))];
  const thing = (line: InventoryLine, place: CarriedThing['place']): CarriedThing => {
    const tiny = isTiny(line, setting.tinyCategories ?? new Set());
    const kinds: [ThingKind, boolean][] = [
      ['magicItems', sparkShown(line, false)],
      ['treasure', isTreasure(line, encumbrance)],
      ['weapons', isWeaponCategory(line.category)],
    ];
    return {
      name: [`${shownName(line.name)}${line.qty > 1 ? ` × ${line.qty}` : ''}`, ...(wornText(line) === 'In hand' ? ['in hand'] : []), ...(line.id === litLineId ? ['lit'] : [])].join(', '),
      // The Pack row's words without their unit ("70 coins"): the sheet's column has its own heading.
      weight: rowWeight(line, mode, encumbrance, lines, { tiny }).weight.replace(/ (coins?|slots?)$/, ''),
      place,
      small: tiny,
      kinds: kinds.flatMap(([kind, is]) => (is ? [kind] : [])),
    };
  };
  return [...worn.map((line) => thing(line, 'worn')), ...stowed.map((line) => thing(line, 'stowed'))];
}
