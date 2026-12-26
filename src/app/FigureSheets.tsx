// The Player screen's and the full sheet's shared figure pieces (plan m5b-players-screens-standard B, D): the save tiles
// with their breakdown sheet, and a skill's breakdown sheet. One piece each, so the two screens show the same words
// (bq-2) and the landscape tablet can move them from the play column to the sheet beside it without a copy.
import { useState } from 'react';
import './FigureSheets.css';
import { skillLines, succeedsOn, type SkillRoll } from '../modules/characters/explain.ts';
import { saveGeneralRule, saveRules, type Save, type Skill } from '../modules/characters/play.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { CharacterFigures } from './fromSetting.ts';
import { savedFigure, saveReaders, typedSave } from './saveFigures.ts';
import { BreakdownSheet, type Working, type WorkingRow } from '../ui/BreakdownSheet.tsx';
import { saveAtTimesLine, saveOwnLine, savesLine, type RollLine } from '../modules/library/rolls.ts';
import { DieGlyph, RollRow } from '../ui/dice.tsx';
import { Breakdown, SaveRow, type AtTimesLine, type BreakdownRow } from '../ui/parts.tsx';
import type { SavePart, SaveWorking } from '../modules/characters/saveWorking.ts';

/** A roll line's parts as the Roll row and the sheet draw them: the glyph's die, the words. */
const drawn = (line: RollLine | null) => (line ? { die: line.sides, words: line.words } : null);

/**
 * A Save tile's at-times lines from its working (pp-24, row 3 of plans/dec-15-save-bonus.md): a line a condition, the
 * number to roll then and "vs" and the condition's words, heard "against" (two sources on one condition are already one
 * row, ruling 6). The pack's short word, where it gives one, is what the eye reads ("10 vs rot"); the tile is heard
 * with the whole words ("10 against marsh-rot fever"; pp-15). A bonus every save shares (`shared`) is on no tile
 * (pp-30's note 2).
 */
export const saveAtTimesLines = (working: SaveWorking): AtTimesLine[] =>
  working.atTimes.map((row) => ({ number: String(row.number), words: `vs ${row.short ?? row.condition}`, heard: `against ${row.condition}` }));

/** A number in the book's sign: "+2", "−1". */
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
const capital = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
/** A condition without its leading "vs" ("vs magic" → "magic"). */
const bare = (condition: string) => condition.replace(/^vs\.?\s+/i, '').trim();

/** A part in the book's sign and who gives it: "+2 from Bog folk", "+2 more from Bog folk", "+1" for the rules set's own. */
function partWords(part: SavePart): string {
  const from = part.from ?? (part.kind === 'kindred' ? 'your kindred' : part.kind === 'class' ? 'your class' : null);
  return `${signed(part.bonus)}${part.more ? ' more' : ''}${from ? ` from ${from}` : ''}`;
}

/**
 * A save's sheet from its working (pp-30; row 7 of plans/dec-15-save-bonus.md, its rulings 1, 6 and 11; frames 42-26
 * and 42-25): a roll line a condition at times on this save ("Vs venom: 11 or higher succeeds."; none for the bonus every
 * save shares), and the working rows. Counted: the class's number at this level (none for a character with no class,
 * ruling 11), then a row a counted bonus with the number it gives. Only at times: a row a condition, its sources in one
 * row (ruling 6), then each bonus every save shares, each with the number to roll then. A row the stop held back carries
 * "no lower than 1" (or "no higher than 20"). Nothing changes the number: no rows at all, so no Modifiers. Words only:
 * every number is the working's.
 */
export function saveSheetOf(working: SaveWorking, level: number | null): { rolls: { die: RollLine['sides']; words: string }[]; working: Working } {
  const lowers = working.pass === 'atOrOver';
  // Held at the easy stop: no lower (where high rolls succeed); held at the hard stop: the other way.
  const quiet = (held: number | null) => (held === null ? null : (held === working.stops.easy) === lowers ? `no lower than ${held}` : `no higher than ${held}`);
  const atTimes: WorkingRow[] = [
    ...working.atTimes.map((r) => ({ words: `Vs ${r.condition}: ${r.parts.map(partWords).join(', ')}`, number: r.number, quiet: quiet(r.held) })),
    ...working.shared.map((r) => ({ words: `${r.appliesWhen ? `Vs ${bare(r.appliesWhen)}` : capital(r.name)}: ${r.parts.map(partWords).join(', ')}`, number: r.number, quiet: quiet(r.held) })),
  ];
  const changed = working.counted.length > 0 || atTimes.length > 0;
  const classRow: WorkingRow[] =
    changed && working.hasClass ? [{ words: `${working.className ?? 'Your class'}${level !== null ? ` at level ${level}` : ''}`, number: working.base }] : [];
  return {
    rolls: working.atTimes.map((r) => {
      const line = saveAtTimesLine(working, r.condition, r.number);
      return { die: line.sides, words: line.words };
    }),
    working: {
      counted: [...classRow, ...working.counted.map((r) => ({ words: partWords(r), number: r.number, quiet: quiet(r.held) }))],
      atTimes,
    },
  };
}

