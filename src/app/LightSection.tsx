// The Player screen's light (lsc-1 to lsc-4, lsc-8, lsc-b1; page 91, frames 91-P, 91-L2b, 91-R1 to 91-R6; docs/05
// "Expeditions, time and light", "The Player screen"; M5-8, M5-9, D29). The light sits in At hand with no heading, lit
// or not, as the Player tab's light tile (`LightInAtHand`): the 96 px ring with the time left inside it, the light's
// name beside it, and a warning line only for the last turn and a light burnt out or ended. The ring is the one tap: it
// opens its pop-up (`LightRingSheet`), whose rows put out, light, refill and light, or cast a light spell; Refill and
// Use a charge are in the light's own pop-up, from its name. No button but the ring and the name on the tile.
// useCharacterLight is mounted for the whole Player screen. A light that burns out has no toast (Francis, sitting C of
// notices-for-the-gm, 19 Dec: 92-T over lsc-b1): the player's "!" holds it, and its Light another opens the ring's
// pop-up on every tab (lsc-b1): the pop-up is drawn where the hook is mounted (`LightRingHost`), not in the tile.
import { useEffect, useMemo, useRef, useState } from 'react';
import { runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Db } from '../core/supabase.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import {
  anotherLight,
  burnoutWords,
  douseLight,
  fuelLeft,
  isCastLight,
  keptSeconds,
  leftWords,
  lightAct,
  lightBlock,
  lightKey,
  lightLight,
  lightOptions,
  lightState,
  loadClockNow,
  loadLight,
  optionName,
  refillLight,
  secondsLeft,
  unitOf,
  type CharacterLight,
  type LightAct,
  type LightBlock,
  type LightOption,
} from '../modules/expedition/lightPlay.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { loadInventory, type InventoryLine } from '../modules/inventory/inventory.ts';
import { Dialog } from '../ui/Dialog.tsx';
import type { FactLine, LightRuleLine } from '../modules/expedition/sceneTop.ts';
import { LinkedNote } from './LinkedNote.tsx';
import type { LinkDetails } from './placeLinesAtHand.ts';
import { FactSheet } from './SceneBand.tsx';
import { ListRow, RowList, Spark, StackedButton, WarningSign } from '../ui/parts.tsx';
import type { EmberKind } from '../ui/Embers.tsx';
import { LightRing } from '../ui/StatusRing.tsx';
import { Icon, StatusIcon } from '../ui/icons.tsx';
import './LightSection.css';
import { ringFraction } from '../modules/expedition/statusLook.ts';
import { useToast } from '../ui/ToastHost.tsx';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { registry } from './services.ts';
import { wentBackSilently, wentBackWords } from './tapShown.tsx';
import { undoLatest } from '../core/undo.ts';
import { whyNotUndone } from './undoWords.ts';
import { litWords } from '../modules/expedition/darkness.ts';
import { entryByRef } from '../modules/library/stack.ts';

/** Whose light: the character as the light commands see it. */
export interface LightCarrier {
  id: string;
  campaignId: string;
  ownerUserId: string | null;
  archived: boolean;
  level: number;
}

/**
 * The light's reads as the campaign store holds them (a player's own screen, perf P3b, #727): the campaign's lights,
 * the clock and its lines; `retry` reads the store again at once (after this person's own light command). The
 * campaign's settings stay outside the store (pa-9) and are read again with each answer.
 */
export interface StoredLight {
  lights: readonly CharacterLight[];
  now: number;
  lines: readonly InventoryLine[];
  retry: () => void;
}

/** Where the ring's pop-up was opened: the Player tab's tile, the player's "!", or the players' Scene's Light tile. */
export type LightRingFrom = 'tile' | 'urgent' | 'scene';

export interface CharacterLightView {
  /** Null while loading; 'error' when it couldn't be loaded. */
  light: CharacterLight | null | 'error' | undefined;
  now: number;
  options: LightOption[];
  lines: InventoryLine[];
  units: TimeUnits;
  /** The campaign's settings, read here for the units: the player's "!" finds the caller in them with no read of its own (#1684). */
  settings?: Record<string, unknown> | null;
  /** Fuel items left for this light (a holder's), and the fuel's name. */
  fuel: { left: number; name: string | null };
  /** A light type's unit ("turn") and length, for "4 turns left"; null when the setting rules don't have it. */
  unitOf: (typeId: string | null) => { name: string; seconds: number } | null;
  /** True once it is lit; false when it couldn't be (the error toast says why). */
  lightIt: (option: LightOption) => Promise<boolean>;
  lightAnother: () => Promise<void>;
  /** `away`: from another tab's tile (the players' Scene), so it says so in a toast with Undo. */
  douse: (away?: boolean) => Promise<void>;
  refill: () => Promise<void>;
  /** Refill and light a holder that burnt out earlier (not the current light). */
  refillAndLight: (option: LightOption) => Promise<boolean>;
  reload: () => void;
  /**
   * The ring's pop-up (lsc-3), held with the light so the tile's ring and the "!"'s "Light another" open the same one
   * on every tab (lsc-b1): `LightRingHost`, drawn where the hook is mounted, shows it while `open`. `from` is where it
   * was opened: away from the tile (the "!", the players' Scene), its act says so in a toast with Undo; from the Scene
   * it is that page's own sheet (`LightPopUp`, #1692). Left out (the gallery): the tile shows its own.
   */
  ring?: { open: boolean; from: LightRingFrom; show: (from?: LightRingFrom) => void; close: () => void };
}

