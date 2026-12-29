// The detail row and its one pop-up (06 Components "Detail row"; plan dec-scene-feedback sf-6a; page 44, frames EN1 B,
// D, EN3 and EN4 D, approved 2026-11-26). A creature, a named character or an item at hand, for the GM alone. The whole
// row is the tap, between dotted rules, with no box: the name in bold with its count, a character's kind quiet after
// it, then its stat line (StatLine) or an item's rule (a character with no stat block: the name alone); the short form is the name and one quiet line. Its tap opens one
// pop-up, the same for all three: the name is the head, with the X on its line, and no title line over it. Named
// BookDetail* because creation already has a `DetailRow` (the Details step's rows).
import { useState } from 'react';
import type { TableOf } from '../modules/expedition/placeRules.ts';
import type { RuleBlock } from '../modules/library/ruleText.ts';
import type { Figure, StatBlockShown } from '../modules/library/statBlockLayout.ts';
import { BookBlocks } from '../ui/BookBlocks.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ActionBar, SourceLine } from '../ui/parts.tsx';
import type { LinkDetails } from './placeLinesAtHand.ts';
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
  /** A rule a link names (#2373): its words as the book sets them out, in place of a stat block. */
  page?: RulePage;
}

/** A rule's words, the pack they are from, and what their tables and links are read with. */
export interface RulePage {
  blocks: RuleBlock[];
  packId: string;
  /** An option switches the rule off in this campaign. */
  off: boolean;
  tableOf: TableOf;
  links: LinkDetails;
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
export function BookDetailRow({ detail, short }: { detail: BookDetail; short?: string }) {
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
          {line}
        </span>
        <Icon name="chevron" size={20} />
      </button>
      {open && <BookDetailPopUp detail={detail} onClose={() => setOpen(false)} />}
    </>
  );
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
 * from the foot on a phone and a centred card on a tablet (EN4 D), wherever it is opened from. A rule (#2373) shows its
 * words as Reference does; a link among them opens a pop-up of its own over this one. `onGive`: a thing that can be given
 * at the party's place, held by a person there (#2356) or by nobody (#2385): Give at the foot, the one accent. Anywhere
 * else there is no foot. `given`: where the last one went, over the foot, "Given to Wren".
 */
export function BookDetailPopUp({ detail, onClose, preview = false, onGive = null, given = null }: { detail: BookDetail; onClose: () => void; preview?: boolean; onGive?: (() => void) | null; given?: string | null }) {
  const { shown, uses, page } = detail;
  const [reading, setReading] = useState<BookDetail | null>(null);
  // "p." never parts from its page (finding 12).
  const source = detail.source?.replace(/\bp\. /g, 'p.\u00a0') ?? null;
  // A character's descriptor stands over their words (EN3 B, D); a creature's under its description (A).
  const character = uses !== undefined;
  return (
    <>
      <SheetScope.Provider value>
        <Dialog label={titleWithCount(detail.name, detail.count)} onClose={onClose} preview={preview} bookHeading>
          <div className="book-detail__body">
            {page ? (
              <>
                {page.off && <p className="book-source">Off in this campaign</p>}
                <BookBlocks
                  text={{ blocks: page.blocks }}
                  tableOf={page.tableOf}
                  links={{ canOpen: (link) => page.links(link, page.packId) !== null, onOpen: (link) => setReading(page.links(link, page.packId)) }}
                />
                {source && <SourceLine>{source}</SourceLine>}
              </>
            ) : (
              <>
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
              </>
            )}
          </div>
          {given && (
            <p className="book-detail__given">
              <Icon name="tick" size={16} /> {given}
            </p>
          )}
          {onGive && (
            <ActionBar pair>
              <button type="button" className="button-primary" onClick={onGive}>
                <Icon name="open-palm" size={24} />
                Give
              </button>
            </ActionBar>
          )}
        </Dialog>
      </SheetScope.Provider>
      {reading && <BookDetailPopUp detail={reading} onClose={() => setReading(null)} />}
    </>
  );
}