/** What a save's sheet reads beside the save (pp-30): the rule's lines, the rules sets, the source, the level, and the save's Modifiers lines and working. */
export interface SaveSheetInput {
  rules: string[];
  /** The rule's lines on a sheet with a working (pp-30): a save modifier is a row there, so it is not said again here. */
  workedRules?: string[];
  /** The character's level, for the class's row ("Lantern Warden at level 3"). */
  level?: number | null;
  /** The class's name, for the setting's figure under one typed in Edit (#1846). */
  className?: string | null;
  /** The campaign's rules sets as the options leave them, lowest first: the roll lines are built from them. */
  rulesSets: readonly Record<string, unknown>[];
  source: string | null;
  /** What changes a save, one line each ("Spell ward: +1 from Lore."), for a save with no working (pp-30). */
  modifiers?: (save: Save) => readonly string[];
  /** A save's working (saveWorking.ts), the one counting; null where nothing can be counted. */
  working?: (save: Save) => SaveWorking | null;
}

/**
 * A figure typed in Edit over the setting's (#1846; 99-P35, Q21): what is typed, then quietly the setting's own and where
 * it comes from. `given` null: the setting gives none, so what is typed stands alone.
 */
export const typedRows = (typed: string, given: { from: string; value: string } | null): BreakdownRow[] => [
  { label: 'Typed in Edit', value: typed, typed: 'over' },
  ...(given ? [{ label: given.from, value: given.value, typed: 'given' as const }] : []),
];

/** Whose figure the setting's is: "Lantern Warden, level 3". */
export const classAtLevel = (className: string | null, level: number | null) => `${className ?? 'Your class'}${level === null ? '' : `, level ${level}`}`;

/**
 * One save's breakdown sheet (sv-2; pp-30), as its Save tile opens it: the save's name and its number large in the
 * head, the pack's note, its roll line with its own number, the working's rows (or the Modifiers lines), the rule's
 * lines and the source. The Save tiles open it, and the Magic tab's Spell save ⓘ opens it for the save against spells
 * (84-R1, `magic-bento-18-dec`), so both say the same.
 */
export function SaveSheet({
  save,
  rules,
  workedRules = rules,
  rulesSets,
  source,
  level = null,
  className = null,
  modifiers = () => [],
  working = () => null,
  onClose,
}: SaveSheetInput & { save: Save; onClose: () => void }) {
  const worked = working(save);
  const value = savedFigure(save, working);
  const rolled = drawn(saveOwnLine(rulesSets, value));
  // With a working, the sheet's rows are its (pp-30); without one, the built Modifiers lines (saveModifierLines).
  const sheet = worked ? saveSheetOf(worked, level) : null;
  // Typed in Edit (#1846): the figure stands as typed, as a typed armour class does, so no bonus is counted onto it. The
  // class's figure is under it, then each bonus that the setting's counts.
  const typed = typedSave(save, working);
  const rows: BreakdownRow[] = typed
    ? [
        ...typedRows(value, typed.given === null ? null : { from: classAtLevel(className, level), value: worked ? String(worked.base) : typed.given }),
        ...(worked?.counted ?? []).map((r) => ({ label: partWords(r), value: String(r.number), typed: 'given' as const })),
      ]
    : [];
  const openRules = sheet ? workedRules : rules;
  return (
    <BreakdownSheet
      title={save.name}
      figure={value}
      figureHead
      lead={save.note}
      roll={rolled}
      {...(typed ? { rows } : sheet ? { moreRolls: sheet.rolls, working: sheet.working } : { modifiers: modifiers(save) })}
      rule={openRules}
      {...(openRules.length === 0 && !rolled ? { ending: "Your setting doesn't say how saves are rolled. Ask your GM." } : {})}
      source={source}
      onClose={onClose}
    />
  );
}