/**
 * The character's light, its pack's light items, and the clock, read again whenever the log moves (another device,
 * the GM's Next turn). When it burns out, the player's "!" says so (no toast, 92-T).
 */
export function useCharacterLight({
  db,
  user,
  carrier,
  setting,
  refresh,
  stored,
}: {
  db: Db;
  user: CurrentUser;
  carrier: LightCarrier;
  setting: CampaignSetting | null;
  /** Changes when something may have changed (the log's live updates). */
  refresh: number;
  /** From the campaign store (perf P3b): its reads are not made here; null until the store's first read. */
  stored?: StoredLight | null;
}): CharacterLightView {
  const show = useToast();
  const [ownLight, setLight] = useState<CharacterLight | null | 'error' | undefined>(undefined);
  const [ownNow, setNow] = useState(0);
  const [ownLines, setLines] = useState<InventoryLine[]>([]);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [version, setVersion] = useState(0);
  const busy = useRef(false);
  // The ring's pop-up, opened by the tile's ring or the "!"'s Light another (lsc-b1); `LightRingHost` draws it.
  const [ringFrom, setRingFrom] = useState<LightRingFrom | null>(null);
  // An act begun away from the tile (a row of the ring the "!" opened, a refill among them) keeps a toast with Undo:
  // begun off the tab in view, the light may not be on screen to show it (⚑ 2 of #1337's review, ruled "as
  // recommended", 18 Dec, for the burnout toast that the "!" replaced). Set by `ring.show('urgent' | 'scene')`, taken by the act it
  // starts (`fromAway`), cleared when the ring shuts unused.
  const awayBegun = useRef(false);
  const fromAway = () => {
    const begun = awayBegun.current;
    awayBegun.current = false;
    return begun;
  };
  const onStore = stored !== undefined;
  const light = onStore ? (stored ? (stored.lights.find((l) => l.actorId === carrier.id) ?? null) : undefined) : ownLight;
  const now = onStore ? (stored?.now ?? 0) : ownNow;
  const storedLines = stored?.lines;
  const lines = useMemo(() => (onStore ? (storedLines ?? []).filter((l) => l.actorId === carrier.id) : ownLines), [onStore, storedLines, ownLines, carrier.id]);

  // On the store, only the campaign's settings are read here, again with each answer (they are outside it, pa-9): keyed on
  // the lights, so the whole answer that follows a small one of the same tick reads them no second time (#2318).
  const storedLights = stored?.lights;
  useEffect(() => {
    if (!storedLights) return;
    let current = true;
    void loadCampaignSettings(db, carrier.campaignId).then((found) => current && setSettings(found));
    return () => {
      current = false;
    };
  }, [db, carrier.campaignId, storedLights, version]);

  useEffect(() => {
    if (onStore) return;
    let current = true;
    void Promise.all([loadLight(db, carrier.id), loadClockNow(db, carrier.campaignId), loadInventory(db, carrier.campaignId), loadCampaignSettings(db, carrier.campaignId)]).then(
      ([found, clock, inventory, campaignSettings]) => {
        if (!current) return;
        setLight(found === 'error' || clock === null ? 'error' : found);
        setNow(clock ?? 0);
        setLines((inventory?.lines ?? []).filter((l) => l.actorId === carrier.id));
        setSettings(campaignSettings);
      },
    );
    return () => {
      current = false;
    };
  }, [db, carrier.id, carrier.campaignId, refresh, version, onStore]);

  const units = useMemo(() => campaignUnits(settings, setting?.rulesSets ?? []), [settings, setting]);
  const lightTypes = useMemo(() => new Map((setting?.all ?? []).filter((e) => e.kind === 'lightType').map((e) => [e.packEntryId, e.data])), [setting]);
  const options = useMemo(() => lightOptions(lines, lightTypes, units, carrier.level), [lines, lightTypes, units, carrier.level]);
  const row = light && light !== 'error' ? light : null;
  const fuelItem = row?.fuelItem ?? null;
  const fuelName = fuelItem ? (lines.find((l) => l.sourceEntryId === fuelItem)?.name ?? entryByRef(setting?.items, 'item', fuelItem)?.name ?? null) : null;
  const fuel = { left: fuelLeft(lines, fuelItem), name: fuelName };

  /**
   * On the campaign store (a player's own screen), a light tap on a light row is shown at once (DC7, #892), with no
   * toast: the light shows it (page 92 part 2, 92-7), and the log keeps the Undo. Refused or unanswered, the light goes
   * back and the error toast says so, a late error (92-10; pst-1, pst-9); on something taken away, silently (pst-5).
   * Gives back whether the database agreed (a pop-up that lit it stays open on a refusal, as before), or null when the
   * tap is not made this way.
   */
  function atOnceTap<I, O>(command: Parameters<typeof runCommand<I, unknown, O>>[3], input: I, said: Said | null = null): Promise<boolean> | null {
    // A tap with no change to show (a refill with no burn time kept) waits for its answer as before (review B10).
    if (!stored || !row || !command.change?.(input)) return null;
    const at = Date.now();
    return runCommand(registry, db, user, command, input).then((result) => {
      if (!result.ok && !wentBackSilently(db, carrier.campaignId, [lightKey(carrier.id)], at)) show({ text: wentBackWords(result), error: true });
      if (result.ok && said) sayDone(said, result.target ?? null);
      setVersion((v) => v + 1);
      stored.retry();
      return result.ok;
    });
  }

  /** Runs one light command at a time; reads everything again after. Done, its answer and the row it answers (FX3-15). */
  async function run<I, O>(command: Parameters<typeof runCommand<I, unknown, O>>[3], input: I): Promise<{ value: O; on: ChangeTarget | null } | null> {
    if (busy.current) return null;
    busy.current = true;
    const result = await runCommand(registry, db, user, command, input);
    busy.current = false;
    setVersion((v) => v + 1);
    stored?.retry();
    if (!result.ok) {
      show({ text: result.message, error: true });
      return null;
    }
    return { value: result.value, on: result.target ?? null };
  }

  const character = { id: carrier.id, campaignId: carrier.campaignId, ownerUserId: carrier.ownerUserId, archived: carrier.archived };

  /** An act begun away from the tile: its own toast, with Undo, the log's Undo on the row it answered (FX3-15). */
  type Said = { text: string; type: 'light.light' | 'light.refill' | 'light.douse' };
  function sayDone(said: Said, on: ChangeTarget | null) {
    show({
      text: said.text,
      onUndo: () =>
        void (async () => {
          const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, carrier.campaignId, said.type, on) : { kind: 'nothing' });
          setVersion((v) => v + 1);
          stored?.retry();
          if (notUndone) show({ text: notUndone, error: true });
        })(),
    });
  }

  // Lit, refilled or put out, the light shows it (page 92 part 2, 92-7): no toast; Undo in the log.
  async function lightIt(option: LightOption) {
    const said: Said | null = fromAway() ? { text: litWords(option.type.name || option.line.name), type: 'light.light' } : null;
    const shown = atOnceTap(lightLight, { character, light: row, option }, said);
    if (shown) return shown;
    const lit = await run(lightLight, { character, light: row, option });
    if (lit && said) sayDone(said, lit.on);
    return !!lit;
  }

  async function lightAnother() {
    const next = row ? anotherLight(options, row) : (options[0] ?? null);
    if (!next) return show({ text: row ? burnoutWords(row, options, fuel).text : 'No light in the pack.', error: true });
    await lightIt(next);
  }

  async function refill() {
    const said: Said | null = fromAway() && row ? { text: `Refilled ${row.name}${fuel.left > 1 ? `, ${fuel.left - 1} left` : ''}`, type: 'light.refill' } : null;
    if (row && atOnceTap(refillLight, { character, light: row }, said)) return;
    const done = await run(refillLight, { character, light: row });
    if (done && said) sayDone(said, done.on);
  }

  async function refillAndLight(option: LightOption) {
    const left = fuelLeft(lines, option.type.fuel);
    const said: Said | null = fromAway() ? { text: `Refilled and lit ${(option.type.name || option.line.name).trim()}${left > 1 ? `, ${left - 1} left` : ''}`, type: 'light.refill' } : null;
    const shown = atOnceTap(refillLight, { character, light: row, option }, said);
    if (shown) return shown;
    const done = await run(refillLight, { character, light: row, option });
    if (done && said) sayDone(said, done.on);
    return !!done;
  }

  return {
    light,
    now,
    options,
    lines,
    units,
    settings,
    fuel,
    unitOf: (typeId) => {
      const data = typeId ? lightTypes.get(typeId) : undefined;
      return data ? unitOf(data, units) : null;
    },
    lightIt,
    lightAnother,
    refill,
    refillAndLight,
    douse: async (away = false) => {
      const said: Said | null = (fromAway() || away) && row ? { text: `Put out ${isCastLight(row) ? row.name : `your ${row.name.trim().toLowerCase() || 'light'}`}.`, type: 'light.douse' } : null;
      if (row && atOnceTap(douseLight, { character, light: row }, said)) return;
      const done = await run(douseLight, { character, light: row });
      if (done && said) sayDone(said, done.on);
    },
    reload: () => {
      setVersion((v) => v + 1);
      stored?.retry();
    },
    ring: {
      open: ringFrom !== null,
      from: ringFrom ?? 'tile',
      // The tile's ring: an act from it is shown by the light, so no toast; from elsewhere, a toast with Undo.
      show: (from = 'tile') => {
        awayBegun.current = from !== 'tile';
        setRingFrom(from);
      },
      // A row shuts the ring and then acts at once, so its act takes the mark first; shut unused, the mark goes.
      close: () => {
        setRingFrom(null);
        queueMicrotask(() => void (awayBegun.current = false));
      },
    },
  };
}

