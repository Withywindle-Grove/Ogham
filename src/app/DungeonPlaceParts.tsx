// The GM's place page in a dungeon (DT6 of docs/specs/dungeon-turn.md; #952; frame 82-1 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10): its own two tiles. The rest of
// the page composes parts built elsewhere (GmTurnTile, GmPlayerActions, GmHiddenHere, the marching order across).
//   * The encounter check tile: "Encounter check", how often, and "Next on turn 16, 1 on d8" with the die's glyph (la-12).
//   * "From the book" in the book format (cef-1 to cef-11): "Read aloud." in the book label's colour, then the place's
//     read-aloud words, then its source line; drawn only where the place has those words.
import { DUNGEON_PAGE_WORDS, type CheckTileWords } from '../modules/expedition/dungeonPage.ts';
import { DiceWords } from '../ui/dice.tsx';
import { Tile } from '../ui/TileGrid.tsx';
import './DungeonPlaceParts.css';

/** The encounter check beside the turn (82-1): how often, then the next turn and the chance with its die. */
export function EncounterCheckTile({ words }: { words: CheckTileWords }) {
  return (
    <Tile cols={2} phone="full" label={DUNGEON_PAGE_WORDS.check} figure={words.figure} line={words.line ? <DiceWords>{words.line}</DiceWords> : undefined} className="dungeon-check" />
  );
}

/** "From the book": the read-aloud words as the book prints them, then the source line. */
export function ReadAloudTile({ text, source }: { text: string; source: string | null }) {
  return (
    <Tile cols={4} phone="full" label={DUNGEON_PAGE_WORDS.book} className="dungeon-book">
      <p className="book-line dungeon-book__words">
        <span className="book-label">{DUNGEON_PAGE_WORDS.readAloud}</span>
        {text}
      </p>
      {source && <p className="dungeon-book__source">{source}</p>}
    </Tile>
  );
}
