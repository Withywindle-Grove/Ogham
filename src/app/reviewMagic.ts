// What the GM's approval card and the player's review say of a new character's armour class and its first spells
// (#2644; page 124, frames 5a, 5S; clw-9). The same words on both: what the class gave, what was picked, what was rolled,
// and what waits under To finish. The kindred's powers stand under their own list's name. Pure.
//   creationAcOf    the armour class with nothing worn, as the sheet works it out; null without one
//   magicParts      a part for the class's spells and one for each list beside them, from the step's plan and the book
//   creationMagicOf the same for a stored character
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { classSpellList, creationLeft, knownOnTable, picksFromBook, powersOnly, spellIdNow, spellsStepTitle, type FirstSpellsPlan, type SpellChoice } from '../modules/characters/firstSpells.ts';
import { spellsKnown } from '../modules/characters/spellBook.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { ofKindByRef } from '../modules/library/stack.ts';
import { characterFigures } from './fromSetting.ts';
import { spellsStepName, stepPlan, type SpellsLeft } from './spellsLeft.ts';

/** One part: its heading, and its lines, each with its quiet words before (`lead`) and after (`why`). */
export interface MagicPart {
  id: 'spells' | 'powers' | 'kindred';
  title: string;
  lines: { text: string; lead?: string; why?: string }[];
}

const TO_FINISH = 'to finish';
const line = (lead: string, spells: readonly string[]) => (spells.length > 0 ? [{ lead, text: spells.join(', ') }] : []);
/** What is not done yet: "Not picked yet", or "Not all picked yet" once some are. */
const waits = (left: number, some: boolean, did: 'picked' | 'rolled') => (left > 0 ? [{ text: `Not ${some ? 'all ' : ''}${did} yet`, why: TO_FINISH }] : []);

/** `listName`: the spell list that a spell is on, for the kindred's powers; null for none. */
export function magicParts(plan: FirstSpellsPlan, book: readonly string[], { title, nameOf, listName }: { title: string; nameOf: (id: string) => string; listName: (id: string) => string | null }): MagicPart[] {
  const picks = picksFromBook(plan, book);
  const left = creationLeft(plan, picks);
  const names = (spells: readonly SpellChoice[]) => spells.map((s) => s.name);
  const rolledFrom = (from: 'class' | 'kindred') => plan.rolls.flatMap((g) => (g.from === from && !g.unreadable ? (g.rows.find((r) => r.key === picks.rolled[g.tableId])?.spells ?? []) : []));
  const onTable = knownOnTable(plan) !== null;
  const apart = plan.knownByList && !powersOnly(plan) && !!plan.cantrips;
  const learned = Object.values(picks.learned ?? {}).flat();

  // The powers known by level: with the class's spells, or under their own list's name beside first spells.
  const known = picks.cantrips.map(nameOf);
  const withRolls = onTable && !apart;

  const classRolled = rolledFrom('class');
  const kindredRolled = rolledFrom('kindred');
  const picked = [...[...picks.chosen, ...learned].map(nameOf), ...(apart || onTable ? [] : known)];
  const pickedLeft = left.spellsLeft + (apart || onTable ? 0 : left.cantripsLeft);
  const told = new Set([...plan.given, ...plan.kindredGiven, ...classRolled, ...kindredRolled].map((s) => s.id).concat(picks.chosen, learned, picks.cantrips));
  const classLines = [
    ...line('From the class', names(plan.given)),
    ...line('Picked', picked),
    ...waits(pickedLeft, picked.length > 0, 'picked'),
    // One line for all that is rolled, and one for all that waits for a roll.
    ...line('Rolled', [...names(classRolled), ...(withRolls ? known : [])]),
    ...waits(left.left.filter((g) => g.from === 'class').length + (withRolls ? left.cantripsLeft : 0), classRolled.length + (withRolls ? known.length : 0) > 0, 'rolled'),
    // A spell that no part of the step gives (a table that this person can't read, a pack changed since).
    ...line('In the book', book.filter((id) => !told.has(id)).map(nameOf)),
  ];
  const kindredSpell = [...plan.kindredGiven, ...plan.rolls.flatMap((g) => (g.from === 'kindred' && !g.unreadable ? g.rows.flatMap((r) => r.spells) : []))][0];
  const kindredLines = [
    ...line('From the kindred', names(plan.kindredGiven)),
    ...line('Rolled', names(kindredRolled)),
    ...waits(left.left.filter((g) => g.from === 'kindred').length, kindredRolled.length > 0, 'rolled'),
  ];
  const powerLines = apart ? [...line(onTable ? 'Rolled' : 'Picked', known), ...waits(left.cantripsLeft, known.length > 0, onTable ? 'rolled' : 'picked')] : [];
  const parts: MagicPart[] = [
    { id: 'spells', title, lines: classLines },
    { id: 'powers', title: plan.knownTitle, lines: powerLines },
    { id: 'kindred', title: (kindredSpell && listName(kindredSpell.id)) || 'Magic', lines: kindredLines },
  ];
  return parts.filter((p) => p.lines.length > 0);
}

/** The plan as the class alone names it: the kindred's powers have a heading of their own. */
const classAlone = (plan: FirstSpellsPlan): FirstSpellsPlan => (plan.fromKindred ? { ...plan, fromKindred: false, kindredGiven: [], rolls: plan.rolls.filter((g) => g.from === 'class'), magic: plan.knownByList || !!plan.word } : plan);

/** The parts for a character, from the plan of its creation step. */
export function magicOf(setting: CampaignSetting, plan: FirstSpellsPlan, spellBook: unknown): MagicPart[] {
  const spells = setting.all.filter((e) => e.kind === 'spell');
  const lists = setting.all.filter((e) => e.kind === 'spellList');
  return magicParts(
    plan,
    spellsKnown(spellBook).map((id) => spellIdNow(spells, id)),
    {
      title: spellsStepTitle(classAlone(plan), spellsStepName(setting)),
      nameOf: (id) => ofKindByRef(spells, 'spell', id)?.name ?? id,
      listName: (id) => lists.find((l) => [...classSpellList('', l.packEntryId, lists, spells).values()].some((ids) => ids.includes(id)))?.name ?? null,
    },
  );
}

/** The same for a stored character; none for one with no such step, or before the setting is read. */
export function creationMagicOf(setting: CampaignSetting | null, character: Omit<SpellsLeft, 'spellBook'> & { spellBook?: unknown }): MagicPart[] {
  const plan = setting && stepPlan(setting, character);
  return plan ? magicOf(setting, plan, character.spellBook) : [];
}

/** The armour class with nothing worn, in the campaign's style; null where the setting gives none. */
export function creationAcOf(setting: CampaignSetting | null, character: Parameters<typeof characterFigures>[1], fieldDefs: readonly FieldDefinition[]): number | null {
  return setting && character.classRef ? characterFigures(setting, character, fieldDefs).ac([]).value : null;
}