/**
 * The option's line in the picker: "Torches ×4 · 6 turns · 30 ft"; a holder put out earlier says the fuel left in it
 * ("Lantern · 3 turns left", ruled 2026-10-30: it keeps its fuel).
 */
function optionWords(option: LightOption): string {
  return [optionName(option), keptWords(option, option.line.fuelLeftSeconds ?? null), option.radius].filter(Boolean).join(', ');
}

/** What At hand's light block stands for (lightBlock), or null when there's no block (nothing loaded, or no light). */
export function blockOf(view: CharacterLightView): LightBlock | null {
  const { light, now, options, lines, fuel } = view;
  return light === undefined || light === 'error' ? null : lightBlock(light, now, options, lines, fuel);
}

/**
 * Whether At hand has a light block, and the pack line it stands for (the lit light's, the one light's, the burnt-out
 * light's; null for several): At hand draws the block instead of that item's row, so the light shows once.
 */
export function litLineOf(view: CharacterLightView): { lineId: string | null; lit: boolean } | null {
  // The light that couldn't be read keeps the light's place in At hand (⚑ 6, B; page 37, 37C).
  if (view.light === 'error') return { lineId: null, lit: false };
  const block = blockOf(view);
  return block ? { lineId: block.lineId, lit: block.kind === 'lit' } : null;
}

