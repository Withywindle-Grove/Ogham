// Hooks and rumours, the GM's one sheet to tell them from (scene-build SB13; #1685; page 97, frames 97-G41 to 97-G44,
// approved 2026-12-21), opened from the Scene's ⋯ menu:
//   the list (97-G41): each adventure with hooks, then each rumours table by the place it is heard at; then the other
//     packs' in a section each kind of pack ("Setting rules", "Homebrew"; #2087), which folds under its heading and
//     starts open only where the party is at a place with a hook or a rumour of its own (`herePack`);
//   an adventure's hooks (97-G42): each with who it was given to and when, or "Not given";
//   a rumours table (97-G43): its roll line, then a row for each rumour: the die's number, true or false under the
//     crossed eye, its words, and a tick on one already heard;
//   "Who hears it?" (97-G44): the words, then the party (chosen at first) or one character, and Tell. Its ✕ goes back to
//     the row it came from. It also lists who has it already; there the GM ends a hook (scn-16).
// No title repeats what was tapped (#1745), "Who hears it?" included (Francis, 2026-12-28). Escape goes back a step; the ✕ of the others closes
// the sheet. Telling is Calls to adventure's own commands (`hook.send`, `rumour.give`), with no toast: the row says it,
// and its Undo is the log's (92-7). The words sent are the book's. Nothing here is ever a player's (hard rule 5): the
// database sends a hook's words or a rumour's row, never its truth or the "may suit" line.
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { sendsOf, type Adventure } from '../modules/library/callsToAdventure.ts';
import { KIND_GROUPS } from '../modules/library/libraryList.ts';
import type { PackKind } from '../modules/library/packFile.ts';
import { givesOf, rumourKey, type RumourTable } from '../modules/library/rumours.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { OpenCard, SkeletonRows } from '../ui/parts.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { RollLine } from './EncounterRollLine.tsx';
import { dayWords, givenLines, hearerName, loadHooksAndRumours, numbered, sentence, tableRow, TRUTH, type HooksAndRumours as Read, type PackPlaceId } from './hooksAndRumours.ts';
import { hookSubject, rumourSubject, WhoHears, type Subject } from './HooksWhoHears.tsx';
import { usePartRefusal } from './refusal.tsx';
import './HooksAndRumours.css';

const NAME = 'Hooks and rumours';

/** What stands in the sheet: the list, one adventure's hooks, or one rumours table; and the row "Who hears it?" is open on. */
type List = { at: 'all' } | { at: 'hooks'; packId: string } | { at: 'table'; packId: string; tableId: string };
interface View {
  list: List;
  /** The row tapped in the list: a hook's id, or a rumour's key. */
  who: string | null;
}

/**
 * Read as it opens and again whenever the log moves. A read that fails keeps the last good one, and `failed` says so.
 * `again` reads once more and answers when that read is in; an older read that comes in after a newer one is let go.
 */
function useRead(db: Db, campaignId: string, userId: string, at: PackPlaceId | null): { read: Read | null; failed: boolean; again: () => Promise<void> } {
  const version = useLogVersion();
  const [state, setState] = useState<{ read: Read | null; failed: boolean }>({ read: null, failed: false });
  const asked = useRef(0);
  const landed = useRef(0);
  const packId = at?.packId;
  const entryId = at?.entryId;
  const again = useCallback(async () => {
    const mine = ++asked.current;
    const found = await loadHooksAndRumours(db, campaignId, userId, packId && entryId ? { packId, entryId } : null);
    if (mine < landed.current) return;
    landed.current = mine;
    setState((was) => ({ read: found ?? was.read, failed: found === null }));
  }, [db, campaignId, userId, packId, entryId]);
  useEffect(() => {
    void again();
  }, [again, version]);
  return { ...state, again };
}

export interface HooksAndRumoursProps {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  units: TimeUnits;
  /** The pack's place the party is at, or was last at between expeditions; null or left out for none. */
  at?: PackPlaceId | null;
  /** One hook's "Who hears it?" alone, from the link in a place's text (#2417): its ✕ and Tell both end the sheet. */
  only?: { packId: string; hookId: string; onTold: () => void };
  onClose: () => void;
}

/** The step's spoken name; no title is drawn (Francis, 2026-12-28). */
const WHO = 'Who hears it?';

export function HooksAndRumours(props: HooksAndRumoursProps) {
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>
        <Steps {...props} />
      </SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}

