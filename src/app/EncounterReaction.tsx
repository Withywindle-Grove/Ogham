// The encounter run's Reaction sheet (EncounterRun.tsx; the encounter loop, EN3b, enc-7, enc-14, SB-6; scene-build SB7,
// #1678: page 97, frames 97-G17 and 97-G18, approved 2026-12-21): the caller's modifier and the party's highest, shown and
// never applied, and one row a result of the pack's table. Also the box of what the group's kindreds and classes change
// (#2599; drawings situation-reaction-*, -initiative-* and -surprise-*), which the Surprise and Initiative sheets have too.
// The GM's alone: no player's read holds any of it (hard rule 5).
import { useState } from 'react';
import { bonusLines, modifierWords, reactionModifiers, type BonusSheet, type ModifierOf, type ModifierTable, type ReactionCharacter } from '../modules/expedition/encounterModifiers.ts';
import type { NamedWords } from '../modules/expedition/encounterStepWords.ts';
import type { ReactionRow } from '../modules/expedition/encounterSequence.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import { StyledWords } from '../ui/BookMarks.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { settingSourceLine } from '../ui/SpreadReader.tsx';
import { circleInitials } from './partyCircles.ts';

// The boxes' words as frame 97-G17 and the drawings of #2599 have them, approved.
const CALLER = 'Modifier (Caller)'; // words: names
const HIGHEST = 'Modifier (Highest)'; // words: names
const FROM_KIND = 'Modifier (Kindred or class)'; // words: names

/** Who the sheets read the modifiers of: the encounter's characters and their caller, with the setting's own words for them. */
export interface ReactionParty {
  characters: readonly ReactionCharacter[];
  caller: string | null;
  /** The column's tables, one an ability, for the pop-up. */
  tables: readonly ModifierTable[];
  /** An ability's name by its key. */
  abilityName: (key: string) => string;
  /** The setting rolls initiative for each character, not for a side. */
  initiativeForEach: boolean;
}

/** The circles of those a modifier is for, and their names for a screen reader. */
function Who({ who, party }: { who: readonly ReactionCharacter[]; party: ReactionParty }) {
  const initials = circleInitials(party.characters);
  return (
    <>
      {who.map((c) => (
        <span key={c.id} className="encounter-run__initials" aria-hidden="true">
          {initials.get(c.id)}
        </span>
      ))}
      <span className="visually-hidden">{`${who.map((c) => c.name).join(', ')}: `}</span>
    </>
  );
}

/** In the modifiers' place when the characters can't be read: no box would say that no one has any (cs-55). */
export const PartyUnread = ({ onRetry }: { onRetry: () => void }) => (
  <ErrorLine
    action={
      <button type="button" className="button-secondary" onClick={onRetry}>
        Try again
      </button>
    }
  >
    Couldn't read the characters. Check your connection and try again.
  </ErrorLine>
);

/** What the group's kindreds, classes and traits change on a sheet, a line each; shown and never added (fe-1). Nothing where no one has any. */
export function KindredOrClass({ party, sheet }: { party: ReactionParty; sheet: BonusSheet }) {
  const lines = bonusLines(party.characters, sheet, party.initiativeForEach);
  if (lines.length === 0) return null;
  return (
    <div className="encounter-run__box encounter-run__modifier">
      <strong>{FROM_KIND}</strong>
      {lines.map((line, i) => (
        <div key={i} className="encounter-run__who encounter-run__who--words">
          <Who who={line.who} party={party} />
          <span>
            <strong>{line.change}</strong> {plainLinks(line.rest)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ReactionAnswer({ rows, onPick }: { rows: readonly ReactionRow[]; onPick: (result: string) => void }) {
  return (
    <ButtonRow
      answers
      reaction
      label="The reaction"
      options={rows.map((r, i) => ({ value: String(i), label: r.result, range: r.range, meaning: r.meaning }))}
      value={null}
      onChange={(i) => onPick(rows[Number(i)]!.result)}
    />
  );
}

/** The two boxes over the rows: the caller's opens "Reaction modifiers", which holds the step's other `words`; the highest is words alone, and left out where no one has one. */
export function ReactionModifiers({ party, column, words, source }: { party: ReactionParty; column: string; words: readonly RuleBlock[]; source: string | null }) {
  const [reading, setReading] = useState(false);
  const { caller, highest } = reactionModifiers(party.characters, party.caller, column);
  const said = (of: ModifierOf | null) => {
    if (!of) return <span>No caller</span>;
    return (
      <>
        <Who who={of.who} party={party} />
        <span>
          {of.modifier ? (
            <>
              <strong>{modifierWords(of.modifier.value)}</strong> {`from ${party.abilityName(of.modifier.ability)}`}
            </>
          ) : (
            'No modifier'
          )}
        </span>
      </>
    );
  };
  return (
    <div className="encounter-run__boxes">
      <button type="button" className="encounter-run__box encounter-run__box--button" aria-haspopup="dialog" onClick={() => setReading(true)}>
        <span className="encounter-run__modifier">
          <strong>{CALLER}</strong>
          <span className="encounter-run__who">{said(caller)}</span>
        </span>
        <Icon name="chevron" size={20} />
      </button>
      {highest && (
        <div className="encounter-run__box encounter-run__modifier">
          <strong>{HIGHEST}</strong>
          <span className="encounter-run__who">{said(highest)}</span>
        </div>
      )}
      {reading && <ModifiersPopUp party={party} words={words} source={source} onClose={() => setReading(false)} />}
    </div>
  );
}

/** "Reaction modifiers" (97-G18): the pack's words, each ability's ranges and modifiers, then the named pieces in boxes. */
function ModifiersPopUp({ party, words, source, onClose }: { party: ReactionParty; words: readonly RuleBlock[]; source: string | null; onClose: () => void }) {
  const named = words.flatMap((b) => (b.kind === 'p' && b.lead ? [{ name: b.lead, text: b.text }] : []));
  const plain = words.filter((b) => !(b.kind === 'p' && b.lead));
  return (
    <SheetScope.Provider value={false}>
      <Dialog label="Reaction modifiers" onClose={onClose}>
        <div className="reaction-modifiers book-faces">
          {plain.length > 0 && <RuleText blocks={plain} />}
          {party.tables.map((table) => (
            <table key={table.ability}>
              <thead>
                <tr>
                  <th scope="col">{party.abilityName(table.ability)}</th>
                  <th scope="col">Modifier</th>
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row) => (
                  <tr key={row.range}>
                    <td>{row.range}</td>
                    <td>{row.words}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
          {named.map((piece) => (
            <NamedBox key={piece.name} {...piece} />
          ))}
          {source && <p className="book-source">{settingSourceLine(source)}</p>}
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}

/** One named piece of a step's words in a box (97-G16, 97-G18). */
export const NamedBox = ({ name, text }: NamedWords) => (
  <div className="encounter-run__box">
    <strong>{name.replace(/[.:]$/, '')}</strong>
    <p>
      <StyledWords>{text}</StyledWords>
    </p>
  </div>
);
