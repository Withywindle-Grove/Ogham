// The players' Rest, Wait and Travel (scene-build SB16; #1690; page 97, 97-P14, 97-P15, 97-P16, approved 2026-12-21; the
// phone's 97-Q8 by Claude): what a player may suggest, a sheet each. Props and callbacks only: the rows are
// suggestionRows.ts's, the sending PlayersSuggestions.tsx's. No title is drawn, as on the GM's Travel: the ✕ stands at
// the right of the first row. A row of Wait or Travel sends at one tap; Rest has the one accent button, which says who
// gets it. Opened from a suggestion (`asked`), its row glows with who asks.
import type { ReactNode } from 'react';
import type { RestLength, Suggested, SuggestedWay, WaitFor } from '../modules/expedition/sceneSuggestions.ts';
import { SUGGEST_ICONS, type RestRule, type SuggestKind, type SuggestWayRow, type WaitRow } from '../modules/expedition/suggestionRows.ts';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { SkeletonRows, SourceLine } from '../ui/parts.tsx';
import { TravelRowLine } from '../ui/TravelSheet.tsx';
import { SUGGEST_WORDS } from './playersSuggestions.ts';
import './SuggestSheets.css';

/** What the sheet was opened from: a suggestion with the caller. */
export interface AskedHere {
  by: string;
  circle: ReactNode;
  rest: RestLength | null;
  wait: WaitFor | null;
  way: SuggestedWay | null;
}

const LABEL = { rest: 'Rest', wait: 'Wait', travel: 'Travel' } as const;

/** The first row beside the ✕, the others under it. */
function Rows({ kind, to, rows, preview, onClose }: { kind: SuggestKind; to: string; rows: ReactNode[]; preview: boolean; onClose: () => void }) {
  const [first, ...rest] = rows;
  return (
    <Dialog label={`${LABEL[kind]}: suggest to ${to}`} firstRow={first} onClose={onClose} preview={preview} wide>
      {rest.length > 0 && <div className="travel-sheet__rows">{rest}</div>}
    </Dialog>
  );
}

/** Who asks for a rest, before its words: the Rest sheet has no row to glow. */
function Asked({ by: { by, circle }, children }: { by: AskedHere; children: ReactNode }) {
  return (
    <div className="suggest-rest__asked">
      {circle}
      <span className="visually-hidden">{`Asked by ${by}.`}</span>
      {children}
    </div>
  );
}

export function SuggestSheet({
  kind,
  to,
  rest,
  waits,
  ways,
  waysFailed = null,
  asked = null,
  onSend,
  onClose,
  preview = false,
}: {
  kind: SuggestKind;
  /** Who gets it: the caller's name, or "the GM". */
  to: string;
  rest: RestRule | null;
  waits: readonly WaitRow[];
  /** Null until the ways were read once. */
  ways: readonly SuggestWayRow[] | null;
  /** The ways' newest read failed: the row that says so. */
  waysFailed?: ReactNode;
  asked?: AskedHere | null;
  /** One tap: what is suggested; `null` passes on the suggestion the sheet was opened from. */
  onSend: (what: Suggested | null) => void;
  onClose: () => void;
  /** In place, for the gallery (Dialog's preview). */
  preview?: boolean;
}) {
  const shared = { kind, to, preview, onClose };
  let sheet: ReactNode;
  if (kind === 'rest') {
    const send = (
      <button type="button" className="button-primary suggest-rest__send" onClick={() => onSend(asked?.rest ? null : { kind: 'rest', rest: 'due' })}>
        <Icon name={SUGGEST_ICONS.rest} size={24} />
        {SUGGEST_WORDS.suggestTo(to)}
      </button>
    );
    // With no rule for a rest the button is the first row, so the ✕ never stands on an empty line.
    const rule = rest && (
      <p className="suggest-rest__rule">
        <span className="suggest-rest__label">Rest.</span> {rest.words}
      </p>
    );
    sheet = (
      <Dialog label={LABEL.rest} firstRow={asked?.rest ? <Asked by={asked}>{rule ?? send}</Asked> : (rule ?? send)} onClose={onClose} preview={preview} wide>
        {rest?.source && <SourceLine>{`From your setting: ${rest.source}`}</SourceLine>}
        {rule && send}
      </Dialog>
    );
  } else if (kind === 'wait') {
    const rows = waits.map(({ wait, icon, name, words }) => {
      const marked = asked?.wait === wait;
      return <TravelRowLine key={wait} icon={<Icon name={icon} size={28} />} tone="gold" name={name} words={words} asked={marked ? asked : null} onTap={() => onSend(marked ? null : { kind: 'wait', wait })} />;
    });
    sheet = <Rows {...shared} rows={rows} />;
  } else {
    // The first row that is the way asked for; a way asked for with no way of moving is its route's first row.
    const markedAt = asked?.way ? (ways ?? []).findIndex(({ way }) => way.routeId === asked.way!.routeId && (asked.way!.by === '' || way.by === asked.way!.by)) : -1;
    const boot = <Icon name={SUGGEST_ICONS.travel} size={28} />;
    const rows: ReactNode[] = (ways ?? []).map(({ way, place, words }, at) => (
      <TravelRowLine
        key={`${way.routeId}|${way.by}`}
        icon={boot}
        tone="brown"
        name={place}
        words={words}
        asked={at === markedAt ? asked : null}
        onTap={() => onSend(at === markedAt ? null : { kind: 'travel', way })}
      />
    ));
    // Nothing in the list is what they asked for: a line on the map, or a way that closed since. It can still be passed on.
    if (asked && markedAt < 0 && ways) rows.unshift(<TravelRowLine key="asked" icon={boot} tone="brown" name={SUGGEST_WORDS.onTheMap} asked={asked} onTap={() => onSend(null)} />);
    if (waysFailed) rows.unshift(<div key="failed">{waysFailed}</div>);
    else if (ways === null) rows.push(<SkeletonRows key="loading" rows={2} label="Loading the ways" />);
    if (ways && rows.length === 0) {
      rows.push(
        <p key="none" className="travel-sheet__none">
          {SUGGEST_WORDS.none}
        </p>,
      );
    }
    sheet = <Rows {...shared} rows={rows} />;
  }
  return (
    <BookFacesScope.Provider value>
      <SheetScope.Provider value>{sheet}</SheetScope.Provider>
    </BookFacesScope.Provider>
  );
}