/**
 * The time left as the ring shows it (lsc-1; 91-L2b): the figure and its unit ("4", "turns"; "1", "turn"), from the
 * light's own words ("4 turns left"); a light with no end, no figure and "burns on".
 */
function ringTime(left: number | null, unit: { name: string; seconds: number } | null): { figure: string | null; word: string } {
  const words = leftWords(left, unit);
  const parts = /^(\d+) (.+) left$/.exec(words);
  return parts ? { figure: parts[1]!, word: parts[2]! } : { figure: null, word: words };
}

/** The name a way to light goes by in the ring's pop-up ("Storm lantern", "Rushlight"): the light's, else the line's. */
const wayName = (option: LightOption) => (option.type.name || option.line.name).trim();

/**
 * One way to light, as the ring's pop-up offers it (lsc-3; 91-R2 to 91-R4): the light it lights, whether it uses one
 * refill and how many are left then, and what a tap runs.
 */
export interface LightWay {
  key: string;
  name: string;
  refill: { left: number } | null;
  /** What lighting it takes, as the Scene's sheet says under its name (97-P9): "3 left", "4 turns left". */
  cost?: string;
  /** A spell cast, not a light lit (lsc-3, #1326): its row reads "Cast ‹spell›". */
  cast?: LightCast;
  run: () => Promise<unknown>;
}

/**
 * A spell the character can cast now that makes light (MG6's cast light), as the ring's pop-up offers it (lsc-3,
 * #1326; 91-R4): its name and the cast, run as the Magic tab runs it (`useCast`), no toast (Undo in the log).
 */
export interface LightCast {
  key: string;
  name: string;
  /** Its castings left and spent today, and the caster's kind, for their marks; null for one cast at will. */
  castings: { left: number; spent: number; kind: EmberKind } | null;
  /** Casts it; false when it was refused and said so at its row, where the pop-up then stays (#1398). */
  run: () => Promise<boolean>;
}

/** A way's row, tapped: a light closes the pop-up and acts at once; a cast closes it once it is answered, unless refused. */
export async function takeWay(way: LightWay, close: () => void): Promise<void> {
  if (!way.cast) close();
  const done = await way.run();
  if (way.cast && done) close();
}

/** What a light that is lit as it is takes: "3 left" for one used up as it burns, else the time it holds. */
function costWords(option: LightOption, kept: number | null): string {
  if (!option.type.consumed) return keptWords(option, kept);
  if (kept === null) return `${option.line.qty} left`;
  return option.line.qty > 1 ? `${keptWords(option, kept)}, then ${option.line.qty - 1} more` : keptWords(option, kept);
}

/**
 * The ways to light a light that isn't lit (lsc-3), in the order the pop-up lists them: a burnt-out holder's own
 * refill first (91-R4), then each light that can be lit as it is (the pick's `lightable`), then each holder that burnt
 * out earlier and can be refilled (the pick's `refills`). None with nothing to light (91-R6). Ways with the same words
 * are told apart (`toldApart`).
 */
function waysOf(view: CharacterLightView, block: LightBlock): LightWay[] {
  const row = view.light && view.light !== 'error' ? view.light : null;
  const light = (o: LightOption): LightWay => ({ key: o.line.id, name: wayName(o), refill: null, cost: costWords(o, keptSeconds(row, o)), run: () => view.lightIt(o) });
  const refillFirst = (o: LightOption): LightWay => ({ key: o.line.id, name: wayName(o), refill: { left: fuelLeft(view.lines, o.type.fuel) }, run: () => view.refillAndLight(o) });
  if (block.kind === 'one') return [block.refillFirst ? refillFirst(block.option) : light(block.option)];
  if (block.kind === 'several') return toldApart([...block.lightable.map(light), ...block.refills.map(refillFirst)], [...block.lightable, ...block.refills], view);
  if (block.kind !== 'burnt') return [];
  const own: LightWay[] = block.refill ? [{ key: 'own-refill', name: block.name, refill: { left: view.fuel.left }, run: () => view.refill() }] : [];
  return toldApart([...own, ...block.lightable.map(light), ...block.refills.map(refillFirst)], [...block.lightable, ...block.refills], view);
}