function Steps({ db, user, campaignId, units, at = null, only, onClose }: HooksAndRumoursProps) {
  const { read, failed, again } = useRead(db, campaignId, user.id, at);
  const refusal = usePartRefusal();
  const [view, setView] = useState<View>(only ? { list: { at: 'hooks', packId: only.packId }, who: only.hookId } : { list: { at: 'all' }, who: null });
  // The row a step came from, which takes the focus and stands in view as the step before it comes back.
  const [cameFrom, setCameFrom] = useState<string | null>(null);
  // The sections the GM opened or folded by hand; the others stand as the party's place says.
  const [folds, setFolds] = useState<Partial<Record<PackKind, boolean>>>({});

  // Every step is a pop-up of its own (its `key`), so each one starts at its top with the focus inside it.
  const sheet = (key: string, dialog: { label?: string; first?: ReactNode; back?: () => void; onClose?: () => void; onEscape?: () => void }, children: ReactNode) => (
    <Dialog
      key={key}
      label={dialog.label ?? NAME}
      wide
      firstRow={dialog.first ?? null}
      {...(dialog.back ? { onBack: dialog.back, backTo: NAME } : {})}
      onClose={dialog.onClose ?? onClose}
      onEscape={dialog.onEscape}
    >
      <CameBackTo row={cameFrom}>
        <div className="hooks-sheet" onClickCapture={refusal.heard}>
          {failed && (
            <div className="hooks-sheet__failed">
              <p role="status">{read ? 'Couldn’t read what changed here. Check your connection and try again.' : 'Couldn’t read the hooks and rumours. Check your connection and try again.'}</p>
              <button type="button" className="button-secondary" onClick={() => void again()}>
                Try again
              </button>
            </div>
          )}
          {children}
        </div>
      </CameBackTo>
      {/* A pop-up opened inside a sheet keeps its own form. */}
      <SheetScope.Provider value={false}>{refusal.sheet}</SheetScope.Provider>
    </Dialog>
  );

  if (!read) return sheet('reading', only ? { label: WHO } : {}, failed ? null : <SkeletonRows rows={4} label="Loading the hooks and rumours" />);

  const { calls } = read;
  const open = (list: List) => {
    setCameFrom(null);
    // The section the row is in stays open for the way back, also when the party moves meanwhile.
    const kind = list.at === 'all' ? undefined : calls.adventures.find((a) => a.packId === list.packId)?.kind;
    if (kind) setFolds({ ...folds, [kind]: true });
    setView({ list, who: null });
  };
  const back = () => {
    setCameFrom(rowOf(view.list));
    setView({ list: { at: 'all' }, who: null });
  };
  const ask = (row: string) => {
    setCameFrom(null);
    setView({ list: view.list, who: row });
  };
  const answered = () => {
    if (only) return onClose();
    setCameFrom(view.who);
    setView({ list: view.list, who: null });
  };
  // An adventure, a table or a row that has gone from the campaign meanwhile: the step before it.
  const { list } = view;
  const adventure = list.at === 'all' ? null : (calls.adventures.find((a) => a.packId === list.packId) ?? null);
  const table = list.at === 'table' ? (adventure?.rumours.find((t) => t.id === list.tableId) ?? null) : null;
  const hook = list.at === 'hooks' ? adventure?.hooks.find((h) => h.id === view.who) : undefined;
  const rumour = table?.rows.find((r) => rumourKey(table.id, r) === view.who);

  const tell = { db, user, campaignId, units, read, refusal, onChanged: again, onTold: () => (only?.onTold(), answered()) };
  const who = (subject: Subject) =>
    sheet(`who ${view.who}`, { label: WHO, first: <div className="hooks-sheet__quote">{subject.words}</div>, onClose: answered }, <WhoHears {...tell} subject={subject} />);
  if (adventure && hook) {
    return who(hookSubject(adventure, hook, read, tell));
  }
  // It went from the campaign meanwhile.
  if (only) return sheet('gone', { label: WHO }, <p className="hooks-sheet__line">That isn’t in your packs.</p>);
  if (table && rumour) {
    return who(rumourSubject(table, rumour, read, tell));
  }

  if (adventure && list.at === 'hooks') {
    return sheet(
      rowOf(list),
      { label: adventure.name, back, onEscape: back },
      <Cards>
        {adventure.hooks.map((h, i) => {
          const lines = givenLines(sendsOf(calls.sends, adventure.packId, h.id), read, units);
          const title = numbered(h.name, i);
          return <Card key={h.id} row={h.id} icon="stabbed-note" title={title} lines={lines} onOpen={() => ask(h.id)} />;
        })}
      </Cards>,
    );
  }
  if (table) {
    return sheet(rowOf(list), { label: table.name, back, onEscape: back }, <Rumours table={table} read={read} units={units} onAsk={ask} />);
  }

  const hookCards = (packs: readonly Adventure[]) =>
    packs
      .filter((a) => a.hooks.length > 0)
      .map((a) => {
        const to: List = { at: 'hooks', packId: a.packId };
        return <Card key={rowOf(to)} row={rowOf(to)} icon="stabbed-note" title={a.name} lines={[]} onOpen={() => open(to)} />;
      });
  const rumourCards = (packs: readonly Adventure[]) =>
    packs.flatMap((a) =>
      a.rumours.map((t) => {
        const to: List = { at: 'table', packId: t.packId, tableId: t.id };
        const { title, under } = tableRow(t, a, read.placeNames);
        return <Card key={rowOf(to)} row={rowOf(to)} icon="beer-stein" title={title} lines={[under]} onOpen={() => open(to)} />;
      }),
    );
  const ofKind = (kind: PackKind) => calls.adventures.filter((a) => a.kind === kind);
  const adventures = ofKind('adventure');
  // The adventures' own two sections, then one for each other kind of pack (#2087).
  const sections = [
    { heading: 'Adventure hooks', cards: hookCards(adventures), kind: null },
    { heading: 'Rumours', cards: rumourCards(adventures), kind: null },
    ...KIND_GROUPS.filter((group) => group.kind !== 'adventure').map(({ kind, title }) => ({ heading: title, cards: [...hookCards(ofKind(kind)), ...rumourCards(ofKind(kind))], kind })),
  ].filter((section) => section.cards.length > 0);
  const headingOf = (heading: string) => <h3 className="hooks-sheet__heading">{heading}</h3>;
  return sheet(
    'all',
    { first: sections[0] ? headingOf(sections[0].heading) : null },
    <>
      {sections.length === 0 && <p className="hooks-sheet__line">This campaign has no hooks and no rumours.</p>}
      {sections.map(({ heading, cards, kind }, index) => {
        // The first section, whatever its kind, is always open: its heading stands beside the ✕, and the sheet is never only folds.
        if (index === 0 || kind === null) {
          return (
            <Fragment key={heading}>
              {index > 0 && headingOf(heading)}
              <Cards>{cards}</Cards>
            </Fragment>
          );
        }
        const unfolded = folds[kind] ?? ofKind(kind).some((p) => p.packId === read.herePack);
        return (
          <Fragment key={heading}>
            <h3 className="hooks-sheet__heading">
              <button type="button" className="hooks-sheet__fold" aria-expanded={unfolded} onClick={() => setFolds({ ...folds, [kind]: !unfolded })}>
                <Icon name={unfolded ? 'chevron-down' : 'chevron'} size={20} />
                {heading}
              </button>
            </h3>
            {unfolded && <Cards>{cards}</Cards>}
          </Fragment>
        );
      })}
    </>,
  );
}

