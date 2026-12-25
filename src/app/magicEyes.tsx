// The GM's eyes on a magic item's rows (scene-build SB4, "Magic item"; page 97, 97-G31, approved 2026-12-22; #1674): its
// real name, then each property, each shown to everyone or hidden with one tap (`useEyeTaps`). On a treasure's sheet at
// the place, and on the sheet of an item someone carries.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { hideMagicRow, leadWords, loadCarriedMagicEyes, loadMagicItemEyes, showMagicRow, type MagicItemEyes, type MagicItemRef } from '../modules/expedition/magicItemRows.ts';
import { inSentence } from '../modules/expedition/treasureHere.ts';
import { EyeToggle } from '../ui/parts.tsx';
import { useMagicRowVersion } from './campaignLog.tsx';
import { useEyeTaps, type Explain } from './eyeTaps.tsx';
import { registry } from './services.ts';
import './magicEyes.css';

type Row = MagicItemEyes['rows'][number];

export interface MagicEyes {
  /** What players call it until its name is shown. */
  face: string;
  rows: readonly Row[];
  /** Whether any row is shown: the spark stands before its name. */
  anyShown: boolean;
  tap: (row: Row) => void;
  glowClass: (className: string, rowId: string) => string;
}

/** What names the item: its key in the log and the place it is at (none: an encounter's, away from one), or the line someone carries. */
export type MagicAt = { placeId?: string; itemKey: string } | { lineId: string };

/**
 * One item's eyes, read again after a change of any device of the GM's. `eyes` null: being read, unread, or no magic item
 * with rows. `failed`: they couldn't be read, or the database has no such item at the place. A line that is no magic item
 * is no failure: every line someone carries is asked.
 */
export function useMagicEyes({ db, user, campaignId, at, explain }: { db: Db; user: CurrentUser; campaignId: string; at: MagicAt | null; explain: Explain }): { eyes: MagicEyes | null; failed: boolean; retry: () => void } {
  const { asked, tap, glowClass } = useEyeTaps(explain);
  const version = useMagicRowVersion();
  const [tries, setTries] = useState(0);
  const [read, setRead] = useState<{ here: string; found: { item: MagicItemRef; eyes: MagicItemEyes } | null; failed: boolean } | null>(null);
  const here = !at ? '' : 'lineId' in at ? at.lineId : `${at.placeId ?? ''}|${at.itemKey}`;
  // An answer asked before a tap's own answer would show the eye as it was: only the newest read counts.
  const reads = useRef(0);

  useEffect(() => {
    if (!at) return;
    const mine = ++reads.current;
    const item = { campaignId, ...at };
    const reading = 'lineId' in at ? loadCarriedMagicEyes(db, campaignId, at.lineId) : loadMagicItemEyes(db, item).then((eyes) => (eyes && eyes !== 'none' ? { item, eyes } : eyes));
    void reading
      .catch(() => null)
      .then((found) => {
        if (mine !== reads.current) return;
        if (found === null) setRead((was) => ({ here, found: was?.here === here ? was.found : null, failed: true }));
        else setRead(found === 'none' ? { here, found: null, failed: !('lineId' in at) } : { here, found, failed: false });
      });
    const newest = reads;
    return () => {
      newest.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `here` names the item
  }, [db, campaignId, here, version, tries]);

  const now = read?.here === here ? read : null;
  const retry = () => setTries((n) => n + 1);
  if (!now?.found) return { eyes: null, failed: now?.failed ?? false, retry };
  const { item, eyes } = now.found;
  const key = (rowId: string) => `${here}|${rowId}`;
  const rows = eyes.rows.map((row) => ({ ...row, shown: asked.get(key(row.id)) ?? (eyes.inFull || row.shown) }));
  return {
    failed: now.failed,
    retry,
    eyes: {
      face: eyes.face,
      rows,
      anyShown: rows.some((row) => row.shown),
      tap: (row) =>
        void tap(
          key(row.id),
          row.shown,
          (show) => runCommand(registry, db, user, show ? showMagicRow : hideMagicRow, { ...item, rowId: row.id }),
          (shown) => {
            reads.current++;
            setRead((was) => (was?.here === here && was.found ? { ...was, found: { item, eyes: { ...was.found.eyes, rows: was.found.eyes.rows.map((r) => (r.id === row.id ? { ...r, shown } : r)) } } } : was));
          },
        ),
      glowClass: (className, rowId) => glowClass(className, key(rowId)),
    },
  };
}

/** What a row is called for a screen reader: "Name", its lead, else its words. */
const rowName = (row: Row): string => (row.id === '' ? 'Name' : row.lead.replace(/[.:]$/, '') || row.text);

/** One row's words; id '' is the name row. */
export type MagicRowWords = Pick<Row, 'id' | 'lead' | 'text'>;

/** The rows in the book's words, each with its eye at the right (97-G31); its place is kept while the eyes are being read. */
export function MagicRows({ face, rows, eyes }: { face: string; rows: readonly MagicRowWords[]; eyes: MagicEyes | null }) {
  return (
    <ul className="magic-rows" aria-label="Its name and what it does">
      {rows.map((row, at) => (
        <li key={row.id} className="magic-rows__row">
          <p>
            {row.id === '' ? (
              <>
                <strong>Name.</strong> {row.text}. Until shown, players see <em>{inSentence(face)}</em>.
              </>
            ) : (
              <>
                {row.lead && <strong>{leadWords(row.lead)}</strong>} {row.text}
              </>
            )}
          </p>
          <span className="magic-rows__eye">{eyes?.rows[at] && <MagicEye eyes={eyes} row={eyes.rows[at]} />}</span>
        </li>
      ))}
    </ul>
  );
}

/** A row's eye. */
export function MagicEye({ eyes, row }: { eyes: MagicEyes; row: Row }) {
  return (
    <span className={eyes.glowClass('magic-rows__glow', row.id)}>
      <EyeToggle label={`Show players: ${rowName(row)}`} shown={row.shown} onChange={() => eyes.tap(row)} />
    </span>
  );
}
