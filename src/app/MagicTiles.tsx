// The top of the Magic tab (specs/magic-tab.md, MGT6, #2141; page 104, frames 104-A1 to A7 and Q1 to Q5, approved
// 2026-12-24): the character's portrait in their magic's glow, then one row of tiles. The data is `magicTabView`'s; the
// words are here. Memorise or Pray alone is washed in the caster's colour (mgt-3, mgt-33); it turns red with the Patron
// tile while the patron is displeased, or with the books' tile while one is lost or destroyed, and then says so in its
// spoken name. Under the row, `MagicKeptTiles`: a tile of the page before, until its own ticket draws its place.
import type { ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { CastingKind, MagicTabTile } from '../modules/characters/magicTabView.ts';
import type { Patron } from '../modules/characters/patrons.ts';
import { patronWordsOf, type PatronWords, type PatronWordsFrom } from '../modules/library/magicTabFields.ts';
import { Icon } from '../ui/icons.tsx';
import { StackedButton, Switch } from '../ui/parts.tsx';
import { RaisedTile, RaisedTiles } from '../ui/RaisedTile.tsx';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { SPELL_BOOKS_TILE } from './magicTabWords.ts';
import { Portrait } from './Portrait.tsx';

/** A patron still to pick, as the Magic tab's tile shows it. */
export interface PatronToPick {
  words: string;
  icon: PatronWords['icons']['favoured'];
  onOpen: () => void;
}

type Tiles = readonly MagicTabTile[];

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
  pick,
  onArcana,
  onDivinity,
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
  /** The patron still to pick (#2681): the tile's words and sign, and what opens the page. */
  pick?: PatronToPick | null;
  onArcana: () => void;
  onDivinity: () => void;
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
                tone={tile.trouble ? 'disfavour' : 'goods'}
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
          case 'pickPatron':
            return pick && <RaisedTile key="pick-patron" tone="muted" icon={<Icon name={pick.icon} />} word={pick.words} onClick={pick.onOpen} />;
          case 'arcana':
            return <RaisedTile key="arcana" tone="rules" icon={<Icon name="pentacle" />} word="Arcana" onClick={onArcana} />;
          case 'divinity':
            return <RaisedTile key="divinity" tone="gold" icon={<Icon name="fire-shrine" />} word="Divinity" onClick={onDivinity} />;
          case 'spellcasting':
            return <RaisedTile key="spellcasting" tone="rules" icon={<Icon name="book-open" />} word="Spellcasting" onClick={onSpellcasting} />;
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
 * What stays of the page before, under the row as it was built, because page 104 draws no place for it yet: **Next rest**
 * (84-R1, 84-R2) for a class with no casting kind, the way to its Prepare sheet (#2145 draws its tile). Nothing for
 * another character.
 */
export function MagicKeptTiles({
  tiles,
  restLine,
  onRest,
  onSameAsToday,
}: {
  tiles: Tiles;
  /** Next rest's line in place of its count (fsr-9: "Ready at once. 2 slots empty" while the first spells are open). */
  restLine: string | null;
  /** Prepare: from its button, and from turning Same as today off. */
  onRest: () => void;
  /** Same as today turned on again: the choice is dropped, so the next rest brings back today's spells. */
  onSameAsToday: () => void;
}) {
  const tile = tiles.find((t) => t.kind === 'prepare');
  if (!tile) return null;
  const line = restLine ?? (tile.sameAsToday ? null : chosenWords(tile));
  const pray = tile.button === 'pray';
  return (
    <TileGrid label="More magic" className="magic-bento">
      <Tile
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
    </TileGrid>
  );
}