/** The row of the whole list that opens this one. */
const rowOf = (list: List): string => (list.at === 'all' ? 'all' : list.at === 'hooks' ? `hooks ${list.packId}` : `table ${list.packId} ${list.tableId}`);

/** Puts the focus on the row a step came from, and the row in view, as the step before it is drawn again. */
function CameBackTo({ row, children }: { row: string | null; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (row === null) return;
    // After the pop-up's own opening effect, which gives the focus to its first control.
    queueMicrotask(() => {
      const at = [...(box.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])].find((el) => el.dataset.row === row);
      const button = at?.closest('button') ?? at?.querySelector('button');
      button?.scrollIntoView?.({ block: 'center' });
      button?.focus({ preventScroll: true });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the step is drawn
  }, []);
  return <div ref={box}>{children}</div>;
}

const Cards = ({ children }: { children: ReactNode }) => <div className="hooks-sheet__cards">{children}</div>;

function Card({ row, icon, title, lines, onOpen }: { row: string; icon: 'stabbed-note' | 'beer-stein'; title: string; lines: readonly string[]; onOpen: () => void }) {
  return (
    <div data-row={row}>
      <OpenCard icon={icon} className="hooks-sheet__card tile-surface" title={title} summary={lines.join('\n')} label={[title, ...lines].join(', ')} onOpen={onOpen} />
    </div>
  );
}

/** A rumours table (97-G43). Read aloud by its rows, so its head is hidden from a screen reader. */
function Rumours({ table, read, units, onAsk }: { table: RumourTable; read: Read; units: TimeUnits; onAsk: (row: string) => void }) {
  return (
    <>
      <div className="hooks-sheet__roll">
        <RollLine die={table.die ?? undefined}>{[table.roll && sentence(table.roll), 'Tap the row.'].filter(Boolean).join(' ')}</RollLine>
      </div>
      <div className="rumours" role="group" aria-label={table.name}>
        <div className="rumours__row rumours__row--head" aria-hidden="true">
          <span className="rumours__range">{table.die}</span>
          <span className="rumours__truth">
            <Icon name="eye-off" size={20} />
          </span>
          <span>Rumour</span>
          <span className="rumours__heard">Heard</span>
        </div>
        {table.rows.map((row) => {
          const key = rumourKey(table.id, row);
          const gives = givesOf(read.calls.gives, table, row);
          const heard = gives.map((g) => `Heard by ${hearerName(g.actorId, read.hearers)}, ${dayWords(g, units)}`);
          const said = [`${row.range.replace('–', ' to ')}: ${row.words}`, ...(row.truth ? [TRUTH[row.truth].words] : []), ...heard].map(sentence).join(' ');
          return (
            <button key={key} type="button" className="rumours__row" data-row={key} aria-label={said} onClick={() => onAsk(key)}>
              <span className="rumours__range">{row.range}</span>
              <span className={`rumours__truth${row.truth === 'False' ? ' rumours__truth--false' : ''}`}>{row.truth && TRUTH[row.truth].letter}</span>
              <span className="rumours__words">{row.words}</span>
              <span className="rumours__heard">{heard.length > 0 && <Icon name="check-mark" size={20} />}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
