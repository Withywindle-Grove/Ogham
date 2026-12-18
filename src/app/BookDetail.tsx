// The detail row and its one pop-up (06 Components "Detail row"; plan dec-scene-feedback sf-6a; page 44, frames EN1 B,
// D, EN3 and EN4 D, approved 2026-11-26). A creature, a named character or an item at hand, for the GM alone. The whole
// row is the tap, between dotted rules, with no box: the name in bold with its count, a character's kind quiet after
// it, then its stat line (StatLine) or an item's rule (a character with no stat block: the name alone); the short form is the name and one quiet line. Its tap opens one
// pop-up, the same for all three: the name is the head, with the X on its line, and no title line over it. Named
// BookDetail* because creation already has a `DetailRow` (the Details step's rows).
import { useState, type ReactNode } from 'react';
import type { HandRow } from '../modules/expedition/pieceNames.ts';
import type { Figure, StatBlockShown } from '../modules/library/statBlockLayout.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { SourceLine } from '../ui/parts.tsx';
import { StatBlock, StatLine } from './StatBlock.tsx';
import './BookDetail.css';
import '../ui/creation.css';

/** What a detail row names and its pop-up shows. */
export interface BookDetail {
  name: string;
  /** How many ("2", "1d4"): "×2" or ", 1d4" after the name, "(2)" after it in the pop-up's title (ff-1). */
  count?: string | null;
  /** A named character's kind, quiet after the name ("a ferryman"). */
  kind?: string | null;
  /** Its own words laid out as a stat block: a creature's whole block, a character's notes, an item's rule. */
  shown: StatBlockShown;
  source: string | null;
  /** A named character: the stat block they use, under its name; null when the packs have none. Absent otherwise. */
  uses?: { name: string; shown: StatBlockShown } | null;
  /**
   * An item: its rule's words (its `description`, else its `notes`; fxl-7), whole: the row shows two lines of them,
   * ending "…" (fxl-10, BookDetail.css), and the pop-up all of them.
   */
  rule?: string | null;
  /** An item: its weapon's figures (Damage, Range; fxl-7), on the row before its rule. */
  figures?: Figure[];
}

/** A named character's line when the packs give them no stat block (frame EN3 D). */
export const NO_STAT_LINE = 'Not in your packs: a stat line for this character.';

/**
 * The row's name with its count: a fixed count after "×" ("Bog lurker ×2"), a dice count after a comma ("Bog lurker,
 * 1d4"; Francis, 2026-11-26, PR #111).
 */
export function countedName(name: string, count?: string | null): string {
  if (!count) return name;
  return /\d*d\d/i.test(count) ? `${name}, ${count}` : `${name} ×${count}`;
}

/**
 * One detail row: the whole row is one button, "<name>: read it", that opens the detail's pop-up. `short` draws the
 * short form: the name and that one quiet line, no stat line (finding 9). A character the packs give no stat block
 * shows the name alone; the pop-up says why (Francis, 2026-11-26, PR #111). An item's line is its weapon's figures,
 * then its rule; with no rule, its own fields' line as before (fxl-7). The row always reads its name and count, under
 * a piece whose words are only its name too ("Lamp oil ×12"; fx3-13, page 77, 77-G1, replacing 67-3 B's count alone).
 */
export function BookDetailRow({ detail, short, under }: { detail: BookDetail; short?: string; under?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { uses } = detail;
  const figures = [...(detail.figures ?? []), ...(detail.rule ? [] : detail.shown.line)];
  const line = short ? (
    <span className="book-detail__quiet">{short}</span>
  ) : uses === null ? null : uses ? (
    <StatLine figures={uses.shown.line} />
  ) : (
    <>
      <StatLine figures={figures} />
      {detail.rule && <span className="book-detail__rule">{detail.rule}</span>}
    </>
  );
  return (
    <>
      <button type="button" className="book-detail" aria-haspopup="dialog" aria-label={`${detail.name}: read it`} onClick={() => setOpen(true)}>
        <span className="book-detail__text">
          <span>
            <span className="book-detail__name">{countedName(detail.name, detail.count)}</span>
            {detail.kind && <span className="book-detail__quiet">{`, ${detail.kind}`}</span>}
          </span>
          {under}
          {line}
        </span>
        <Icon name="chevron" size={20} />
      </button>
      {open && <BookDetailPopUp detail={detail} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * One row of a place's card as piece A places it (sf-6b; page 44, DT1): a full row, the short row (the name and its
 * quiet line), or a line the packs lack, said in its place with the count and no tap. `under`: a line under the name
 * (a person's Carries line on a phone, page 50, finding 5).
 */
export function BookHandRow({ row, under }: { row: HandRow<BookDetail>; under?: ReactNode }) {
  if (row.form === 'missing') return <span className="book-detail__missing">{countedName(row.words, row.count)}</span>;
  return <BookDetailRow detail={{ ...row.detail, count: row.count }} short={row.form === 'short' ? row.words : undefined} under={under} />;
}

/**
 * The pop-up's title (ff-1; page 94, 94-1R): the name with its count in brackets ("Bog lurker (2)", "Bog lurker (1d4)");
 * one, or no count, the name alone. No plural is made.
 */
export function titleWithCount(name: string, count?: string | null): string {
  const shown = count?.trim();
  return !shown || shown === '1' ? name : `${name} (${shown})`;
}

/**
 * The one pop-up a detail row opens (frame EN3): its count in the title (ff-1), then the detail's own words as a stat block; a named
 * character's descriptor first, then the block they use under its name, or one line when the packs have none. A sheet
 * from the foot on a phone and a centred card on a tablet (EN4 D), wherever it is opened from.
 */
export function BookDetailPopUp({ detail, onClose, preview = false }: { detail: BookDetail; onClose: () => void; preview?: boolean }) {
  const { shown, uses } = detail;
  // "p." never parts from its page (finding 12).
  const source = detail.source?.replace(/\bp\. /g, 'p.\u00a0') ?? null;
  // A character's descriptor stands over their words (EN3 B, D); a creature's under its description (A).
  const character = uses !== undefined;
  return (
    <SheetScope.Provider value>
      <Dialog label={titleWithCount(detail.name, detail.count)} onClose={onClose} preview={preview} bookHeading>
        <div className="book-detail__body">
          {character && shown.descriptor && <p className="stat-block stat-block__descriptor">{shown.descriptor}</p>}
          <StatBlock shown={character ? { ...shown, descriptor: null } : shown} source={uses === undefined ? source : null} />
          {uses && (
            <>
              <h3 className="book-detail__uses">{uses.name}</h3>
              <StatBlock shown={uses.shown} source={null} />
            </>
          )}
          {uses === null && <p className="book-detail__quiet">{NO_STAT_LINE}</p>}
          {character && source && <SourceLine>{source}</SourceLine>}
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
