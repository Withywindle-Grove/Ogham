// The pinned spells and abilities at the left of the new Player tab (docs/specs/player-tab.md, PLT3, PLT1; #1835; page
// 99, 99-P1, P2, Q2): spells first, then abilities, each kind in the player's own order. An ability stands here when it
// has uses, or an act of its own (turning the undead); which pins those are is `placePins`' to say.
import { useState, type ComponentProps } from 'react';
import { runCommand } from '../../core/commands.ts';
import { itemPowerUsesWords } from '../../modules/characters/itemPowers.ts';
import { placePins } from '../../modules/characters/pinPlaces.ts';
import { noPlayRow, useAbility, type LimitedAbility } from '../../modules/characters/playState.ts';
import { blocksOfRead, tablesOf } from '../../modules/expedition/placeRules.ts';
import { ABILITY_ROLL_LINE, AbilityRollWords, RollFigure } from '../../ui/AbilityRoll.tsx';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Embers } from '../../ui/Embers.tsx';
import { HandRow } from '../../ui/HandRow.tsx';
import { sayFailed, tappedButton } from '../../ui/onScreen.ts';
import { SortableList } from '../../ui/SortableList.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { pinnedSpellsOf, usePinnedSpells, type PinnedSpellsInput, type PinnedSpellView } from '../player/PinnedSpells.tsx';
import { EntryPinStar, traitsWithUses, type PlayerTraits } from '../player/PlayerTraits.tsx';
import { registry } from '../services.ts';
import { PowerSheet } from '../SpellSheet.tsx';
import { turningFor, TurnSheet, TurnTargets } from '../turnUndead.tsx';
import { faceWords } from '../WeaponInHand.tsx';
import { usePinOrder } from './usePinOrder.tsx';

/** What the page knows of the character's abilities, as today's list of them takes it. */
export type AbilitiesInput = Pick<ComponentProps<typeof PlayerTraits>, 'source' | 'packOf' | 'tables' | 'more'>;

type Props = Pick<ComponentProps<typeof PlayerTraits>, 'db' | 'user'> & { spells: PinnedSpellsInput; abilities: AbilitiesInput };

export function LeftPins({ db, user, spells, abilities }: Props) {
  const { setting, figures, character, play, onChanged } = spells;
  const blocks = pinnedSpellsOf(spells);
  const turning = turningFor(setting, figures, character.level);
  // The turning ability is its own act, with uses or not.
  const powers = traitsWithUses(figures, character.level, abilities.more ?? []).filter((a) => a.name !== turning?.name);
  const { left } = placePins(play.pins, {
    spell: (id) => blocks.some((b) => b.spell === id),
    abilities: [...powers, ...(turning ? [{ name: turning.name, ownAct: true as const }] : [])],
    skill: () => false,
    detail: () => false,
    reference: () => false,
  });
  const spellOrder = usePinOrder({ db, user, character, play, onChanged, shown: left.spells });
  const abilityOrder = usePinOrder({ db, user, character, play, onChanged, shown: left.abilities });
  const { views, popUps } = usePinnedSpells({ db, user, ...spells, blocks, moves: spellOrder.moves });
  const spell = new Map(views.map((v) => [v.block.spell, v]));
  const power = useLeftPowers({ db, user, spells, abilities, moves: abilityOrder.moves });
  const [turnOpen, setTurnOpen] = useState(false);
  const openTurn = () => setTurnOpen(true);

  return (
    <>
      {spellOrder.order.length > 0 && (
        <SortableList
          items={spellOrder.order.map(({ key }) => ({ key, label: spell.get(key)?.name ?? '' }))}
          label="Pinned spells"
          landingBox
          onMove={spellOrder.move}
          render={({ key }) => {
            const view = spell.get(key);
            return view && <SpellRow view={view} />;
          }}
        />
      )}
      {abilityOrder.order.length > 0 && (
        <SortableList
          items={abilityOrder.order.map(({ key }) => ({ key, label: key }))}
          label="Pinned abilities"
          landingBox
          onMove={abilityOrder.move}
          render={({ key }) =>
            turning && key === turning.name ? (
              <HandRow
                icon={turning.icon}
                name={turning.name}
                line={<TurnTargets turning={turning} />}
                {...(turning.uses ? usesMarks({ uses: turning.uses.count, refill: turning.uses.per }, play.usesSpent[key] ?? 0) : {})}
                act={{ icon: 'sun', word: 'Turn', name: `Turn ${turning.name}`, onAct: openTurn, opens: true }}
                onOpen={openTurn}
              />
            ) : (
              // A class's and a kindred's ability of one name share a pin: a row each, under the one place in the order.
              <div className="player-left__rows">{powers.flatMap((a, at) => (a.name === key ? [<PowerRow key={at} power={a} spent={power.spentOf(a)} onUse={() => void power.use(a)} onOpen={() => power.open(a)} />] : []))}</div>
            )
          }
        />
      )}
      {popUps}
      {power.popUps}
      {turning && turnOpen && (
        <TurnSheet {...{ db, user, setting, character, play, turning, onChanged }} countInWords moves={abilityOrder.moves(turning.name, turning.name)} onClose={() => setTurnOpen(false)} />
      )}
    </>
  );
}

