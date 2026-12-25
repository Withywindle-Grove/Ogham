// The Magic tab's bento (loop 9a, RC-6 #984; spec magic-tab-read-and-cast, Solution "The bento"; mt-3, mt-13 to mt-15,
// la-10; page 84, frames 84-A1, 84-B1 and 84-P1, approved 2026-12-10; 84-R, 2026-12-18). The tiles in reading order on the built tile
// grid (`TileGrid`, la-5), each value in the heading type at 24 px (the grid's Magic variant, `.magic-bento`), then
// Magic rules and Spell lists as one button group across the column (la-4). A tile that opens a rule carries a chevron
// and the whole tile is the tap (mt-14). No "x of y" (mt-15): the embers say it. The data is `magicTabView`'s (RC-1);
// the words are here. Turn the undead (RC-9 #987; 84-B1) goes after Running now, before the button group: its value
// the Hit Dice reached by a roll, its targets line, and Turn; the rest of the tile opens the turning rules.
import type { ReactNode } from 'react';
import type { MagicTabTile } from '../modules/characters/magicTabView.ts';
import type { Patron } from '../modules/characters/patrons.ts';
import { patronWordsOf, type PatronWordsFrom } from '../modules/library/magicTabFields.ts';
import type { Turning } from '../modules/characters/turning.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Embers, type EmberKind } from '../ui/Embers.tsx';
import { DieGlyph, type DieSize } from '../ui/dice.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoButton, StackedButton, Switch } from '../ui/parts.tsx';
import { PatronIcon } from '../ui/PatronIcon.tsx';
import { Tile, TileGrid } from '../ui/TileGrid.tsx';
import { TurnTargets } from './turnUndead.tsx';
import { reachWords } from './turnWords.ts';

/** Next rest's line while Same as today is off (84-R2): how many spells the choice brings back ("2 spells chosen"). */
const chosenWords = (tile: Extract<MagicTabTile, { kind: 'nextRest' }>) => {
  const n = tile.comes.reduce((sum, c) => sum + c.count, 0);
  return n === 0 ? 'Nothing chosen' : `${n} ${n === 1 ? 'spell' : 'spells'} chosen`;
};

/**
 * Spell save's figure (84-R1, `magic-bento-18-dec`): the die's glyph, then the roll in short, its lead in the accent
 * ("Roll d20:" then "13+ saves."); with no roll for saves in the rules, the save's number ("Save 13", as 84-P1 built it).
 */
function SpellSaveFigure({ line, value }: { line: { die: DieSize; words: string } | null; value: string }) {
  if (!line) return <>{value.trim() ? `Save ${value}` : '—'}</>;
  const cut = line.words.indexOf(': ');
  const lead = cut < 0 ? '' : line.words.slice(0, cut + 1);
  return (
    <span className="magic-save__roll">
      <DieGlyph die={line.die} size={20} />
      {lead && <strong className="magic-save__lead">{lead}</strong>} {cut < 0 ? line.words : line.words.slice(cut + 2)}
    </span>
  );
}

/** What runs now (sitting B, B1): the lit light a cast started, its name and time left; null: nothing runs. */
export interface Running {
  name: string;
  left: string;
  /** Opens the spell's sheet; null where the spell is no longer on the tab. */
  onOpen: (() => void) | null;
}

/**
 * A tile whose whole face is the tap, with the chevron at the label's right (mt-14; 84-A1's Casting and Running now,
 * 84-B1's Serves, RC-8): a button filling the tile (`flush`), so the tap reaches its edge.
 */
function TapTile({ cols, rows, phone, label, figure, line, onOpen }: { cols: 2 | 4; rows?: 1 | 2; phone?: 'half' | 'full'; label: string; figure: ReactNode; line?: ReactNode; onOpen: () => void }) {
  return (
    <Tile flush cols={cols} rows={rows ?? 1} phone={phone ?? 'half'} className="magic-tile">
      <button type="button" className="magic-tile__tap" onClick={onOpen}>
        <span className="magic-tile__head">
          <span className="tile__label">{label}</span>
          <Icon name="chevron" size={20} />
        </span>
        <span className="tile__figure">{figure}</span>
        {line !== undefined && line !== null && line !== '' && <span className="tile__line">{line}</span>}
      </button>
    </Tile>
  );
}

