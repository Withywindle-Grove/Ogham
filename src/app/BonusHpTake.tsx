// Taking a trait's bonus hit points (pp-28, pp-33, ticket #637; page 66 of december, approved 2026-12-06): one plain
// button, "Take bonus hit points", after the Counts line of a kindred's trait or a picked trait-list entry that grants
// them (66-A1); at any time (A). Its tap asks for the roll (66-B1), the ask taking the entry's place (the entry closes
// and Back opens it again): the dice for the character's level named, the figure stepper opening at the middle of what
// they roll (R6), a step at a limit saying why in a toast; with some left, one more line says the roll takes their
// place (B; 66-B2). A figure worked out is taken at once. Taking them closes the ask and shows "Took 4 bonus hit points
// from Bark hide" with Undo (66-C1), the log's Undo (its event reversed). The GM takes them the same way from the GM's
// view (66-E1); someone who may not sees the button, and its tap says who may (R8). The ask keeps the tab's form (no
// `SheetScope.Provider value={false}`): on a phone it is the sheet from the foot, as 66-B3 draws it.
import { useState, type ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { KeptBonusHp } from '../core/myCharacters.ts';
import { possessive } from '../core/nameWords.ts';
import type { Db } from '../core/supabase.ts';
import { showUndo } from '../core/commandQueue.ts';
import { findLatestChange, undoEvent } from '../core/undo.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { durationWords, tempHpAtLevel, type TempHpAtLevel } from '../modules/characters/countsLine.ts';
import { bonusTakeOf, bonusWords, grantBonusHp, tookBonusWords, type BonusHpEnd, type BonusTake } from '../modules/characters/hp.ts';
import { loadClockNow } from '../modules/expedition/lightPlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import type { EntrySection } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Stepper } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { bonusEndOf, endsAtRest, lengthOnClock, useBonusHpHeld } from './bonusHpHeld.ts';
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
  const can = takeableAt(grant, character.level);
  const [roll, setRoll] = useState(can?.take.kind === 'roll' ? can.take.start : 1);
  const [busy, setBusy] = useState(false);
  if (!can) return null;
  const { at, take } = can;

  /** How they end, from the grant's length: a rest's needs no clock; a length on it is read from the clock now. */
  async function endsOf(duration: string): Promise<BonusHpEnd | 'unread'> {
    if (!duration || endsAtRest(duration)) return bonusEndOf(duration, null, null);
    // A length the app can't read ("until dawn") has no end to keep (#637); only a length on the clock needs the reads.
    if (!lengthOnClock(duration)) return null;
    const [now, settings] = await Promise.all([loadClockNow(db, character.campaignId), loadCampaignSettings(db, character.campaignId)]);
    // Either read failing would keep the bonus with no end, or an end in the wrong units (#718).
    if (now === null || settings === null) return 'unread';
    return bonusEndOf(duration, campaignUnits(settings, rulesSets), now);
  }

  async function takeThem(amount: number) {
    if (busy) return;
    setBusy(true);
    const ends = await endsOf(at.duration);
    if (ends === 'unread') {
      setBusy(false);
      return toast({ text: "Couldn't read the campaign's clock. Nothing was taken. Try again.", error: true });
    }
    const result = await runCommand(registry, db, user, grantBonusHp, { character, amount, source: { id: sourceId, name: sourceName }, ends });
    if (!result.ok) {
      setBusy(false);
      return toast({ text: result.message, error: true });
    }
    // The taking's own event, kept for its Undo (the log's: what was there before comes back, its source and end too).
    // On the row the command answers (FX3-15, #941).
    const found = result.target ? await findLatestChange(db, character.campaignId, grantBonusHp.name, user.id, result.target) : null;
    const eventId = found?.kind === 'found' ? found.eventId : null;
    setBusy(false);
    onClose();
    onTaken();
    toast({
      text: tookBonusWords(amount, sourceName),
      ...(eventId
        ? {
            // On the store, the bonus before shows back at once (DC5, #889; DC1's `showUndo`), before the database answers.
            onUndo: () =>
              void undoEvent(registry, db, user, character.campaignId, eventId, showUndo(db, user.id, character.campaignId, grantBonusHp.name, { row: { table: 'actors', id: character.id } })).then((undone) =>
                undone.ok ? onTaken() : toast({ text: undone.message, error: true }),
              ),
          }
        : {}),
    });
  }

  if (!asking || take.kind !== 'roll') {
    const open = () => {
      if (!registry.can(user, grantBonusHp.name, character)) {
        return blocked.explain('Take bonus hit points', whoMayChange(user, character, `${possessive(character.name)} bonus hit points`, 'take'));
      }
      if (take.kind === 'figure') return void takeThem(take.amount);
      onAsk?.();
    };
    return (
      <>
        {blocked.sheet}
        <button type="button" className="button-secondary" onClick={open}>
          Take bonus hit points
        </button>
      </>
    );
  }

  const lasts = durationWords(at.duration);
  const left = held?.amount ?? 0;
  return (
    <Dialog label="Take bonus hit points" onClose={onClose}>
      <div className="bonus-ask">
        <p>{`${possessive(sourceName)} bonus hit points${at.byLevel ? `, at your level (${character.level})` : ''}.${lasts ? ` They last ${lasts}.` : ''}`}</p>
        {left > 0 && (
          <p>
            <b>{`You have ${bonusWords(left)} left.`}</b> This roll takes its place: it is not added.
          </p>
        )}
        <p>
          <b>{`Roll ${take.dice}`}</b>, then set what you rolled.
        </p>
        <Stepper label={`Roll ${take.dice}`} value={roll} min={take.min} max={take.max} onChange={setRoll} onLimit={() => toast({ text: `${take.dice} rolls ${take.min} to ${take.max}.` })} />
        <p className="auth__meta">{`${take.dice} rolls ${take.min} to ${take.max}.`}</p>
      </div>
      <div className="dialog__actions">
        <button type="button" className="button-secondary" onClick={onBack}>
          Back
        </button>
        <button type="button" className="button-primary" onClick={() => void takeThem(roll)}>
          {busy ? 'Saving…' : `Take ${roll} bonus ${roll === 1 ? 'hit point' : 'hit points'}`}
        </button>
      </div>
    </Dialog>
  );
}
