import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import {
  describeEntry,
  groupEntries,
  loadLog,
  loadLogNames,
  moveGroupsOf,
  LOG_PAGE,
  loadTurnLineNames,
  turnLineIds,
  shownInLog,
  undoTarget,
  type LogEntry,
  type LogEvent,
  type LogNames,
} from '../core/events.ts';
import { listenToCampaign, Settle } from '../core/storeTicks.ts';
import { addNote, editNote, loadNotes, type Note } from '../core/notes.ts';
import { packUpdateLists } from '../modules/library/libraryLog.ts';
import { loadParty, type PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { cameBackText, undoChange, type CameBack } from '../core/undo.ts';
import { rollEarlier } from '../modules/characters/earlierRoll.ts';
import { undoAllowedTraining } from '../modules/characters/trainingUndo.ts';
import { patronPickOf, undoPickPatron } from '../modules/characters/patronPick.ts';
import { undoActivity } from '../modules/expedition/activityPlay.ts';
import { methodsOf, readExploration } from '../modules/expedition/modes.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { coinAmountIn } from '../modules/inventory/purse.ts';
import { loadCampaignSetting } from './campaignSetting.ts';
import { reversedForm } from '../modules/characters/magicTabView.ts';
import { loadCreationsOf, patronLineActors } from '../modules/characters/patronStanding.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { patronWordsIn } from './patronGarb.ts';
import { setPlaceMap } from '../modules/expedition/placeMap.ts';
import { undoAddedMap } from './PlaceMap.tsx';
import { PanelFirstRow } from './LogPanel.tsx';
import { activityRunOf, logOffersUndo } from './logUndo.ts';
import { registry } from './services.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { GmMark } from '../ui/GmLine.tsx';
import { InfoButton, StackedButton, Switch } from '../ui/parts.tsx';
import './LogView.css';

// The lines only the GM reads that carry the "Only you" mark (the GM's line part's Mark variant; page 65, 65-9: a
// dismissed encounter check; and an encounter's reaction, EN4, 65-8 A and 65-14). Other GM-alone lines stay unmarked, as built.
const ONLY_YOU: ReadonlySet<string> = new Set(['check.dismiss', 'encounter.reaction']);

/** How long an open log waits after a read again that failed before it sends the next (ms): twice as long each time, to a most. */
const READ_AGAIN_FIRST = 2_000;
const READ_AGAIN_MOST = 60_000;
/** A read out for longer than this (ms) hangs: the next change sends a new one. */
const READ_HANGS = 5_000;

/** What a level's record, or an earlier roll's, says it brought (`picks.words`). */
function wordsOf(row: Record<string, unknown>): string[] {
  const picks = row.picks && typeof row.picks === 'object' ? (row.picks as { words?: unknown }) : {};
  return Array.isArray(picks.words) ? picks.words.filter((w): w is string => typeof w === 'string') : [];
}

/**
 * The words under a level's line (75-F2): its hit points and what it brought, as the record kept them; under an earlier
 * level's roll (#2569), what it gave; under a level's Undo, that the level waits again and the training stays done (lu-31). Null on any other line.
 */
export function levelLineSub(entry: LogEntry): string | null {
  const earlier = entry.main.type === rollEarlier.name && entry.events.find((e) => e.targetTable === 'earlier_rolls')?.after;
  if (earlier) return wordsOf(earlier).join('; ') || null;
  const record = entry.events.find((e) => e.targetTable === 'level_ups');
  if (!record) return null;
  const row = record.after ?? record.before ?? {};
  const level = typeof row.level === 'number' ? row.level : null;
  if (entry.main.type === 'event.undo') {
    if (level === null) return null;
    return `Level ${level} waits again${typeof row.training_id === 'string' ? '; the training stays done' : ''}`;
  }
  if (entry.main.type !== 'level.confirm') return null;
  const actor = entry.events.find((e) => e.targetTable === 'actors');
  const before = typeof actor?.before?.hp_max === 'number' ? actor.before.hp_max : null;
  const after = typeof actor?.after?.hp_max === 'number' ? actor.after.hp_max : null;
  const parts = [before !== null && after !== null ? `Hit points ${before} → ${after}` : null, ...wordsOf(row)].filter((p): p is string => !!p);
  return parts.length > 0 ? parts.join('; ') : null;
}

import { tappedButton, useRefusal } from '../ui/refusal.tsx';

// The campaign's log: newest first, simple by default, every change with Verbose. Updates live; shows only
// what this person may see (the database's rules decide). It opens from the top row's Log button (2026-10-23);
// neither Scene shows lines of it (scene-build SB3; #1671, #2312).
// Anyone writes a note (optionally about a character). Tap a line for its actions: add a note to it, Undo
// (your own lines; the GM's on every line; not for making or deleting things), or edit your note.
interface LogViewProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** Something changed through the log (an undo), so the screen around it can refresh. */
  onChanged?: () => void;
}

