// Turn the undead (loop 9a, RC-9 #987; mt-10, mt-30; page 84, frames 84-B1 and 84-I1; its pop-up MGT11, #2133; mgt-30;
// page 104, frames 104-E9 and 104-Q16). The pinned block's line, and the pop-up that it and Divinity's row open. The app
// rolls nothing: the player rolls at the table. The turning's data is RC-2's reader (`turningOf`), read once here for the
// tab and At hand.
import './MagicTab.css';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { noPlayRow, useAbility, type CharacterPlay } from '../modules/characters/playState.ts';
import { usesWords } from '../modules/characters/magicLists.ts';
import { countedUses, turningOf, type Turning } from '../modules/characters/turning.ts';
import { blocksOfRead, tablesOf } from '../modules/expedition/placeRules.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { DieGlyph, dieOf } from '../ui/dice.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import type { characterFigures } from './fromSetting.ts';
import { EntryPinStar } from './player/PlayerTraits.tsx';
import { registry } from './services.ts';
import { PowerSheet } from './SpellSheet.tsx';
import { targetsWords, turnLimit } from './turnWords.ts';

/** The character's turning at its level (RC-2's reader), its table read from the setting by id; null: it doesn't turn. */
export function turningFor(setting: Pick<CampaignSetting, 'all'>, figures: Pick<ReturnType<typeof characterFigures>, 'klass'>, level: number): Turning | null {
  return turningOf(figures.klass, level, (id) => {
    const table = entryByRef(setting.all, 'table', id);
    return table ? { name: table.name, data: table.data } : null;
  });
}

/** The turning's dice with their glyph before them (la-12). */
function TurnDie({ die, size }: { die: string; size: number }) {
  const glyph = dieOf(die);
  return (
    <span className="turn-targets__die">
      {glyph && <DieGlyph die={glyph} size={size} />}
      {die}
    </span>
  );
}

/**
 * The pinned block's second line (84-I1): the targets at the turner's level, then the die, "2 HD: 5+, 3 HD: 9+,
 * 4 HD: 13+ on ⬡ d20" (84-B1 draws middle dots; words rule 11). With no matrix, the die and its limit, "⬡ 2d6, once a
 * turn" (#2536): the ability's words are behind the tap, never here. Null when there is nothing to say.
 */
export function TurnTargets({ turning }: { turning: Turning }) {
  const targets = targetsWords(turning);
  const limit = turning.targets === null ? turnLimit(turning) : '';
  const die = turning.die && <TurnDie die={turning.die} size={16} />;
  if (!targets && !limit && !die) return null;
  return (
    <span className="turn-targets">
      {targets}
      {die && targets && ' on '}
      {die && !targets && turning.targets !== null && 'On '}
      {die}
      {limit && (die ? `, ${limit}` : `${limit.charAt(0).toUpperCase()}${limit.slice(1)}`)}
    </span>
  );
}

/**
 * What the player rolls at the table (104-E9, 104-Q16): the die with its glyph, "the number or higher", then a line for
 * each kind with its number, the pack's automatic result as written, or "Cannot". Null with no table: the die alone stands on the
 * line of uses (#2536).
 */
function TurnRoll({ turning }: { turning: Turning }) {
  const { die, kinds } = turning;
  if (!kinds) return null;
  const glyph = die ? dieOf(die) : null;
  return (
    <div className="turn-roll">
      <p className="turn-roll__die">
        {glyph && <DieGlyph die={glyph} size={28} />}
        {die && <strong>{die}</strong>} <span>{die ? 'the number or higher' : 'The number or higher'}</span>
      </p>
      <dl className="turn-roll__kinds">
        {kinds.map((k) => (
          <div key={k.column}>
            <dt>{k.column}</dt>
            <dd>{'never' in k ? 'Cannot' : 'roll' in k ? k.roll : k.auto}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Turn the undead opened (MGT11, #2133; mgt-30; 104-E9 with 104-Q16's first row), from Divinity's row and the
 * pinned block: the power's pop-up with the roll, the pack's words, and Turn. The player rolls at the table and the GM
 * says what is turned (mt-30). Turn closes the pop-up and spends a use through `character.useAbility`, with no toast:
 * the Log says it and has its Undo. With no limit of uses the same command counts the turnings, only so that the Log has
 * its line: no screen reads that count. With none left Turn stays a button and says why (hard rule 10).
 */
export function TurnSheet({
  db,
  user,
  setting,
  character,
  play,
  turning,
  countInWords = false,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  setting: Pick<CampaignSetting, 'all' | 'packs'>;
  character: MyCharacter;
  play: CharacterPlay;
  turning: Turning;
  /** As a spell's (`SpellSheet`): the Player tab's pop-up. */
  countInWords?: boolean;
  onChanged: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const { name } = turning;
  const uses = countedUses(turning);
  const before = play.usesSpent[name] ?? 0;
  const spent = uses ? Math.min(uses.count, before) : before;
  const packId = entryByRef(setting.all, 'class', character.classRef)?.packId ?? null;
  const pack = setting.packs.find((p) => p.packId === packId);
  const text = [turning.text, turning.tableWords, turning.note].flatMap((t) => blocksOfRead(t || null, tablesOf(setting.all, packId)));

  async function turn() {
    const button = tappedButton();
    if (uses && spent >= uses.count) {
      return blocked.explain(`Can't turn now`, `No uses of ${name} left. ${uses.per ? `They come back each ${uses.per}.` : 'Your GM says when they come back.'}`, button);
    }
    onClose();
    const result = await runCommand(registry, db, user, useAbility, { character, ability: name, spent: spent + 1, of: uses?.count ?? spent + 1 });
    if (!result.ok) return sayFailed(blocked.explain, toast, result.message, button);
    onChanged();
  }

  return (
    <>
      <PowerSheet
        power={{ name, icon: turning.icon, facts: [], blocks: text, source: packAndPage(pack?.shortName ?? '', turning.page, pack?.sourceTitles) }}
        uses={uses && { left: uses.count - spent, times: uses.count }}
        star={<EntryPinStar db={db} user={user} character={character} name={name} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} plain />}
        back={uses?.per && uses.per.toLowerCase() !== 'day' ? `back each ${uses.per}` : ''}
        limit={uses ? '' : usesWords(turning.uses)}
        die={!turning.kinds && turning.die && <strong className="turn-die"><TurnDie die={turning.die} size={24} /></strong>}
        roll={turning.kinds && <TurnRoll turning={turning} />}
        act={{ icon: 'sun', label: 'Turn' }}
        countInWords={countInWords}
        onUse={() => void turn()}
        onClose={onClose}
      />
      {blocked.sheet}
    </>
  );
}