/**
 * The inputs of a save's sheet for one character (pp-30), read once for the Player tab's Save tiles and the Magic tab's
 * Spell save, so the two never disagree: the rule's lines (the general rule apart where the Saves line's ⓘ says it,
 * l5b-6), the class's pack as the source, each save's Modifiers lines and its working.
 */
export function saveSheetInput(
  setting: CampaignSetting,
  character: { level: number; fields: unknown; creation: unknown; classRef: string | null },
  figures: Pick<CharacterFigures, 'filled' | 'race' | 'raceName' | 'klass' | 'className' | 'abilityName' | 'pickedTraits'>,
): Required<SaveSheetInput> {
  const rulesSets = setting.rulesSets;
  const ruleApart = savesGeneralRule(rulesSets) !== null;
  const klass = entryByRef(setting.all, 'class', character.classRef);
  const pack = klass ? setting.packs.find((p) => p.packId === klass.packId) : undefined;
  return {
    rules: saveRules(rulesSets, { scoresApart: true, ruleApart }),
    // A save with a working shows each save modifier as a row (pp-30), so its rule's lines leave them out.
    workedRules: saveRules(rulesSets, { ruleApart, modifiersApart: true }),
    level: character.level,
    className: figures.className,
    rulesSets,
    source: (pack ? (pack.shortName ?? pack.name) : '') || null,
    // The Modifiers lines, and the counted figure with its at-times lines (pp-24): the one counting.
    ...saveReaders(setting, character, figures),
  };
}

/**
 * Five named tiles (the Save tile), the pack's short names, and under them the Saves line (sv-1, plan
 * dec-player-figure-sheet piece 4: the d20 glyph and "Roll d20: your save's number or higher succeeds.", built from the
 * rules set's `rolls.save`, pf-20, library/rolls.ts; none when the rules carry no roll for saves). A tap opens the
 * save's sheet (`SaveSheet`; sv-2, sv-2a, sv-2b; piece 3, mockup 14 frames P7, P7b). No class-and-level line and no
 * section about the character (sv-2a; the lead's ruling on ⚑ 1). With a save's working (`working`, saveWorking.ts;
 * pp-24): the tile's figure is the counted number, with its at-times lines under it, and the sheet takes the same
 * number, so tile and sheet never disagree.
 */
