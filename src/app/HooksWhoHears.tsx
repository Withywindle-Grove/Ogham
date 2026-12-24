// "Who hears it?" of the GM's Hooks and rumours sheet (97-G44; scene-build SB13; #1685): the words told, who has them
// already (there the GM ends a hook, scn-16), then the party (chosen at first) or one character, and Tell.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import type { StoredHook } from '../modules/library/adventureHooks.ts';
import { alreadySent, alreadyWords, hookNameProblem, sendHook, sendsOf, type Adventure } from '../modules/library/callsToAdventure.ts';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { alreadyHeard, giveRumour, givesOf, type RumourRow, type RumourTable } from '../modules/library/rumours.ts';
import type { RuleTextBlocks } from '../modules/library/ruleText.ts';
import { endHook } from '../modules/library/sentHooks.ts';
import { Icon } from '../ui/icons.tsx';
import { ActionBar } from '../ui/parts.tsx';
import { PersonRow, PersonRows } from '../ui/PersonRows.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { paragraphs } from './CallsToAdventure.tsx';
import { dayWords, hearerName, TRUTH, type HooksAndRumours as Read } from './hooksAndRumours.ts';
import { circleInitials } from './partyCircles.ts';
import { Portrait } from './Portrait.tsx';
import type { Refusal } from './refusal.tsx';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';

/** What "Who hears it?" tells: its words, who has it already, and the command that tells it. */
interface Subject {
  icon: 'stabbed-note' | 'beer-stein';
  words: ReactNode;
  told: ReadonlyArray<{ id: string; actorId: string | null; clockSeconds: number }>;
  /** "Given to", "Heard by". */
  toldAs: string;
  /** A hook: the GM can end a send of it. */
  ends: boolean;
  /** Why it can't be told to them, in words; null when it can. */
  blocked: (actorId: string | null) => string | null;
  tell: (actorId: string | null) => Promise<CommandResult<unknown>>;
}

interface TellProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
}

export function hookSubject(adventure: Adventure, hook: StoredHook, read: Read, { db, user, campaignId }: TellProps): Subject {
  const { packId } = adventure;
  return {
    icon: 'stabbed-note',
    words: <HookWords hook={hook} />,
    told: sendsOf(read.calls.sends, packId, hook.id),
    toldAs: 'Given to',
    ends: true,
    blocked: (actorId) => {
      if (alreadySent(read.calls.sends, packId, hook.id, actorId)) return alreadyWords(hearerName(actorId, read.hearers));
      return hookNameProblem(hook.name) ?? (hook.text ? null : 'This call to adventure has no words the players can read. It needs fixing in its pack.');
    },
    tell: (actorId) => runCommand(registry, db, user, sendHook, { campaignId, packId, hookId: hook.id, actorId, body: hook.text, pays: hook.pays }),
  };
}

export function rumourSubject(table: RumourTable, row: RumourRow, read: Read, { db, user, campaignId }: TellProps): Subject {
  return {
    icon: 'beer-stein',
    words: (
      <p>
        {row.words}
        {row.truth && (
          <>
            {' '}
            <strong className={`hooks-sheet__truth${row.truth === 'False' ? ' hooks-sheet__truth--false' : ''}`}>
              <span className="visually-hidden">Only you see this: </span>({TRUTH[row.truth].words})
            </strong>
          </>
        )}
      </p>
    ),
    told: givesOf(read.calls.gives, table, row),
    toldAs: 'Heard by',
    ends: false,
    blocked: (actorId) => (alreadyHeard(read.calls.gives, table, row, actorId) ? alreadyWords(hearerName(actorId, read.hearers)) : null),
    tell: (actorId) => runCommand(registry, db, user, giveRumour, { campaignId, packId: table.packId, tableId: table.id, min: row.min, max: row.max, actorId }),
  };
}

/** Words of the book: set out as it sets them where the pack keeps its blocks, else its paragraphs. */
const BookWords = ({ words, blocks }: { words: string; blocks: RuleTextBlocks | undefined }) =>
  blocks ? <RuleText text={blocks} /> : paragraphs(plainLinks(words)).map((p, i) => <p key={i}>{p}</p>);

/** A hook as the GM reads it before telling it: its name, its words, what it pays, who gives it, and whom it may suit. */
function HookWords({ hook }: { hook: StoredHook }) {
  const { giver } = hook;
  const givenBy = giver && [giver.name, giver.role, giver.place && `at ${giver.place}`].filter(Boolean).join(', ');
  return (
    <>
      <h3 className="hooks-sheet__name">{hook.name}</h3>
      <BookWords words={hook.text} blocks={hook.textBlocks} />
      {hook.pays && (
        <p>
          <span className="hooks-sheet__label">Pays</span> {hook.pays}
        </p>
      )}
      {givenBy && (
        <p>
          <span className="hooks-sheet__label">Given by</span> {givenBy}
        </p>
      )}
      {hook.suits && (
        <div className="hooks-sheet__suits">
          <Icon name="eye-off" size={20} />
          <span className="visually-hidden">Only you see this:</span>
          <div>
            <BookWords words={hook.suits} blocks={hook.suitsBlocks} />
          </div>
        </div>
      )}
    </>
  );
}

