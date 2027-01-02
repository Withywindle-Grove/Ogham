// Several files picked with Import files (#507; page 58, frames 58-2, 58-3 and 58-10, approved 2026-12-02; spec
// supplement-import, B4): the order they run in, before anything is saved; then each file's preview in the library's
// page, as a single Update's is, with Cancel (Francis, 2026-12-03: "follow P1: inline with Cancel"; 58-3 draws a pop-up);
// then one toast with one Undo for the whole run (p58-3). No Skip: Cancel ends the run, and what is saved stays (p58-2).
// The order and the saves are updateAll.ts's; this file holds only the steps and their words.
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import { listWords } from '../core/nameWords.ts';
import type { Db } from '../core/supabase.ts';
import type { LibraryPack } from '../modules/library/library.ts';
import type { ReadPack } from '../modules/library/packFile.ts';
import { loadKeptPictures, packPictureName } from '../modules/library/packPictures.ts';
import { requiredIds } from '../modules/library/libraryList.ts';
import { writtenMetaId } from '../modules/library/packMeta.ts';
import { NOT_RULES, planUpdateAll, saveInRun, undoRun, type PlannedPack, type SavedInRun, type SkippedFile, type UpdateAllPlan } from '../modules/library/updateAll.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { ListRow, RowList, WarningSign } from '../ui/parts.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { savePackPictures, type SavedPack } from './importPictures.ts';
import { leftPages, picturesLeftBehind, readPickedFile, updatePreview, withReplacedNotes, type ChosenBundle } from './packImport.ts';
import { PackPreview, type Preview } from './PackPreview.tsx';
import { registry } from './services.ts';

type Plan = UpdateAllPlan<LibraryPack>;

/** Where the run is: reading the files, their order, one file's preview, or stopped at one that did not save. */
type Step =
  | { kind: 'reading'; count: number }
  | { kind: 'order'; count: number; plan: Plan }
  | { kind: 'file'; plan: Plan; at: number; preview: Preview; busy: boolean }
  | { kind: 'stopped'; plan: Plan; at: number; /** Null when the preview itself could not be read. */ preview: Preview | null; message: string; noAnswer: boolean };

/** What a run needs of the library's page: its list, and the one "saving" it shares with the page's other saves. */
interface Library {
  db: Db;
  user: CurrentUser;
  packs: readonly LibraryPack[];
  saving: { isBusy: () => boolean; setBusy: (busy: boolean) => void };
  /** The list reads again: a file was saved, or the run was undone. */
  onChanged: () => void;
  /** Opens the file picker again ("Pick other files"). */
  onPickAgain: () => void;
  /** A tap while a file is being saved: the page's own words for it. */
  onStillSaving: () => void;
}