/**
 * Ways with the same words told apart, in two steps, each only for the names still shared: first by their lines' names
 * ("Torch ×4"), then by the time each keeps ("Storm lantern, 3 turns left"; a full one, "Storm lantern, 6 turns").
 * A burnt-out holder's own refill keeps its name: it is the light the pop-up is about.
 */
function toldApart(ways: readonly LightWay[], options: readonly LightOption[], view: CharacterLightView): LightWay[] {
  const row = view.light && view.light !== 'error' ? view.light : null;
  const shared = (list: readonly LightWay[]) => new Set(list.map((w) => w.name).filter((n, i, all) => all.indexOf(n) !== i));
  const optionOf = (w: LightWay) => options.find((o) => o.line.id === w.key);
  const step = (list: readonly LightWay[], named: (o: LightOption, w: LightWay) => string) => {
    const twice = shared(list);
    return list.map((w) => {
      const option = optionOf(w);
      return twice.has(w.name) && option ? { ...w, name: named(option, w) } : w;
    });
  };
  const byLine = step(ways, (o) => optionName(o));
  return step(byLine, (o, w) => {
    const time = keptWords(o, keptSeconds(row, o));
    // Its time is in its name then, so its cost isn't said twice.
    return time ? `${w.name}, ${time}` : w.name;
  }).map((w) => (w.cost && w.name.endsWith(`, ${w.cost}`) ? { ...w, cost: '' } : w));
}

/** The time a light line holds, as its row tells it apart: "3 turns left" (fuel kept), "6 turns" (full), "burns on". */
function keptWords(option: LightOption, kept: number | null): string {
  if (option.type.seconds === null) return 'burns on';
  if (!option.unit) return '';
  return kept !== null ? leftWords(kept, option.unit) : leftWords(option.type.seconds, option.unit).replace(/ left$/, '');
}

/** The player's own light while it burns, else null: what a tap on Light puts out. The Scene tile's glow is the whole group's. */
export function burning(own: CharacterLightView | null): CharacterLight | null {
  const light = own?.light && own.light !== 'error' ? own.light : null;
  return own && ['lit', 'low'].includes(lightState(light, own.now)) ? light : null;
}

/** One tap on the player's own light, on the Scene and on the Player page (SB17, #1692; #1834): lit, it goes out, with Undo in the toast; not lit, "Light which?". */
export function tapOwnLight(own: CharacterLightView): void {
  if (burning(own)) void own.douse(true);
  else own.ring?.show('scene');
}

/**
 * At hand's light, the Player tab's light tile (lsc-1 to lsc-4, lsc-8; page 91, frames 91-P and 91-L2b): the 96 px
 * ring with the time left inside it, the light's name beside it, both centred in the tile's height, and a warning line
 * only for the last turn ("▲ Last turn") and a burnt-out light ("▲ Burnt out"; a spell's light, "▲ Ended"). No other
 * line and no button but the ring and the name: Refill and Use a charge are in the light's own pop-up (the name,
 * `onOpenItem`; 91-R5), lighting another in the ring's. The ring glows while lit. A tap on it opens its pop-up
 * (`LightRingSheet`; 91-R1 to 91-R4, 91-R6), the one `LightRingHost` draws where the light is read (lsc-b1); with no
 * `ring` on the view (the gallery), the tile draws it itself. A light a cast lit (MG6; page 68) opens its spell's entry
 * from its name, with the spell symbol (`Spark`) before it (#2371). `oneTap` (the Player page, 99-P1): the ring acts at once, as the Scene's Light does (`tapOwnLight`).
 */