export function MagicTiles({
  tiles,
  kind,
  levelTitle,
  restLine,
  running,
  onRest,
  onSameAsToday = null,
  onBook,
  spellSave,
  onSpellSave,
  onServes = null,
  serves = null,
  onRules,
  onLists,
  onTurn = null,
  onTurnRules = null,
}: {
  /** The view model's tiles (`magicTabView`), in page 84's order. */
  tiles: readonly MagicTabTile<Turning>[];
  /** The embers' colour, the caster chip's (mt-25). */
  kind: EmberKind;
  /** A level's words, as the class's list heads it (lv-1): "Level 1". */
  levelTitle: (level: number) => string;
  /** Next rest's line in place of the recovery words (fsr-9: "Ready at once. 2 slots empty" while the first spells are open); null: the recovery words. */
  restLine: string | null;
  running: Running | null;
  /**
   * Memorise or Pray: opens Memorise (MP-3) or, until Pray (MP-4), the built Prepare screen, from its button and from
   * turning Same as today off (84-R1). Null: no button and no switch (no spell slots to fill).
   */
  onRest: (() => void) | null;
  /** Same as today turned on again (84-R1): the choice is dropped, so the next rest brings back today's spells. */
  onSameAsToday?: (() => void) | null;
  /** Spellbook: opens the built Spell book tab of the sheet's Magic section until loop 9c. */
  onBook: () => void;
  /**
   * Spell save's figure: the save's counted number (its working, as its Save tile counts it) and its roll in short
   * (`saveShortLine`, "Roll d20: 13+ saves."), null where the rules carry no roll for saves.
   */
  spellSave: { line: { die: DieSize; words: string } | null; value: string };
  /** Spell save's ⓘ (84-R3): that save's own sheet, as its Save tile opens it on the Player tab. */
  onSpellSave: () => void;
  /** The Serves tile's tap (RC-8): the patron's whole entry. Null: the tile reads the name only. */
  onServes?: ((patron: Patron) => void) | null;
  /** The patron's standing beside its name (MP-5; 84-N1), and the setting whose words and icons it wears (MGT12); null (not read yet, unreadable): no icon. */
  serves?: { favoured: boolean; setting: PatronWordsFrom } | null;
  onRules: () => void;
  onLists: () => void;
  /** Turn on the Turn the undead tile (RC-9): rolls, toasts, spends a use. Null: no Turn button (nobody may turn here). */
  onTurn?: ((turning: Turning) => void) | null;
  /** The Turn the undead tile's tap: Magic rules at its turning section. Null: no magic rules to open (no chevron). */
  onTurnRules?: (() => void) | null;
}) {
  const memory = tiles.find((t) => t.kind === 'inMemory');
  // "In memory today" is as tall as its levels (84-B1's fix): two rows of the grid from three levels.
  const tall = !!memory && memory.levels.length > 2;
  return (
    <TileGrid label="Magic today" className="magic-bento">
      {tiles.map((tile) => {
        switch (tile.kind) {
          case 'inMemory':
            return (
              <Tile key="memory" cols={2} rows={tall ? 2 : 1} phone="full" label="In memory today" className="magic-memory">
                {tile.levels.length === 0 ? (
                  <span className="tile__figure">None</span>
                ) : (
                  <ul className="magic-memory__levels">
                    {tile.levels.map((l) => (
                      <li key={l.level} className="magic-memory__level">
                        <span className="tile__figure">{levelTitle(l.level)}</span>
                        <Embers left={l.left} spent={l.spent} kind={kind} size="large" />
                        <span className="visually-hidden">{`${l.left} left${l.spent > 0 ? `, ${l.spent} cast` : ''}`}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Tile>
            );
          case 'nextRest': {
            // No ⓘ (F-044): Magic rules says how spells come back. Same as today is the built switch (84-R1, 84-R2): on,
            // today's spells come back; off, the chosen ones, counted under it. fsr-9's state line stays on the tile.
            const line = restLine ?? (tile.sameAsToday ? null : chosenWords(tile));
            const figure = onRest ? (
              <Switch
                label="Same as today"
                on={tile.sameAsToday}
                onChange={(on) => {
                  // Off opens Memorise or Pray; closing it with nothing chosen leaves the switch on. On drops the choice.
                  if (!on) onRest();
                  else onSameAsToday?.();
                }}
              />
            ) : tile.sameAsToday ? (
              'Same as today'
            ) : (
              chosenWords(tile)
            );
            return (
              <Tile key="rest" cols={2} label="Next rest" figure={figure} className="magic-rest" {...(line && onRest ? { line } : {})}>
                {onRest && (
                  // No "…" in a button's words (Francis, 11 Dec 2026): "Memorise", "Pray".
                  <span className="magic-tile__actions">
                    <StackedButton beside icon={tile.button === 'pray' ? 'sunrise' : 'night-sleep'} label={tile.button === 'pray' ? 'Pray' : 'Memorise'} aria-haspopup="dialog" onClick={onRest} />
                  </span>
                )}
              </Tile>
            );
          }
          case 'spellBook':
            return (
              <Tile key="book" cols={2} label="Spell book" figure={`${tile.count} ${tile.count === 1 ? 'spell' : 'spells'}`}>
                <span className="magic-tile__actions">
                  <StackedButton beside icon="spell-book" label="Spellbook" aria-haspopup="dialog" onClick={onBook} />
                </span>
              </Tile>
            );
          case 'serves':
            // The patron's name and its icon (MP-5; 84-N1; MGT12) open the patron's pop-up (84-N1, its Full entry the whole entry,
            // RC-8's 84-N4): the whole tile is the tap, with a chevron.
            {
              const named =
                serves === null ? (
                  tile.patron.name
                ) : (
                  <>
                    {tile.patron.name} <PatronIcon favoured={serves.favoured} words={patronWordsOf(serves.setting, tile.patron)} />
                  </>
                );
              return onServes ? (
                // Across on a phone (84-RP2: Serves, then Running now alone; review of PR 1320, finding 6).
                <TapTile key="serves" cols={tall ? 2 : 4} phone="full" label="Serves" figure={named} onOpen={() => onServes(tile.patron)} />
              ) : (
                <Tile key="serves" cols={tall ? 2 : 4} phone="full" label="Serves" figure={named} />
              );
            }
          case 'spellSave':
            // Spell save (F-078; 84-R1): the save's roll line, no chevron and no tap; its ⓘ opens only this save's sheet.
            return (
              <Tile
                key="save"
                cols={2}
                className="magic-save"
                label={
                  <span className="magic-tile__label-info">
                    Spell save
                    <InfoButton label="Spell save" onOpen={onSpellSave} />
                  </span>
                }
                figure={<SpellSaveFigure line={spellSave.line} value={spellSave.value} />}
              />
            );
          case 'runningNow':
            return running?.onOpen ? (
              <TapTile key="running" cols={2} label="Running now" figure={running.name} line={running.left} onOpen={running.onOpen} />
            ) : (
              <Tile key="running" cols={2} label="Running now" figure={running ? running.name : 'Nothing running'} {...(running ? { line: running.left } : {})} />
            );
          case 'turnUndead': {
            // 84-B1: across the bento, the tap to the turning rules at the left, Turn at the right (two buttons side by
            // side, never one inside the other).
            const turning = tile.turning;
            const face = (
              <>
                <span className="magic-tile__head">
                  <span className="tile__label">Turn the undead</span>
                  {onTurnRules && <Icon name="chevron" size={20} />}
                </span>
                <span className="tile__figure">{reachWords(turning)}</span>
                <span className="tile__line">
                  <TurnTargets turning={turning} />
                </span>
              </>
            );
            return (
              <Tile key="turn" flush cols={4} phone="full" className="magic-tile magic-turn">
                {onTurnRules ? (
                  <button type="button" className="magic-tile__tap magic-turn__tap" aria-haspopup="dialog" onClick={onTurnRules}>
                    {face}
                  </button>
                ) : (
                  <span className="magic-turn__face">{face}</span>
                )}
                {onTurn && (
                  <span className="magic-turn__action">
                    <StackedButton beside icon="sun" label="Turn" onClick={() => onTurn(turning)} />
                  </span>
                )}
              </Tile>
            );
          }
          default:
            return null;
        }
      })}
      <div className="magic-bento__rules">
        <ButtonGroup>
          <StackedButton beside icon="scroll-unfurled" label="Magic rules" aria-haspopup="dialog" onClick={onRules} />
          <StackedButton beside icon="scroll-quill" label="Spell lists" aria-haspopup="dialog" onClick={onLists} />
        </ButtonGroup>
      </div>
    </TileGrid>
  );
}

/**
 * The tab's head (84-Q1 to 84-Q4, approved 2026-12-13; under the Menu bar, which keeps the name and title, mpd-1): the
 * caster chip, "Arcane caster" (the info colour, a wand) or "Divine caster" (the warning colour, a sun), from the class's
 * `spellcasting.castingType`, then the class and level ("Magic-user, level 5"), at the left; its right side empty. A
 * class with no casting kind has no chip; the line wraps under the chip when it must (84-Q4).
 */
export function MagicHead({ kind, className, level }: { kind: EmberKind; className: string | null; level: number }) {
  const line = className ? `${className}, level ${level}` : `Level ${level}`;
  return (
    <div className="magic-head">
      {kind && (
        <span className={`magic-head__chip magic-head__chip--${kind}`}>
          <Icon name={kind === 'arcane' ? 'crystal-wand' : 'heraldic-sun'} size={20} />
          {kind === 'arcane' ? 'Arcane caster' : 'Divine caster'}
        </span>
      )}
      <span className="magic-head__class">{line}</span>
    </div>
  );
}
