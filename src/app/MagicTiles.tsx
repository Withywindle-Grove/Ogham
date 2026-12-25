// The top of the Magic tab (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7 and Q1 to Q5, approved
// 2026-12-24): the character's portrait in their magic's glow, then one row of tiles. The data is `magicTabView`'s; the
// words are here. Memorise or Pray alone is washed in the caster's colour (mgt-3, mgt-33); it turns red with the Patron
// tile while the patron is displeased, or with the books' tile while one is lost or destroyed, and then says so in its
// spoken name. Under the row, `MagicKeptTiles`: two tiles of the page before, until their own tickets draw their place.
import type { ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { CastingKind, MagicTabTile } from '../modules/characters/magicTabView.ts';
import type { Patron } from '../modules/characters/patrons.ts';
import type { Turning } from '../modules/characters/turning.ts';
import { patronWordsOf, type PatronWordsFrom } from '../modules/library/magicTabFields.ts';
import { Icon } from '../ui/icons.tsx';
import { StackedButton, Switch } from '../ui/parts.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { SPELL_BOOKS_TILE } from './magicTabWords.ts';
import { Portrait } from './Portrait.tsx';
import { TurnTargets } from './turnUndead.tsx';
import { reachWords } from './turnWords.ts';

type Tiles = readonly MagicTabTile<Turning>[];

/** What a red tile says beside its word: never by colour alone (specs/magic-tab.md, Rules for the whole tab). */
const TROUBLE = { displeased: 'in disfavour', lost: 'a spell book is lost', destroyed: 'a spell book is destroyed' } as const;

export function MagicTiles({
  db,
  character,
  kind,
  tiles,
  words,
  onPlayer,
  onRest,
  onBooks,
  onPatron,
  onSpellcasting,
}: {
  db: Db;
  character: Pick<MyCharacter, 'name' | 'campaignId' | 'portraitAssetId'>;
  /** The glow round the portrait: blue arcane, gold divine, none for a caster that is neither (mgt-5). */
  kind: CastingKind | null;
  tiles: Tiles;
  /** The setting whose words and icons the patron wears (MGT12). */
  words: PatronWordsFrom;
  /** The portrait's tap: the Player tab. */
  onPlayer: () => void;
  onRest: () => void;
  onBooks: () => void;
  onPatron: (patron: Patron) => void;
  onSpellcasting: () => void;
}) {
  return (
    <RaisedTiles columns="portrait" label="Magic today">
      <button type="button" className={`caster-portrait${kind ? ` caster-portrait--${kind}` : ''}`} aria-label={`${character.name}, open the Player tab`} onClick={onPlayer}>
        <Portrait db={db} campaignId={character.campaignId} assetId={character.portraitAssetId} name={character.name} size="large" />
      </button>
      {tiles.map((tile): ReactNode => {
        switch (tile.kind) {
          case 'rest': {
            const word = tile.button === 'pray' ? 'Pray' : 'Memorise';
            const tone = tile.trouble ? 'disfavour' : kind === 'divine' ? 'gold' : 'arcane';
            return <RaisedTile key="rest" look="washed" tone={tone} icon={<Icon name="night-sleep" />} word={word} {...(tile.trouble ? { name: `${word}, ${TROUBLE[tile.trouble]}` } : {})} onClick={onRest} />;
          }
          case 'books':
            return (
              <RaisedTile
                key="books"
                tone={tile.trouble ? 'disfavour' : 'muted'}
                icon={<Icon name="secret-book" />}
                word={SPELL_BOOKS_TILE}
                {...(tile.trouble ? { name: `${SPELL_BOOKS_TILE}, ${TROUBLE[tile.trouble]}` } : {})}
                onClick={onBooks}
              />
            );
          case 'patron': {
            const said = patronWordsOf(words, tile.patron);
            const out = tile.favoured === false;
            // Unread, or unreadable: the quiet icon, and no word on a standing that is not known.
            const standing = tile.favoured === null ? '' : out ? `, ${TROUBLE.displeased}` : ', favoured';
            return (
              <RaisedTile
                key="patron"
                tone={tile.favoured === null ? 'muted' : out ? 'disfavour' : 'gold'}
                icon={<Icon name={out ? said.icons.disfavoured : said.icons.favoured} />}
                word={said.tile}
                name={`${said.tile}${standing}`}
                onClick={() => onPatron(tile.patron)}
              />
            );
          }
          case 'spellcasting':
            return <RaisedTile key="spellcasting" icon={<Icon name="book-open" />} word="Spellcasting" onClick={onSpellcasting} />;
          default:
            return null;
        }
      })}
    </RaisedTiles>
  );
}

/** Next rest's line while Same as today is off (84-R2): how many spells the choice brings back ("2 spells chosen"). */
const chosenWords = (tile: Extract<MagicTabTile, { kind: 'prepare' }>) => {
  const n = tile.comes.reduce((sum, c) => sum + c.count, 0);
  return n === 0 ? 'Nothing chosen' : `${n} ${n === 1 ? 'spell' : 'spells'} chosen`;
};

/**
 * Two tiles of the page before, kept under the row as they were built, because page 104 draws no place for them yet:
 * **Next rest** (84-R1, 84-R2) for a class with no casting kind, the way to its Prepare sheet (#2145 draws its tile);
 * **Turn the undead** (84-B1) until Divinity holds it (#2142). Nothing where a character has neither.
 */
export function MagicKeptTiles({
  tiles,
  restLine,
  onRest,
  onSameAsToday,
  onTurn,
}: {
  tiles: Tiles;
  /** Next rest's line in place of its count (fsr-9: "Ready at once. 2 slots empty" while the first spells are open). */
  restLine: string | null;
  /** Prepare: from its button, and from turning Same as today off. */
  onRest: () => void;
  /** Same as today turned on again: the choice is dropped, so the next rest brings back today's spells. */
  onSameAsToday: () => void;
  /** The turning's pop-up (`TurnSheet`, #2133). */
  onTurn: () => void;
}) {
  const kept = tiles.filter((t) => t.kind === 'prepare' || t.kind === 'turnUndead');
  if (kept.length === 0) return null;
  return (
    <TileGrid label="More magic" className="magic-bento">
      {kept.map((tile) => {
        if (tile.kind === 'prepare') {
          const line = restLine ?? (tile.sameAsToday ? null : chosenWords(tile));
          const pray = tile.button === 'pray';
          return (
            <Tile
              key="rest"
              cols={2}
              phone="full"
              label="Next rest"
              className="magic-rest"
              figure={<Switch label="Same as today" on={tile.sameAsToday} onChange={(on) => (on ? onSameAsToday() : onRest())} />}
              {...(line ? { line } : {})}
            >
              <span className="magic-tile__actions">
                <StackedButton beside icon={pray ? 'sunrise' : 'night-sleep'} label={pray ? 'Pray' : 'Memorise'} aria-haspopup="dialog" onClick={onRest} />
              </span>
            </Tile>
          );
        }
        // 84-B1: across the grid, the tap at the left, Turn at the right (two buttons side by side, never one inside
        // the other). Both open the pop-up, where the use is spent.
        const turning = tile.turning;
        return (
          <Tile key="turn" flush cols={4} phone="full" className="magic-tile magic-turn">
            <button type="button" className="magic-tile__tap magic-turn__tap" aria-haspopup="dialog" onClick={onTurn}>
              <span className="magic-tile__head">
                <span className="tile__label">Turn the undead</span>
                <Icon name="chevron" size={20} />
              </span>
              <span className="tile__figure">{reachWords(turning)}</span>
              <span className="tile__line">
                <TurnTargets turning={turning} />
              </span>
            </button>
            <span className="magic-turn__action">
              <StackedButton beside icon="sun" label="Turn" aria-haspopup="dialog" onClick={onTurn} />
            </span>
          </Tile>
        );
      })}
    </TileGrid>
  );
}
