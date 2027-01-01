// One carrier's things as the page's rows (the Pack tab, the Party Stash, the Player tab's left): each line's item as the
// campaign's choices make it now, a weapon's figures, and what the rules say of what is worn, then its row (ItemRow.tsx).
// The page groups them.
import { useEffect, useState, type ReactNode } from 'react';
import type { EncumbranceMode } from '../core/campaignSettings.ts';
import { isGm, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CharacterPlay } from '../modules/characters/playState.ts';
import type { ChargeRules, HiddenCharges } from '../modules/inventory/charges.ts';
import type { EncumbranceRules } from '../modules/inventory/encumbrance.ts';
import { mayChangeCarrier, type InventoryLine, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { atHandAction, withThe } from '../modules/inventory/packView.ts';
import type { CampaignPack } from '../modules/library/campaignPacks.ts';
import { categoryWord } from '../modules/library/categoryWord.ts';
import { lightRuleOf } from '../modules/library/lightRule.ts';
import { entryByRef, type ResolvedEntry } from '../modules/library/stack.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { acStyleOf } from './fromSetting.ts';
import { lineInPlay, offReasonOf } from './lineInPlay.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { asItem, withHandsFor, type EquipContext } from './equipAsItem.ts';
import { equippedProblems, loadEquipContext } from './EquipWarning.tsx';
import type { EquipSheet } from './storedPack.ts';
import { allowedByRule, castingStoppedBy, classAllowsWeapon, equipBlocks, openedForKindred } from '../modules/inventory/equipWarnings.ts';
import { ItemRow, type PlaceRow } from './ItemRow.tsx';
import { usePlayerView } from './playerView.ts';
import { rollFace } from './WeaponInHand.tsx';
import { lightActsOf, lightFactsOf } from './AtHandSheets.tsx';
import type { Run } from './packHelpers.ts';
import { lightState } from '../modules/expedition/lightPlay.ts';
import type { CharacterLightView } from './LightSection.tsx';
import { attackRange, attackRules, hasModeButton, inflictedBy, modeState, weaponModesOf, withMode, type ModeState } from '../modules/inventory/weaponModes.ts';
import { conditionsOf } from '../modules/expedition/statusPlay.ts';
import { effectsOnThing, thingConditionsOf, type NamedEffects } from '../modules/inventory/thingConditions.ts';
import { HIDDEN_FROM_PLAYER, magicNoteLines, ruleDamage, weaponMagic, type AttackPart, type AttackRoll, type WeaponMagic } from '../modules/characters/play.ts';
import './PackScreen.css';

/**
 * A weapon's parts from outside its own figure: the mode's to-hit as a named part and its die's source (ah-1, G-211),
 * the weapon's magic as the viewer may see it (mw-1, mw-3; weaponMagic), and the pack entry the line came from, for the
 * character's weapon skill (as-4: the screen that knows the character reads it).
 */
export interface ModeFigureParts {
  attack: AttackPart | null;
  damageSource: string | null;
  magic?: WeaponMagic;
  /** The line's pack entry id (a homebrew line without one: null, so no weapon skill applies). */
  entryId?: string | null;
  /** Whether the class may use it, as the equip check decides (classAllowsWeapon: the form in play, the weapon rules). */
  classOk?: boolean;
  /** The race that forbids it while the option for restricted weapons opens it (openedForKindred, #2666). */
  raceNot?: string;
  /** What the conditions on the weapon do to its figures (PKT6; `effectsOnThing`). */
  conditions?: readonly NamedEffects[];
}

/**
 * Every weapon line's parts for its figures (as-4, #606 review): the mode's, the magic where it's worked out, and the
 * line's entry id and the class verdict always, so the weapon skill counts wherever the figure shows; and what the
 * conditions on it do, where there are any (PKT6).
 */
export function lineFigureParts(state: ModeState | null, magic: WeaponMagic | undefined, entryId: string | null, classOk: boolean | undefined, conditions: readonly NamedEffects[] = [], raceNot: string | null = null): ModeFigureParts {
  return { ...(modeFigureParts(state) ?? { attack: null, damageSource: null }), ...(magic ? { magic } : {}), entryId, ...(classOk === undefined ? {} : { classOk }), ...(raceNot ? { raceNot } : {}), ...(conditions.length > 0 ? { conditions } : {}) };
}
/**
 * The drawn ammunition as weaponMagic reads it: the stack's item as the campaign makes it now (lineInPlay: patches,
 * and the weapon keys that always follow the pack, fp-1), over its entry's data, so a stack owned before a pack
 * corrected its magic bonus or bonus against a foe counts the corrected one (review of #616).
 */
export function drawnAmmunition(
  setting: Parameters<typeof lineInPlay>[0],
  stack: Pick<InventoryLine, 'name' | 'category' | 'details' | 'sourceEntryId' | 'sourcePackId' | 'revealedFields'>,
  stackEntry: { data: Record<string, unknown> } | null,
): { name: string; data: Record<string, unknown>; category: string; told: readonly string[] } {
  // K22a: what the GM told on the stack's line decides whether its bonus counts for the player (bonusHidden).
  return { name: stack.name, data: { ...(stackEntry?.data ?? {}), ...lineInPlay(setting, stack).details }, category: stack.category, told: stack.revealedFields ?? [] };
}

/** The player's own copy of a thing whose magic counts in a weapon's figure: the weapon's line, or the drawn stack's. */
export interface PlayersCopy {
  name: string;
  details: Record<string, unknown>;
}

/** Whether the player's copy shows a magic bonus, or a bonus against a kind of foe, in its details ("Magic bonus -1"). */
function copyShows(details: Record<string, unknown>, what: 'magicBonus' | 'bonusVs'): boolean {
  const weapon = details.weapon;
  if (weapon === null || typeof weapon !== 'object') return false;
  const value = (weapon as Record<string, unknown>)[what];
  return what === 'magicBonus' ? typeof value === 'number' && value !== 0 : Array.isArray(value) && value.length > 0;
}

/**
 * A weapon's figures hidden from its player, for the view's GM line in M3g2's words (pg32-4): where a part of its
 * figure is hidden, "the true figure is d20 −1" (the to-hit roll as the GM's figures make it, from `trueRolls`; without
 * rolls, what the hidden parts add, "the true figure adds −1"); then each hidden note ("+2 vs bog lurkers").
 * Only what is really hidden (audit fix 6, 2026-11-24): a part or a note the player's own copy already shows in its
 * details (`seen`: the weapon's copy first, then the drawn stack's) is no secret and is left out. Until K22a keeps a
 * cursed weapon's bonus off the player's copy, Sam's sheet reads "Magic bonus -1", so the line does not name it.
 */
export function hiddenFigures(magic: WeaponMagic, trueRolls: () => readonly AttackRoll[], seen: readonly PlayersCopy[] = []): string[] {
  const [weapon, ...others] = seen;
  // A part is "<name>, magic (hidden …)"; a note is the weapon's own, or "<name>, …" for the drawn stack's.
  const shownPart = (label: string) => seen.some((c) => label === `${c.name}, magic${HIDDEN_FROM_PLAYER}` && copyShows(c.details, 'magicBonus'));
  const shownNote = (note: string) => {
    const of = others.find((c) => note.startsWith(`${c.name}, `));
    const copy = of ?? weapon;
    return copy !== undefined && copyShows(copy.details, 'bonusVs');
  };
  const hiddenParts = magic.parts.filter((p) => p.label.endsWith(HIDDEN_FROM_PLAYER) && !shownPart(p.label));
  const notes = [...magic.hitNotes, ...magic.damageNotes]
    .filter((n) => n.endsWith(HIDDEN_FROM_PLAYER))
    .map((n) => n.slice(0, -HIDDEN_FROM_PLAYER.length))
    .filter((n) => !shownNote(n));
  if (hiddenParts.length === 0) return notes;
  const hit = trueRolls().find((r) => r.roll === 'hit');
  const adds = hiddenParts.reduce((sum, p) => sum + p.value, 0);
  return [hit ? `the true figure is ${rollFace(hit).figure}` : `the true figure adds ${adds < 0 ? `−${-adds}` : `+${adds}`}`, ...notes];
}

/** A weapon's attack bonus and damage ("+2, 1d8"), from its item data, the patches' damage change and a mode's parts. */
export type WeaponLine = (item: Record<string, unknown>, damageDelta?: number, mode?: ModeFigureParts) => string | null;
/** The same figure's parts, for the breakdown and the Attack sheet. */
export type WeaponBreakdown = (item: Record<string, unknown>, damageDelta?: number, mode?: ModeFigureParts) => { label: string; value: string }[];
/** The same weapon's rolls for the Attack sheet (as-1): to hit, then damage, each with its parts. */
export type WeaponRolls = (item: Record<string, unknown>, damageDelta?: number, mode?: ModeFigureParts) => AttackRoll[];

/** A mode's parts for the figure: its to-hit, and its name as the damage's source when it has its own die. */
export function modeFigureParts(state: ModeState | null): ModeFigureParts | undefined {
  const mode = state?.engaged ? state.mode : null;
  if (!mode) return undefined;
  return { attack: mode.toHit !== null ? { label: mode.name, value: mode.toHit } : null, damageSource: mode.damage ? mode.name : null };
}

/** A group's lines with the new ones first, newest first (K20b; FD3: "new rows first under Carried"), then the rest as they were. */
export function newFirst<T extends { id: string }>(lines: readonly T[], newLines: readonly string[]): T[] {
  if (newLines.length === 0) return [...lines];
  const rank = new Map(newLines.map((id, i) => [id, i] as const));
  const fresh = lines.filter((l) => rank.has(l.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  return [...fresh, ...lines.filter((l) => !rank.has(l.id))];
}

export function CarrierItems({
  db,
  user,
  campaign,
  carrier,
  lines: given,
  allLines: allGiven = given,
  mode,
  rules,
  others,
  open,
  setOpen,
  busy,
  run,
  items,
  charges,
  rechargeDefault,
  onNote,
  hidden,
  packs,
  atHand = false,
  inHand = false,
  placeRow,
  sheetOnly = null,
  sheetAlone = false,
  light = null,
  weaponLine,
  weaponBreakdown,
  weaponRolls,
  setting = null,
  rowStart,
  newLines = [],
  equip,
}: {
  /**
   * The character's sheet and play row from the campaign store (At hand on a player's own Player tab, perf P4, #728),
   * for the equip checks; left out, they are read here.
   */
  equip?: { play: CharacterPlay; sheet: EquipSheet | null } | undefined;
  /**
   * New until Got it (K20b; FD3, FD8b, p45-6, p45-11): the new lines' ids, newest first. Each carries the "New" tag
   * wherever it lies, and stands first in its group in this order; the rest keep the list's own order.
   */
  newLines?: readonly string[];
  /** The new Pack tab's rows (#1873): what the page knows of each thing in its place (ItemRow's `placeRow`). */
  placeRow?: (line: InventoryLine) => PlaceRow;
  /** What starts each row (the Pack tab's pin star, LR-6). */
  rowStart?: (line: InventoryLine) => ReactNode;
  /** At hand (M5 gate C3): a weapon's attack bonus and damage from its item data, or null; with a weapon mode's parts (ah-1). */
  weaponLine?: WeaponLine;
  /** At hand (sq-4): that figure's parts, for the breakdown a tap on the weapon's row opens. */
  weaponBreakdown?: WeaponBreakdown;
  /** At hand (as-1): the weapon's rolls, for the Attack sheet. */
  weaponRolls?: WeaponRolls;
  /** The campaign's setting, for the patches in play (of-13): each line's item as the choices make it now. */
  setting?: Pick<CampaignSetting, 'patches' | 'all' | 'rulesSets' | 'ruleGroups'> | null;
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** The rows' things can be used from here (ItemRow's `atHand`): the Pack tab and the Player tab's left, not the stash. */
  atHand?: boolean;
  /** Each line is the weapon in hand, drawn as its tile. */
  inHand?: boolean;
  /**
   * At hand on the Player screen (dec-13 C9): the line, among `lines`, drawn as its sheet only, with no row: the burning
   * light's, whose rows stand for it and whose name opens this sheet (frame P1).
   */
  sheetOnly?: string | null;
  /**
   * The `sheetOnly` line never draws a row, whatever its actions: added only for its sheet (it isn't At hand itself),
   * or lit with Use a charge, its row the light's (Player sitting piece 9; its Use in the light's pop-up, lsc-4).
   */
  sheetAlone?: boolean;
  /** The character's light (the Player screen's), for a light's Light or Put out on its At hand row (Design on #552). */
  light?: CharacterLightView | null;
  rechargeDefault: boolean;
  /** A quiet line at the top of the Pack ("Nothing happens…"). */
  onNote: (text: string) => void;
  /** The campaign's items (the GM's copy holds their hidden fields). */
  items: ResolvedEntry[];
  charges: ChargeRules;
  hidden: Map<string, HiddenCharges>;
  /** The campaign's setting rules (for short names). */
  packs: CampaignPack[];
  carrier: NamedCarrier;
  lines: InventoryLine[];
  /** Everything the carrier holds, when `lines` is only part of it (the Pack's At hand group): containers, room, fill. */
  allLines?: InventoryLine[];
  mode: EncumbranceMode;
  rules: EncumbranceRules;
  others: NamedCarrier[];
  open: string | null;
  setOpen: (id: string | null) => void;
  busy: boolean;
  run: Run;
}) {
  const isNew = new Set(newLines);
  // A weapon's hidden magic: the GM's, but not in his view as the player, which shows the player's figure (pg32-3, M3e).
  const inView = usePlayerView() !== null;
  // What's worn or held against the rules already (ruled 2026-10-25): marked on its row.
  const [equipContext, setEquipContext] = useState<EquipContext | null>(null);
  // The GM's view as the player (pg32-4): each weapon's hidden figures, for the GM's line on its sheet.
  const view = usePlayerView();
  const gmInView = view !== null && isGm(user, campaign.id);
  useEffect(() => {
    if (!carrier.actorId) return;
    let live = true;
    void loadEquipContext(db, user.id, campaign.id, carrier.actorId, equip?.play, equip?.sheet).then((context) => {
      if (live) setEquipContext(context);
    });
    return () => {
      live = false;
    };
  }, [db, user.id, campaign.id, carrier.actorId, equip]);
  // Each with the hands it takes for this character (#2651).
  const lines = withHandsFor(equipContext, given);
  const allLines = allGiven === given ? lines : withHandsFor(equipContext, allGiven);
  const problems = equippedProblems(equipContext, lines);
  // A weapon the class's list lacks but a rules set's weapon rule allows (eq-7, mb-4): the row names the rule.
  const ruleNotes = new Map(
    lines.flatMap((l) => {
      const rule = equipContext?.weaponRules ? allowedByRule(equipContext.character, asItem(l, equipContext), equipContext.weaponRules) : null;
      return rule ? [[l.id, `By ${withThe(rule.category)} rule`] as const] : [];
    }),
  );
  // Gear that stops casting says so on its row (words batch 1, ruled 2026-10-26).
  const castingNotes = new Map(
    lines.flatMap((l) => {
      const stop = l.equipped && equipContext ? castingStoppedBy(equipContext.character, asItem(l)) : null;
      return stop ? [[l.id, stop.note] as const] : [];
    }),
  );
  const may = mayChangeCarrier(user, carrier);
  // The setting's conditions, for what a weapon inflicts on its Attack sheet (ah-1, `applies.conditionId`).
  const conditions = atHand ? conditionsOf(setting?.all ?? []) : [];
  const thingConditions = thingConditionsOf(setting?.all ?? []);
  /** A light's row button (Design on #552): Put out when it's the light burning now, else Light when the pack can light it. */
  const lightFor = (l: InventoryLine) => {
    const row = light && light.light !== 'error' ? (light.light ?? null) : null;
    if (!light || light.light === undefined || light.light === 'error') return null;
    const state = row ? lightState(row, light.now) : 'unlit';
    if (row && row.lineId === l.id && (state === 'lit' || state === 'low')) return { label: 'Put out' as const, run: () => void light.douse() };
    const option = light.options.find((o) => o.line.id === l.id);
    return option ? { label: 'Light' as const, run: () => void light.lightIt(option) } : null;
  };
  /** A category's singular name (⚑ 4; fxl-5): the one shared rule, `categoryWord`, over the campaign's rules sets. */
  const singularOf = (category: string) => categoryWord(category, setting?.rulesSets ?? []);
  if (lines.length === 0) return null;
  return (
    <ul className="pack__rows">
      {lines.map((raw) => {
        // The line's item as the campaign's patches make it (of-13, bq3-17): the copy on the line is never
        // changed; the row, the sheet and the weapon line read the patched details, and a line a choice
        // removes says "Off · <choice>" and can't be put on or used.
        const now = lineInPlay(setting, raw);
        const line = now.details === raw.details ? raw : { ...raw, details: now.details };
        const entry = entryByRef(items.filter((e) => e.packId === line.sourcePackId), 'item', line.sourceEntryId) ?? null;
        const offReason = offReasonOf(line.name, now.off);
        // A weapon's modes (ah-3, G-211): the one in use feeds the figure, its parts and the rules that bear; its
        // stack is looked for in everything the character carries.
        // Its base rides along (pp-6, #561), so the rule die reads the category through it, as the class's list does.
        const baseId = (line.details as Record<string, unknown>).baseId;
        // Found as the equip check finds it (asItem's lookup): through a rename, else none.
        const base = entryByRef(setting?.all, 'item', baseId)?.data ?? null;
        const item = { ...(entry?.data ?? {}), ...line.details, category: line.category, ...(base ? { base } : {}) };
        const found = atHand ? weaponModesOf(item) : null;
        // A grip splits the lines by kind (#1174) only on a row that carries its button (two grips, Attack or
        // Wield, as ItemRow draws it): a stack of darts (Use) or a lone grip keeps every line, as before.
        const action = atHand ? atHandAction(line, charges, rechargeDefault) : null;
        const modes = found?.button === 'grip' && !(hasModeButton(found) && (action === 'Attack' || action === 'Wield')) ? null : found;
        // The chosen mode is the line's own (Design on #569: shared and logged).
        const state = modes ? modeState(modes, line.modeId ?? null, allLines, carrier.actorId) : null;
        const inMode = withMode(item, state?.engaged ? state.mode : null);
        // The weapon's magic and, where the setting adds it, the drawn ammunition's (mw-1, mw-3); hidden from the
        // player while unidentified or cursed, the GM seeing it marked.
        const stack = state?.engaged ? state.stack : null;
        const stackEntry = stack ? (entryByRef(items.filter((e) => e.packId === stack.sourcePackId), 'item', stack.sourceEntryId) ?? null) : null;
        const magic = atHand
          ? weaponMagic(
              { name: line.name, data: item, category: line.category, told: line.revealedFields ?? [] },
              setting?.rulesSets ?? [],
              isGm(user, campaign.id) && !inView,
              stack ? drawnAmmunition(setting, stack, stackEntry) : null,
            )
          : undefined;
        // The class verdict the equip check reaches (the form in play, the weapon rules), for the weapon skill.
        const classOk = equipContext ? classAllowsWeapon(equipContext.character, asItem(line, equipContext), equipContext.weaponRules ?? null) : undefined;
        const raceNot = equipContext ? openedForKindred(equipContext.character, asItem(line, equipContext), equipContext.weaponRules ?? null) : null;
        const marked = effectsOnThing(line.conditions, thingConditions);
        const parts = lineFigureParts(state, magic, line.sourceEntryId ?? null, classOk, marked, raceNot);
        const weapon = weaponLine?.(inMode, now.damageDelta ?? 0, parts) ?? null;
        const weaponRows = weapon ? (weaponBreakdown?.(inMode, now.damageDelta ?? 0, parts) ?? []) : [];
        const rolls = weapon && atHand ? (weaponRolls?.({ ...inMode, name: line.name }, now.damageDelta ?? 0, parts) ?? []) : [];
        const range = atHand && weapon !== null ? attackRange(item, state?.engaged ? state.mode : null) : null;
        const bearing = atHand ? attackRules(inMode, state?.engaged ? state.mode : null, [ruleNotes.get(line.id), problems.get(line.id)]) : [];
        // What an item puts on someone is off its line until all of it is told (#2047): the GM's own sheet reads the
        // entry's (or what a line whose entry is gone keeps), for the weapon and its stack alike; the GM's view as the player, only what the line holds.
        const wasHidden = line.identified === false || (line.revealedFields ?? []).includes('name');
        const gms = isGm(user, campaign.id) && !inView;
        const weaponShown = inView && wasHidden ? { applies: line.details.applies } : gms ? { ...hidden.get(line.id)?.kept, ...item } : item;
        const stackShown = stack && gms ? { details: { ...hidden.get(stack.id)?.kept, ...stackEntry?.data, ...stack.details } } : stack;
        const inflicts = atHand && weapon !== null ? inflictedBy(weaponShown, stackShown, conditions) : [];
        // The hidden figures read what was told (K22e): a told bonus is the player's, so no longer the GM's line.
        const gmMagic = gmInView ? weaponMagic({ name: line.name, data: item, category: line.category, told: line.revealedFields ?? [] }, setting?.rulesSets ?? [], true, stack ? drawnAmmunition(setting, stack, stackEntry) : null) : null;
        // What the player's own copies already show is no secret (audit fix 6): the weapon's line, the drawn stack's.
        const seen = [{ name: line.name, details: line.details }, ...(stack ? [{ name: stack.name, details: lineInPlay(setting, stack).details }] : [])];
        const gmFacts = gmMagic
          ? hiddenFigures(gmMagic, () => weaponRolls?.({ ...inMode, name: line.name }, now.damageDelta ?? 0, lineFigureParts(state, gmMagic, line.sourceEntryId ?? null, classOk, marked, raceNot)) ?? [], seen)
          : [];
        return (
        <ItemRow
          key={line.id}
          db={db}
          user={user}
          campaign={campaign}
          line={line}
          carrier={carrier}
          lines={allLines}
          mode={mode}
          rules={rules}
          others={others}
          may={may}
          open={open === line.id}
          onToggle={() => setOpen(open === line.id ? null : line.id)}
          atHand={atHand}
          inHand={inHand}
          placeRow={placeRow?.(line) ?? null}
          sheetOnly={line.id === sheetOnly}
          sheetAlone={line.id === sheetOnly && sheetAlone}
          lightAction={atHand ? lightFor(line) : null}
          // The Player tab's At hand pop-up shows a burning light's time and refills (tfh-3; page M2, M2n).
          lightFacts={atHand ? lightFactsOf(light, line.id) : []}
          // The light's own pop-up's Refill and Use a charge, first (lsc-3; page 91, 91-R5).
          lightActs={atHand ? lightActsOf(light, line.id) : null}
          busy={busy}
          run={run}
          entry={entry}
          packShortName={packs.find((p) => p.packId === line.sourcePackId)?.shortName ?? null}
          sourceTitles={packs.find((p) => p.packId === line.sourcePackId)?.sourceTitles ?? {}}
          chargeRules={charges}
          rechargeDefault={rechargeDefault}
          onNote={onNote}
          secret={hidden.get(line.id) ?? null}
          gmFacts={gmFacts}
          categorySingular={singularOf(line.category)}
          rulesSets={setting?.rulesSets ?? []}
          acStyle={setting && acStyleOf(setting)}
          // A player's unidentified light tells nothing of its kind, so it has no book until it is identified (hard rule 5).
          lightRule={line.identified === false && !isGm(user, campaign.id) ? null : lightRuleOf(setting?.all, packs, line.details.lightTypeId)}
          problem={problems.get(line.id) ?? null}
          castingNote={castingNotes.get(line.id) ?? null}
          blockedEquip={offReason ?? (equipContext ? (equipBlocks(equipContext.character, asItem(line, equipContext), equipContext.weaponRules ?? null)[0] ?? null) : null)}
          ruleNote={ruleNotes.get(line.id) ?? null}
          weapon={weapon && now.lines.length > 0 ? [weapon, ...now.lines].join(', ') : weapon}
          off={now.off}
          offReason={offReason}
          patchLines={now.lines}
          weaponRows={weaponRows}
          weaponRolls={rolls}
          weaponNotes={weapon !== null && magic ? magicNoteLines(magic) : []}
          attackRange={range}
          attackRules={bearing}
          inflicts={inflicts}
          modeView={state}
          // A rule's every-weapon die (of-8) with this line's patch deltas: the die the Attack sheet rolls.
          ruleDamage={ruleDamage(setting?.rulesSets ?? [], now.damageDelta ?? 0, item)}
          isNew={isNew.has(line.id)}
          start={rowStart?.(line) ?? null}
        />
        );
      })}
    </ul>
  );
}
