// The foes' XP on an encounter (the level-up loop, LU13, #1090; rulings lu-33 to lu-36), as Resolve encounter asks it
// (ResolveEncounter.tsx, #1679):
//   foesOnCard: the foes a card names (a hit's row, or the pieces met at a place), each with the card's count and its
//     stat block as the pack has it.
//   foesXpAskOf: the foes' rows, the pack's words on which endings pay, and their page.
import { foesXpNote, foesXpRows, type FoeOnCard, type FoeXpRow } from '../modules/characters/foesXp.ts';
import { partyXpWords } from '../modules/characters/partyXpRead.ts';
import { rowOfHit, type WaitingCard } from '../modules/expedition/encounterPlay.ts';
import { refFromWords, settingEntryOf } from '../modules/expedition/settingEntries.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { xpPackName } from './usePartyXp.ts';

/**
 * The foes a card names (lu-33): on a hit's card, its row's own stat block at the row's count, then each creature it
 * lists at its own count (pf-2); on a card made at a place (EN5), each stat block met there at its count. A stat block
 * the packs don't have is left out (it has no name to give and no XP to read). People met at a place are not foes.
 */
export function foesOnCard(card: WaitingCard, tables: ReadonlyMap<string, ReadTable>, setting: CampaignSetting | null): FoeOnCard[] {
  const foe = (id: string, count: FoeOnCard['count']): FoeOnCard[] => {
    // "<meta.id>:<id>": a required pack's creature, where the place's own pack has another by that id (`meetablesAt`, #2126).
    const named = setting && id.includes(':') ? settingEntryOf(refFromWords('statBlock', id), setting.packs, setting.ownEntries ?? setting.all, null) : null;
    const entry = named ?? entryByRef(setting?.all, 'statBlock', id);
    return entry ? [{ id, name: entry.name, count, data: entry.data }] : [];
  };
  if (card.hit === null) return (card.encounter.pieces ?? []).flatMap((p) => (p.statBlockId ? foe(p.statBlockId, p.count) : []));
  const found = rowOfHit(card.hit, tables);
  if (!found) return [];
  const { row } = found;
  return [...(row.statBlockId ? foe(row.statBlockId, row.count) : []), ...(row.creatures ?? []).flatMap((c) => (c.statBlockId ? foe(c.statBlockId, c.count) : []))];
}

/** What Resolve asks of a card (86-A2, 97-G20): the foes' rows, the pack's words on which endings pay, and their page. */
export interface FoesXpAsk {
  rows: FoeXpRow[];
  /** The `note` of the `foes` source (lu-34); null: no words, and no source line either. */
  note: string | null;
  /** "Fen Almanac, p. 31", as the Party XP pop-up has it; null: no line. */
  source: string | null;
}

/** What Resolve's XP tab shows for this card; with no foe that has XP, Additional XP alone gives any. */
export function foesXpAskOf(card: WaitingCard, tables: ReadonlyMap<string, ReadTable>, setting: CampaignSetting | null): FoesXpAsk {
  const rows = foesXpRows(foesOnCard(card, tables, setting));
  const rulesSets = setting?.rulesSets ?? [];
  const note = foesXpNote(rulesSets);
  const page = partyXpWords(rulesSets).page;
  return { rows, note, source: note && page && setting ? packAndPage(xpPackName(setting), page) : null };
}