export function LightInAtHand({
  view,
  oneTap = false,
  onOpenItem = null,
  onOpenSpell = null,
  casts = [],
}: {
  view: CharacterLightView;
  oneTap?: boolean;
  /**
   * The light spells the character can cast now (#1326), for the tile's own pop-up only (no `ring` on the view); the
   * screen's pop-up takes them from `LightRingHost`.
   */
  casts?: readonly LightCast[];
  onOpenItem?: (() => void) | null;
  /** Opens the entry of the spell whose cast lit the light (MG6). */
  onOpenSpell?: (() => void) | null;
}) {
  // The ring's pop-up: the one held with the light (`LightRingHost` draws it, lsc-b1), else the tile's own (the gallery).
  const [ownOpen, setOwnOpen] = useState(false);
  const block = blockOf(view);
  const { light, now } = view;
  // Couldn't be read (⚑ 6, ruled B 2026-11-22; page 37, frame 37C): the words and Try again in the light's place, no
  // heading; with nothing else at hand it alone makes At hand.
  if (light === 'error') {
    return (
      <div className="light-block light-block--at-hand">
        <p className="form-error" role="alert">
          Couldn't load the light. Check your connection and try again.
        </p>
        <button type="button" className="button-secondary light-block__retry" onClick={view.reload}>
          Try again
        </button>
      </div>
    );
  }
  // The Player page keeps its tile with nothing to light (99-P3): the tap opens "Nothing to light", or the light spells.
  if (!block && oneTap && light !== undefined) {
    return (
      <div className="light-block light-block--at-hand light-block--tile">
        <div className="light-block__row">
          <LightRing label="Light" onTap={() => tapOwnLight(view)} acts={false} lit={false} fraction={null} endless={false} figure={null} word="" />
          <div className="light-block__body">
            <p className="light-block__name" aria-hidden="true">
              Light
            </p>
          </div>
        </div>
      </div>
    );
  }
  if (!block || (block.kind === 'lit' && !light)) return null;
  // The light a cast lit, lit or ended (68-F1, 68-F2): its name opens the spell's entry, not an item's sheet.
  const fromSpell = !!light && isCastLight(light) && (block.kind === 'lit' || block.kind === 'burnt');
  const opener = fromSpell ? onOpenSpell : onOpenItem;
  const lit = block.kind === 'lit' && !!light;
  const own = !view.ring && ownOpen ? ringSheetOf(view, casts) : null;

  // What the ring shows and is named (lsc-1, lsc-3).
  let title: string;
  let time: { figure: string | null; word: string };
  let fraction: number | null = null;
  let endless = false;
  let warning: string | null = null;
  if (block.kind === 'lit' && light) {
    const left = secondsLeft(light, now);
    const unit = view.unitOf(light.typeId);
    title = light.name;
    time = ringTime(left, unit);
    fraction = ringFraction(left, light.fullSeconds ?? light.burnSeconds);
    endless = left === null;
    // Only the last turn warns (lsc-1): the figure 1 in the light's unit.
    if (lightState(light, now) === 'low' && time.figure === '1' && unit) warning = `Last ${time.word}`;
  } else if (block.kind === 'burnt') {
    title = block.name;
    time = ringTime(0, light ? view.unitOf(light.typeId) : null);
    warning = fromSpell ? 'Ended' : 'Burnt out';
  } else if (block.kind === 'one') {
    title = block.name;
    const kept = block.option.line.fuelLeftSeconds ?? (light && light.lineId === block.option.line.id && light.litAt === null ? light.leftSeconds : null);
    time = ringTime(block.refillFirst ? 0 : (kept ?? block.option.type.seconds), block.option.unit);
  } else {
    // Several, or nothing to light: no one light's time to show, the flame alone.
    title = block.kind === 'lit' ? '' : block.name;
    time = { figure: null, word: '' };
  }
  // Several lights, or several holders with nothing to fill them: no one light to name (⚑ 1 of #1325).
  const choose = block.kind === 'several' || (block.kind === 'nothing' && block.lineId === null);
  const label = lit ? `Put out ${title}` : choose ? 'Light: choose which' : `Light ${block.kind === 'one' ? wayName(block.option) : title}`;
  const name = opener ? (
    // The light's own item row is left out, so its name opens the item's sheet (frame P1; dec-13 C9).
    <button type="button" className="light-block__name light-block__name--open" aria-haspopup="dialog" onClick={opener}>
      {title}
    </button>
  ) : (
    <p className="light-block__name">{title}</p>
  );
  // The figure inside the ring is a picture: its words are read with the name.
  const said = time.figure !== null ? `${time.figure} ${time.word} left` : time.word;

  return (
    <div className="light-block light-block--at-hand light-block--tile">
      <div className="light-block__row">
        <LightRing label={label} onTap={!view.ring ? () => setOwnOpen(true) : oneTap ? () => tapOwnLight(view) : () => view.ring!.show()} acts={oneTap && lit} lit={lit} fraction={fraction} endless={endless} figure={time.figure} word={time.word} />
        <div className="light-block__body">
          {fromSpell ? (
            // The spell symbol before the name (#2371): a picture, so the name's button keeps its spoken name.
            <div className="light-block__spell">
              <Spark />
              {name}
            </div>
          ) : (
            name
          )}
          {said && <span className="visually-hidden">{said}</span>}
          {warning && (
            <p className="light-block__words light-block__words--low">
              <WarningSign size={16} />
              {warning}
            </p>
          )}
        </div>
      </div>
      {own && <LightRingSheet view={view} {...own} onClose={() => setOwnOpen(false)} />}
    </div>
  );
}

/** What the ring's pop-up shows for the light now (lsc-3), or null with no light to show. */
export interface RingSheet {
  /** The lit light's name; null when none is lit. */
  lit: string | null;
  name: string;
  /** A spell's light that ended (MG6, SB-9). */
  ended: boolean;
  ways: readonly LightWay[];
}

/** The light spells that can be cast now, as ways to light. */
export const castWays = (casts: readonly LightCast[]): LightWay[] => casts.map((c) => ({ key: `cast:${c.key}`, name: c.name, refill: null, cast: c, run: c.run }));

