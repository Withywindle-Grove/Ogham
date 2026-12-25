// The character overview (docs/06 "The character overview", Components; ruled M5-6, 2026-10-25): one popup for any
// character, opened by the GM's tap in the marching order on his own Scene (a player's opens `CharacterSummary`, #1692),
// showing only what this viewer may see. HP (per "Show each other's HP"; always to the GM and the character's own player) with its bar and
// any bonus hit points held (#1128: the marching order's circles no longer show them; the bar keeps the app's rule,
// as the circle's small bar did), load and
// speed, the light and its time left (Keep lit went, #1132), and what's at
// hand; and (M5 step 9) every status with how it ends, tap one for its details, + Status for whoever may.
import { useEffect, useMemo, useState } from 'react';
import { encumbranceModeOf } from '../core/campaignSettings.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { isCastLight, leftWords, lightState, secondsLeft } from '../modules/expedition/lightPlay.ts';
import type { CarriedLoad } from '../modules/inventory/encumbrance.ts';
import { loadTreasureSwitch, type TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import { loadPurse, type Coins } from '../modules/inventory/purse.ts';
import type { ScoreRecord } from '../modules/characters/scores.ts';
import { loadLimitScores } from '../modules/inventory/limitScores.ts';
import { characterLoad, readCarried } from '../modules/inventory/carriedReading.ts';
import { atHandLines } from '../modules/inventory/packView.ts';
import { hasModeButton, modeLine, modeState, weaponModesOf } from '../modules/inventory/weaponModes.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { bonusWords } from '../modules/characters/hp.ts';
import { hpSegments } from '../modules/characters/play.ts';

/**
 * A weapon's mode in use for the GM's list (ah-3), or nothing for a weapon without a mode button. Read from the item
 * as the campaign has it now (lineInPlay: a mode a pack update added reaches a bow already owned; F27).
 */
function modeWords(line: InventoryLine, lines: readonly InventoryLine[], setting: CampaignSetting | null): string {
  const modes = weaponModesOf(lineInPlay(setting, line).details);
  return hasModeButton(modes) ? modeLine(modeState(modes, line.modeId ?? null, lines, line.actorId)) : '';
}
import { Dialog } from '../ui/Dialog.tsx';
import { HpBar, LightSymbol } from '../ui/parts.tsx';
import { lineInPlay } from './lineInPlay.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useCharacterLight } from './LightSection.tsx';
import { LoadSummary } from './LoadSummary.tsx';
import { CharacterStatuses, useStatusBook } from './Statuses.tsx';
import './CharacterOverview.css';

/** Who the overview is about, as the marching order (or another list) has them. */
export interface OverviewCharacter {
  id: string;
  campaignId: string;
  name: string;
  ownerUserId: string | null;
  level: number;
  hpCurrent: number | null;
  hpMax: number | null;
  archived: boolean;
}

/** "7 / 12", "7", "— / 12", or null when neither is set. */
export function hpWords(current: number | null, max: number | null): string | null {
  if (current === null && max === null) return null;
  return max === null ? String(current) : `${current ?? '—'} / ${max}`;
}

export function CharacterOverview({
  db,
  user,
  character,
  setting,
  settings,
  showHp,
  refresh,
  bonus = 0,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: OverviewCharacter;
  setting: CampaignSetting | null;
  /** The campaign's saved settings (its encumbrance mode). */
  settings: unknown;
  /** Whether this viewer may see the character's HP. */
  showHp: boolean;
  refresh: number;
  /** Bonus hit points held now (pp-33), said beside the bar; shown only with the HP. */
  bonus?: number;
  onClose: () => void;
}) {
  const view = useCharacterLight({
    db,
    user,
    carrier: { id: character.id, campaignId: character.campaignId, ownerUserId: character.ownerUserId, archived: character.archived, level: character.level },
    setting,
    refresh,
  });
  const { light, now, lines } = view;
  const statuses = useStatusBook(db, user, character.campaignId, refresh);
  const rules = setting?.encumbrance ?? null;
  // The GM's Carrying treasure switch for this character (eq-3), read with the pack; null follows the pack.
  const [treasureSwitch, setTreasureSwitch] = useState<TreasureSwitch>(null);
  useEffect(() => {
    let current = true;
    loadTreasureSwitch(db, character.id).then(
      (found) => current && setTreasureSwitch(found),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, character.id, refresh]);
  // Their own coin (FB-11), one weight a coin; none when the reader can't see the purse. A failed read is handled as no
  // coin (cs-22), never the last character's: the load then reads as useCarriedLoad's does when it can't read, with the
  // speed the lines give (review of PR 1381, nit 10; the overview draws no error line, no frame has one).
  const [purse, setPurse] = useState<Coins | null>(null);
  useEffect(() => {
    let current = true;
    loadPurse(db, character.campaignId, character.id).then(
      (found) => current && setPurse(found),
      () => current && setPurse(null),
    );
    return () => {
      current = false;
    };
  }, [db, character.campaignId, character.id, refresh]);
  // What holds their scores, asked only where a score moves the limit (#1872); a failed read moves nothing.
  const [scores, setScores] = useState<ScoreRecord | null>(null);
  useEffect(() => {
    if (!rules?.scoreLimit) return;
    let current = true;
    loadLimitScores(db, character.campaignId, rules, character.id).then(
      (found) => current && setScores(found?.get(character.id) ?? null),
      () => current && setScores(null),
    );
    return () => {
      current = false;
    };
  }, [db, character.campaignId, character.id, rules, refresh]);
  const load: CarriedLoad = useMemo(() => {
    if (!rules) return { mode: 'none' };
    return readCarried({ campaign: characterLoad(rules, encumbranceModeOf(settings), character.id, treasureSwitch), lines, carrierId: character.id, purse, scores }).load;
  }, [lines, character.id, rules, settings, treasureSwitch, purse, scores]);
  const speed = load.mode === 'coin' || load.mode === 'slot' ? (load.tier?.movement ?? null) : null;
  const atHand = setting ? atHandLines(lines.filter((l) => l.approval === 'approved'), setting.charges) : [];
  const hp = showHp ? hpWords(character.hpCurrent, character.hpMax) : null;
  const bar = hp !== null && character.hpMax !== null ? hpSegments(character.hpCurrent, character.hpMax) : null;
  // Past 20 segments the rule gives one continuous bar (one fill a whole most): drawn whole, not as one pip.
  const wholeBar = !!bar && bar.fills.length === 1 && bar.per === character.hpMax && (character.hpMax ?? 0) > 1;

  const row = light && light !== 'error' ? light : null;
  const state = lightState(row, now);
  const left = row ? secondsLeft(row, now) : null;
  const words = leftWords(left, row ? view.unitOf(row.typeId) : null);

  return (
    <Dialog label={character.name} onClose={onClose}>
      <div className="overview">
        {hp !== null && (
          <p className="overview__hp">
            <span className="label">HP</span> <span className="overview__hp-value">{hp}</span>
            {bar && <HpBar fills={bar.fills} whole={wholeBar} />}
            {bonus > 0 && <b className="overview__bonus">{bonusWords(bonus)}</b>}
          </p>
        )}

        {load.mode !== 'none' && rules && (
          <div className="overview__part">
            <h3 className="label">Load</h3>
            <LoadSummary
              load={load}
              rules={rules}
              from={setting?.encumbranceFrom ?? []}
              treasure={load.mode === 'armour' ? { gmSwitch: treasureSwitch, onSwitch: null } : undefined}
              // A tap on the burden opens its levels in a pop-up, here too (d5-19, 2026-11-20; frame M2h). It is the
              // Sheet over the overview's card, by its own scope (BreakdownSheet), not the overview's centred card.
              levelsPopUp
            />
            {speed && <p className="auth__meta">{`Speed ${speed}`}</p>}
          </div>
        )}

        <div className="overview__part">
          <h3 className="label">Light</h3>
          {light === undefined ? (
            <p className="auth__meta">Loading…</p>
          ) : light === 'error' ? (
            <p className="auth__meta">Couldn't load the light. Check your connection and try again.</p>
          ) : row && (state === 'lit' || state === 'low') ? (
            <div className="overview__light">
              <LightSymbol name={row.name} left={left} of={row.fullSeconds ?? row.burnSeconds} words={words} warn={state === 'low'} />
              <span className={state === 'low' ? 'overview__words overview__words--low' : 'overview__words'}>{`${row.name}, ${words}`}</span>
            </div>
          ) : (
            <p className="overview__words">{row && state === 'out' ? `${row.name} ${isCastLight(row) ? 'ended' : 'burnt out'}` : row?.typeId ? `${row.name}, not lit` : 'No light lit'}</p>
          )}
        </div>

        <div className="overview__part">
          <h3 className="label">Statuses</h3>
          <CharacterStatuses db={db} user={user} book={statuses.book} character={character} onChanged={statuses.reload} list />
        </div>

        {atHand.length > 0 && (
          <div className="overview__part">
            <h3 className="label">At hand</h3>
            <ul className="overview__list">
              {atHand.map((l) => (
                // The weapon's chosen mode, as stored (Design on #569: the GM reads it too): "Reed bow, Quiver: Reed arrows ×18".
                <li key={l.id}>{[l.qty > 1 ? `${l.name} ×${l.qty}` : l.name, modeWords(l, lines, setting)].filter(Boolean).join(', ')}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}
