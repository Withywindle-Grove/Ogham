// The Player tab's left (docs/specs/player-tab.md, PLT3; #1835; page 99, 99-P1, P2, P3, Q2): a tile for each weapon
// in hand, always; then what the player pinned, one row shape for all, spells, abilities, items; then the attacks of the
// body (#2601). Nothing else shows by itself. The burning light has a tile of its own (PlayerPageVitals.tsx,
// `LightAndMovement`), drawn from here because its name opens its item's pop-up.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { living, type InventoryLine } from '../../modules/inventory/inventory.ts';
import { leftLines } from '../../modules/inventory/leftLines.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { SheetScope } from '../../ui/Dialog.tsx';
import { tappedButton } from '../../ui/onScreen.ts';
import { useTabState } from '../../ui/tabShown.ts';
import { ErrorToast } from '../../ui/ToastHost.tsx';
import type { OpenCampaign } from '../Campaigns.tsx';
import { CarrierItems, type WeaponBreakdown, type WeaponLine, type WeaponRolls } from '../CarrierItems.tsx';
import { OverLimitScope } from '../GiveSheet.tsx';
import { LightInAtHand, litLineOf, type CharacterLightView } from '../LightSection.tsx';
import type { StoredPack } from '../storedPack.ts';
import { LightSpellSheet, type PinnedSpellsInput } from '../player/PinnedSpells.tsx';
import { BodyAttackRows } from './BodyAttackRows.tsx';
import { LeftPins, type AbilitiesInput } from './LeftPins.tsx';
import { useLeftPack } from './useLeftPack.tsx';
import './PlayerPageLeft.css';

export type LeftData = {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  carrierId: string;
  light: CharacterLightView;
  onChanged?: (() => void) | undefined;
  weaponLine: WeaponLine;
  weaponBreakdown: WeaponBreakdown;
  weaponRolls: WeaponRolls;
  /** The caster's setting, figures and play row, for the pinned spells and abilities; null before the play state is read. */
  spells: PinnedSpellsInput | null;
  abilities: AbilitiesInput;
  /** Told once the pack has been read (the screen's one loading state, dec-13 C11). */
  onRead: () => void;
  /** The pack's reads from the campaign store (a player's own tab, perf P4); undefined, it reads its own. */
  stored: StoredPack | null | undefined;
};

export function PlayerPageLeft({ data, light: lightPlace }: { data: LeftData; light: HTMLElement | null }) {
  const { db, user, campaign, carrierId, light, onChanged, weaponLine, weaponBreakdown, weaponRolls, spells, abilities, onRead, stored } = data;
  const { pack, answered, busy, problem, run, overLimit } = useLeftPack({ db, user, campaignId: campaign.id, stored, onChanged });
  useEffect(() => {
    if (answered) onRead();
  }, [answered, onRead]);
  const blocked = useBlockedSheet();
  const [open, setOpen] = useTabState<string | null>(null);
  const [spellOpen, setSpellOpen] = useState<string | null>(null);

  const mine = pack?.carriers.find((c) => c.actorId === carrierId) ?? null;
  const lines = pack && mine ? pack.lines.filter((l) => l.actorId === carrierId) : [];
  const block = litLineOf(light);
  const { inHand, pinned } = leftLines(lines, block?.lit ? block.lineId : null);
  // The light's own line: its pop-up is drawn for the tile, unless a row or a weapon's tile has it already.
  const lightLine = lines.find((l) => l.id === block?.lineId) ?? null;
  const lightAlone = lightLine && !inHand.includes(lightLine) && !pinned.includes(lightLine) ? lightLine : null;
  const lit = light.light && light.light !== 'error' ? light.light : null;

  const items = (shown: InventoryLine[], how: { inHand?: boolean; sheetOnly?: string; sheetAlone?: boolean }) =>
    pack &&
    mine && (
      <CarrierItems
        {...how}
        lines={shown}
        carrier={mine}
        allLines={lines.filter((l) => l.approval !== 'pending')}
        equip={stored?.equip}
        mode="none"
        rules={pack.setting.encumbrance}
        user={user}
        campaign={campaign}
        others={living(pack.carriers).filter((c) => c !== mine)}
        open={open}
        setOpen={setOpen}
        busy={busy}
        run={(write, close) => run(write, close).then((done) => {
          if (done && close) setOpen(null);
          return done;
        })}
        db={db}
        items={pack.setting.items}
        charges={pack.setting.charges}
        rechargeDefault={pack.rechargeDefault}
        onNote={(text) => blocked.explain(text, '', tappedButton())}
        hidden={pack.hidden}
        packs={pack.setting.packs}
        setting={pack.setting}
        atHand
        light={light}
        weaponLine={weaponLine}
        weaponBreakdown={weaponBreakdown}
        weaponRolls={weaponRolls}
      />
    );

  return (
    // Every pop-up here is a Sheet: it rises from the foot on a phone.
    <SheetScope.Provider value>
      <OverLimitScope.Provider value={overLimit}>
        <ErrorToast message={problem} />
        {blocked.sheet}
        {inHand.length > 0 && (
          <section className="player-left" aria-label="Weapon in hand">
            {items(inHand, { inHand: true })}
          </section>
        )}
        {/* All at once with the pack, so nothing moves under a finger; when the pack can't be read, the pins still show. */}
        {answered && (
          <section className="player-left player-left--pins" aria-label="Pinned">
            {spells && <LeftPins db={db} user={user} spells={spells} abilities={abilities} />}
            {pinned.length > 0 && items(pinned, {})}
            {spells && <BodyAttackRows of={spells} abilities={abilities} weaponRolls={weaponRolls} />}
          </section>
        )}
        {/* With nothing to light the tile needs the pack read: a refused read is no empty pack. */}
        {lightPlace &&
          answered &&
          light.light !== undefined &&
          (block || pack) &&
          createPortal(
            <>
              {lightAlone && items([lightAlone], { sheetOnly: lightAlone.id, sheetAlone: true })}
              <LightInAtHand view={light} oneTap onOpenItem={lightLine ? () => setOpen(lightLine.id) : null} onOpenSpell={spells && lit?.spellId ? () => setSpellOpen(lit.spellId ?? null) : null} />
            </>,
            lightPlace,
          )}
        {spellOpen && spells && <LightSpellSheet db={db} user={user} input={spells} spell={spellOpen} onClose={() => setSpellOpen(null)} />}
      </OverLimitScope.Provider>
    </SheetScope.Provider>
  );
}
