// Edit on the new Player tab (#1844; docs/specs/player-tab.md, PLT11; page 99, 99-P28, P29, Q17, approved 2026-12-22): an
// open book, its parts at the left and one part at the right. Skills moves the class's points, saved at once by Done in
// one change (character.movePoints); a score goes to the GM as a request (sheet.requestChange) and its row says it waits.
// The other parts open today's form (SheetEdit) until #1845. The GM edits on the form alone, never here.
import { useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { SheetCharacter } from '../../core/characterSheet.ts';
import type { Db } from '../../core/supabase.ts';
import { pointsAllowed, pointsSpent, readExpertise, type Expertise } from '../../modules/characters/expertise.ts';
import type { FieldDefinition } from '../../modules/characters/fields.ts';
import { movePoints } from '../../modules/characters/movePoints.ts';
import { takeBackSheetChange, type SheetChange } from '../../modules/characters/sheetChanges.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { OpenBook } from '../../ui/OpenBook.tsx';
import { Stepper } from '../../ui/parts.tsx';
import { tappedButton, useRefusal } from '../../ui/refusal.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { cleanExpertise, doneWords, figurePercent, sameExpertise, stepRefusal, type ExpertiseSetup, type ExpertiseSkill } from '../ExpertiseStep.tsx';
import { characterFigures } from '../fromSetting.ts';
import { pointsToast } from '../pointsToast.ts';
import { registry } from '../services.ts';
import { SCORE_LIMIT, SCORE_MOST, scoresOf, sendSheetChanges } from '../sheetScores.ts';
import { useCreationSplit } from '../useWide.ts';
import './EditBook.css';

/** What the hosted sheet has read for Edit (`SheetHost`). */
export type SheetEditing = {
  character: SheetCharacter;
  fieldDefs: FieldDefinition[];
  setting: CampaignSetting | null;
  /** The class's points and its skills; null with no points rule, and then there is no Skills part. */
  points: ExpertiseSetup | null;
  /** The changes that wait for the GM. */
  waiting: readonly SheetChange[];
  /** Something was saved: the sheet reads again. */
  onSaved: () => void;
};

/** The parts that open today's form until #1845. */
const ON_THE_FORM = ['Hit points', 'Figures', 'Name', 'Looks', 'Outlook', 'Languages', 'Background', 'Backstory'];

type EditBookProps = { db: Db; user: CurrentUser; onForm: () => void; onClose: () => void };

export function EditBook({ editing, status, ...props }: EditBookProps & { editing: SheetEditing | null; status: ReactNode }) {
  if (editing) return <Book {...props} {...editing} />;
  return (
    <Dialog label="Edit" untitled onClose={props.onClose}>
      {status}
    </Dialog>
  );
}

function Book({ db, user, character, fieldDefs, setting, points: setup, waiting, onSaved, onForm, onClose }: EditBookProps & SheetEditing) {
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

  // The scores stepped on this visit, by field.
  const [stepped, setStepped] = useState<Record<string, number>>({});
  const figures = characterFigures(setting, character, fieldDefs);
  const scores = scoresOf(setting, fieldDefs, character.fields);
  const rows = scores.shown.map((key) => {
    const field = scores.fieldOf(key)!.key;
    const was = scores.now(key);
    const request = waiting.find((c) => c.field === field) ?? null;
    return { field, label: figures.abilityName(key).long, was, request, shown: stepped[field] ?? request?.to ?? was };
  });
  const changed = rows.filter((r) => r.shown !== (r.request?.to ?? r.was));

  function step(skill: ExpertiseSkill, by: 1 | -1) {
    const why = stepRefusal(setup!.rule, skill, now, { left, allowed }, by, figurePercent);
    if (why) return refuse(why);
    setMoved({ seen: saved, now: cleanExpertise({ ...now, [skill.code]: (now[skill.code] ?? 0) + by }) });
  }

  /** Saves the points in one change, then sends each changed score; the words of what was refused, or null. */
  async function save(): Promise<string | null> {
    if (setup && pointsChanged) {
      const result = await runCommand(registry, db, user, movePoints, { character, seen: saved, points: now });
      if (!result.ok) {
        // Moved on another device since: the rows show the latest, to start again from.
        if (result.reason === 'stale') setMoved(null);
        return result.message;
      }
      setMoved(null);
      void pointsToast(toast, { db, user, campaignId: character.campaignId, command: movePoints.name, target: result.target, text: doneWords(setup, saved, now, figurePercent), onUndone: onSaved });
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
    if (!pointsChanged && changed.length === 0) return onClose();
    const button = tappedButton();
    setBusy(true);
    const why = await save();
    setBusy(false);
    onSaved();
    if (why) return failed(why, button);
    onClose();
  }

  const form = () => (pointsChanged || changed.length > 0 ? refuse('Tap Done first, so your changes are kept.') : onForm());
  const sections = [...(setup ? [{ id: 'skills', title: 'Skills' }] : []), { id: 'scores', title: 'Scores' }, ...ON_THE_FORM.map((title) => ({ id: title, title, leaves: form }))];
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
          ) : rows.length > 0 ? (
            <ul className="edit-book__rows">
              {rows.map(({ field, label, was, shown }) => (
                <EditRow key={field} name={label} {...(shown === was ? {} : { line: 'Waits for the GM' })}>
                  <Stepper
                    label={label}
                    value={shown ?? 10}
                    min={1}
                    max={SCORE_MOST}
                    figure={shown === null ? '—' : String(shown)}
                    {...(shown === was ? {} : { was: was === null ? '—' : String(was) })}
                    onChange={(value) => !busy && setStepped((all) => ({ ...all, [field]: value }))}
                    onLimit={(side) => refuse(SCORE_LIMIT[side])}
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