export function ringSheetOf(view: CharacterLightView, casts: readonly LightCast[]): RingSheet | null {
  const block = blockOf(view);
  const light = view.light === 'error' ? null : (view.light ?? null);
  if (!block || (block.kind === 'lit' && !light)) return null;
  const lit = block.kind === 'lit' ? light!.name : null;
  const ended = !!light && isCastLight(light) && (block.kind === 'lit' || block.kind === 'burnt');
  const name = lit ?? (block.kind === 'lit' ? '' : block.name);
  const ways = lit !== null ? [] : [...waysOf(view, block), ...castWays(casts)];
  return { lit, name, ended, ways };
}

/**
 * Why the ring's pop-up has nothing to show, as an error toast says it (the words "Light another" gave before lsc-b1):
 * the light that couldn't be read; the burnt-out light's words, only while its state is out; otherwise no light in the
 * pack (a light put out, or gone, from another device while the pop-up was open). Null while the light is still loading.
 */
export function ringGoneWords(view: CharacterLightView): string | null {
  if (view.light === undefined) return null;
  if (view.light === 'error') return "Couldn't load the light. Check your connection and try again.";
  return view.light && lightState(view.light, view.now) === 'out' ? burnoutWords(view.light, view.options, view.fuel).text : 'No light in the pack.';
}

/**
 * The ring's pop-up where `useCharacterLight` is mounted (lsc-b1): shown while the light's `ring` is open, opened by the
 * tile's ring or by the "!"'s "Light another", on every tab. `casts`: the light spells ready now (#1326).
 * Closes itself when there is no light left to show, with an error toast that says why (`ringGoneWords`).
 */
