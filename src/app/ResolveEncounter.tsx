// Resolve encounter (scene-build SB7, "Resolve"; page 97, 97-G20 and 97-G21, approved 2026-12-21; #1679): the one end of
// an encounter once its run has an answer, in place of the Foes' XP pop-up (LU13, page 86), whose rules it keeps
// (lu-34 to lu-36).
//   XP        how many of each kind of foe, starting at the number met (a dice count at its average, with its quiet
//             line), and Additional XP; the pack's words on which endings pay; one line into party XP.
//   Treasure  what was not given yet: each with Give, or all of it to the party stash.
// A commit or a Skip on one tab opens the other; after both, the encounter ends. With no treasure left, the XP alone ends
// it. ✕ ends nothing. The app asks no one how the encounter went, and adds no turn. The GM's alone.
import { useEffect, useState } from 'react';
import { foesXpTotal, foesXpWhat } from '../modules/characters/foesXp.ts';
import { canGive } from '../modules/expedition/treasureHere.ts';
import { AverageStepper, BookTable } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoWords, RULE_SOURCE_TITLE } from '../ui/InfoWords.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { ButtonRow } from '../ui/parts.tsx';
import type { TreasureToGive } from './EncounterPanel.tsx';
import type { FoesXpAsk } from './foesXpAsk.ts';
import { TreasureRow } from './TreasureHere.tsx';
import './FoesXp.css';
import './ResolveEncounter.css';

const figure = (n: number) => n.toLocaleString('en');

/** The XP a line of party XP keeps at most (public.add_party_xp). */
const LINE_MAX = 10_000_000;

/** The lead line, behind the first ⓘ (#1133 C-53; Francis's pick of 19 Dec 2026). */
export const FOES_XP_LEAD = 'Beaten or got past? Their XP goes to party XP, given out back in safety.';
/** The no-XP how-to, behind ⓘ (D6; #1330). */
export const FOE_NO_XP_HOW = 'A foe with no XP in the pack counts nothing here. Give its XP under Additional XP.';
const ADDITIONAL = 'Additional XP';

const TABS = [
  { value: 'xp', label: 'XP', icon: 'crown' },
  { value: 'treasure', label: 'Treasure', icon: 'two-coins' },
] as const;
type Tab = (typeof TABS)[number]['value'];

/** One line of party XP. */
export interface XpToAdd {
  amount: number;
  /** What fed it, in words ("Bog lurker ×2, additional XP"). */
  what: string;
}

/** A count as typed: a whole number from 0 (nothing typed is 0), or null. */
const countOf = (text: string): number | null => (text.trim() === '' ? 0 : /^\s*\d{1,8}\s*$/.test(text) ? Number.parseInt(text, 10) : null);

export interface ResolveEncounterProps {
  ask: FoesXpAsk;
  /** The XP this encounter already gave to party XP; null for none, undefined until it is read, 'unread' when it can't be. */
  added: number | null | undefined | 'unread';
  treasure: TreasureToGive | null;
  /** Adds the XP while treasure is left; whether it went in. */
  onAddXp: (xp: XpToAdd) => Promise<boolean>;
  /** Both are done: the encounter ends, with the XP to add, or `said` when a toast of the last give already shows. */
  onEnd: (last: { xp?: XpToAdd; said?: true }) => void;
  onClose: () => void;
  /** Its end is on its way: nothing is drawn, and the counts are kept for an end that is refused. */
  away?: boolean;
  preview?: boolean;
}

