import { useState, type ReactNode } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { OpenCampaign } from '../Campaigns.tsx';
import type { WeaponBreakdown, WeaponLine, WeaponRolls } from '../CarrierItems.tsx';
import { LightInAtHand, litLineOf, type CharacterLightView } from '../LightSection.tsx';
import { PackScreen, type StoredPack } from '../PackScreen.tsx';
import { LightSpellSheet, PinnedSpells, pinnedSpellsOf, type PinnedSpellsInput } from './PinnedSpells.tsx';
import { LightWithCasts } from './LightCasts.tsx';
import { PinnedTurn, pinnedTurningOf } from './PinnedTurn.tsx';
import { PinnedItemPowers, pinnedItemPowersOf } from './PinnedItemPowers.tsx';
import type { LimitedAbility } from '../../modules/characters/playState.ts';

/**
 * The Player screen's At hand and its light (dec-13 C1 split it out, be-3; C9 placed the light, ps-9; lt-4, page 35):
 * At hand is the Pack screen's own rows (its "atHand" view: the weapon in hand as its own block above At hand (C14),
 * then the worn or held things with uses, the pins), then the light with no "Light" heading, lit, not lit or burnt
 * out, in the one place (frame P1: weapon, then At hand's bow, lantern, wand). The light's own item row is then left
 * out, so it shows once; the light's name opens its item's sheet. A light that couldn't be loaded says so, with Try
 * again, in the same place (⚑ 6, B; page 37, 37C). The pinned spells' blocks come first inside At hand (Player sitting
 * piece 2; frame M4g, pg28-2), then a pinned Turn the undead (RC-9; 84-I1), then the pinned item powers (RC-10).  A light a cast lit (MG6; 68-F1) opens its spell's entry from its name instead. A light spell ready now is one more
 * way to light in the ring's pop-up, "Cast ‹spell›" (#1326; `LightWithCasts`).
 */
export function PlayerAtHand({
  db,
  user,
  campaign,
  carrierId,
  light,
  onChanged,
  weaponLine,
  weaponBreakdown,
  weaponRolls,
  extra = null,
  itemPowers = [],
  spells = null,
  onRead,
  stored,
  apart = null,
}: {
  /**
   * The Player tab's tiles (la-5; page 79, 79-11): the places for the weapon in hand's block and the light, drawn there
   * above At hand rather than in it (`PackScreen`'s `apart`). Null: both where they were.
   */
  apart?: { inHand: HTMLElement | null; light: HTMLElement | null } | null;
  /** The pack's reads from the campaign store (a player's own Player tab, perf P4); left out, it reads its own. */
  stored?: StoredPack | null | undefined;
  /** Rows that join At hand after its items: the pinned traits (dec-13 C8). */
  extra?: ReactNode;
  /** The caster's setting, figures and play row, for the pinned spells' blocks; null for no spells to show. */
  spells?: PinnedSpellsInput | null;
  /** The carried items' powers with uses (RC-10, #988); the pinned ones join At hand after Turn the undead (84-I1). */
  itemPowers?: readonly LimitedAbility[];
  /** Told once the pack has been read (the screen's one loading state, dec-13 C11). */
  onRead?: (() => void) | undefined;
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  carrierId: string;
  light: CharacterLightView;
  onChanged?: (() => void) | undefined;
  weaponLine: WeaponLine;
  weaponBreakdown: WeaponBreakdown;
  weaponRolls: WeaponRolls;
}) {
  const block = litLineOf(light);
  const spellBlocks = spells ? pinnedSpellsOf(spells) : [];
  const turning = spells ? pinnedTurningOf(spells) : null;
  const powers = spells ? pinnedItemPowersOf(itemPowers, spells.play) : [];
  const [spellOpen, setSpellOpen] = useState<string | null>(null);
  const lit = light.light && light.light !== 'error' ? light.light : null;
  const openSpell = spells && lit?.spellId ? () => setSpellOpen(lit.spellId ?? null) : null;
  return (
    <>
      <PackScreen
        key="at-hand"
        db={db}
        user={user}
        campaign={campaign}
        carrierId={carrierId}
        view="atHand"
        light={light}
        litLight={
          block
            ? {
                lineId: block.lineId,
                lit: block.lit,
                // A caster's tile offers its light spells as ways to light (#1326).
                rows: (onOpenItem, use) =>
                  spells ? (
                    <LightWithCasts db={db} user={user} spells={spells} view={light} onOpenItem={onOpenItem} onOpenSpell={openSpell} />
                  ) : (
                    <LightInAtHand view={light} onOpenItem={onOpenItem} use={use} onOpenSpell={openSpell} />
                  ),
              }
            : null
        }
        onChanged={onChanged}
        weaponLine={weaponLine}
        weaponBreakdown={weaponBreakdown}
        weaponRolls={weaponRolls}
        extra={extra}
        first={
          spells && (spellBlocks.length > 0 || turning || powers.length > 0) ? (
            <>
              {spellBlocks.length > 0 && <PinnedSpells db={db} user={user} {...spells} blocks={spellBlocks} />}
              {turning && <PinnedTurn db={db} user={user} input={spells} turning={turning} />}
              {powers.length > 0 && <PinnedItemPowers db={db} user={user} character={spells.character} play={spells.play} powers={powers} onChanged={spells.onChanged} />}
            </>
          ) : null
        }
        onRead={onRead}
        apart={apart}
        {...(stored !== undefined ? { stored } : {})}
        />
      {spellOpen && spells && <LightSpellSheet db={db} user={user} input={spells} spell={spellOpen} onClose={() => setSpellOpen(null)} />}
    </>
  );
}