export function LogView(props: LogViewProps) {
  return (
    <MainForms>
      <LogPage {...props} />
    </MainForms>
  );
}

function LogPage({ db, user, campaignId, onChanged }: LogViewProps) {
  const [events, setEvents] = useState<LogEvent[] | null | 'error'>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [party, setParty] = useState<PartyMember[]>([]);
  const [names, setNames] = useState<LogNames | null>(null);
  // Next turn's Player Actions on the page, by the line's id (#948): its log line names each character's action.
  const [turnLines, setTurnLines] = useState<LogNames['turnLines']>(undefined);
  // A line of a patron's favour names the patron by its pack's word (#2190): from the setting, and these characters' patrons.
  const [setting, setSetting] = useState<CampaignSetting | null>(null);
  const [creations, setCreations] = useState<ReadonlyMap<string, unknown>>(new Map());
  const [verbose, setVerbose] = useState(false);
  const [more, setMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  // How many lines the reads ask for: a page, and one more for each Show older, so that a read again keeps them.
  const wanted = useRef(LOG_PAGE);
  // Reads the log again now, or after the read that is out, as the effect below set them up.
  const read = useRef<() => Promise<void>>(() => Promise.resolve());
  const readNext = useRef<() => void>(() => undefined);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const { tip, failed } = useRefusal();
  const [writing, setWriting] = useState(() => drafts.has(campaignId));
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    // Only the answer of the last read sent counts: an older one may still hold a line taken from this reader since. A
    // change heard while a read is out is read just after its answer.
    let sent = 0;
    // The first answer is in: a read again that fails then leaves the lines, and is sent again until one answers.
    let answered = false;
    let wait = READ_AGAIN_FIRST;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // When the read that is out was sent (null: none is), and whether a change was heard meanwhile: one more read follows.
    let out: number | null = null;
    let heard = false;
    // The newest lines, the notes, and fresh names (a new entry may mention a new character or company).
    const load = () => {
      const mine = ++sent;
      const latest = () => current && mine === sent;
      const readFailed = () => {
        if (!latest()) return;
        if (!answered) return setEvents('error');
        retry = setTimeout(() => void load(), wait);
        wait = Math.min(wait * 2, READ_AGAIN_MOST);
      };
      clearTimeout(retry);
      out = Date.now();
      heard = false;
      return Promise.all([
        loadLog(db, campaignId, { verbose, count: wanted.current }),
        loadLogNames(db, campaignId, user.id),
        loadNotes(db, campaignId),
        // The party, for the note form's About chips.
        loadParty(db, campaignId),
        // The setting's coin names for the purse lines (December step 6b); without them a coin shows by its key.
        loadCampaignSetting(db, user.id, campaignId).catch(() => null),
      ]).then(
        ([page, found, foundNotes, foundParty, setting]) => {
          if (!latest()) return;
          if (!page) return readFailed();
          answered = true;
          wait = READ_AGAIN_FIRST;
          // Spells by their pack id (dec-8 B): a cast's line names the spell ("cast Mire lamp for Wren"), from the setting the reader's device has.
          // A pack's people by their pack id (dec5-gaps E, dg-16): a held send's GM line names whose it was; only the GM's read has them.
          const byKind = (kind: string) => new Map((setting?.all ?? []).filter((e) => e.kind === kind).map((e) => [e.packEntryId, e.name]));
          // Each reversible spell's reversed name, from the same read (#2386): a cast the reversed way is named by it.
          const reversedSpells = new Map((setting?.all ?? []).flatMap((e) => (e.kind === 'spell' ? [[e.packEntryId, reversedForm(e.data, []).name] as const] : [])).filter(([, name]) => name !== ''));
          // The exploration methods by id (EB7): a change of method's line names the method ("Now exploring by Wilderness.").
          const modeNames = new Map(methodsOf(readExploration(setting?.rulesSets ?? []).modes).map((m) => [m.id, m.name]));
          setNames({ ...found, coinAmount: coinAmountIn(denominationsOf(setting?.rulesSets ?? [])), spells: byKind('spell'), reversedSpells, heldPeople: byKind('npc'), modeNames });
          setSetting(setting);
          setNotes(foundNotes ?? []);
          setParty(foundParty ?? []);
          setEvents(page.events);
          setMore(page.more);
        },
        readFailed,
      ).finally(() => {
        if (!latest()) return;
        out = null;
        if (heard) void load();
      });
    };
    read.current = load;
    readNext.current = () => {
      // A read that hangs holds up no other.
      if (out !== null && Date.now() - out < READ_HANGS) heard = true;
      else void load();
    };
    void load();
    return () => {
      current = false;
      clearTimeout(retry);
    };
  }, [db, campaignId, user.id, verbose, version]);

  useEffect(() => {
    // Any change of the campaign, also one with no line for this reader (#2067): a message or a call to adventure taken
    // back takes its lines from a player, and sends them none. A burst of changes is one read; so is what changed
    // before the page heard the changes.
    const settle = new Settle(() => readNext.current());
    const stop = listenToCampaign(db, campaignId, (upTo) => settle.heard(upTo), () => void read.current(), () => settle.heard(Infinity));
    return () => {
      stop();
      settle.stop();
    };
  }, [db, campaignId]);

  async function older() {
    if (loadingOlder) return;
    setLoadingOlder(true);
    wanted.current += LOG_PAGE;
    await read.current();
    setLoadingOlder(false);
  }

  /**
   * Runs an action from the log, then refreshes it. A refused action that may still have changed something (`changed`:
   * the log's Undo of a shown map can hide it and then be refused the untie) refreshes too, and keeps its problem text.
   */
  async function act<T>(action: () => Promise<{ ok: boolean; message?: string; value?: T; changed?: boolean }>, done: string | ((value: T | undefined) => string), changesData = false) {
    // Table 92-T: a refusal back while the tapped Undo (or Save) is on screen is the pop-up from it, else an error toast.
    const button = tappedButton();
    setBusy(true);
    setNotice(null);
    const result = await action();
    setBusy(false);
    if (!result.ok) {
      failed(result.message ?? 'Something went wrong.', button);
      if (result.changed) {
        setVersion((v) => v + 1);
        if (changesData) onChanged?.();
      }
      return false;
    }
    setNotice(typeof done === 'function' ? done(result.value) : done);
    setOpen(null);
    setVersion((v) => v + 1);
    if (changesData) onChanged?.();
    return true;
  }

  const lineIds = Array.isArray(events) ? turnLineIds(events).join(',') : '';
  useEffect(() => {
    if (!lineIds) return;
    let current = true;
    void loadTurnLineNames(db, lineIds.split(',')).then((found) => current && setTurnLines(found));
    return () => {
      current = false;
    };
  }, [db, lineIds]);

  const patronActors = Array.isArray(events) ? patronLineActors(events).join(',') : '';
  useEffect(() => {
    if (!patronActors) return;
    let current = true;
    void loadCreationsOf(db, patronActors.split(',')).then((found) => current && found && setCreations(found));
    return () => {
      current = false;
    };
  }, [db, patronActors]);
  const patronWords = useMemo(() => new Map([...creations].map(([id, creation]) => [id, patronWordsIn(setting, creation).said])), [creations, setting]);

  const gm = isGm(user, campaignId);
  const loaded = Array.isArray(events) ? events : [];
  const eventIds = new Set(loaded.map((e) => e.id));
  const eventTypes = new Map(loaded.map((e) => [e.id, e.type]));
  // What each undo undid, for its line ("You undid a drop: …").
  const named = names && { ...names, eventTypes, moveGroups: moveGroupsOf(loaded), turnLines, patronWords };
  const undone = new Set(loaded.flatMap((e) => (e.revertsEventId ? [e.revertsEventId] : [])));
  const noteById = new Map(notes.map((n) => [n.id, n]));
  const mayEdit = (note: Note) => gm || note.authorUserId === user.id;
  // A note added to an entry on this page shows under that entry, not as a line of its own.
  // Saved marching orders' lines, and their Undos, are left out (FB-9).
  const entries = groupEntries(loaded).filter(
    (entry) => !(entry.main.type === 'note.add' && eventIds.has(String(entry.main.after?.annotates_event_id ?? ''))) && shownInLog(entry, eventTypes),
  );

  return (
    <section className="log" aria-label="Log">
      <PanelFirstRow>
        {!writing && (
          <button type="button" className="button-secondary" onClick={() => setWriting(true)}>
            Write a note
          </button>
        )}
        <Switch label="Verbose: every change, like each HP tick" on={verbose} onChange={(on) => {
          wanted.current = LOG_PAGE;
          setVerbose(on);
        }} />
      </PanelFirstRow>

      {writing && (
        <NoteForm
          tile
          label="Note"
          submit="Save note"
          busy={busy}
          about={party}
          initial={drafts.get(campaignId) ?? ''}
          onDraft={(text) => (text ? drafts.set(campaignId, text) : drafts.delete(campaignId))}
          onCancel={() => {
            drafts.delete(campaignId);
            setWriting(false);
          }}
          onSave={async (text, aboutActorId) => {
            if (await act(() => runCommand(registry, db, user, addNote, { campaignId, text, aboutActorId }), 'Note saved.')) {
              drafts.delete(campaignId);
              setWriting(false);
            }
          }}
        />
      )}

      {tip}
      {notice && (
        <p className="log__notice" role="status">
          {notice}
        </p>
      )}
      {events === null && <p role="status">Opening…</p>}
      {events === 'error' && (
        <ErrorLine>Couldn't load the log. Check your connection and try again.</ErrorLine>
      )}
      {Array.isArray(events) && entries.length === 0 && (
        <p className="log__empty">The log is blank. What happens at the table is kept here.</p>
      )}
      {entries.length > 0 && names && (
        <ol className="log__list tile-surface">
          {entries.map((entry) => (
            <LogLine
              key={entry.main.id}
              entry={entry}
              line={describeEntry(entry, named ?? names, registry)}
              open={open === entry.main.id}
              onToggle={() => setOpen(open === entry.main.id ? null : entry.main.id)}
              note={entry.main.targetTable === 'notes' ? noteById.get(entry.main.targetId ?? '') : undefined}
              annotations={notes.filter((n) => entry.events.some((e) => e.id === n.annotatesEventId))}
              names={names}
              undone={entry.events.some((e) => undone.has(e.id))}
              canUndo={logOffersUndo(entry, { gm, userId: user.id, retired: user.retired?.includes(campaignId) ?? false }, registry.undoKinds())}
              mayEdit={mayEdit}
              busy={busy}
              onUndo={() =>
                act(
                  () => {
                    // An activity (M5b step 3) has its own undo: the yield it made comes out of the pack (D3).
                    const runId = activityRunOf(entry);
                    if (runId) {
                      return runCommand(registry, db, user, undoActivity, { campaignId, runId, authorUserId: entry.main.actorUserId }).then((r) =>
                        r.ok ? { ok: true as const, value: null } : r,
                      );
                    }
                    // A patron picked in play (#2681): its own Undo takes the garb out of the pack too.
                    const picker = patronPickOf(entry);
                    if (picker) {
                      return runCommand(registry, db, user, undoPickPatron, { campaignId, characterId: picker, authorUserId: entry.main.actorUserId }).then((r) => (r.ok ? { ok: true as const, value: null } : r));
                    }
                    // A map added to a place: the same path as the toast's Undo, so a map shown since is hidden from the
                    // players again before the place is untied (#958's re-review).
                    const mapId = entry.main.type === setPlaceMap.name ? entry.main.after?.map_asset_id : null;
                    if (typeof mapId === 'string') {
                      // A refusal may come after the hide stood (Hidden, but still tied), so the log and the Scene's
                      // eye read again whatever the outcome; reading again when nothing changed is harmless.
                      return undoAddedMap(db, user, campaignId, mapId, entry.main.id, entry.main.actorUserId).then((outcome) =>
                        outcome?.error ? { ok: false as const, message: outcome.text, changed: true } : { ok: true as const, value: null },
                      );
                    }
                    // The GM's Allow of a training (LU10, #832): one Undo returns the coin too, as the Allow's toast does.
                    if (entry.main.type === 'training.allow') return undoAllowedTraining(registry, db, user, campaignId, entry.main.id, entry.main.actorUserId);
                    // A step's morning reset (its own line, #1097) is undone through the step's own lead: one Undo for the step.
                    return undoTarget(db, campaignId, entry).then((eventId) => runCommand(registry, db, user, undoChange, { campaignId, eventId, authorUserId: entry.main.actorUserId }));
                  },
                  // A give some of which was used: what's left came back, and how much was used (5b).
                  (back: CameBack | null | undefined) => cameBackText(back ?? null, undefined, names?.coinAmount) ?? 'Undone.',
                  true,
                )
              }
              onAnnotate={(text) =>
                act(() => runCommand(registry, db, user, addNote, { campaignId, text, annotatesEventId: entry.main.id }), 'Note added.')
              }
              onEdit={(note, text) => act(() => runCommand(registry, db, user, editNote, { note, text }), 'Note saved.')}
            />
          ))}
        </ol>
      )}
      {more && (
        <button type="button" className="button-secondary" aria-busy={loadingOlder} onClick={() => void older()}>
          {loadingOlder ? 'Loading…' : 'Show older'}
        </button>
      )}
    </section>
  );
}