export function ResolveEncounter({ ask, added, treasure, onAddXp, onEnd, onClose, away = false, preview = false }: ResolveEncounterProps) {
  const [skippedXp, setSkippedXp] = useState(false);
  const [treasureDone, setTreasureDone] = useState(false);
  const [picked, setPicked] = useState<Tab | null>(null);
  const [adding, setAdding] = useState(false);
  const xpDone = typeof added === 'number' || skippedXp;
  const left = treasure?.stacks.filter(canGive).length ?? 0;
  const nothingLeft = treasureDone || treasure === null || (treasure.ready && left === 0);
  const tab = picked ?? (xpDone ? 'treasure' : 'xp');

  // The last treasure given, from here or from its own sheet: that is the Treasure tab's commit. Set while rendering, as
  // React's docs adjust state when a prop changes; the end itself waits for the effect. A last one destroyed ends nothing:
  // an encounter that is over shows no treasure, so Undo would bring the thing back out of sight. Skip ends it.
  const [had, setHad] = useState(left > 0);
  const [allGiven, setAllGiven] = useState(false);
  // Something to give again (an Undo of the last give): the next last give ends the encounter anew.
  if (left > 0 && !had) {
    setHad(true);
    setAllGiven(false);
  }
  if (left === 0 && had && treasure?.ready) {
    setHad(false);
    if (!xpDone) setPicked('xp');
    else if (!treasure.destroyed) setAllGiven(true);
  }
  useEffect(() => {
    if (allGiven) onEnd({ said: true });
    // Runs each time the last is given; `onEnd` is this draw's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allGiven]);

  async function addXp(xp: XpToAdd | null) {
    if (adding) return;
    if (nothingLeft) return onEnd(xp ? { xp } : {});
    if (xp) {
      setAdding(true);
      const went = await onAddXp(xp);
      setAdding(false);
      if (!went) return;
    } else setSkippedXp(true);
    setPicked('treasure');
  }
  // The counts are kept here, so they are still there on the way back from Treasure.
  const xpTab = useXpTab({ ask, busy: adding, onSkip: () => void addXp(null), onAdd: (xp) => void addXp(xp) });
  const skipTreasure = () => {
    if (xpDone) return onEnd({});
    setTreasureDone(true);
    setPicked('xp');
  };

  if (away) return null;
  return (
    <Dialog label="Resolve encounter" firstRow={<ButtonRow label="What to settle" options={[...TABS]} value={tab} onChange={setPicked} />} onClose={onClose} preview={preview}>
      <div className="resolve" data-toast-above>
        {tab === 'treasure' && (
          <>
            {treasure && treasure.stacks.length > 0 ? (
              <ul className="resolve__treasure" aria-label="Treasure">
                {treasure.stacks.map((stack) => (
                  <TreasureRow key={stack.id} stack={stack} info={treasure.infoOf(stack)} onOpen={() => treasure.onOpen(stack)} onGive={(button) => treasure.onGive(stack, button)} />
                ))}
              </ul>
            ) : (
              <p className="reading">{treasure && !treasure.ready ? 'Still reading what is left.' : 'No treasure left to give.'}</p>
            )}
          </>
        )}
        {tab === 'xp' && added === undefined && <p className="reading">Still reading the XP.</p>}
        {tab === 'xp' && added === 'unread' && <p className="reading">Couldn't load the XP this encounter gave. Close this and open it again, or skip the XP.</p>}
        {tab === 'xp' && typeof added === 'number' && <p className="reading">{`${figure(added)} XP added to party XP.`}</p>}
        {tab === 'xp' && added === null && xpTab.body}
      </div>
      {tab === 'xp' && added === null && xpTab.foot}
      {tab === 'xp' && added === 'unread' && (
        <div className="dialog__actions">
          <button type="button" className="button-secondary" onClick={() => void addXp(null)}>
            <Icon name="cancel" size={24} />
            Skip
          </button>
        </div>
      )}
      {tab === 'treasure' && (
        <div className="dialog__actions">
          <button type="button" className="button-secondary" onClick={skipTreasure}>
            <Icon name="cancel" size={24} />
            Skip
          </button>
          {left > 0 && treasure && (
            <button type="button" className="button-primary" aria-busy={treasure.busy} onClick={(event) => void treasure.onStash(event.currentTarget)}>
              <Icon name="locked-chest" size={24} />
              Send to party stash
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}

/** The XP tab: its body, and its foot, which must be the pop-up's last child (`ActionBar`). */
function useXpTab({ ask, busy, onSkip, onAdd }: { ask: FoesXpAsk; busy: boolean; onSkip: () => void; onAdd: (xp: XpToAdd) => void }) {
  const [texts, setTexts] = useState(() => ask.rows.map((r) => String(r.count)));
  const [touched, setTouched] = useState(() => ask.rows.map(() => false));
  const [more, setMore] = useState('0');
  const [why, setWhy] = useState<{ title: string; words: string } | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const counts = texts.map(countOf);
  const extra = countOf(more);
  const total = foesXpTotal(ask.rows, counts.map((n) => n ?? 0)) + (extra ?? 0);
  const set = (i: number, text: string) => {
    setTexts((was) => was.map((t, n) => (n === i ? text : t)));
    setTouched((was) => was.map((t, n) => n === i || t));
    setMissing(null);
  };
  const rows = ask.rows.map((r, i) => [
    <span key="foe" className="foes-xp__foe">
      <span className="resolve__name">{r.name}</span>
      <span className="foes-xp__each">{r.each === null ? <WithInfo info={<InfoWords title="A foe with no XP" words={FOE_NO_XP_HOW} />}>No XP in the pack</WithInfo> : `${figure(r.each)} each`}</span>
    </span>,
    r.each === null ? (
      ''
    ) : (
      <AverageStepper
        key="count"
        id={`resolve-foe-${i}`}
        label={`Defeated ${r.name}`}
        text={texts[i] ?? ''}
        touched={touched[i] === true || !r.dice}
        untouchedLine={r.dice ? `Average of ${r.dice}. Set it to how many.` : ''}
        caption=""
        onChange={(text) => set(i, text)}
        onStep={(by) => {
          const now = counts[i] ?? r.count;
          if (by < 0 && now <= 0) return setWhy({ title: 'Defeated', words: `Defeated can’t go below 0. At 0, no XP comes from ${r.name}.` });
          set(i, String(Math.max(0, now + by)));
        }}
      />
    ),
    <strong key="xp">{figure((r.each ?? 0) * (counts[i] ?? 0))}</strong>,
  ]);
  const extraRow = [
    <span key="foe" className="foes-xp__foe">
      <span className="resolve__name">{ADDITIONAL}</span>
      <span className="foes-xp__each">For clever play, a parley, a ruse.</span>
    </span>,
    <AverageStepper
      key="count"
      id="resolve-additional"
      label={ADDITIONAL}
      text={more}
      touched
      caption=""
      onChange={(text) => {
        setMore(text);
        setMissing(null);
      }}
      onStep={(by) => {
        const now = extra ?? 0;
        if (by < 0 && now <= 0) return setWhy({ title: ADDITIONAL, words: 'Additional XP can’t go below 0.' });
        setMore(String(Math.max(0, now + by)));
        setMissing(null);
      }}
    />,
    <strong key="xp">{figure(extra ?? 0)}</strong>,
  ];

  function add() {
    if (busy) return;
    if (extra === null || counts.some((n, i) => n === null && ask.rows[i]!.each !== null)) return setMissing('Give each count as a whole number from 0.');
    if (total > LINE_MAX) return setMissing(`A line of party XP is at most ${figure(LINE_MAX)}. Set fewer, or give the rest by hand.`);
    // Nothing to add: as Skip.
    if (total === 0) return onSkip();
    onAdd({ amount: total, what: foesXpWhat(ask.rows, counts.map((n) => n ?? 0), extra) });
  }

  return {
    body: (
      <div className="foes-xp">
        <BookTable title="XP" bar={false} head={['Foe', <WithInfo key="defeated" info={<InfoWords title="Foes’ XP" words={FOES_XP_LEAD} />}>Defeated</WithInfo>, 'XP']} rows={[...rows, extraRow]} wordsColumn={0} className="foes-xp__table resolve__table" />
        {/* The pack's own words on which endings pay, in italic (page 75's standard). */}
        {ask.note && (
          <p className="reading foes-xp__rule">
            <WithInfo info={ask.source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${ask.source}`} />}>{ask.note}</WithInfo>
          </p>
        )}
        {missing && (
          <p className="reading" role="alert">
            {missing}
          </p>
        )}
        {why && (
          // A pop-up opened from inside another keeps its own form (CLAUDE.md, Things Claude gets wrong).
          <SheetScope.Provider value={false}>
            <Dialog label={why.title} onClose={() => setWhy(null)}>
              <p className="reading">{why.words}</p>
            </Dialog>
          </SheetScope.Provider>
        )}
      </div>
    ),
    foot: (
      <div className="dialog__actions">
        <button type="button" className="button-secondary" onClick={onSkip}>
          <Icon name="cancel" size={24} />
          Skip
        </button>
        <button type="button" className="button-primary" aria-busy={busy} onClick={add}>
          <Icon name="check-mark" size={24} />
          {`Add ${figure(total)} XP`}
        </button>
      </div>
    ),
  };
}
