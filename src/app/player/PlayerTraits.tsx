import { useState } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { abilityUsesLine } from '../../modules/characters/itemPowers.ts';
import { movePin, pinToAtHand } from '../../modules/characters/pins.ts';
import { saidWithRoll } from '../../modules/characters/skillOdds.ts';
import { noPlayRow, PIN_LIMIT, PIN_LIMIT_WORDS, pinnedNames, pinnedTraits, traitsWithUsesOf, useAbility, type CharacterPlay, type LimitedAbility, type Pin, type PinKind } from '../../modules/characters/playState.ts';
import { ABILITY_ROLL_LINE, AbilityRollWords, RollFigure, rollRowValue } from '../../ui/AbilityRoll.tsx';
import { tablesOf } from '../../modules/expedition/placeRules.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { Embers } from '../../ui/Embers.tsx';
import { ListRow, PinnedBox, PinnedName, PinStar, RowList, UseDots } from '../../ui/parts.tsx';
import { moved, SortableList } from '../../ui/SortableList.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { sayFailed, tappedButton } from '../../ui/onScreen.ts';
import type { PinnableRow } from '../CharacterSheet.tsx';
import type { characterFigures } from '../fromSetting.ts';
import { LinkedEntry } from '../LinkedEntry.tsx';
import { registry } from '../services.ts';
import { SheetSection } from '../SheetSection.tsx';
import { useTapGlow } from '../tapGlow.ts';

/** A pin's toast, kept only for a first pin (`noPlayRow`): "Steady flame pinned to the top", "Steady flame unpinned". */
const pinnedWords = (name: string, pinned: boolean) => (pinned ? `${name} pinned to the top` : `${name} unpinned`);

/** The character's traits with uses: the class's and race's, then the picked trait-list entries' (G-213). */
export function traitsWithUses(figures: ReturnType<typeof characterFigures>, level: number, more: readonly LimitedAbility[] = []): LimitedAbility[] {
  return traitsWithUsesOf(figures.klass, figures.race, level, more);
}

/**
 * Move a pinned ability or trait from one place to another in the player's order (euf-4, pg28-7; `character.movePin`,
 * the detailed log): `live` is the order shown (`pinnedNames`), `from` and `to` places in it. The command's `at` is the
 * place in the stored list of the one it lands beside, so a pin whose thing is gone, or a spell's, keeps its own place.
 */
export async function movePinTo(db: Db, user: CurrentUser, character: MyCharacter, pins: readonly Pin[], live: readonly string[], from: number, to: number): Promise<CommandResult<Pin[]>> {
  const key = live[from]!;
  const at = pins.findIndex((p) => p.kind === 'trait' && p.key === live[to]);
  return runCommand(registry, db, user, movePin, { character, key, at });
}

/**
 * The moves at the foot of a pinned one's own pop-up (pg28-7; fx2-1 item 4, page 72, frame 72-B1): one row, "Order in
 * At hand" at its left and two 44 px square icon buttons at its right, 8 px apart, named for the entry ("Move Steady
 * flame up in At hand"). Each moves it at once and the pop-up stays open; the first has no up button, the last no down
 * button (no disabled button). Nothing when it isn't pinned or is the only one.
 */
export function PinMoves({ name, live, onMove }: { name: string; live: readonly string[]; onMove: (from: number, to: number) => void }) {
  const at = live.indexOf(name);
  if (at < 0 || live.length < 2) return null;
  const move = (to: number, way: 'up' | 'down') => (
    <button type="button" className="button-secondary button-secondary--small pin-moves__button" aria-label={`Move ${name} ${way} in At hand`} onClick={() => onMove(at, to)}>
      <Icon name={way === 'up' ? 'chevron-up' : 'chevron-down'} />
    </button>
  );
  return (
    <div className="pin-moves" role="group" aria-label="Order in At hand">
      <span className="pin-moves__words" aria-hidden="true">
        Order in At hand
      </span>
      {at > 0 && move(at - 1, 'up')}
      {at < live.length - 1 && move(at + 1, 'down')}
    </div>
  );
}

