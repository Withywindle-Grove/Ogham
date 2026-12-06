// The creatures an encounter card's row names, as its Detail rows (sf-6a; page 44, EN1 B), and who the party can meet
// on a card (the encounter loop, EN4): split from EncounterWaiting.tsx, which re-exports them.
import { BookDetailRow, countedName, type BookDetail } from './BookDetail.tsx';
import type { EncounterPiece } from '../modules/expedition/encounterSequence.ts';
import { rowOfHit, type EncounterCard } from '../modules/expedition/encounterPlay.ts';
import { missingWords } from '../modules/expedition/rowLinks.ts';
import type { ReadTable, TableRow } from '../modules/expedition/tables.ts';
import type { StatBlockRef } from './EncounterWaiting.tsx';

/** A creature in the card's details: its stat block and count, or (`missing`) the link the packs don't have. */
export type CreatureLine = (StatBlockRef & { /** The stat block's id, where the row names it. */ id?: string; count: string | null; missing?: undefined }) | { missing: string; count: string | null };

/**
 * The stat blocks a row names, as the card's details list them: the row's own `statBlockId` first (its count is the
 * row's, shown as "How many"), then each creature of `statBlockIds` with its own count (pf-2). A listed creature the
 * packs don't have keeps its place, as its link (shown "Not in your packs: <link>", December 5c, frame 3).
 */
export function creatureLines(row: TableRow, statBlock: (id: string) => StatBlockRef | null): CreatureLine[] {
  const own = row.statBlockId ? statBlock(row.statBlockId) : null;
  const listed = (row.creatures ?? []).flatMap((c): CreatureLine[] => {
    const block = c.statBlockId ? statBlock(c.statBlockId) : null;
    return block && c.statBlockId ? [{ ...block, id: c.statBlockId, count: c.count }] : c.statBlockId ? [] : [{ missing: c.ref, count: c.count }];
  });
  return [...(own && row.statBlockId ? [{ ...own, id: row.statBlockId, count: null }] : []), ...listed];
}

/**
 * Who the party can meet on a card (EN4; enc-16): each creature its Detail row names, as the other side's name reads
 * them (`otherSideName`). Empty where the row names no one the packs have (weather, a find, no row picked): no Start
 * encounter there.
 */
export function encounterPiecesOf(card: EncounterCard, tables: ReadonlyMap<string, ReadTable>, statBlock: (id: string) => StatBlockRef | null): EncounterPiece[] {
  const found = rowOfHit(card.hit, tables);
  return (found ? creatureLines(found.row, statBlock) : []).flatMap((line) =>
    line.missing === undefined && line.id ? [{ kind: 'statBlock', id: line.id, name: line.name, data: line.shortName ? { shortName: line.shortName } : null }] : [],
  );
}

/** A creature's detail row (sf-6a): its stat block in full, or, from an older caller with none, its description. */
export const creatureDetail = (block: StatBlockRef & { count: string | null }): BookDetail => ({
  name: block.name,
  count: block.count,
  shown: block.full?.shown ?? { notes: block.description ? [block.description] : [], descriptor: null, groups: [], abilities: [], rest: [], line: [] },
  source: block.full?.source ?? null,
});

/**
 * The creatures a row names, in the card's details (sf-6a; page 44, EN1 B): each one a detail row, its tap the one
 * pop-up; one the packs don't have says so in its place, by name. Nothing when there are none.
 */
export function CreatureRows({ blocks }: { blocks: CreatureLine[] }) {
  if (blocks.length === 0) return null;
  return (
    <ul className="book-detail__list" aria-label="Stat blocks">
      {blocks.map((block, i) => (
        <li key={i}>
          {block.missing !== undefined ? (
            <span className="book-detail__missing">{countedName(missingWords([block.missing]), block.count)}</span>
          ) : (
            <BookDetailRow detail={creatureDetail(block)} />
          )}
        </li>
      ))}
    </ul>
  );
}
