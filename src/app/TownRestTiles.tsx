// The two tiles of a rest on a player's page of a town (#2273, #2274; docs/specs/town.md, TWN11; L9; mockups M126, approved
// 2026-12-27, and M146, approved 2026-12-28). Parts only: the page reads `loadTownRest` and hands
// each its data. Only the character's player and the GM are sent anything of it.
//   RestingTile  until when the character rests. It holds nothing to tap: only the GM ends a rest.
//   WakingTile   what each night and full day gave, the roll of its dice as the player set it, one Heal for all of it, and
//                Prepare spells. At full hit points there is no roll and no Heal. Nothing left: the page draws no tile.
import { useState } from 'react';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { readClock } from '../modules/expedition/clock.ts';
import { healInTown, loadWaking, prepareInTown, wakingFor, type TownSpells, type Waking, type WakingHeal, type WakingOutcome } from '../modules/requests/townHeal.ts';
import { loadRest, type TownRest } from '../modules/requests/townRest.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { DiceWords } from '../ui/dice.tsx';
import { Icon } from '../ui/icons.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { loadRestCharacters, restListed } from './NightRest.tsx';
import { registry } from './services.ts';
import { TownPrepareSpells } from './TownPrepareSpells.tsx';
import { endWords, REST_HERE_WORDS, townTime, type TownTime } from './townRestRead.ts';
import { useServiceActs } from './useServiceActs.tsx';
import '../ui/RaisedTile.css';
import './PlayersNotices.css';
import './TownRest.css';

/** What the tiles of one character draw. */
export interface TownRestNow {
  resting: TownRest | null;
  /** Null: no tile. While a rest is under way it waits: nobody has woken yet. */
  waking: Waking | null;
  time: TownTime;
}

/** For the player of the character `who`; `player`: the GM's view as that player. Null: it couldn't be read. */
export async function loadTownRest(db: Db, { userId, campaignId, who, player }: { userId: string; campaignId: string; who: string; player?: string }): Promise<TownRestNow | null> {
  const [open, woke, setting, settings] = await Promise.all([
    loadRest(db, { campaignId, who }, player),
    loadWaking(db, { campaignId, who }),
    loadCampaignSetting(db, userId, campaignId),
    loadCampaignSettings(db, campaignId),
  ]);
  if (!open || !woke || !setting) return null;
  const time = townTime(setting, settings);
  const resting = open.rest?.mine ?? null;
  if (resting || !woke.waking) return { resting, waking: null, time };
  // Whether this one casts is asked only after a night.
  const resters = woke.waking.prepare ? await loadRestCharacters(db, setting, [who]) : [];
  return resters && { resting, waking: wakingFor(woke.waking, restListed(resters).some((row) => row.caster)), time };
}

export function RestingTile({ rest, time }: { rest: TownRest; time: TownTime }) {
  const words = `You rest until ${endWords(rest.ends, time)}`;
  return (
    <div className="notice-tile raised-tile--glowing resting" role="group" aria-label={words}>
      <div className="notice-tile__head">
        <span className="notice-mark">
          <Icon name="night-sleep" size={36} />
        </span>
        <p className="notice-tile__title">{words}</p>
      </div>
    </div>
  );
}

/** Words in place of dice have no range of their own: the database's own limit (public.heal_in_town). */
const ANY_ROLL = { least: 0, most: 9999 };
const rangeOf = (row: WakingHeal) => row.range ?? ANY_ROLL;

/** "The night", with its day where two rows are of one kind. */
function rowName(row: WakingHeal, all: readonly WakingHeal[], { units }: TownTime): string {
  const name = row.what === 'day' ? 'The day of rest' : 'The night';
  const same = all.filter((other) => other.what === row.what).length > 1;
  return `${name}${same ? ` to day ${readClock(row.at, units).day}` : ''}`;
}