/** Uses as marks, past five a count, and the same in words for a screen reader. */
const usesMarks = (power: Pick<LimitedAbility, 'uses' | 'refill'>, spentNow: number) => {
  const spent = Math.min(power.uses, spentNow);
  return { marks: <Embers left={power.uses - spent} spent={spent} kind="plain" />, said: itemPowerUsesWords(power, spent) };
};

function SpellRow({ view }: { view: PinnedSpellView }) {
  const { block, name, state, kind, faces, onOpen, onCast } = view;
  const figures = faces.map((f) => (f.key === 'range' ? f.face.figure : faceWords(f.face))).join(', ');
  // At will has no count, so its line says so; one not ready today keeps one cold mark (99-P2).
  const line = !block.ready ? state : block.atWill ? [state, figures].filter(Boolean).join(', ') : figures || 'Ready';
  const marks = !block.ready ? <Embers left={0} spent={1} kind={kind} /> : block.atWill ? null : <Embers left={block.left} spent={block.times - block.left} kind={kind} />;
  return (
    <HandRow
      icon="crystal-shine"
      tone="spell"
      name={name}
      line={line}
      marks={marks}
      said={line.startsWith(state) ? '' : state}
      act={{ icon: 'magic-palm', word: 'Cast', name: `Cast ${name}`, onAct: onCast }}
      onOpen={onOpen}
    />
  );
}

function PowerRow({ power, spent, onUse, onOpen }: { power: LimitedAbility; spent: number; onUse: () => void; onOpen: () => void }) {
  const back = power.refill.trim() ? `Back each ${power.refill.trim()}` : '';
  return (
    <HandRow
      icon="heraldic-sun"
      name={power.name}
      line={
        (back || power.roll) && (
          <>
            {power.roll && <RollFigure roll={power.roll} />}
            {power.roll && back && ', '}
            {back}
          </>
        )
      }
      {...usesMarks(power, spent)}
      act={{ icon: 'pointing', word: 'Use', name: `Use ${power.name}`, onAct: onUse }}
      onOpen={onOpen}
    />
  );
}

/** An ability's Use, from its row and its pop-up alike, and that pop-up (the Magic tab's one for a power). */
function useLeftPowers({ db, user, spells, abilities, moves }: Props & { moves: ReturnType<typeof usePinOrder>['moves'] }) {
  const { setting, figures, character, play, onChanged } = spells;
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [shown, setShown] = useState<{ name: string; from: LimitedAbility['from'] } | null>(null);
  const power = shown && traitsWithUses(figures, character.level, abilities.more ?? []).find((a) => a.name === shown.name && a.from === shown.from);
  const spentOf = (a: LimitedAbility) => Math.min(a.uses, play.usesSpent[a.name] ?? 0);

  async function mark(a: LimitedAbility, spent: number, button: Element | null): Promise<boolean> {
    const result = await runCommand(registry, db, user, useAbility, { character, ability: a.name, spent, of: a.uses });
    if (result.ok) onChanged();
    else sayFailed(blocked.explain, toast, result.message, button);
    return result.ok;
  }

  /** One more spent, at once; the marks show it. With none left it says when they come back (hard rule 10). */
  async function use(a: LimitedAbility) {
    const button = tappedButton();
    const spent = spentOf(a);
    const per = a.refill.trim();
    if (spent >= a.uses) return blocked.explain(`No uses of ${a.name} left.`, per ? `They come back each ${per}.` : 'Your GM says when they come back.', button);
    setShown(null);
    // The first one makes the character's play row, and the log has no Undo on a line that made a row: its toast has it.
    const first = noPlayRow(play);
    if ((await mark(a, spent + 1, button)) && first) toast({ text: `Used ${a.name}, ${a.uses - spent - 1} of ${a.uses} left`, onUndo: () => void mark(a, spent, null) });
  }

  const ofBook = power && (power.from === 'class' || power.from === 'race') ? power.from : null;
  const home = ofBook ? (abilities.packOf?.(ofBook) ?? null) : null;
  const popUps = (
    <>
      {power && (
        <PowerSheet
          power={{
            name: power.name,
            icon: 'heraldic-sun',
            facts: [],
            blocks: blocksOfRead(power.noteBlocks ?? (power.note || null), tablesOf(setting.all, home)),
            source: (ofBook && abilities.source(ofBook, power.page ?? '')) || '',
          }}
          uses={{ left: power.uses - spentOf(power), times: power.uses }}
          star={<EntryPinStar db={db} user={user} character={character} name={power.name} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} />}
          {...(power.roll
            ? {
                roll: (
                  <div className={`book-line ${ABILITY_ROLL_LINE}`}>
                    <span className="book-label">Roll</span> <AbilityRollWords roll={power.roll} />
                  </div>
                ),
              }
            : {})}
          countInWords
          back={power.refill.trim() ? `back each ${power.refill.trim()}` : ''}
          moves={moves(power.name, power.name)}
          onUse={() => void use(power)}
          onClose={() => setShown(null)}
        />
      )}
      {blocked.sheet}
    </>
  );
  return { spentOf, use, open: (a: LimitedAbility) => setShown({ name: a.name, from: a.from }), popUps };
}
