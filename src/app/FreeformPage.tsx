// Freeform: a character typed on one page (#2403; page 106, frame 106-6a, approved 2026-12-28), in the groups of the
// setting's printed character sheet (#2485), else of its sheet layout (crs-11): raised tiles, a line to write on for words and a box with its name for a number.
// Which boxes stand where is `freeformGroups`; this draws that list. Characters.tsx keeps the values and sends them.
import { Fragment, type FormEvent, type ReactNode } from 'react';
import { freeformGroups, isFigureBox, type FreeformBox, type FreeformGroup } from '../modules/characters/freeform.ts';
import type { FieldDefinition, FieldInputs } from '../modules/characters/fields.ts';
import type { TraitList } from '../modules/characters/traitLists.ts';
import type { PrintedBox } from '../modules/library/printedSheet.ts';
import { CreationStep } from '../ui/creation.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { SmallName } from '../ui/SmallName.tsx';
import { FreeformField, PickList } from './CampaignFields.tsx';
import { BackstoryTile, levelHint, LevelStepper, type Levels } from './WhoFields.tsx';
import './FreeformPage.css';

/** Kindred or Class: the pack's list, picked with no check of its requirements (docs/05, Freeform). */
export interface FreeformPick {
  /** The setting's own word for it. */
  label: string;
  options: readonly { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}

export function FreeformPage({ name, onName, kindred, klass, level, onLevel, levels, hp, backstory, onBackstory, fields, inputs, onField, traitLists, abilities, sheet, portrait, sendWords, sending, onSend, onBack }: {
  name: string;
  onName: (value: string) => void;
  /** With no options (no pack, or none in it) it is not asked. */
  kindred: FreeformPick;
  klass: FreeformPick;
  level: number;
  onLevel: (value: number) => void;
  levels: Levels | undefined;
  /** Asked only when the campaign wants hit points. */
  hp: { value: string; onChange: (value: string) => void } | null;
  backstory: string;
  onBackstory: (value: string) => void;
  fields: readonly FieldDefinition[];
  inputs: FieldInputs;
  onField: (key: string, value: string | boolean) => void;
  traitLists: readonly TraitList[];
  /** The setting's ability keys: the level and the hit points stand after the scores. */
  abilities: readonly string[];
  /** The boxes of the setting's printed sheet that count here: the tiles stand as on it. Null with no such sheet. */
  sheet: readonly PrintedBox[] | null;
  /** The portrait's picker. */
  portrait: ReactNode;
  sendWords: string;
  /** On its way: the button says "Sending…" and keeps its width. */
  sending: boolean;
  onSend: (event?: FormEvent) => void;
  onBack: () => void;
}) {
  const groups = freeformGroups({ fields, abilities, asks: { kindred: kindred.options.length > 0, class: klass.options.length > 0, hp: hp !== null }, sheet });

  const draw = (box: FreeformBox): ReactNode => {
    switch (box.ask) {
      case 'name':
        return (
          <Line id="character-name" label="Name">
            <input id="character-name" className="field__input" type="text" autoComplete="off" maxLength={80} value={name} onChange={(event) => onName(event.target.value)} />
          </Line>
        );
      case 'kindred':
        return <PickLine id="character-kindred" {...kindred} />;
      case 'class':
        return <PickLine id="character-class" {...klass} />;
      case 'hp':
        return (
          hp && (
            <div className="freeform-figure">
              <label htmlFor="character-hp">
                <SmallName>Hit points</SmallName>
              </label>
              <input
                id="character-hp"
                className="field__input"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                aria-describedby="character-hp-hint"
                value={hp.value}
                onChange={(event) => hp.onChange(event.target.value)}
              />
            </div>
          )
        );
      case 'level':
        return (
          <div className="freeform-figure">
            <SmallName>Level</SmallName>
            <LevelStepper level={level} onLevel={onLevel} levels={levels} />
          </div>
        );
      case 'field':
        return <FreeformField field={box.field} inputs={inputs} traitLists={traitLists} onField={onField} />;
      case 'portrait':
        return portrait;
      case 'backstory':
        return <BackstoryTile value={backstory} onChange={onBackstory} />;
    }
  };

  const tile = (group: FreeformGroup) => {
    const first = group.boxes[0]!.ask;
    // The backstory's part is a tile already.
    if (first === 'backstory') return draw({ ask: first });
    return (
      <div className={`freeform-tile tile-surface${first === 'portrait' ? ' freeform-tile--portrait' : ''}`} {...(group.name ? { role: 'group', 'aria-label': group.name } : {})}>
        {runsOf(group.boxes).map((run, at) => (
          <div key={at} className={isFigureBox(run[0]!) ? 'freeform-figures' : 'freeform-lines'}>
            {run.map((box) => (
              <Box key={box.ask === 'field' ? box.field.id : box.ask}>{draw(box)}</Box>
            ))}
          </div>
        ))}
      </div>
    );
  };

  return (
    // A form, so that Enter in a field sends, as it always did; the shell's foot draws the button to tap.
    <form className="freeform" onSubmit={onSend} noValidate>
      <CreationStep title="Who are they?" why={null} help={null} hint="" onBack={onBack} nextLabel={sendWords} waitWords={sending ? 'Sending…' : undefined} onNext={() => onSend()}>
        <div className="freeform-page">
          {rowsOf(groups).map((row, at) => (
            <Fragment key={at}>
              {row[0]!.offSheet && <SectionHeading level={2}>Not on the sheet</SectionHeading>}
              <div className="freeform-row">
                {row.map((group, i) => (
                  <Box key={i}>{tile(group)}</Box>
                ))}
                {row.some((group) => group.boxes.some((box) => box.ask === 'level')) && (
                  <p className="freeform-row__hint">
                    {hp && <span id="character-hp-hint">Roll hit points at the table and type the total.</span>} <span>{levelHint(levels)}</span>
                  </p>
                )}
              </div>
            </Fragment>
          ))}
        </div>
      </CreationStep>
      <button type="submit" hidden />
    </form>
  );
}

const Box = ({ children }: { children: ReactNode }) => children;

/** A line to write on: its name at the left. */
function Line({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="freeform-line">
      <label htmlFor={id}>
        <SmallName>{label}</SmallName>
      </label>
      {children}
    </div>
  );
}

function PickLine({ id, label, options, value, onChange }: FreeformPick & { id: string }) {
  return (
    <Line id={id} label={label}>
      <PickList id={id} value={value} onChange={onChange}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </PickList>
    </Line>
  );
}

/** A group's boxes in their order, cut where lines and figures change over. */
function runsOf(boxes: readonly FreeformBox[]): FreeformBox[][] {
  const runs: FreeformBox[][] = [];
  for (const box of boxes) {
    const last = runs.at(-1);
    if (last && isFigureBox(last[0]!) === isFigureBox(box)) last.push(box);
    else runs.push([box]);
  }
  return runs;
}

/** The tiles of one row: a group, and the one beside it. */
function rowsOf(groups: readonly FreeformGroup[]): FreeformGroup[][] {
  const rows: FreeformGroup[][] = [];
  for (const group of groups) {
    if (group.beside && rows.length > 0) rows.at(-1)!.push(group);
    else rows.push([group]);
  }
  return rows;
}