export function SaveTiles({
  saves,
  lineInHeading = false,
  across,
  ...sheetInput
}: SaveSheetInput & {
  saves: Save[];
  /** How many stand in a row at most (`SaveRow`); left out, five. */
  across?: number;
  /** The Saves heading's row carries the line (sv-3, `RuleHeading`), so it isn't drawn again under the tiles. */
  lineInHeading?: boolean;
}) {
  const [openKey, setOpen] = useState<string | null>(null);
  const working = sheetInput.working ?? (() => null);
  // The counted figure and its at-times lines, read from the working; the save as before where there is none.
  // One typed in Edit has the setting's figure under it in their place (#1846; 99-P35).
  const shown = saves.map((save) => {
    const typed = typedSave(save, working);
    if (typed) return { ...save, ...(typed.given === null ? {} : { setting: typed.given }) };
    const worked = working(save);
    return worked ? { ...save, value: String(worked.figure), atTimes: saveAtTimesLines(worked) } : save;
  });
  const open = saves.find((s) => s.key === openKey) ?? null;
  const line = drawn(savesLine(sheetInput.rulesSets));
  return (
    <>
      <SaveRow saves={shown} onOpen={setOpen} {...(across ? { across } : {})} />
      {line && !lineInHeading && <RollRow die={line.die}>{line.words}</RollRow>}
      {open && <SaveSheet save={open} {...sheetInput} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * The Saves line's ⓘ (l5b-6; frames 42-29, 42-28's third picture, 42-19's fourth drawing of december/42, approved
 * 2026-11-25): the roll line and the pack's general rule (`saveRule` itself, never the first of a sheet's lines), or
 * null when the rules carry no roll for saves (no line, so no ⓘ, and each save's sheet keeps the rule) or no general
 * rule (ruling 10 of plans/dec-15-save-bonus.md: an ⓘ that only repeats the line is none).
 */
export function savesGeneralRule(rulesSets: readonly Record<string, unknown>[]): { line: RollLine; rule: string } | null {
  const line = savesLine(rulesSets);
  const rule = saveGeneralRule(rulesSets);
  return line && rule ? { line, rule } : null;
}

/**
 * The ⓘ's pop-up, in the book's format (the Breakdown sheet's, as a save's own sheet; 42-19's fourth drawing):
 * "Saves", the roll line with its die, the general rule in the pack's words, the source. Focus goes back to
 * the ⓘ as it closes (the Dialog's own rule).
 */
export function SavesRuleSheet({ general, source, onClose }: { general: { line: RollLine; rule: string }; source: string | null; onClose: () => void }) {
  return <BreakdownSheet title="Saves" roll={drawn(general.line)} rule={[general.rule]} source={source} onClose={onClose} />;
}

/**
 * A skill's top line when it is rolled on one die (tfs-1; mockup december/26 frames M2c, M2d): "Succeeds on a 5+,", or
 * "Succeeds on 1–2," for "2-in-6" (#1891), in bold, then the die's glyph and "roll 1d6" plain. When the line wraps it wraps after the die
 * (M2d, case 5): the glyph stays with the bold lead. A screen reader hears "Succeeds on a 5+, roll 1d6" (the glyph is
 * decorative).
 */
export function SkillRollLine({ roll }: { roll: SkillRoll }) {
  return (
    <span className="skill-roll">
      <span className="skill-roll__lead">
        <strong>Succeeds on {succeedsOn(roll)},</strong>
        <DieGlyph die={roll.sides} size={20} />
      </span>{' '}
      roll 1d{roll.sides}
    </span>
  );
}

/** The rows of a skill typed in Edit (#1846), each figure as `figure` writes it; none for the setting's own. */
export function typedSkill(skill: Skill, classAt: string, figure: (of: Pick<Skill, 'shown' | 'chance'>) => string = (of) => of.shown): BreakdownRow[] {
  if (skill.given === undefined) return [];
  return typedRows(figure(skill), skill.given && { from: skill.group === 'class' ? classAt : 'Your setting', value: figure(skill.given) });
}

/** What stands in the place of a skill's words where the pack has none. */
export const NO_SKILL_WORDS = "Your setting doesn't describe what this skill does. Ask your GM how it works at your table.";

/**
 * A skill's breakdown sheet (tfs-1, 2026-11-19): one top line on what succeeds and what to roll ("Succeeds on a 5+,",
 * the die's glyph, "roll 1d6"; a skill rolled another way keeps today's words, ⚑ 13), whether the GM rolls it, then
 * what the skill does in the pack's words (R3-13: the rules set skill's `notes`, else the class's `skills.notes` entry;
 * play.ts skillsOf), and the source. Nothing on where its number comes from, but one labelled line when a class skill
 * folded into this row is the chance used (plf-3, plf-12; frame 53-4): "From your class" and "Keen ear, 3-in-6.",
 * before the Expertise line. Only when the pack says nothing, the ending asks the GM. No figure beside the title: the
 * top line is its figure.
 */
export function SkillSheet({
  skill,
  roll,
  source,
  classAt = classAtLevel(null, null),
  expertise,
  onMovePoints,
  onClose,
}: {
  skill: Skill;
  /** "Lantern Warden, level 3" (`classAtLevel`), for the setting's figure under one typed in Edit. */
  classAt?: string;
  roll: SkillRoll | null;
  source: string | null;
  /**
   * With expertise points in force (G-208, ex-6; mockup december/29 X6): one labelled line after the pack's words and
   * before the source, "Expertise 2 points. Every skill starts at 1-in-6; at best 4-in-6.".
   */
  expertise?: { label: string; words: string } | null;
  /** The GM's view (ex-6): a plain Move points at the foot, opening the step with − and + free. */
  onMovePoints?: () => void;
  onClose: () => void;
}) {
  const [top, ...parts] = skillLines(skill, roll);
  return (
    <BreakdownSheet
      title={skill.name}
      figure={roll ? <SkillRollLine roll={roll} /> : top}
      lines={skill.text ? [...parts, skill.text] : parts}
      {...(skill.text ? {} : { ending: NO_SKILL_WORDS })}
      source={source}
      footAction={
        onMovePoints ? (
          <button type="button" className="button-secondary" onClick={onMovePoints}>
            Move points
          </button>
        ) : undefined
      }
      onClose={onClose}
    >
      {skill.given !== undefined && <Breakdown rows={typedSkill(skill, classAt)} />}
      {skill.fromClass && (
        <p className="book-line skill-sheet__from-class">
          <span className="book-label">From your class</span> {skill.fromClass.name}, {skill.fromClass.shown}.
        </p>
      )}
      {expertise && (
        <p className="book-line skill-sheet__expertise">
          <span className="book-label">{expertise.label}</span> {expertise.words}
        </p>
      )}
    </BreakdownSheet>
  );
}
