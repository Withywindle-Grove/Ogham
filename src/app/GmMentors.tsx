// The GM's Mentors list (the level-up loop, LU10, #832; page 75, frame 75-D4, redrawn and approved 2026-12-17; lu-16,
// lu-19): every loaded pack's people with a mentor block, then the people the GM marked, each with their class and level,
// where to find them and where they come from (the pack's name, or "You marked them"), and Shown or Show players. A tap
// shows the mentor to players (mentor.show) or hides them again (mentor.hide): no toast, the button glows once (92-6)
// and its Undo is in the log. The list stands under the party on the GM's place page in downtime (75-D4 draws it
// alone, full width, under the Scene band: Francis's ⚑). "Mark a person as a mentor" stays tappable and says why it
// waits: its pop-up has no approved picture yet (⚑ in the ticket's status).
import { useCallback, useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { hideMentor, showMentor, type Mentor, type MentorPerson, type MentorWords } from '../modules/characters/levelUpData.ts';
import { loadMentors } from '../modules/characters/trainingData.ts';
import { packMentorsOf } from '../modules/characters/training.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { tappedButton, useRefusal } from '../ui/refusal.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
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

/** Where the list's mentors come from, behind ⓘ beside Mentors (#1133 rule 4, R4-40). */
export const MENTORS_FROM = 'From your packs and people you marked';

/** The empty list's second sentence, behind ⓘ beside Mark a person as a mentor (#1133 rule 4, R4-41). */
export const PACK_NAMES_MENTORS = 'A pack names them where its people train others.';

/** What "Mark a person as a mentor" says until its pop-up has an approved picture. */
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
  const { tip, refuse, failed } = useRefusal();
  const { glow, glowClass } = useTapGlow();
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

  // Toasts (page 92 part 2, 92-6, 92-T): Show players and Shown is an on/off control, so no toast: the button glows once
  // and its words change; a second tap undoes, and the log keeps the Undo. A refusal back, or a tap on another mentor's
  // button while one is still saving, is said from the button (92-8). The one exception: a tap on the busy button
  // itself stays quiet behind its busy look (aria-busy), as the busy guard does app-wide (busyGuard.ts; 06, Buttons).
  async function toggle(item: MentorRow) {
    const button = tappedButton();
    if (busy) return refuse('Still saving…', button);
    setBusy(item.key);
    const shown = item.row?.shown === true;
    const done = shown && item.row
      ? await runCommand(registry, db, user, hideMentor, { mentor: item.row })
      : await runCommand(registry, db, user, showMentor, { campaignId, person: item.person, words: item.words });
    setBusy(null);
    if (!done.ok) return failed(done.message, button);
    setRows(await load());
    glow(item.key);
  }

  const list = Array.isArray(rows) ? mentorRowsOf(setting, rows) : [];
  return (
    <section className="gm-mentors" aria-label="Mentors">
      {/* Where mentors come from, behind ⓘ after the heading (#1133 rule 4, R4-40). */}
      <SectionHeading level={2}>
        <WithInfo info={<InfoWords title="Where mentors come from" words={MENTORS_FROM} />}>Mentors</WithInfo>
      </SectionHeading>
      {rows === null ? (
        <SkeletonRows rows={2} label="Reading the mentors" />
      ) : rows === 'failed' ? (
        <p className="training__hint" role="alert">
          Couldn’t read the mentors. Check your connection and try again.
        </p>
      ) : list.length === 0 ? (
        <p className="training__hint">No mentors yet.</p>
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
                className={glowClass('button-secondary', item.key)}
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
      {/* The empty list's second sentence, behind ⓘ beside Mark a person as a mentor (#1133 rule 4, R4-41). */}
      <div className="gm-mentors__mark-row">
        <button type="button" className="button-quiet button-quiet--inline gm-mentors__mark" onClick={() => blocked.explain(MARK_MENTOR_LATER.title, MARK_MENTOR_LATER.why)}>
          Mark a person as a mentor
        </button>
        {Array.isArray(rows) && list.length === 0 && <InfoWords title="Who trains" words={PACK_NAMES_MENTORS} />}
      </div>
      {blocked.sheet}
      {tip}
    </section>
  );
}