// One line of the log. Tapping it shows what you can do with it.
function LogLine({
  entry,
  line,
  open,
  onToggle,
  note,
  annotations,
  names,
  undone,
  canUndo,
  mayEdit,
  busy,
  onUndo,
  onAnnotate,
  onEdit,
}: {
  entry: LogEntry;
  line: string;
  open: boolean;
  onToggle: () => void;
  /** The note itself, for a "wrote a note" line. */
  note: Note | undefined;
  /** Notes people added to this line. */
  annotations: Note[];
  names: LogNames;
  undone: boolean;
  canUndo: boolean;
  mayEdit: (note: Note) => boolean;
  busy: boolean;
  onUndo: () => Promise<boolean>;
  onAnnotate: (text: string) => Promise<boolean>;
  onEdit: (note: Note, text: string) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<'menu' | 'annotate' | Note>('menu');
  const actionsId = useId();
  const author = (n: Note) => (n.authorUserId === names.me ? 'You' : (names.people.get(n.authorUserId ?? '') ?? 'Someone'));
  const edited = (n: Note) => n.updatedAt > n.createdAt;

  return (
    <li className="log__entry">
      <button type="button" className="log__line-button" aria-expanded={open} aria-controls={actionsId} onClick={onToggle}>
        <span className="log__line">
          {line}
          {ONLY_YOU.has(entry.main.type) && (
            <>
              {' '}
              <GmMark />
            </>
          )}
        </span>
        {note && entry.main.type === 'note.add' && <span className="log__note-text">{note.text}</span>}
        {entry.main.fiat && entry.main.reason && <span className="log__reason">Reason: {entry.main.reason}</span>}
        {levelLineSub(entry) && <span className="log__note-text">{levelLineSub(entry)}</span>}
        {entry.main.type === 'note.edit' && typeof entry.main.before?.text === 'string' && (
          <span className="log__note-text">Was: {entry.main.before.text}</span>
        )}
        <span className="log__meta">
          <time dateTime={entry.main.createdAt}>{when(entry.main.createdAt)}</time>
          {entry.main.fiat && (
            <span className="log__fiat">
              {', '}
              <Seal /> Fiat
            </span>
          )}
          {entry.main.level === 'verbose' && ', verbose'}
          {undone && ', undone'}
          {note && entry.main.type === 'note.add' && edited(note) && ', edited'}
        </span>
      </button>

      {annotations.length > 0 && (
        <ul className="log__annotations">
          {annotations.map((n) => (
            <li key={n.id} className="log__annotation">
              <span>
                <strong>{author(n)}:</strong> {n.text}
                {edited(n) && <span className="log__meta">, edited</span>}
              </span>
              {mayEdit(n) && (
                <button type="button" className="button-secondary button-secondary--small" aria-label={`Edit note: ${n.text}`} onClick={() => setMode(n)}>
                  Edit
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {(open || typeof mode === 'object') && (
        <div id={actionsId} className="log__actions">
          {mode === 'menu' && (
            <>
              {entry.main.type === 'library.update' && <PackUpdateList entry={entry} />}
              {/* One button group (la-4, #1121): one height, equal widths, each icon left of its word. */}
              <ButtonGroup>
                <StackedButton icon="quill-ink" label="Add a note" beside aria-label={`Add a note to: ${line}`} onClick={() => setMode('annotate')} />
                {note && mayEdit(note) && <StackedButton icon="stabbed-note" label="Edit note" beside aria-label={`Edit note: ${note.text}`} onClick={() => setMode(note)} />}
                {canUndo && !undone && <StackedButton icon="anticlockwise-rotation" label="Undo" beside aria-label={`Undo: ${line}`} busy={busy} onClick={() => void (busy ? undefined : onUndo())} />}
              </ButtonGroup>
            </>
          )}
          {mode === 'annotate' && (
            <NoteForm
              label={`Note on: ${line}`}
              submit="Add note"
              busy={busy}
              onCancel={() => setMode('menu')}
              onSave={async (text) => {
                if (await onAnnotate(text)) setMode('menu');
              }}
            />
          )}
          {typeof mode === 'object' && (
            <NoteForm
              label="Edit note"
              submit="Save note"
              initial={mode.text}
              busy={busy}
              onCancel={() => setMode('menu')}
              onSave={async (text) => {
                if (await onEdit(mode, text)) setMode('menu');
              }}
            />
          )}
        </div>
      )}
    </li>
  );
}

// A new note's unsaved words, by campaign: closing the log (or Escape) keeps them for next time; Cancel and Save
// clear them (ruled 2026-10-24). Kept on this device until the page reloads.
const drafts = new Map<string, string>();

// The note forms open on the page, oldest first: a page has one main button (std-26), so only the newest form's Save is it.
const OpenForms = createContext<{ open: readonly string[]; add: (id: string) => () => void }>({ open: [], add: () => () => undefined });

function MainForms({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<readonly string[]>([]);
  const value = useMemo(
    () => ({
      open,
      add: (id: string) => {
        setOpen((now) => [...now, id]);
        return () => setOpen((now) => now.filter((x) => x !== id));
      },
    }),
    [open],
  );
  return <OpenForms.Provider value={value}>{children}</OpenForms.Provider>;
}

// Writing or editing a note: the text, and (for a new note) which character it's about, if any.
function NoteForm({
  label,
  submit,
  tile = false,
  initial = '',
  about,
  busy,
  onSave,
  onCancel,
  onDraft,
}: {
  label: string;
  submit: string;
  /** In a tile of its own: a new note. A form under a line stands in the list's tile. */
  tile?: boolean;
  initial?: string;
  about?: PartyMember[];
  busy: boolean;
  onSave: (text: string, aboutActorId?: string) => Promise<void>;
  onCancel: () => void;
  onDraft?: (text: string) => void;
}) {
  const id = useId();
  const { open, add } = useContext(OpenForms);
  const added = useRef(add);
  useLayoutEffect(() => added.current(id), [id]);
  const [text, setText] = useState(initial);
  const [aboutId, setAboutId] = useState('');
  // "About…" stays quiet until wanted (ruled 2026-10-24, tentative): one-tap name buttons, the choice as a chip.
  const [picking, setPicking] = useState(false);
  const [explained, setExplained] = useState(false);

  function save(event: FormEvent) {
    event.preventDefault();
    void onSave(text, aboutId || undefined);
  }

  return (
    <form className={tile ? 'log__form tile-surface' : 'log__form'} onSubmit={save} noValidate>
      <div className="field">
        <label className="label" htmlFor={`${id}-text`}>
          {label}
        </label>
        <textarea
          id={`${id}-text`}
          className="field__input field__textarea field__textarea--tile"
          rows={3}
          maxLength={2000}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            onDraft?.(event.target.value);
          }}
        />
      </div>
      {about && about.length > 0 && (
        <div className="log__about">
          {aboutId ? (
            <span className="log__chip">
              About {about.find((m) => m.id === aboutId)?.name}
              <button type="button" className="log__chip-clear" aria-label="Not about anyone" onClick={() => setAboutId('')}>
                ×
              </button>
            </span>
          ) : picking ? (
            <div className="log__about-names" role="group" aria-label="About">
              {about.map((member) => (
                <button
                  key={member.id}
                  type="button"
                  className="button-secondary"
                  onClick={() => {
                    setAboutId(member.id);
                    setPicking(false);
                  }}
                >
                  {member.name}
                </button>
              ))}
            </div>
          ) : (
            <button type="button" className="button-secondary" onClick={() => setPicking(true)}>
              About
            </button>
          )}
          <InfoButton label="About" said="What About does" expanded={explained} onOpen={() => setExplained(!explained)} />
          {explained && <p className="log__explained">A note about a character is seen by whoever can see that character.</p>}
        </div>
      )}
      <div className="dialog__actions dialog__actions--near">
        <button type="button" className="button-secondary" aria-busy={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={open.at(-1) === id ? 'button-primary' : 'button-secondary'} aria-busy={busy}>
          {busy ? 'Saving…' : submit}
        </button>
      </div>
    </form>
  );
}

/** The fiat seal: a small round stamp, always with the word "Fiat" beside it. */
function Seal() {
  return (
    <svg className="log__seal" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <circle cx="8" cy="8" r="6.5" fill="currentColor" />
      <path d="M8 4.2l1.1 2.4 2.6.3-1.9 1.8.5 2.6L8 10l-2.3 1.3.5-2.6-1.9-1.8 2.6-.3z" fill="var(--sheet)" />
    </svg>
  );
}

/** "2:31 PM" today; "Oct 19, 2:31 PM" before that. */
function when(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) return time;
  return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
}

/** What a "setting rules updated" line changed, by name (only what this person may see). */
function PackUpdateList({ entry }: { entry: LogEntry }) {
  const lists = packUpdateLists(entry);
  const parts = (['added', 'changed', 'removed'] as const).filter((part) => lists[part].length > 0);
  if (parts.length === 0) return <p className="log__note-text">No entries changed.</p>;
  return (
    <dl className="log__changes">
      {parts.map((part) => (
        <div key={part}>
          <dt>{part[0]!.toUpperCase() + part.slice(1)}</dt>
          <dd>{lists[part].join(', ')}</dd>
        </div>
      ))}
    </dl>
  );
}