export function WakingTile({ db, user, campaignId, character, waking, time, onRefused }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  character: Buyer;
  waking: Waking;
  time: TownTime;
  /** What stood here may be old: read it again. */
  onRefused: () => void;
}) {
  const { hp, max, heals, prepare } = waking;
  const { sheet, explain } = useBlockedSheet();
  const toast = useToast();
  const guest: Buyer = { id: character.id, campaignId, ownerUserId: character.ownerUserId };
  const healing = useServiceActs({ db, user, campaignId, explain, offline: REST_HERE_WORDS.offlineHeal, onRefused });
  const preparing = useServiceActs({ db, user, campaignId, explain, offline: REST_HERE_WORDS.offlinePrepare, onRefused });
  const [rolls, setRolls] = useState<Readonly<Record<string, string>>>({});
  const [choosing, setChoosing] = useState(false);
  /** What the table rolled; null while the box is empty. */
  const rollOf = (row: WakingHeal): number | null => (typeof row.heal === 'number' || !rolls[row.id] ? null : Number(rolls[row.id]));
  const owed = heals.find((row) => typeof row.heal === 'string' && rollOf(row) === null);
  const outside = heals.find((row) => {
    const roll = rollOf(row);
    return roll !== null && (roll < rangeOf(row).least || roll > rangeOf(row).most);
  });
  const given = heals.reduce((sum, row) => sum + (typeof row.heal === 'number' ? row.heal : (rollOf(row) ?? 0)), 0);
  // Never above the maximum, as the database heals.
  const healed = hp !== null && max !== null ? Math.min(given, Math.max(0, max - hp)) : given;

  /** Said in the toast, for the tile itself can go with what is read next. */
  const refused = (done: WakingOutcome): boolean => {
    if (done.done) return false;
    toast({ text: done.message, error: true });
    onRefused();
    return true;
  };
  const heal = (button: Element) => {
    if (owed) return explain('Type the roll first.', `Roll ${owed.heal} at the table, then type what the dice showed.`, button);
    if (outside) return explain('The dice can’t show that.', `${outside.heal} gives ${rangeOf(outside).least} to ${rangeOf(outside).most}.`, button);
    void healing.act<WakingOutcome>(
      'heal',
      healInTown.name,
      () => runCommand(registry, db, user, healInTown, { guest, rolls: Object.fromEntries(heals.map((row) => [row.id, rollOf(row)])) }),
      (done) => (refused(done) ? null : `Healed ${healed} HP`),
    );
  };
  /** The choice was made: the spells are ready as it stands. */
  const ready = (spells: Omit<TownSpells, 'guest'> | null) => {
    setChoosing(false);
    if (!spells) return;
    void preparing.act<WakingOutcome>(
      'prepare',
      prepareInTown.name,
      () => runCommand(registry, db, user, prepareInTown, { guest, ...spells }),
      (done) => (refused(done) ? null : REST_HERE_WORDS.prepared),
    );
  };

  const prepareButton = (
    <button type="button" className={`${heals.length > 0 ? 'button-secondary' : 'button-primary'} waking__prepare`} aria-haspopup="dialog" aria-busy={preparing.busy !== null || undefined} onClick={() => setChoosing(true)}>
      <Icon name="spell-book" size={24} />
      Prepare spells
    </button>
  );
  return (
    <section className="notice-tile raised-tile--glowing waking" aria-label="You wake rested">
      <div className="notice-tile__head">
        <span className="notice-mark">
          <Icon name="heraldic-sun" size={36} />
        </span>
        <h2 className="notice-tile__title">You wake rested</h2>
      </div>
      {heals.length > 0 && (
        <div className="waking__rows">
          {heals.map((row) => {
            const name = rowName(row, heals, time);
            return (
              <div key={row.id} className="waking__row">
                <span>
                  {name}
                  {typeof row.heal === 'string' && (
                    <>
                      , <span className={row.range ? 'waking__dice' : undefined}><DiceWords>{row.heal}</DiceWords></span>
                    </>
                  )}
                </span>
                {typeof row.heal === 'number' ? (
                  <span className="waking__hp">{row.heal} HP</span>
                ) : (
                  // A box for what the dice showed has no − and + (std-19).
                  <input
                    className="field__input waking__roll"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    aria-label={`The roll of ${row.heal}, ${name}`}
                    value={rolls[row.id] ?? ''}
                    onChange={(event) => setRolls((was) => ({ ...was, [row.id]: event.target.value.replace(/\D/g, '') }))}
                  />
                )}
              </div>
            );
          })}
          <div className="waking__row">
            <span className="waking__now">{hp !== null && max !== null && `${hp} of ${max} HP`}</span>
            <button type="button" className="button-primary waking__heal" aria-busy={healing.busy !== null || undefined} onClick={(event) => heal(event.currentTarget)}>
              <Icon name="heraldic-sun" size={24} />
              {owed ? 'Heal' : `Heal ${healed} HP`}
            </button>
          </div>
          {prepare && <div className="waking__row">{prepareButton}</div>}
        </div>
      )}
      {prepare && heals.length === 0 && prepareButton}
      {choosing && <TownPrepareSpells db={db} user={user} campaignId={campaignId} characterId={character.id} onClose={ready} />}
      {sheet}
    </section>
  );
}