/** 97-G44, for a hook and a rumour alike. */
export function WhoHears({
  db,
  user,
  campaignId,
  units,
  read,
  refusal,
  subject,
  onChanged,
  onTold,
}: TellProps & { units: TimeUnits; read: Read; refusal: Refusal; subject: Subject; onChanged: () => Promise<void>; onTold: () => void }) {
  const show = useToast();
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The answer to a tap may come back after the GM has left this step: then it moves nothing.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  // End and "Ended" take each other's place, so the focus that stood there goes to the list, not to the page.
  const told = useRef<HTMLUListElement>(null);
  // Every read makes a new list of the ended, so the ids are compared: a read that changes none of these moves nothing.
  const endedHere = subject.told.filter((t) => read.ended.has(t.id)).map((t) => t.id).join(' ');
  const endedBefore = useRef(endedHere);
  useEffect(() => {
    if (endedBefore.current === endedHere) return;
    endedBefore.current = endedHere;
    if (document.activeElement === document.body) told.current?.focus({ preventScroll: true });
  }, [endedHere]);
  // Why an End was refused, said once the read after it is drawn: a hook ended on another device has no End now, and a
  // pop-up from that button would go with it.
  const refused = useRef<string | null>(null);
  useEffect(() => {
    const why = refused.current;
    if (busy || why === null) return;
    refused.current = null;
    refusal.failed(why);
  }, [busy, refusal]);
  const initials = circleInitials(read.hearers);
  const name = hearerName(picked, read.hearers);

  async function tell() {
    if (busy) return;
    const why = subject.blocked(picked);
    if (why) return refusal.refuse(why);
    setBusy(true);
    const result = await subject.tell(picked);
    if (!result.ok) refusal.failed(result.message);
    // The row says who has it as the GM comes back to it, so the new read comes first.
    await onChanged();
    setBusy(false);
    if (result.ok && open.current) onTold();
  }

  async function end(sendId: string) {
    if (busy) return;
    setBusy(true);
    const result = await runCommand(registry, db, user, endHook, { send: { id: sendId, campaignId } });
    if (result.ok)
      show({
        text: 'Ended the call to adventure',
        onUndo: () =>
          void undoAnswered((on) => undoLatest(registry, db, user, campaignId, endHook.name, on), answeredRow(result)).then((undone) => {
            void onChanged();
            const why = whyNotUndone(undone);
            if (why) show({ text: why, error: true });
          }),
      });
    // End stays busy until the row reads "Ended": a second tap would only be told that it has ended already.
    await onChanged();
    if (!result.ok) refused.current = result.message;
    setBusy(false);
  }

  return (
    <>
      <div className="hooks-sheet__quote">{subject.words}</div>
      {subject.told.length > 0 && (
        <ul ref={told} tabIndex={-1} className="hooks-sheet__told" aria-label="Who has it already" data-toast-above>
          {subject.told.map((t) => {
            const who = hearerName(t.actorId, read.hearers);
            const place = read.places.get(t.id)?.placeName;
            return (
              <li key={t.id}>
                <span>
                  {`${subject.toldAs} ${who}`}
                  <span className="hooks-sheet__when">{[place, dayWords(t, units)].filter(Boolean).join(', ')}</span>
                </span>
                {subject.ends &&
                  (read.ended.has(t.id) ? (
                    <span className="hooks-sheet__ended">Ended</span>
                  ) : (
                    <button type="button" className="button-secondary" aria-label={`End it for ${who}`} aria-busy={busy} onClick={() => void end(t.id)}>
                      End
                    </button>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
      <PersonRows label="Who hears it">
        <PersonRow name="The party" wide dashed mark={<Icon name="marching" size={24} />} checked={picked === null} onPick={() => setPicked(null)} />
        {read.hearers.map((h) => (
          <PersonRow
            key={h.id}
            name={h.name}
            mark={h.portraitAssetId ? <Portrait db={db} campaignId={campaignId} assetId={h.portraitAssetId} name={h.name} initials={initials.get(h.id)} /> : initials.get(h.id)}
            checked={picked === h.id}
            onPick={() => setPicked(h.id)}
          />
        ))}
      </PersonRows>
      <ActionBar pair>
        <button type="button" className="button-primary" aria-busy={busy} data-toast-clear onClick={() => void tell()}>
          <Icon name={subject.icon} size={24} />
          {`Tell ${name}`}
        </button>
      </ActionBar>
    </>
  );
}
