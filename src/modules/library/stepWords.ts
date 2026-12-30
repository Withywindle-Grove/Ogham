// The book's own words on a step of character creation (#2492; 07, "The words of a creation step"). Three marks a pack
// writes on a rule it already carries, so that no words stand in it twice:
//   `step`          the creation step the words stand on;
//   `choice`        the choice of that step they belong to (a method's id, an alignment's name);
//   `optionalRule`  the optional rule, or rules, they are the text of: a step shows them only while every one is on. It is
//                   not `option`, which takes the entry itself away: the GM reads the rule while it is off.
// They stand on an entry of a GM reference panel, or on one `lead` block inside a longer text (a class's ability): then
// that paragraph alone is read, under its lead. `stepWords` is the one reader for every step: it gives the panels' marked
// words; `markedWords` reads any other piece of a pack that carries a text. Neither reads a panel that is the GM's alone, for
// the GM either (hard rule 5: a player's page and the GM's are the same). Pure; how the words are drawn is the screen's.
import { panelClosed, panelEntries, panelsOf, entryOf, type ChapterSection } from './gearRules.ts';
import { plainTrimmed } from './linkMarks.ts';
import { optionSpecOn, type Choices } from './optionGate.ts';
import { isRuleTextBlocks } from './ruleText.ts';
import type { CampaignSetting } from './settingInPlay.ts';

/** One marked piece: a section of one entry, as the open book reads it (`sectionWords`). */
export interface StepSection extends ChapterSection {
  packId: string;
  /** The choice of the step it belongs to; left out for words of the step itself. */
  choice?: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** A choice is an id, or a name as the setting writes it (an alignment's): capitals and the space round it do not count. */
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Whether every optional rule a piece names is on. One that names none it can read, or one the campaign lacks, is off. */
function rulesOn(piece: Record<string, unknown>, choices: Choices): boolean {
  if (piece.optionalRule === undefined) return true;
  const named = Array.isArray(piece.optionalRule) ? piece.optionalRule : [piece.optionalRule];
  return named.length > 0 && named.every((rule) => words(rule) !== '' && optionSpecOn(rule, choices));
}

/** A lead as a name: its words, without the stop that ends it in the text. */
export const leadName = (lead: unknown) => plainTrimmed(lead).replace(/[.:]$/, '');

/** Where a piece stands: its key, its pack, and the name of what holds it, for words with no heading of their own. */
export interface PieceAt {
  key: string;
  packId: string;
  title: string;
}

/**
 * The words of one piece of a pack that a step shows: the whole piece where it carries the mark, else each marked `lead`
 * block of its text. Its heading is its `heading`, or its `name` (an ability); its text its `text`, or its `note`.
 */
export function markedWords(piece: Record<string, unknown>, step: string, choices: Choices, at: PieceAt): StepSection[] {
  if (!rulesOn(piece, choices)) return [];
  const section = (key: string, marks: Record<string, unknown>, heading: string, text: unknown): StepSection[] => {
    const said = entryOf(key, heading || null, text, piece.source, text === raw ? piece.tableId : undefined);
    const choice = words(marks.choice);
    return said ? [{ key, packId: at.packId, title: heading || at.title, chapter: null, gmOnly: false, ...(choice ? { choice } : {}), entries: [said] }] : [];
  };
  const raw = piece.text ?? piece.note;
  if (words(piece.step) === step) return section(at.key, piece, plainTrimmed(piece.heading ?? piece.name), raw);
  if (!isRuleTextBlocks(raw)) return [];
  return raw.blocks.flatMap((block, i) =>
    isRecord(block) && block.lead !== undefined && words(block.step) === step && rulesOn(block, choices) ? section(`${at.key}.${i}`, block, leadName(block.lead), { blocks: [block] }) : [],
  );
}

/** The marked words of a class's or a kindred's own abilities, in the pack's order (First spells, #2501). */
export function abilityWords(entry: { packEntryId: string; packId?: string; name: string; data: Record<string, unknown> }, step: string, choices: Choices): StepSection[] {
  const packId = entry.packId ?? '';
  const abilities = Array.isArray(entry.data.abilities) ? entry.data.abilities.filter(isRecord) : [];
  return abilities.flatMap((ability, i) => markedWords(ability, step, choices, { key: `${packId}:${entry.packEntryId}:${i}`, packId, title: entry.name }));
}

/** Every word of the packs' panels that stands on a step, in the packs' order: the first pack's panels, then the next's. */
export function stepWords(setting: Pick<CampaignSetting, 'all' | 'choices'>, step: string): StepSection[] {
  const packs = [...new Set(setting.all.map((e) => e.packId))];
  return packs.flatMap((packId) =>
    panelsOf(setting.all.filter((e) => e.packId === packId), 'gear')
      .filter((panel) => !panelClosed(panel))
      .flatMap((panel) =>
        panelEntries(panel).flatMap((entry, i) =>
          markedWords(entry, step, setting.choices, { key: `${packId}:${panel.key}:${i}`, packId, title: plainTrimmed(panel.data.title ?? panel.data.name) }),
        ),
      ),
  );
}

/** A step whose choices the book describes: its own words first, each choice's, then every other rule of the page. */
export interface StepPage {
  /** The page's first words that belong to no choice: they give the step its title and its line. Null: none. */
  intro: StepSection | null;
  /** A choice's words, in the pack's order; none for a choice the page does not name. */
  of: (choice: string) => StepSection[];
  /** The rest: the book's rules beside the choices, each behind a tap. */
  rules: StepSection[];
}

/**
 * The book's page on a step with these choices, or null: the step then stands as it does without the marks. One pack's
 * page, never two mixed: the pack that has the choices (`packId`), else the first whose words name one of them.
 */
export function stepPage(sections: readonly StepSection[], choices: readonly string[], packId?: string): StepPage | null {
  const of = (choice: string) => (s: StepSection) => s.choice !== undefined && same(s.choice, choice);
  const from = [packId, ...sections.map((s) => s.packId)].find((id) => sections.some((s) => s.packId === id && choices.some((c) => of(c)(s))));
  const own = sections.filter((s) => s.packId === from);
  if (own.length === 0) return null;
  const free = own.filter((s) => s.choice === undefined);
  return { intro: free[0] ?? null, of: (choice) => own.filter(of(choice)), rules: free.slice(1) };
}

/** The book's rules on a step with no choices (Adjust scores): one pack's, `packId`'s (the pack whose rule it is), else the top one's. */
export function stepRules(sections: readonly StepSection[], packId = sections.at(-1)?.packId): StepSection[] {
  return sections.filter((s) => s.packId === packId);
}

/** The pack whose rules set says this, as the packs stack: the last one in force. */
export const packSaying = (setting: Pick<CampaignSetting, 'rulesSetsByPack'>, key: string): string | undefined => setting.rulesSetsByPack?.findLast((s) => !s.optionOff && s.rules[key] !== undefined)?.packId;
