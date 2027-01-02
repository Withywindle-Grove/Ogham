// Taking a trait's bonus hit points (pp-28, pp-33, ticket #637; page 66 of december, approved 2026-12-06): one plain
// button, "Take temporary hit points", after the Counts line of a kindred's trait or a picked trait-list entry that grants
// them (66-A1); at any time (A). Its tap asks for the roll (66-B1), the ask taking the entry's place (the entry closes
// and Back opens it again): the dice for the character's level named, the figure stepper opening at the middle of what
// they roll (R6), a step at a limit saying why from the tapped button (page 92 part 2, 92-8); with some left, one more
// line says the roll is added, or takes the place of this trait's own (B; 66-B2; #2380). A figure worked out is taken at
// once. Taking them closes the ask; the band shows them, so no toast (92-7, in place of 66-C1's), and Undo is the log's
// (its event reversed). The GM takes them the same way from the GM's view (66-E1); someone who may not sees the button,
// and its tap says who may (R8). The ask keeps the tab's form (no `SheetScope.Provider value={false}`): on a phone it is
// the sheet from the foot, as 66-B3 draws it. Its head is the standard look's (std-5, prt-7; #2380): Back at the left of
// the first row and no title, which would repeat the tapped button; Take alone fills the foot.
import { useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { KeptBonusHp } from '../core/myCharacters.ts';
import { possessive } from '../core/nameWords.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { durationWords, tempHpAtLevel, type TempHpAtLevel } from '../modules/characters/countsLine.ts';
import { bonusTakeOf, bonusWords, grantBonusHp, type BonusHpEnd, type BonusTake } from '../modules/characters/hp.ts';
import { partsOf, sameSource } from '../modules/characters/hpParts.ts';
import { readBetweenAdventures } from '../modules/expedition/betweenAdventures.ts';
import { dawnAndDusk, nextDawn } from '../modules/expedition/dawnAndDusk.ts';
import type { Choices } from '../modules/library/options.ts';
import { loadClockNow } from '../modules/expedition/lightPlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import type { EntrySection } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Stepper } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { bonusEndOf, endsAtRest, heldAt, lengthOnClock, useBonusHpHeld } from './bonusHpHeld.ts';
import { registry } from './services.ts';
import { whoMayChange } from './whoMayChange.ts';
import './BonusHpTake.css';

/** The entry's lines with the button straight after its Counts line; as they are without a button or a Counts line. */
export function withBonusTake<T extends EntrySection>(headings: readonly T[], take: ReactNode): T[] {
  return take ? headings.map((h) => (h.label === 'Counts' ? { ...h, after: take } : h)) : [...headings];
}

/**
 * What a trait's grant gives at a level and how it is taken; null when it can't be taken here (nothing at this level,
 * or a formula the app can't work out: the Counts line still says what it grants, and no button is drawn).
 */
export function takeableAt(grant: Record<string, unknown>, level: number): { at: TempHpAtLevel; take: Exclude<BonusTake, { kind: 'unread' }> } | null {
  const at = tempHpAtLevel(grant, level);
  const take = at ? bonusTakeOf(at.amount) : null;
  return at && take && take.kind !== 'unread' ? { at, take } : null;
}

export type BonusTakeCharacter = CharacterRef & { name: string; level: number; bonusHp?: KeptBonusHp };

export function BonusHpTake({
  db,
  user,
  character,
  grant,
  sourceId,
  sourceName,
  rulesSets,
  choices,
  asking = false,
  onAsk,
  onBack,
  onClose,
  onTaken,
}: {
  db: Db;
  user: CurrentUser;
  character: BonusTakeCharacter;
  /** The trait's `grantsTempHp` as the pack writes it. */
  grant: Record<string, unknown>;
  /** The trait's id and name, kept as what granted them. */
  sourceId: string;
  sourceName: string;
  /** The setting's rules sets: a length on the clock is read in the campaign's units. */
  rulesSets: readonly Record<string, unknown>[];
  /** The campaign's choices of the setting's options: its hours of dawn can hang on one. */
  choices: Choices;
  /** The ask, drawn in the entry's place; without, the entry's button. */
  asking?: boolean;
  /** The button tapped on a roll: the entry closes and the ask opens in its place. */
  onAsk?: () => void;
  /** The ask's Back: the entry opens again. */
  onBack?: () => void;
  /** Closes what is open (the entry, or the ask): its ✕, and once they are taken. */
  onClose: () => void;
  /** They were taken, or the taking undone: the character is read again. */
  onTaken: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const held = useBonusHpHeld(db, character.campaignId, character.bonusHp);
  const source = { id: sourceId, name: sourceName };
  const can = takeableAt(grant, character.level);
  const [roll, setRoll] = useState(can?.take.kind === 'roll' ? can.take.start : 1);
  const [busy, setBusy] = useState(false);
  if (!can) return null;
  const { at, take } = can;

  /** How they end, from the grant's length: a rest's needs no clock; a length on it is read from the clock now. */
  async function endsOf({ duration, marks }: TempHpAtLevel): Promise<BonusHpEnd | 'unread'> {
    if (!duration || endsAtRest(duration)) return bonusEndOf(duration, null, null);
    // A length in words ("until dawn") has no end to keep (#637); only a length on the clock needs the reads.
    if (!marks?.untilDawn && !lengthOnClock(duration)) return null;
    const [now, settings] = await Promise.all([loadClockNow(db, character.campaignId), loadCampaignSettings(db, character.campaignId)]);
    // Either read failing would keep the bonus with no end, or an end in the wrong units (#718).
    if (now === null || settings === null) return 'unread';
    const units = campaignUnits(settings, rulesSets);
    return marks?.untilDawn ? { atClock: nextDawn(now, dawnAndDusk(settings, readBetweenAdventures(rulesSets, choices).time, units), units) } : bonusEndOf(duration, units, now);
  }

  /** What is held, which the grant adds to: with an end on a clock not read yet, the clock first (it may have ended). */
  async function heldNow() {
    if (!held?.unread || !character.bonusHp) return held;
    const now = await loadClockNow(db, character.campaignId);
    return now === null ? 'unread' : heldAt(character.bonusHp, now);
  }

  async function takeThem(amount: number) {
    if (busy) return;
    // The tapped Take, before any wait: an error back while it is still on screen is its pop-up (page 92 part 2, 92-8).
    const button = tappedButton();
    const failed = (words: string) => sayFailed(blocked.explain, toast, words, button);
    setBusy(true);
    const [ends, before] = await Promise.all([endsOf(at), heldNow()]);
    if (ends === 'unread' || before === 'unread') {
      setBusy(false);
      return failed("Couldn't read the campaign's clock. Nothing was taken. Try again.");
    }
    const result = await runCommand(registry, db, user, grantBonusHp, { character, amount, source: { ...source, ...at.marks }, ends, held: before });
    setBusy(false);
    if (!result.ok) return failed(result.message);
    // The band under the hit points shows what was taken (92-7): no toast; Undo in the log.
    onClose();
    onTaken();
  }

  if (!asking || take.kind !== 'roll') {
    const open = () => {
      if (!registry.can(user, grantBonusHp.name, character)) {
        // From the tapped Take, not the centred sheet (review of #1337, Important 4).
        return blocked.explain('Take temporary hit points', whoMayChange(user, character, `${possessive(character.name)} temporary hit points`, 'take'), tappedButton());
      }
      if (take.kind === 'figure') return void takeThem(take.amount);
      onAsk?.();
    };
    return (
      <>
        {blocked.sheet}
        <button type="button" className="button-secondary" onClick={open}>
          Take temporary hit points
        </button>
      </>
    );
  }

  const lasts = durationWords(at.duration);
  const left = held?.amount ?? 0;
  // What this same source gave before: only that gives way to the roll; the rest stays and the roll is added (#2380).
  const own = held ? (partsOf(left, held.source).find((part) => sameSource(part, source))?.amount ?? 0) : 0;
  return (
    <>
      {blocked.sheet}
      <Dialog label="Take temporary hit points" firstRow={null} onBack={onBack} onClose={onClose}>
        <div className="bonus-ask">
          <p>{`${possessive(sourceName)} temporary hit points${at.byLevel ? `, at your level (${character.level})` : ''}.${lasts ? ` They last ${lasts}.` : ''}`}</p>
          {left > 0 && (
            <p>
              <b>{`You have ${bonusWords(left)} left.`}</b> {own === 0 ? 'This roll is added.' : own === left ? 'This roll takes its place: it is not added.' : `This roll takes the place of the ${own} from ${sourceName}. The rest stay.`}
            </p>
          )}
          <p>
            <b>{`Roll ${take.dice}`}</b>, then set what you rolled.
          </p>
          <Stepper label={`Roll ${take.dice}`} value={roll} min={take.min} max={take.max} onChange={setRoll} onLimit={() => blocked.explain(`${take.dice} rolls ${take.min} to ${take.max}.`, '', tappedButton())} />
          <p className="auth__meta">{`${take.dice} rolls ${take.min} to ${take.max}.`}</p>
        </div>
        <div className="dialog__actions">
          {/* #1133 C-28 (Francis, 2026-12-19): the grabbing hand at the left of the words. */}
          <button type="button" className="button-primary" onClick={() => void takeThem(roll)}>
            <Icon name="grab" size={20} />
            {busy ? 'Saving…' : `Take ${roll} temporary ${roll === 1 ? 'hit point' : 'hit points'}`}
          </button>
        </div>
      </Dialog>
    </>
  );
}