export function useUpdateAll({ db, user, packs, saving, onChanged, onPickAgain, onStillSaving }: Library): { active: boolean; pick: (files: readonly File[]) => void; preview: ReactNode; popUp: ReactNode } {
  const [step, setStep] = useState<Step | null>(null);
  const toast = useToast();
  // Each run has its own number: an answer that comes after its run was closed is dropped.
  const run = useRef(0);
  const saved = useRef<SavedInRun[]>([]);
  const withoutPictures = useRef<string[]>([]);
  const bundles = useRef(new Map<ReadPack, ChosenBundle>());
  const left = useRef(false);
  // A file is being saved: leaving the page then waits for its answer, so the run still ends in one toast.
  const landing = useRef(false);

  async function pick(files: readonly File[]) {
    const mine = ++run.current;
    saved.current = [];
    withoutPictures.current = [];
    bundles.current = new Map();
    setStep({ kind: 'reading', count: files.length });
    const read = [];
    for (const file of files) {
      // A file that can't even be opened (gone from its cloud folder, say) is named and skipped, like one that can't be read.
      const chosen = await readPickedFile(file).catch(() => ({ ok: false as const, message: 'the file did not open.' }));
      if (run.current !== mine) return;
      if (chosen.ok && chosen.bundle) bundles.current.set(chosen.pack, chosen.bundle);
      read.push({ file: file.name, read: chosen });
    }
    setStep({ kind: 'order', count: files.length, plan: planUpdateAll(read, packs) });
  }

  /** One file's preview, read only now: what it changes depends on the files saved before it. */
  async function show(plan: Plan, at: number) {
    const mine = run.current;
    const { pack: file, target } = plan.run[at]!;
    saving.setBusy(true);
    const pack = await withReplacedNotes(db, packs, file).catch(() => file);
    const made = target ? await updatePreview(db, target, pack).catch(() => ({ ok: false as const, message: NOT_READ })) : { ok: true as const, preview: { mode: 'import' as const, pack } };
    saving.setBusy(false);
    if (run.current !== mine) return;
    setStep(made.ok ? { kind: 'file', plan, at, preview: made.preview, busy: false } : { kind: 'stopped', plan, at, preview: null, message: made.message, noAnswer: false });
    if (made.ok) document.scrollingElement?.scrollTo?.({ top: 0 });
  }

  async function save(plan: Plan, at: number, preview: Preview) {
    if (saving.isBusy()) return onStillSaving();
    const { pack: file, target } = plan.run[at]!;
    setStep({ kind: 'file', plan, at, preview, busy: true });
    saving.setBusy(true);
    landing.current = true;
    const result = await saveInRun(registry, db, user, { target, pack: preview.pack });
    if (!result.ok) {
      saving.setBusy(false);
      landing.current = false;
      // The page left meanwhile: what the run saved before it is said by the toast all the same.
      if (left.current) return finish(true);
      return setStep({ kind: 'stopped', plan, at, preview, message: result.message, noAnswer: result.noAnswer === true });
    }
    const { packId, ownerUserId } = result.value;
    if (!(await broughtPictures(db, user, { id: packId, ownerUserId }, preview.pack, bundles.current.get(file), target !== null))) withoutPictures.current.push(result.value.name);
    saving.setBusy(false);
    landing.current = false;
    saved.current.push(result.value);
    onChanged();
    if (left.current || at + 1 === plan.run.length) return finish(left.current && at + 1 < plan.run.length);
    await show(plan, at + 1);
  }

  /** The run is over: one toast says what was done, with one Undo for all of it. Nothing saved: nothing to say. */
  function finish(early: boolean) {
    run.current++;
    setStep(null);
    const done = saved.current;
    saved.current = [];
    if (done.length === 0) return;
    const pictures = withoutPictures.current;
    toast({
      text: `${savedWords(done)}${early ? ' The rest was not saved.' : ''}`,
      ...(pictures.length > 0 ? { warning: `Not all pictures came with ${listWords(pictures)}. Tap Update there and pick the .zip.` } : {}),
      onUndo: () =>
        void undoRun(registry, db, user, done, saving).then((notUndone) => {
          onChanged();
          if (notUndone.length > 0) toast({ text: notUndone.map(({ name, message }) => `${name} was not undone. ${message}`).join(' '), error: true });
        }),
    });
  }

  const leave = useEffectEvent(() => {
    if (!landing.current) finish(true);
  });
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      leave();
    };
  }, []);

  const close = () => finish(true);
  const file = step?.kind === 'file' ? step : null;
  return {
    active: step !== null,
    pick: (files) => void pick(files),
    preview: file && (
      <PackPreview
        key={file.at}
        preview={file.preview}
        busy={file.busy}
        run={{ at: file.at + 1, of: file.plan.run.length, next: file.plan.run[file.at + 1]?.pack.meta.name ?? null }}
        onSave={() => void save(file.plan, file.at, file.preview)}
        onCancel={() => (saving.isBusy() ? onStillSaving() : close())}
      />
    ),
    popUp: step && step.kind !== 'file' && (
      <StepPopUp
        step={step}
        packs={packs}
        saved={step.kind === 'stopped' ? saved.current : []}
        onClose={close}
        onStart={(plan) => (saving.isBusy() ? onStillSaving() : void show(plan, 0))}
        onRetry={(now) => (saving.isBusy() ? onStillSaving() : void (now.preview ? save(now.plan, now.at, now.preview) : show(now.plan, now.at)))}
        onPickAgain={() => {
          close();
          onPickAgain();
        }}
      />
    ),
  };
}

const NOT_READ = "Couldn't load what's in your library now. Try again.";

/** Keeps the file's pictures with the saved pack; false when one that the pack names is not kept with it. */
async function broughtPictures(db: Db, user: CurrentUser, saved: SavedPack, pack: ReadPack, bundle: ChosenBundle | undefined, updated: boolean): Promise<boolean> {
  const named = pack.sheet !== undefined || pack.entries.some((entry) => entry.kind === 'map');
  const brought = bundle && (await savePackPictures(db, user, saved, pack, bundle));
  if (brought && brought.out.length > 0) return false;
  if (!named) return true;
  const kept = updated ? await loadKeptPictures(db, saved.id) : new Set<string>();
  // A read that fails says nothing, rather than warn of pictures the pack may already have.
  if (!kept) return true;
  return (brought ? leftPages(brought.missingSheet).filter((page) => !kept.has(packPictureName(page))) : picturesLeftBehind(pack, kept, false)).length === 0;
}

