// The GM's Mentors list (the level-up loop, LU10, #832; page 75, frame 75-D4, approved 2026-12-08; lu-16, lu-19):
// every loaded pack's people with a mentor block, then the people the GM marked, each with their class and level,
// where to find them and where they come from (the pack's name, or "You marked them"), and Shown or Show players. A tap
// shows the mentor to players (mentor.show) or hides them again (mentor.hide); each has a toast with Undo. The list
// stands beside Waiting for you in downtime. "Mark a person as a mentor…" stays tappable and says why it waits: its
// pop-up has no approved picture yet (⚑ in the ticket's status).
import { useCallback, useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { hideMentor, showMentor, type Mentor, type MentorPerson, type MentorWords } from '../modules/characters/levelUpData.ts';
import { loadMentors } from '../modules/characters/trainingData.ts';
import { packMentorsOf } from '../modules/characters/training.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { useErrorToast, useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { mentorLine } from './TrainingSheet.tsx';
import './GmMentors.css';
import './Portrait.css';
import './TrainingSheet.css';

/** One row of the list: who, their words, where they come from, and their row on the list (null: not on it yet). */
export interface MentorRow {
  key: string;
  person: MentorPerson;
  words: MentorWords;
  /** "Fen Almanac"; "You marked them". */
  from: string;
  row: Mentor | null;
}

/** What "Mark a person as a mentor…" says until its pop-up has an approved picture. */
export const MARK_MENTOR_LATER = {
  title: 'Mark a person as a mentor',
  why: 'Marking one of your own people as a mentor comes once its screen is drawn and approved. Until then, the mentors your packs name are here to show.',
};

/** The rows (lu-16, lu-19): the packs' mentors in the packs' order, each with its row if any; then those the GM marked. */
export function mentorRowsOf(setting: CampaignSetting | null, rows: readonly Mentor[]): MentorRow[] {
  const packName = (packId: string) => setting?.packs.find((p) => p.packId === packId)?.shortName ?? '';
  const live = rows.filter((m) => !m.undone);
  const fromPacks = packMentorsOf(setting?.all ?? []).map((p): MentorRow => {
    const row = live.find((m) => 'packId' in m.person && m.person.packId === p.packId && m.person.entryId === p.entryId) ?? null;
    return { key: `pack:${p.packId}:${p.entryId}`, person: { packId: p.packId, entryId: p.entryId }, words: p.words, from: packName(p.packId), row };
  });
  const marked = live
    .filter((m) => m.marked && !fromPacks.some((p) => p.row?.id === m.id))
    .map((m): MentorRow => ({ key: `row:${m.id}`, person: m.person, words: { name: m.name, classes: m.classes, level: m.level, trainsTo: m.trainsTo, place: m.place }, from: 'You marked them', row: m }));
  return [...fromPacks, ...marked];
}

export function GmMentors({ db, user, campaignId, setting }: { db: Db; user: CurrentUser; campaignId: string; setting: CampaignSetting | null }) {
  const [rows, setRows] = useState<Mentor[] | 'failed' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const logVersion = useLogVersion();
  const blocked = useBlockedSheet();
  const setProblem = useErrorToast();
  const show = useToast();
  const load = useCallback(async () => (await loadMentors(db, campaignId)) ?? ('failed' as const), [db, campaignId]);
  useEffect(() => {
    let current = true;
    void load().then(
      (read) => current && setRows(read),
      () => current && setRows('failed'),
    );
    return () => {
      current = false;
    };
  }, [load, logVersion]);
  const classNames = new Map((setting?.all ?? []).filter((e) => e.kind === 'class').map((e) => [e.packEntryId, e.name] as const));

  async function toggle(item: MentorRow) {
    if (busy) return;
    setBusy(item.key);
    setProblem(null);
    const shown = item.row?.shown === true;
    const done = shown && item.row
      ? await runCommand(registry, db, user, hideMentor, { mentor: item.row })
      : await runCommand(registry, db, user, showMentor, { campaignId, person: item.person, words: item.words });
    setBusy(null);
    if (!done.ok) return setProblem(done.message);
    setRows(await load());
    const on = { table: 'mentors' as const, id: done.value.id };
    const type = shown ? hideMentor.name : showMentor.name;
    show({
      text: shown ? `${item.words.name} hidden from players` : `${item.words.name} shown to players`,
      onUndo: () =>
        void undoLatest(registry, db, user, campaignId, type, on).then(async (back) => {
          if (back.kind === 'undone' && !back.result.ok) setProblem(back.result.message);
          setRows(await load());
        }),
    });
  }

  const list = Array.isArray(rows) ? mentorRowsOf(setting, rows) : [];
  return (
    <section className="gm-mentors" aria-label="Mentors">
      <div className="gm-mentors__head">
        <h2 className="gm-mentors__title">Mentors</h2>
        <span className="gm-mentors__say">From your packs and people you marked</span>
      </div>
      {rows === null ? (
        <SkeletonRows rows={2} label="Reading the mentors" />
      ) : rows === 'failed' ? (
        <p className="training__hint" role="alert">
          Couldn’t read the mentors. Check your connection and try again.
        </p>
      ) : list.length === 0 ? (
        <p className="training__hint">No mentors yet. A pack names them where its people train others.</p>
      ) : (
        <ul className="training__mentors">
          {list.map((item) => (
            <li key={item.key} className="training__row">
              <span className="portrait portrait--small training__face" aria-hidden="true">
                {(item.words.name.trim().charAt(0) || '?').toUpperCase()}
              </span>
              <span className="training__mentor-words">
                <span className="training__mentor-name">{item.words.name}</span>
                <span className="training__sub">{[mentorLine({ id: item.key, ...item.words }, classNames, false), item.from].filter(Boolean).join('. ')}</span>
              </span>
              <button
                type="button"
                className="button-secondary"
                aria-pressed={item.row?.shown === true}
                aria-busy={busy === item.key}
                aria-label={item.row?.shown ? `Shown: ${item.words.name}. Tap to hide from players` : `Show players: ${item.words.name}`}
                onClick={() => void toggle(item)}
              >
                {item.row?.shown ? 'Shown' : 'Show players'}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="button-quiet button-quiet--inline gm-mentors__mark" onClick={() => blocked.explain(MARK_MENTOR_LATER.title, MARK_MENTOR_LATER.why)}>
        Mark a person as a mentor…
      </button>
      {blocked.sheet}
    </section>
  );
}