/**
 * The **Pin star** on an ability's or a trait's entry, beside its ✕ (row P4 of plans/test-feedback-2026-11-19; euf-2;
 * page 26's fix 1, drawn on page 28's frame M4e): pin or unpin at once, no toast (page 92 part 2, 92-6: the star
 * changes and glows once; a second tap undoes, and the log keeps the Undo), the entry staying open. At 24 pins it stays a button and says why (pg28-5). A spell's sheet on the Magic tab carries it
 * too (pss-6, psb-4; ticket #164): `kind` spell, `pinKey` the spell's id, `name` the words its pop-ups say.
 */
export function EntryPinStar({
  db,
  user,
  character,
  name,
  kind = 'trait',
  pinKey = name,
  pins,
  noRow = false,
  onChanged,
  named = false,
}: {
  /** The star names its thing ("Pin Mend wounds to top"), where stars stand in a list: a Magic tab row's (RC-5). */
  named?: boolean;
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  name: string;
  /** What is pinned: a trait (keyed by its name, the default) or a spell (keyed by its id). */
  kind?: PinKind;
  pinKey?: string;
  pins: readonly Pin[];
  /** The character has no play row yet (`noPlayRow`): a first pin makes it, so it keeps its toast with Undo. */
  noRow?: boolean;
  onChanged: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  // The star's glow after its tap (page 92 part 2, 92-6): no toast; the star changes and glows once.
  const { glow, glowClass } = useTapGlow();
  const pinned = pins.some((p) => p.kind === kind && p.key === pinKey);
  async function pin(next: boolean) {
    const button = tappedButton();
    if (next && pins.length >= PIN_LIMIT) return blocked.explain(`Can't pin ${name}`, PIN_LIMIT_WORDS, button);
    const result = await runCommand(registry, db, user, pinToAtHand, { character, kind, key: pinKey, pinned: next });
    if (!result.ok) return sayFailed(blocked.explain, toast, result.message, button);
    onChanged();
    glow('star');
    // A first pin makes the play row: no Undo in the log, so its toast with Undo stays (review of #1337, Important 1).
    if (noRow) toast({ text: pinnedWords(name, next), onUndo: () => void runCommand(registry, db, user, pinToAtHand, { character, kind, key: pinKey, pinned: !next }).then(onChanged) });
  }
  const glowing = glowClass('', 'star').trim();
  return (
    <>
      <PinStar pinned={pinned} onToggle={() => void pin(!pinned)} {...(named ? { of: name } : {})} {...(glowing ? { className: glowing } : {})} />
      {blocked.sheet}
    </>
  );
}

/**
 * The right column's list, **Abilities and traits** (pg28-1; row P3 of plans/test-feedback-2026-11-19; page 28, frames
 * M4a to M4i, approved 2026-11-20). First the pinned abilities and traits, in the player's own order (euf-3, euf-4),
 * each led by the small filled star: one with uses is a **Pinned block** (its name, Use, the pips and how many are
 * left), one with only something to read a **Pinned row** (its name and a chevron, a tap opening its text, the sheet's
 * own pop-up: `pinnable`). Hold one to move it (the Reorder list; the heading's ⓘ says so), or use Move up and Move
 * down in its pop-up. Then the unpinned traits with uses, each the row it was (pg28-4): the name, how many are left and
 * when they come back, and **Use**, which marks one at once, with no toast (the count shows it; Undo in the log; page 92
 * part 2, 92-7); with none left Use stays tappable and says so, from Use (92-8). A trait's name opens its sheet: what it does, the uses as dots (tap a spent one to give it back), and
 * the pin star in its head. Nothing pinned At hand any more (euf-3). Shown only when there's one.
 */
export function PlayerTraits({
  db,
  user,
  character,
  figures,
  play,
  onChanged,
  source,
  packOf = () => null,
  tables = [],
  more = [],
  pinnable = [],
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  figures: ReturnType<typeof characterFigures>;
  play: CharacterPlay;
  onChanged: () => void;
  /** The source line of an ability: the class's or the kindred's pack, and the ability's own page. */
  source: (from: 'class' | 'race', page: string) => string | null;
  /** The pack the class or the kindred is from: a link or a table its abilities name is looked for there first (72-B2). */
  packOf?: (from: 'class' | 'race') => string | null;
  /** The setting's entries, for a table an ability names by id (pp-9). */
  tables?: Parameters<typeof tablesOf>[0];
  /** The picked trait-list entries' powers with uses (G-213; retest 4 T9): their dots too, after the class's and race's. */
  more?: readonly LimitedAbility[];
  /** The sheet's foot rows (`SheetParts.pinnable`): a pinned one without uses is drawn from these, opening its own pop-up. */
  pinnable?: readonly PinnableRow[];
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [open, setOpen] = useState<string | null>(null);
  const [about, setAbout] = useState(false);
  // A move shows at once, the list in its new order, until the pins read back (or the save fails).
  const pinsKey = play.pins.map((p) => `${p.kind}:${p.key}`).join('|');
  const [moving, setMoving] = useState<{ order: string[]; from: string } | null>(null);
  // Once the stored order arrives (any change to the pins), the move shown at once gives way to it, so an old order
  // never shows again when the pins come back to how they were (an Undo from the log; the review's finding 4 on #23).
  if (moving && moving.from !== pinsKey) setMoving(null);

  const all = traitsWithUses(figures, character.level, more);
  // Each trait's own key: two may share a name (a class's and a kindred's), each with its own words. Its place in the
  // character's list, so it stays the same when the pins move.
  const keyed = all.map((a, i) => ({ a, key: `${a.from}:${i}:${a.name}` }));
  const withUses = new Set(all.map((a) => a.name));
  // A thing with uses is drawn from the traits with uses (a block); the rest of the sheet's rows are the plain ones.
  const plain = pinnable.filter((r) => !withUses.has(r.name));
  const live = pinnedNames(play.pins, [...all.map((a) => a.name), ...plain.map((r) => r.name)]);
  const shownOrder = moving && moving.from === pinsKey ? moving.order : live;
  const rest = pinnedTraits(keyed.map((k) => ({ ...k, name: k.a.name })), play.pins).rest;
  if (shownOrder.length === 0 && rest.length === 0) return null;
  const shown = keyed.find((k) => k.key === open);
  const pinnedNow = (name: string) => live.includes(name);
  const spentOf = (a: { name: string; uses: number }) => Math.min(a.uses, play.usesSpent[a.name] ?? 0);

  /**
   * One more of a trait's uses spent, or one given back (a spent dot's tap), at once; the dots and embers show it, so no
   * toast (page 92 part 2, 92-7), and Undo is the log's. An error back while the tapped button is on screen is its
   * pop-up (92-8), else the error toast.
   */
  async function mark(name: string, spent: number, of: number, button: Element | null = tappedButton()): Promise<boolean> {
    const result = await runCommand(registry, db, user, useAbility, { character, ability: name, spent, of });
    if (!result.ok) {
      sayFailed(blocked.explain, toast, result.message, button);
      return false;
    }
    onChanged();
    return true;
  }

  /** Use: one more spent, at once (06: undo over confirm). None left: the pop-up from Use says so, and when they come back. */
  async function use(a: { name: string; uses: number; refill: string | null }) {
    const spent = spentOf(a);
    if (spent >= a.uses) return blocked.explain(`No uses of ${a.name} left.`, a.refill ? `They come back each ${a.refill}.` : 'Your GM says when they come back.', tappedButton());
    // The first Use makes the character's play row, and the log offers no Undo on a line that made a row (`mayUndo`):
    // that one keeps its toast with Undo, as a first Set AC does (review of #1337, Important 1).
    const first = noPlayRow(play);
    if ((await mark(a.name, spent + 1, a.uses)) && first) toast({ text: `Used ${a.name}, ${a.uses - spent - 1} of ${a.uses} left`, onUndo: () => void mark(a.name, spent, a.uses, null) });
  }

  /**
   * The sheet's star: pin or unpin at once (06: undo over confirm). The trait moves, so its sheet closes; no toast
   * (page 92 part 2, 92-6): the pin shows in the list, and the log keeps the Undo. At the limit the star stays a button
   * and says why (pg28-5, frame M4i), from the star.
   */
  async function pin(name: string, pinned: boolean) {
    const button = tappedButton();
    const first = noPlayRow(play);
    if (pinned && play.pins.length >= PIN_LIMIT) return blocked.explain(`Can't pin ${name}`, PIN_LIMIT_WORDS, button);
    const result = await runCommand(registry, db, user, pinToAtHand, { character, kind: 'trait', key: name, pinned });
    if (!result.ok) return sayFailed(blocked.explain, toast, result.message, button);
    setOpen(null);
    onChanged();
    // A first pin makes the play row: no Undo in the log, so its toast with Undo stays (review of #1337, Important 1).
    if (first) toast({ text: pinnedWords(name, pinned), onUndo: () => void runCommand(registry, db, user, pinToAtHand, { character, kind: 'trait', key: name, pinned: !pinned }).then(onChanged) });
  }

  /** A move in the player's order, at once (hold to move, Move up, Move down); a failed save puts the list back. */
  async function move(from: number, to: number) {
    if (from === to) return;
    setMoving({ order: moved(shownOrder, from, to), from: pinsKey });
    const result = await movePinTo(db, user, character, play.pins, shownOrder, from, to);
    if (!result.ok) {
      setMoving(null);
      return toast({ text: result.message, error: true });
    }
    onChanged();
  }

  // A trait with uses as a row (unpinned) or inside its block (pinned): the same name, line, Use and sheet.
  const traitRow = ({ a, key }: { a: LimitedAbility; key: string }, pinned: boolean) => {
    const left = a.uses - spentOf(a);
    const said = `${left === 0 ? 'None' : left} of ${a.uses} left${a.refill ? `, back each ${a.refill}` : ''}`;
    // Its uses as plain embers beside its name (lsc-6; 91-E1, 91-E2 colour A): an ember a use left, a cold ring a use
    // spent, past five one of each "×N". The words "1 of 1 left, back each day" leave the row; a screen reader still
    // hears them in the row's name, in the one order for an ability's row (`saidWithRoll`): its name, its roll, then
    // "pinned" and the uses. Named outright: a browser reads the title's parts as blocks ("Steady flame , pinned").
    const marks = <Embers left={left} spent={spentOf(a)} kind="plain" />;
    return (
      <ListRow
        key={key}
        title={
          // The name's line (Francis, 2026-12-17, option B of the roll line): the name, its embers, then a roll's figure
          // at the right before Use; on a narrow row the embers and figure wrap under the name, together.
          <span className="uses-title">
            {pinned ? <PinnedName>{a.name}</PinnedName> : a.name}
            {marks}
            {a.roll && <RollFigure roll={a.roll} />}
          </span>
        }
        onOpen={() => setOpen(key)}
        openLabel={saidWithRoll(a.name, a.roll, [...(pinned ? ['pinned'] : []), said])}
        action="Use"
        // The stacked button with the pointing hand (dec-13 C6; sb-2, ic-3).
        actionIcon="pointing"
        actionLabel={`Use ${a.name}`}
        onAction={() => void use(a)}
      />
    );
  };

  const pinnedList = shownOrder.length > 0 && (
    <div className="pinned-list">
      <SortableList
        items={shownOrder.map((name) => ({ key: name, label: name }))}
        label="Pinned abilities and traits"
        landingBox
        onMove={(from, to) => void move(from, to)}
        render={({ key: name }) => {
          const blocks = keyed.filter((k) => k.a.name === name);
          if (blocks.length > 0) {
            return blocks.map((k) => (
              <PinnedBox key={k.key} block>
                {traitRow(k, true)}
              </PinnedBox>
            ));
          }
          // Only something to read: a row, its own pop-up the sheet's (its entry, with Move up and Move down). A roll shows
          // the skill row's figure before the chevron, heard after the name (plf-8; frame 53-1).
          const row = plain.find((r) => r.name === name);
          return (
            <PinnedBox>
              <ListRow
                title={<PinnedName>{name}</PinnedName>}
                {...(row?.roll ? { figure: true, ...rollRowValue(row.roll) } : {})}
                openLabel={saidWithRoll(name, row?.roll, ['pinned'])}
                {...(row?.onOpen ? { onOpen: row.onOpen } : {})}
              />
            </PinnedBox>
          );
        }}
      />
    </div>
  );

  // Its pop-up is the ability's entry in the book format (72-B2), as a row of the sheet's opens it: the words (set out
  // block by block when the pack writes them so), its roll (53-2), what is left of its uses, the source and Got it. The
  // dots stay under the Uses line: tap a filled one to mark a use, a spent one to give it back (ruled 2026-10-26).
  const ofBook = shown && (shown.a.from === 'class' || shown.a.from === 'race') ? shown.a.from : null;
  const home = ofBook ? packOf(ofBook) : null;
  const sheet = shown && (
    <LinkedEntry
      db={db}
      campaignId={character.campaignId}
      home={home}
      tableOf={tablesOf(tables, home)}
      name={shown.a.name}
      lead={shown.a.noteBlocks ?? shown.a.note}
      // The app's own words, not the book's: quiet, as before.
      {...(shown.a.noteBlocks || shown.a.note ? {} : { description: [<span key="none" className="auth__meta">{"Your setting doesn't describe this ability."}</span>] })}
      headings={[
        ...(shown.a.roll ? [{ label: 'Roll', content: <AbilityRollWords roll={shown.a.roll} />, lineClass: ABILITY_ROLL_LINE }] : []),
        {
          label: 'Uses',
          text: abilityUsesLine(shown.a, spentOf(shown.a)),
          after: <UseDots name={shown.a.name} uses={shown.a.uses} spent={spentOf(shown.a)} onChange={(spent) => void mark(shown.a.name, spent, shown.a.uses)} />,
        },
      ]}
      source={(ofBook && source(ofBook, shown.a.page ?? '')) || ''}
      extra={<PinMoves name={shown.a.name} live={shownOrder} onMove={(from, to) => void move(from, to)} />}
      headAction={<PinStar pinned={pinnedNow(shown.a.name)} onToggle={() => void pin(shown.a.name, !pinnedNow(shown.a.name))} />}
      onClose={() => setOpen(null)}
      backLabel="Got it"
      asSheet
    />
  );

  return (
    // Headed "Abilities and traits" now that it holds abilities too (pg28-1, ⚑ 24), in the section heading Scores and
    // Saves wear; the ⓘ in its row says how to move a pinned one (pg28-7), while there is one.
    <SheetSection label="Abilities and traits" {...(shownOrder.length > 0 ? { labelInfo: { label: 'moving pinned ones', onOpen: () => setAbout(true) } } : {})}>
      {pinnedList}
      {rest.length > 0 && <RowList>{rest.map((k) => traitRow(k, false))}</RowList>}
      {sheet}
      {about && (
        <Dialog label="Hold to move" onClose={() => setAbout(false)}>
          <p className="reading">Hold a pinned one for half a second, then drag it up or down. The others make room.</p>
          <p className="reading">A tap opens it, as before.</p>
          <div className="dialog__actions">
            <button type="button" className="button-secondary" onClick={() => setAbout(false)}>
              Got it
            </button>
          </div>
        </Dialog>
      )}
      {blocked.sheet}
    </SheetSection>
  );
}