/** "Updated 2 and added 1." */
export function savedWords(saved: readonly Pick<SavedInRun, 'undo'>[]): string {
  const added = saved.filter((one) => one.undo === null).length;
  const updated = saved.length - added;
  const words = [updated > 0 && `updated ${updated}`, added > 0 && `added ${added}`].filter((word): word is string => Boolean(word)).join(' and ');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}.`;
}

/** A planned file's line: "Update. In 2 campaigns. Needs Fen Rules, Advanced." or "New: added to your library." */
export function orderLine({ target, pack }: PlannedPack<LibraryPack>, names: ReadonlyMap<string, string>): string {
  const campaigns = target?.usedBy.length ?? 0;
  const what = !target ? 'New: added to your library.' : campaigns === 0 ? 'Update.' : `Update. In ${campaigns === 1 ? '1 campaign' : `${campaigns} campaigns`}.`;
  const needs = requiredIds(pack.meta.extra.requires).map((id) => names.get(id) ?? id);
  return needs.length > 0 ? `${what} Needs ${listWords(needs)}.` : what;
}

/** Each need's name: the library's packs, and over them the files of this run. */
function namesById(packs: readonly LibraryPack[], plan: Plan): Map<string, string> {
  const named = (extra: unknown, name: string) => {
    const id = writtenMetaId(extra);
    return id ? [[id, name] as const] : [];
  };
  return new Map([...packs.flatMap((pack) => named(pack.extraMeta, pack.name)), ...plan.run.flatMap(({ pack }) => named(pack.meta.extra, pack.meta.name))]);
}

/** The skipped files as sentences, one for each cause: a cycle's files share theirs. */
export const skippedLines = (skipped: readonly SkippedFile[]): Pick<SkippedFile, 'subject' | 'reason'>[] => [...new Map(skipped.map(({ subject, reason }) => [`${subject} ${reason}`, { subject, reason }])).values()];

/** What a stopped run says (58-3): what is saved, what is not and why, and what waits. */
export function stoppedWords(saved: readonly SavedInRun[], name: string, { message, noAnswer }: { message: string; noAnswer: boolean }, waiting: readonly string[]): string[] {
  const said = (names: string[], did: string) => (names.length > 0 ? `${listWords(names)} ${names.length === 1 ? 'is' : 'are'} ${did}. ` : '');
  const before = said(saved.filter((one) => one.undo).map((one) => one.name), 'updated') + said(saved.filter((one) => !one.undo).map((one) => one.name), 'added');
  // The save's general words say again what the sentence says; any other cause is told as it came.
  const why = /^Couldn't (update|save) the setting rules\./.test(message) ? 'Nothing of it changed.' : message;
  const now = noAnswer ? `${name} may not have been saved. Check your connection. Look in your library before you try again.` : `${name} could not be saved. ${why}`;
  return [`${before}${now}`, ...(waiting.length > 0 ? [`${listWords(waiting)} ${waiting.length === 1 ? 'waits' : 'wait'} for it.`] : [])];
}

function StepPopUp({
  step,
  packs,
  saved,
  onClose,
  onStart,
  onRetry,
  onPickAgain,
}: {
  step: Exclude<Step, { kind: 'file' }>;
  packs: readonly LibraryPack[];
  saved: readonly SavedInRun[];
  onClose: () => void;
  onStart: (plan: Plan) => void;
  onRetry: (now: Extract<Step, { kind: 'stopped' }>) => void;
  onPickAgain: () => void;
}) {
  if (step.kind === 'reading') {
    return (
      <Dialog label={`Update from ${step.count} files`} onClose={onClose}>
        <p role="status">Reading {step.count} files…</p>
        <div className="dialog__actions">
          <button type="button" className="button-primary" aria-busy>
            Reading…
          </button>
        </div>
      </Dialog>
    );
  }
  if (step.kind === 'stopped') {
    const name = step.plan.run[step.at]!.pack.meta.name;
    return (
      <Dialog label={`Stopped at ${name}`} onClose={onClose}>
        <div className="library__pop-words">
          {stoppedWords(saved, name, step, step.plan.run.slice(step.at + 1).map(({ pack }) => pack.meta.name)).map((words) => (
            <p key={words}>{words}</p>
          ))}
        </div>
        <Foot main="Try again" onMain={() => onRetry(step)} />
      </Dialog>
    );
  }
  const { plan, count } = step;
  const first = plan.run[0];
  if (!first && plan.skipped.every(({ reason }) => reason === NOT_RULES)) {
    return (
      <Dialog label="Nothing to update" onClose={onClose}>
        <div className="library__pop-words">
          <p>None of these {count} files is a rules file.</p>
        </div>
        <Foot main="Pick other files" onMain={onPickAgain} />
      </Dialog>
    );
  }
  const names = namesById(packs, plan);
  return (
    <Dialog label={`Update from ${count} files`} onClose={onClose}>
      {first && (
        <section className="library__pop-list">
          <SectionHeading level={3}>In this order</SectionHeading>
          <RowList dotted>
            {plan.run.map((planned, i) => (
              <ListRow key={planned.file} icon={<strong>{i + 1}</strong>} title={planned.pack.meta.name} sub={orderLine(planned, names)} />
            ))}
          </RowList>
        </section>
      )}
      {plan.skipped.length > 0 && (
        <section>
          <SectionHeading level={3}>Skipped: {plan.skipped.length}</SectionHeading>
          <ul className="library__skipped">
            {skippedLines(plan.skipped).map(({ subject, reason }) => (
              <li key={`${subject} ${reason}`}>
                <WarningSign />
                <span>
                  <strong>{subject}</strong> {reason}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {first ? <Foot main={`Start with ${first.pack.meta.name}`} onMain={() => onStart(plan)} /> : <Foot main="Pick other files" onMain={onPickAgain} />}
    </Dialog>
  );
}

/** A pop-up's one wide button; its Close is the pop-up's own ✕ (tf-8). */
function Foot({ main, onMain }: { main: string; onMain: () => void }) {
  return (
    <div className="dialog__actions">
      <button type="button" className="button-primary" onClick={onMain}>
        {main}
      </button>
    </div>
  );
}
