// The Player screen's and the full sheet's shared figure pieces (plan m5b-players-screens-standard B, D): the save tiles
// with their breakdown sheet, and a skill's breakdown sheet. One piece each, so the two screens show the same words
// (bq-2) and the landscape tablet can move them from the play column to the sheet beside it without a copy.
import { useState } from 'react';
import './FigureSheets.css';
import { skillLines, type SkillRoll } from '../modules/characters/explain.ts';
import { saveGeneralRule, type Save, type Skill } from '../modules/characters/play.ts';
import { BreakdownSheet } from '../ui/BreakdownSheet.tsx';
import { saveOwnLine, savesLine, type RollLine } from '../modules/library/rolls.ts';
import { DieGlyph, RollRow } from '../ui/dice.tsx';
import { SaveRow, type AtTimesLine } from '../ui/parts.tsx';
import type { SaveWorking } from '../modules/characters/saveWorking.ts';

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

/**
 * Five named tiles (the Save tile), the pack's short names, and under them the Saves line (sv-1, plan
 * dec-player-figure-sheet piece 4: the d20 glyph and "Roll d20: your save's number or higher succeeds.", built from the
 * rules set's `rolls.save`, pf-20, library/rolls.ts; none when the rules carry no roll for saves). A tap opens the
 * breakdown sheet, one sheet with the rule at once (sv-2, sv-2a, sv-2b; piece 3, mockup 14 frames P7, P7b): the
 * save's name and its number large in the head (the Figure head); the save's own line in the pack's words
 * (`saveCategories[].notes`, `Save.note`; none where the pack gives none; l5b-6, frames 42-19, 42-20); its roll line with its own number ("Roll d20: 16 or
 * higher succeeds."); "Modifiers", what really changes this save, from a score, the kindred or the class (`modifiers`,
 * play.ts saveModifierLines), none when nothing does; the rule's lines (`rules`: the host leaves the general rule out
 * while the Saves line's ⓘ says it, `savesGeneralRule`); the source. No class-and-level line
 * and no section about the character (sv-2a; the lead's ruling on ⚑ 1).
 * With a save's working (`working`, saveWorking.ts; pp-24): the tile's figure is the counted number, with its at-times
 * lines under it, and the sheet's head and its roll line take the same number, so tile and sheet never disagree. With
 * no working (no `rolls.save`, a save of "—") the tile and sheet are as before.
 */
export function SaveTiles({
  saves,
  rules,
  rulesSets,
  source,
  modifiers = () => [],
  working = () => null,
  lineInHeading = false,
}: {
  saves: Save[];
  rules: string[];
  /** The campaign's rules sets as the options leave them, lowest first: the roll lines are built from them. */
  rulesSets: readonly Record<string, unknown>[];
  source: string | null;
  /** What changes a save, one line each ("Spell ward: +1 from Lore."). */
  modifiers?: (save: Save) => readonly string[];
  /** A save's working (saveWorking.ts), the one counting; null where nothing can be counted. */
  working?: (save: Save) => SaveWorking | null;
  /** The Saves heading's row carries the line (sv-3, `RuleHeading`), so it isn't drawn again under the tiles. */
  lineInHeading?: boolean;
}) {
  const [openKey, setOpen] = useState<string | null>(null);
  // The counted figure and its at-times lines, read from the working; the save as before where there is none.
  const shown = saves.map((save) => {
    const worked = working(save);
    return worked ? { ...save, value: String(worked.figure), atTimes: saveAtTimesLines(worked) } : save;
  });
  const open = shown.find((s) => s.key === openKey) ?? null;
  const line = drawn(savesLine(rulesSets));
  const rolled = open ? drawn(saveOwnLine(rulesSets, open.value)) : null;
  return (
    <>
      <SaveRow saves={shown} onOpen={setOpen} />
      {line && !lineInHeading && <RollRow die={line.die}>{line.words}</RollRow>}
      {open && (
        <BreakdownSheet
          title={open.name}
          figure={open.value}
          figureHead
          lead={open.note}
          roll={rolled}
          modifiers={modifiers(open)}
          rule={rules}
          {...(rules.length === 0 && !rolled ? { ending: "Your setting doesn't say how saves are rolled. Ask your GM." } : {})}
          source={source}
          onClose={() => setOpen(null)}
        />
      )}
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
 * "Saves", the roll line with its die, the general rule in the pack's words, the source, "Got it". Focus goes back to
 * the ⓘ as it closes (the Dialog's own rule).
 */
export function SavesRuleSheet({ general, source, onClose }: { general: { line: RollLine; rule: string }; source: string | null; onClose: () => void }) {
  return <BreakdownSheet title="Saves" roll={drawn(general.line)} rule={[general.rule]} source={source} onClose={onClose} />;
}

/**
 * A skill's top line when it is rolled the target or higher on one die (tfs-1; mockup december/26 frames M2c, M2d):
 * "Succeeds on a 5+," in bold, then the die's glyph and "roll 1d6" plain. When the line wraps it wraps after the die
 * (M2d, case 5): the glyph stays with the bold lead. A screen reader hears "Succeeds on a 5+, roll 1d6" (the glyph is
 * decorative).
 */
export function SkillRollLine({ roll }: { roll: SkillRoll }) {
  return (
    <span className="skill-roll">
      <span className="skill-roll__lead">
        <strong>Succeeds on a {roll.target}+,</strong>
        <DieGlyph die={roll.sides} size={20} />
      </span>{' '}
      roll 1d{roll.sides}
    </span>
  );
}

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
  expertise,
  onMovePoints,
  onClose,
}: {
  skill: Skill;
  roll: SkillRoll | null;
  source: string | null;
  /**
   * With expertise points in force (G-208, ex-6; mockup december/29 X6): one labelled line after the pack's words and
   * before the source, "Expertise 2 points. Every skill starts at 1-in-6; at best 4-in-6.".
   */
  expertise?: { label: string; words: string } | null;
  /** The GM's view (ex-6): a plain Move points beside Got it, opening the step with − and + free. */
  onMovePoints?: () => void;
  onClose: () => void;
}) {
  const [top, ...parts] = skillLines(skill, roll);
  return (
    <BreakdownSheet
      title={skill.name}
      figure={roll ? <SkillRollLine roll={roll} /> : top}
      lines={skill.text ? [...parts, skill.text] : parts}
      {...(skill.text ? {} : { ending: "Your setting doesn't describe what this skill does. Ask your GM how it works at your table." })}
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
