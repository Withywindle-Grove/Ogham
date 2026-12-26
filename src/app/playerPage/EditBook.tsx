// Edit on the new Player tab (#1844; docs/specs/player-tab.md, PLT11; page 99, 99-P28, P29, Q17, approved 2026-12-22): an
// open book, its parts at the left and one part at the right. Skills moves the class's points, saved at once by Done in
// one change (character.movePoints); a score goes to the GM as a request (sheet.requestChange) and its row says it waits.
// The most hit points wait as a score does (#1845). Figures, the name and the rest are saved at once by the same Done
// (character.edit), as today's form saves them; both read their rows from sheetDetails.ts. The GM edits on the form
// alone (SheetEdit), never here.
import { useId, useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { pointsAllowed, pointsSpent, readExpertise, type Expertise } from '../../modules/characters/expertise.ts';
import { editCharacter, type CharacterChanges } from '../../modules/characters/commands.ts';
import { movePoints } from '../../modules/characters/movePoints.ts';
import { nameTablesOf } from '../../modules/characters/kindredTables.ts';
import { HP_MAX_FIELD, takeBackSheetChange, type SheetChange } from '../../modules/characters/sheetChanges.ts';
import { traitListsOf } from '../../modules/characters/traitLists.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { OpenBook } from '../../ui/OpenBook.tsx';
import { Stepper } from '../../ui/parts.tsx';
import { tappedButton, useRefusal } from '../../ui/refusal.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { CampaignFields } from '../CampaignFields.tsx';
import { cleanExpertise, doneWords, figurePercent, sameExpertise, stepRefusal, type ExpertiseSetup, type ExpertiseSkill } from '../ExpertiseStep.tsx';
import { characterFigures } from '../fromSetting.ts';
import { kindredOfCharacter, NameRoll } from '../KindredTables.tsx';
import { pointsToast } from '../pointsToast.ts';
import { registry } from '../services.ts';
import { detailRefusal, fieldChange, sheetDetailRows, wholeFigure, wordsChange, type DetailPart, type DetailReads, type DetailRow } from '../sheetDetails.ts';
import { HP_LIMIT, HP_MOST, SCORE_LIMIT, SCORE_MOST, scoresOf, sendSheetChanges } from '../sheetScores.ts';
import { useCreationSplit } from '../useWide.ts';
import './EditBook.css';

/** What the hosted sheet has read for Edit (`SheetHost`). */
export type SheetEditing = DetailReads & {
  /** The class's points and its skills; null with no points rule, and then there is no Skills part. */
  points: ExpertiseSetup | null;
  /** The changes that wait for the GM. */
  waiting: readonly SheetChange[];
  /** Something was saved: the sheet reads again. */
  onSaved: () => void;
};

/** The parts saved at once, in the book's order; `Hit points` stands before them. */
const DETAIL_PARTS: readonly DetailPart[] = ['Figures', 'Name', 'Looks', 'Outlook', 'Languages', 'Background', 'Backstory'];

/** The furthest a figure steps, up and down. */
const FIGURE_MOST = 9999;
const FIGURE_LIMIT = { min: `A figure goes down to −${FIGURE_MOST}.`, max: `A figure goes up to ${FIGURE_MOST}.` } as const;

type EditBookProps = { db: Db; user: CurrentUser; onClose: () => void };

export function EditBook({ editing, status, ...props }: EditBookProps & { editing: SheetEditing | null; status: ReactNode }) {
  if (editing) return <Book {...props} {...editing} />;
  return (
    <Dialog label="Edit" untitled onClose={props.onClose}>
      {status}
    </Dialog>
  );
}

function Book({ db, user, points: setup, waiting, onSaved, onClose, ...reads }: EditBookProps & SheetEditing) {
  const { character, fieldDefs, setting } = reads;
  const twoPages = useCreationSplit();
  const toast = useToast();
  const { tip, refuse, failed } = useRefusal();
  const [busy, setBusy] = useState(false);

  // The points as this visit found them and as it leaves them; null until one is moved.
  const [moved, setMoved] = useState<{ seen: Expertise; now: Expertise } | null>(null);
  const saved = moved?.seen ?? readExpertise(character.expertise);
  const now = moved?.now ?? saved;
  const pointsChanged = !sameExpertise(saved, now);
  const allowed = setup ? pointsAllowed(setup.rule, character.level) : 0;
  const left = setup ? Math.max(0, allowed - pointsSpent(now, setup.skills.map((s) => s.code))) : 0;

  // The scores and Max HP stepped on this visit, by field.
  const [stepped, setStepped] = useState<Record<string, number>>({});
  const figures = characterFigures(setting, character, fieldDefs);
  const scores = scoresOf(setting, fieldDefs, character.fields);
  const asked = [
    ...scores.shown.map((key) => ({ field: scores.fieldOf(key)!.key, label: figures.abilityName(key).long, was: scores.now(key), start: 10, most: SCORE_MOST, limit: SCORE_LIMIT })),
    { field: HP_MAX_FIELD, label: 'Max HP', was: character.hpMax, start: 1, most: HP_MOST, limit: HP_LIMIT },
  ];
  const rows = asked.map((row) => {
    const { field, was } = row;
    const request = waiting.find((c) => c.field === field) ?? null;
    return { ...row, request, shown: stepped[field] ?? request?.to ?? was };
  });
  const changed = rows.filter((r) => r.shown !== (r.request?.to ?? r.was));

  // The rows saved at once, and what is typed over them on this visit, by row.
  const played = kindredOfCharacter(setting, character.raceRef, character.classRef);
  const details = sheetDetailRows(reads, played);
  const [typed, setTyped] = useState<Record<string, string | boolean>>({});
  const type = (row: DetailRow, value: string | boolean) => {
    if (!busy) setTyped((all) => ({ ...all, [row.key]: value }));
  };
  const edits = details.flatMap((row) => (typed[row.key] === undefined || typed[row.key] === row.typed ? [] : [{ row, value: typed[row.key]! }]));

  function step(skill: ExpertiseSkill, by: 1 | -1) {
    const why = stepRefusal(setup!.rule, skill, now, { left, allowed }, by, figurePercent);
    if (why) return refuse(why);
    setMoved({ seen: saved, now: cleanExpertise({ ...now, [skill.code]: (now[skill.code] ?? 0) + by }) });
  }

  /** Saves the points in one change, then the details, then sends each changed score; the words of what was refused, or null. */
  async function save(): Promise<string | null> {
    // Read first, so a word that can't be saved stops Done before anything is.
    for (const { row, value } of edits) {
      const why = detailRefusal(row, value);
      if (why) return why;
    }
    if (setup && pointsChanged) {
      const result = await runCommand(registry, db, user, movePoints, { character, seen: saved, points: now });
      if (!result.ok) {
        // Moved on another device since: the rows show the latest, to start again from.
        if (result.reason === 'stale') setMoved(null);
        return result.message;
      }
      setMoved(null);
      pointsToast(toast, { db, user, campaignId: character.campaignId, command: movePoints.name, target: result.target, text: doneWords(setup, saved, now, figurePercent), onUndone: onSaved });
    }
    // The words in one change, then each field in its own, as the form saves them. What is saved is no longer typed.
    const words = edits.filter(({ row }) => row.kind !== 'field');
    const changes: { rows: DetailRow[]; changes: CharacterChanges }[] = [
      ...(words.length > 0 ? [{ rows: words.map(({ row }) => row), changes: wordsChange(character, words.map(({ row, value }) => ({ row, value: String(value) }))) }] : []),
      ...edits.filter(({ row }) => row.kind === 'field').map(({ row, value }) => ({ rows: [row], changes: fieldChange(character, row, value) })),
    ];
    for (const change of changes) {
      const result = await runCommand(registry, db, user, editCharacter, { character, changes: change.changes, scoreKeys: scores.shown.map((k) => scores.fieldOf(k)!.key) });
      if (!result.ok) return result.message;
      setTyped((all) => Object.fromEntries(Object.entries(all).filter(([key]) => !change.rows.some((row) => row.key === key))));
    }
    // Stepped back to the figure on the sheet, a request that waits is taken back.
    for (const { request, was, shown } of changed) {
      if (!request || shown !== was) continue;
      const result = await runCommand(registry, db, user, takeBackSheetChange, { change: request });
      if (!result.ok) return result.message;
    }
    const { sent, refused } = await sendSheetChanges(db, user, character, changed.flatMap((r) => (r.shown === null || r.shown === r.was ? [] : [{ field: r.field, label: r.label, to: r.shown }])));
    if (!refused) return null;
    return sent.length > 0 ? `Sent to your GM: ${rows.filter((r) => sent.includes(r.field)).map((r) => r.label).join(', ')}. Not sent: ${refused.label} (${refused.message})` : refused.message;
  }

  async function done() {
    if (busy) return;
    if (!pointsChanged && changed.length === 0 && edits.length === 0) return onClose();
    const button = tappedButton();
    setBusy(true);
    const why = await save();
    setBusy(false);
    onSaved();
    if (why) return failed(why, button);
    onClose();
  }

  const sections = [...(setup ? [{ id: 'skills', title: 'Skills' }] : []), ...['Scores', 'Hit points', ...DETAIL_PARTS].map((title) => ({ id: title, title }))];
  /** The rows of Scores, or of Hit points: each a figure the GM approves. */
  const askedRows = (part: 'Scores' | 'Hit points') => rows.filter((r) => (r.field === HP_MAX_FIELD) === (part === 'Hit points'));
  const foot = (id: string) => (
    <div className="edit-book__foot">
      {id === 'skills' && (
        <p className="edit-book__left" role="status">
          <b>{left}</b> {left === 1 ? 'point' : 'points'} left
        </p>
      )}
      <button type="button" className="button-primary edit-book__done" aria-busy={busy} onClick={() => void done()}>
        <Icon name="tick" size={24} />
        Done
      </button>
    </div>
  );

  return (
    <>
      <OpenBook label="Edit" groups={[{ id: 'edit', name: null, sections }]} twoPages={twoPages} backTo="Edit" foot={foot} onClose={onClose}>
        {(id) =>
          id === 'skills' && setup ? (
            <ul className="edit-book__rows">
              {setup.skills.map((skill) => {
                const on = now[skill.code] ?? 0;
                const before = saved[skill.code] ?? 0;
                return (
                  <EditRow key={skill.code} name={skill.name}>
                    <Stepper
                      label={`points on ${skill.name}`}
                      value={on}
                      min={0}
                      max={on + left}
                      figure={figurePercent(setup.rule, skill, on)}
                      {...(on === before ? {} : { was: figurePercent(setup.rule, skill, before) })}
                      onChange={(value) => !busy && step(skill, value > on ? 1 : -1)}
                      onLimit={(side) => !busy && step(skill, side === 'max' ? 1 : -1)}
                    />
                  </EditRow>
                );
              })}
            </ul>
          ) : id !== 'Scores' && id !== 'Hit points' ? (
            <Details part={id as DetailPart} level={character.level} setting={setting} nameTables={played ? nameTablesOf(played.tables) : []} rows={details.filter((row) => row.part === id)} typed={typed} onType={type} onLimit={refuse} />
          ) : askedRows(id).length > 0 ? (
            <ul className="edit-book__rows">
              {askedRows(id).map(({ field, label, was, shown, start, most, limit }) => (
                <EditRow key={field} name={label} {...(shown === was ? {} : { line: 'Waits for the GM' })}>
                  <Stepper
                    label={label}
                    value={shown ?? start}
                    min={1}
                    max={most}
                    figure={shown === null ? '—' : String(shown)}
                    {...(shown === was ? {} : { was: was === null ? '—' : String(was) })}
                    onChange={(value) => !busy && setStepped((all) => ({ ...all, [field]: value }))}
                    onLimit={(side) => refuse(limit[side])}
                  />
                </EditRow>
              ))}
            </ul>
          ) : (
            <p>Your setting has no scores to change.</p>
          )
        }
      </OpenBook>
      {tip}
    </>
  );
}

/** One part of what is saved at once: a figure the setting gives between − and +, and every other thing in its box, as on today's form. */
function Details({ part, level, setting, nameTables, rows, typed, onType, onLimit }: {
  part: DetailPart;
  level: number;
  setting: CampaignSetting | null;
  nameTables: ReturnType<typeof nameTablesOf>;
  rows: readonly DetailRow[];
  typed: Readonly<Record<string, string | boolean>>;
  onType: (row: DetailRow, value: string | boolean) => void;
  onLimit: (why: string) => void;
}) {
  const valueOf = (row: DetailRow) => typed[row.key] ?? row.typed;
  // − and + only where the sheet shows what they step: a typed whole number, or the setting's own figure. An AC set by
  // hand hides both, and a figure the setting does not give has nothing to start from: those keep the box.
  const steps = rows.flatMap((row) => {
    const { given, words } = row;
    if (given === undefined || given === null || !words) return [];
    const saved = row.typed === '' ? given : wholeFigure(String(row.typed));
    if (saved === null || (row.value !== String(row.typed) && row.value !== words(saved))) return [];
    return [{ row, given, words: row.percent?.of ?? words, saved }];
  });
  const boxes = rows.filter((row) => !steps.some((s) => s.row === row));
  const fields = boxes.flatMap((row) => (row.field ? [{ row, field: { ...row.field, group: '', hidden: false } }] : []));
  // What the sheet shows, under a box that does not hold it.
  const help = Object.fromEntries(fields.flatMap(({ row, field }) => (row.part === 'Figures' && row.value && row.value !== String(row.typed) ? [[field.key, { hint: `The sheet shows ${row.percent?.now ?? row.value}.` }]] : [])));
  const words = boxes.filter((row) => !row.field);
  return (
    <div className={rows.length === 1 && rows[0]!.label === part ? 'edit-book__details edit-book__details--alone' : 'edit-book__details'}>
      {part === 'Figures' && <p className="edit-book__level">Level {level}, your GM changes it</p>}
      {steps.length > 0 && (
        <ul className="edit-book__rows">
          {steps.map(({ row, given, words, saved }) => {
            const value = valueOf(row);
            const now = value === '' ? given : (wholeFigure(String(value)) ?? given);
            return (
              <EditRow key={row.key} name={row.label}>
                <Stepper
                  label={row.label}
                  value={now}
                  min={-FIGURE_MOST}
                  max={FIGURE_MOST}
                  figure={words(now)}
                  {...(now === saved ? {} : { was: words(saved) })}
                  // Back at the setting's own figure, nothing is typed over it.
                  onChange={(next) => onType(row, next === given ? '' : String(next))}
                  onLimit={(side) => onLimit(FIGURE_LIMIT[side])}
                />
              </EditRow>
            );
          })}
        </ul>
      )}
      {words.map((row) => (
        <WordsBox key={row.key} row={row} value={String(valueOf(row))} onType={(value) => onType(row, value)}>
          {row.kind === 'name' && <NameRoll tables={nameTables} name={String(valueOf(row))} onName={(name) => onType(row, name)} />}
        </WordsBox>
      ))}
      {fields.length > 0 && (
        <CampaignFields
          fields={fields.map(({ field }) => field)}
          inputs={Object.fromEntries(fields.map(({ row, field }) => [field.key, valueOf(row)]))}
          onField={(key, value) => onType(fields.find(({ field }) => field.key === key)!.row, value)}
          help={help}
          traitLists={traitListsOf(setting?.all ?? [])}
        />
      )}
      {rows.length === 0 && <p>Your sheet has no {part.toLowerCase()} to change.</p>}
    </div>
  );
}

/** The name, one of the kindred's details or the backstory, in its box. A part of one box has its name from the heading. */
function WordsBox({ row, value, onType, children }: { row: DetailRow; value: string; onType: (value: string) => void; children?: ReactNode }) {
  const id = useId();
  const alone = row.kind === 'name' || row.kind === 'backstory';
  return (
    <div className="field">
      {!alone && (
        <label className="label" htmlFor={id}>
          {row.label}
        </label>
      )}
      {row.kind === 'backstory' ? (
        <textarea aria-label={row.label} className="field__input field__textarea" rows={10} maxLength={4000} value={value} onChange={(event) => onType(event.target.value)} />
      ) : (
        <input
          id={id}
          {...(alone ? { 'aria-label': row.label } : {})}
          className={row.kind === 'name' ? 'field__input field__input--name' : 'field__input'}
          type="text"
          autoComplete="off"
          maxLength={row.kind === 'name' ? 80 : 200}
          value={value}
          onChange={(event) => onType(event.target.value)}
        />
      )}
      {children}
    </div>
  );
}

function EditRow({ name, line, children }: { name: string; line?: string; children: ReactNode }) {
  return (
    <li className="edit-book__row">
      <span className="edit-book__name">
        {name}
        {line && <span className="edit-book__waits">{line}</span>}
      </span>
      {children}
    </li>
  );
}
