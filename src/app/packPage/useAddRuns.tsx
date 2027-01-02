// Add item's plus and minus (docs/specs/pack-tab.md, PKT10: "A plus adds one at once", "Quick taps"; #1883). The count
// shows at once; a run of taps on one row is sent as one change when the taps stop, or when the pop-up shuts. Each thing
// goes where `addPlaces` says. − takes off only the lines that this pop-up added to, the newest first, so never what the
// character had before.
import { useCallback, useEffect, useRef, useState } from 'react';
import { isGm, runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { addPlaces, type AddPlace } from '../../modules/inventory/addItemTable.ts';
import { chargesOf } from '../../modules/inventory/charges.ts';
import { addItem, equipItem, takeBackItem, type InventoryLine, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import type { ResolvedEntry } from '../../modules/library/stack.ts';
import { useErrorToast, useToast } from '../../ui/ToastHost.tsx';
import type { EquipContext, EquipLine } from '../equipAsItem.ts';
import { equipCheckWith, goesOnUnasked, loadEquipContext } from '../EquipWarning.tsx';
import { bundleOf, copyOf } from '../itemCopy.ts';
import { registry } from '../services.ts';

/** How long after the last tap on a row its run is sent. */
export const RUN_ENDS_AFTER = 600;

/** One row's adds since the pop-up opened. */
export interface AddedRow {
  /** How many the character had before the first tap. */
  before: number;
  /** How many this pop-up added, as shown. */
  added: number;
  /** Where they went, once saved. */
  places: AddPlace[];
}

interface Run {
  entry: ResolvedEntry;
  base: string | null;
  want: number;
  saved: number;
  /** The lines the adds are on, the oldest first. */
  made: { lineId: string; qty: number; place: AddPlace }[];
  timer: ReturnType<typeof setTimeout> | null;
}

export const rowKey = (entry: ResolvedEntry) => `${entry.packId}:${entry.packEntryId}`;

interface Input {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  carrier: NamedCarrier;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  /** The character's lines as last read. */
  lines: readonly InventoryLine[];
  /** After each saved change. */
  onChanged: () => void;
  /** Each line an add answered. */
  onAdded: (line: InventoryLine) => void;
}

export function useAddRuns(input: Input) {
  const [rows, setRows] = useState<ReadonlyMap<string, AddedRow>>(new Map());
  const latest = useRef(input);
  useEffect(() => {
    latest.current = input;
  });
  const toast = useToast();
  const setProblem = useErrorToast();
  const runs = useRef(new Map<string, Run>());
  // What this pop-up's own changes answered, until the pack's next read has them: a line, or null for one that went.
  const own = useRef(new Map<string, InventoryLine | null>());
  // One change at a time: where a thing goes depends on what the last one filled.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const equip = useRef<Promise<EquipContext | null> | null>(null);

  /** The lines as they are now: the last read, with this pop-up's own newer answers. */
  const linesNow = useCallback((): InventoryLine[] => {
    const read = latest.current.lines;
    const ids = new Set(read.map((l) => l.id));
    const merged = read.flatMap((l) => {
      const mine = own.current.get(l.id);
      if (mine === null) return [];
      return [mine && mine.version > l.version ? mine : l];
    });
    return [...merged, ...[...own.current.values()].filter((l): l is InventoryLine => l !== null && !ids.has(l.id))];
  }, []);

  const show = useCallback((key: string, change: (row: AddedRow) => AddedRow) => {
    setRows((now) => {
      const row = now.get(key);
      return row ? new Map(now).set(key, change(row)) : now;
    });
  }, []);

  /** Adds up to `units` in one change; how many it added, or null when it was refused. */
  const addSome = useCallback(
    async (run: Run, units: number): Promise<number | null> => {
      const { db, user, campaignId, carrier, setting, mode } = latest.current;
      const { entry } = run;
      const item = copyOf(entry);
      const bundle = bundleOf(entry);
      const slot = typeof entry.data.slot === 'string' ? entry.data.slot : '';
      const lines = linesNow();
      const placeOf = (count: number, mayUse: boolean) =>
        addPlaces({ category: item.category, slot, qty: count * bundle, weightCoin: item.weightCoin, perUnits: bundle, slots: item.slots, stack: item.stack, details: entry.data }, lines, mode, { rules: setting.encumbrance, mayUse }).first;

      // One at a time goes on; whatever goes in a container or loose goes together.
      let place = placeOf(1, true);
      let stop: string | null = null;
      if (place.equipped && carrier.actorId) {
        equip.current ??= loadEquipContext(db, user.id, campaignId, carrier.actorId).catch(() => null);
        const going: EquipLine = { id: 'new', name: item.name, category: item.category, details: entry.data, sourceEntryId: entry.packEntryId, baseArmourId: run.base, equipped: true };
        const check = equipCheckWith(await equip.current, going, lines);
        if (goesOnUnasked(check)) stop = check.stopsCasting?.short ?? null;
        else place = placeOf(units, false);
      } else place = placeOf(units, true);
      const count = place.equipped ? 1 : units;

      const added = await runCommand(registry, db, user, addItem, {
        carrier,
        item,
        qty: count * bundle,
        howGot: isGm(user, campaignId) ? 'given' : 'found',
        containerLineId: place.containerLineId,
        equipped: place.equipped,
        // The setting rules hide this kind of item's charges: its total will be the GM's.
        chargesHidden: setting.charges.hidden && chargesOf({ category: item.category, details: entry.data }, setting.charges) !== null,
        baseArmourId: run.base,
      });
      if (!added.ok) {
        setProblem(added.message);
        return null;
      }
      const line = added.value;
      own.current.set(line.id, line);
      const last = run.made.at(-1);
      if (last?.lineId === line.id) last.qty += count * bundle;
      else run.made.push({ lineId: line.id, qty: count * bundle, place });
      // Put on, it stops casting (B25): said, with the way back.
      if (stop) toast({ text: stop, onUndo: () => void runCommand(registry, db, user, equipItem, { line: { id: line.id, carrier }, equipped: false }).then(() => latest.current.onChanged()) });
      latest.current.onAdded(line);
      return count * bundle;
    },
    [linesNow, setProblem, toast],
  );

  /** Takes up to `most` back off the newest line it added to; how many went, or null when it was refused. */
  const takeSome = useCallback(
    async (run: Run, most: number): Promise<number | null> => {
      const last = run.made.at(-1);
      if (!last) return null;
      const { db, user, carrier } = latest.current;
      const line = linesNow().find((l) => l.id === last.lineId);
      // Used up or passed on since: nothing of it is left to take.
      if (!line) {
        run.made.pop();
        return last.qty;
      }
      const qty = Math.min(most, last.qty, line.qty);
      const left = await runCommand(registry, db, user, takeBackItem, { line: { id: line.id, carrier, version: line.version }, qty, of: line.qty });
      if (!left.ok) {
        setProblem(left.message);
        return null;
      }
      own.current.set(line.id, left.value > 0 ? { ...line, qty: left.value, version: line.version + 1 } : null);
      last.qty -= qty;
      if (last.qty === 0 || left.value === 0) run.made.pop();
      return qty;
    },
    [linesNow, setProblem],
  );

  const settle = useCallback(
    async (key: string) => {
      const run = runs.current.get(key);
      if (!run) return;
      while (run.want !== run.saved) {
        const more = run.want > run.saved;
        const done = more ? await addSome(run, (run.want - run.saved) / bundleOf(run.entry)) : await takeSome(run, run.saved - run.want);
        if (done === null) {
          // Refused: the count goes back to what is saved.
          run.want = run.saved;
          break;
        }
        run.saved += more ? done : -done;
      }
      show(key, (row) => ({ ...row, added: run.want, places: run.made.map((m) => m.place) }));
      // After a refusal too: what is there now is read.
      latest.current.onChanged();
    },
    [addSome, takeSome, show],
  );

  const send = useCallback(
    (key: string) => {
      const run = runs.current.get(key);
      if (!run) return;
      if (run.timer) clearTimeout(run.timer);
      run.timer = null;
      queue.current = queue.current.then(() => settle(key)).catch(() => setProblem('Not saved. Try again.'));
    },
    [settle, setProblem],
  );

  /** The row's new count (`added`, in single things); `base`: magic armour's base, picked with its first plus. */
  const setAdded = useCallback(
    (entry: ResolvedEntry, before: number, added: number, base: string | null = null) => {
      const key = rowKey(entry);
      const run: Run = runs.current.get(key) ?? { entry, base, want: 0, saved: 0, made: [], timer: null };
      if (run.want === 0 && run.saved === 0) run.base = base;
      runs.current.set(key, run);
      run.want = added;
      setRows((now) => new Map(now).set(key, { ...(now.get(key) ?? { before, places: [] }), added }));
      if (run.timer) clearTimeout(run.timer);
      run.timer = setTimeout(() => send(key), RUN_ENDS_AFTER);
    },
    [send],
  );

  // The pop-up shuts: what still waits is sent now.
  useEffect(
    () => () => {
      for (const [key, run] of runs.current) if (run.timer) send(key);
    },
    [send],
  );

  return { rows, setAdded };
}