export function LightRingHost({ view, casts = [] }: { view: CharacterLightView; casts?: readonly LightCast[] }) {
  const ring = view.ring;
  const sheet = ring?.open ? ringSheetOf(view, casts) : null;
  const close = ring?.close;
  const stale = !!ring?.open && !sheet;
  const show = useToast();
  const gone = stale ? ringGoneWords(view) : null;
  useEffect(() => {
    if (!stale) return;
    close?.();
    if (gone) show({ text: gone, error: true });
    // Once, as the pop-up closes: `show` and the words are read then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale, close]);
  return sheet && ring ? <LightRingSheet view={view} {...sheet} onClose={ring.close} /> : null;
}

/**
 * The ring's pop-up (lsc-3; page 91, frames 91-R1 to 91-R4 and 91-R6; 91-RP on a phone, the bottom sheet): the app's
 * centred pop-up with its rows. Lit: "Put out ‹light›?", one row Put out. One way: "Light ‹light›?", one row Light;
 * a way that takes a refill says so, "It uses one refill (3 left)." and the row "Light (uses one refill)". Several:
 * "Light which?", a row each ("Light Storm lantern (uses one refill)", "Light Rushlight"). None: "‹light› is burnt
 * out", "No refills, and nothing else to light.", no row. A row closes the pop-up and acts at once, no toast (the light
 * shows it; Undo in the log; page 92 part 2, 92-7); a cast's closes it once it is answered (`takeWay`). A light spell the character can cast now is one more way, after the lights: "Cast ‹spell›" (#1326; 91-R4),
 * cast as the Magic tab casts it. With a spell the only way, still "Light which?" with its one Cast row: so "No refills,
 * and nothing else to light." never shows while a light spell is ready (a departure, docs/09-new/lsc-1326-cast-light.md).
 */
function LightRingSheet({ view, lit, name, ended, ways, onClose }: { view: CharacterLightView; lit: string | null; name: string; ended: boolean; ways: readonly LightWay[]; onClose: () => void }) {
  const act = (run: () => Promise<unknown>) => () => {
    onClose();
    void run();
  };
  const flame = <StatusIcon name="flame" size={24} />;
  const jug = <Icon name="jug" size={24} />;
  const palm = <Icon name="magic-palm" size={24} />;
  if (lit !== null) {
    return (
      <Dialog label={`Put out ${lit}?`} onClose={onClose}>
        <div className="light-ring-sheet">
          <RowList label="Light actions">
            <ListRow icon={flame} title="Put out" chevron={false} onOpen={act(() => view.douse())} />
          </RowList>
        </div>
      </Dialog>
    );
  }
  if (ways.length === 0) {
    // A spell's light ends rather than burns out (MG6, SB-9): its own words.
    return (
      <Dialog label={ended ? `${name} ended` : name === 'No light lit' ? 'Nothing to light' : `${name} is burnt out`} onClose={onClose}>
        <p className="light-ring-sheet__line">{ended ? 'Nothing else to light.' : 'No refills, and nothing else to light.'}</p>
      </Dialog>
    );
  }
  if (ways.length === 1 && !ways[0]!.cast) {
    const [way] = ways as [LightWay];
    return (
      <Dialog label={`Light ${way.name}?`} onClose={onClose}>
        {way.refill && <p className="light-ring-sheet__line">{`It uses one refill (${way.refill.left} left).`}</p>}
        <div className="light-ring-sheet">
          <RowList label="Light actions">
            <ListRow icon={way.refill ? jug : flame} title={way.refill ? 'Light (uses one refill)' : 'Light'} chevron={false} onOpen={act(way.run)} />
          </RowList>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog label="Light which?" onClose={onClose}>
      <div className="light-ring-sheet">
        <RowList label="Ways to light">
          {ways.map((way) => (
            <ListRow
              key={way.key}
              icon={way.cast ? palm : way.refill ? jug : flame}
              title={way.cast ? `Cast ${way.name}` : `Light ${way.name}${way.refill ? ' (uses one refill)' : ''}`}
              chevron={false}
              onOpen={() => void takeWay(way, onClose)}
            />
          ))}
        </RowList>
      </div>
    </Dialog>
  );
}

/** Lights one light, as At hand's ring does: a holder that burnt out earlier is refilled first. True once it is lit. */
function runLightAct(view: CharacterLightView, option: LightOption, refillFirst: boolean): Promise<boolean> {
  return refillFirst ? view.refillAndLight(option) : view.lightIt(option);
}

/**
 * The pick's choices (journey 5; page 35): each light to light, then each holder that burnt out earlier as "Refill and
 * light (N left)". `onChoose` lights the one tapped. `focusFirst`: focus on the first choice as it shows (a step inside
 * a pop-up, which keeps the focus it opened with; a pop-up of its own focuses it itself).
 */
function LightChoices({ view, act, onChoose, focusFirst = false }: { view: CharacterLightView; act: Extract<LightAct, { kind: 'pick' }>; onChoose: (option: LightOption, refillFirst: boolean) => void; focusFirst?: boolean }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (focusFirst) list.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [focusFirst]);
  return (
    <ul ref={list} className="light-block__pick">
      {act.lightable.map((o) => (
        <li key={o.line.id}>
          <button type="button" className="button-secondary light-block__option" onClick={() => onChoose(o, false)}>
            {optionWords(o)}
          </button>
        </li>
      ))}
      {act.refills.map((o) => (
        <li key={o.line.id}>
          <button type="button" className="button-secondary light-block__option" onClick={() => onChoose(o, true)}>
            {`${optionWords(o)}, Refill and light (${fuelLeft(view.lines, o.type.fuel)} left)`}
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The players' Light pop-up (page 18, PL8, approved 2026-11-14): the group's light as `FactSheet`'s lines; under them
 * "The rule." a lit light type that has `notes` (pp-15, frames 64-B2 and 64-B4: `rules`, from `lightRuleLines`), its
 * words with their link marks as the Link in text (`LinkedNote`: a link `links` can open opens its book entry, any other
 * is its label); then its one act, "Light", the stacked button with the torch at the foot's right, lighting the player's own light as At hand does
 * (`lightAct`: one at once, several through the pick, after a burnout Light another's act), no toast (the light shows
 * it; Undo in the log; 92-7). No button while their light is lit, with nothing to light, or while the light can't be read (`view`
 * null for the GM). With several, the pick "Which light?" is a step inside the same card (the audit of #86, pick 3):
 * Back ‹ or Escape go back to the first step with focus on Light; the one ✕ closes it all. Once lit, `onLit` (the
 * pop-up closes and focus goes back to the Light fact); when lighting fails it stays open under the error toast, on its first
 * step with focus on Light.
 */
export function LightFactSheet({
  lines,
  rules = [],
  links = null,
  view,
  onClose,
  onLit,
}: {
  lines: readonly FactLine[];
  rules?: readonly LightRuleLine[];
  links?: LinkDetails | null;
  view: CharacterLightView | null;
  onClose: () => void;
  onLit: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const foot = useRef<HTMLDivElement>(null);
  const act = view ? lightAct(blockOf(view)) : null;
  const pick = picking && act?.kind === 'pick' ? act : null;
  // Back from the pick (Back, Escape, a light that couldn't be lit): focus on Light again once the first step shows.
  const wasPicking = useRef(false);
  useEffect(() => {
    if (wasPicking.current && !pick) foot.current?.querySelector('button')?.focus({ preventScroll: true });
    wasPicking.current = pick !== null;
  }, [pick]);
  const light = async (option: LightOption, refillFirst: boolean) => {
    if (!view) return;
    if (await runLightAct(view, option, refillFirst)) onLit();
    else setPicking(false);
  };
  return (
    <FactSheet
      title="Light"
      lines={lines}
      rule={[]}
      ruleLines={rules.map((r) => (
        <p key={r.label} className="book-line">
          <span className="book-label">{r.label}</span><LinkedNote text={r.text} home={r.home} links={links} />
        </p>
      ))}
      onClose={onClose}
      foot={
        act && (
          <div ref={foot} className="dialog__actions">
            <StackedButton icon="torch" label="Light" onClick={() => (act.kind === 'pick' ? setPicking(true) : void light(act.option, act.refillFirst))} />
          </div>
        )
      }
      step={pick && view ? { title: 'Which light?', body: <LightChoices view={view} act={pick} onChoose={(o, r) => void light(o, r)} focusFirst />, onBack: () => setPicking(false) } : null}
    />
  );
}
