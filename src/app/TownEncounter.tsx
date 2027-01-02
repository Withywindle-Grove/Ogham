// The Encounter tile of the GM's page of a town (#2277; docs/specs/town.md, TWN13; mockup M76, approved 2026-12-27; twn-54).
//   The tile glows while one of the setting's checks of a town is due (townChecks.ts) and the town's switch is on.
//   The pop-up: a row for each check that has a table, Start an encounter, and the town's switch Encounter checks. With
//   no check in the setting: Start an encounter alone.
//   A row opens its table, with Back. The GM taps the row rolled: the check is answered and the encounter waits; between
//   expeditions the GM says first who is in it (TownWho.tsx, #2278). The die at a row's end answers it with no encounter.
// The app rolls nothing, and nobody works out who is out: the GM decides who is active. A roll, a switch and a check
// that is due are the GM's alone (L13; hard rule 5).
import { useCallback, useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { queueEncounter } from '../modules/expedition/encounterPlay.ts';
import { checkChanceWords, loadPlaceChain, regionAllows, setRegionSwitch, type ChainEntry } from '../modules/expedition/placeRules.ts';
import type { PackPlace } from '../modules/expedition/placeTree.ts';
import { recordCheck, setCheckRoll } from '../modules/expedition/reminderPlay.ts';
import type { ReadTable, TableRow } from '../modules/expedition/tables.ts';
import { townCheckKey, townChecksDue, townChecksOf, type TownCheck, type TownCheckTime, type TownRoll } from '../modules/expedition/townChecks.ts';
import { DieGlyph, dieOf } from '../ui/dice.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { ListRow, RowList, Switch } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { RollLine } from './EncounterRollLine.tsx';
import { TablePath } from './EncounterSheet.tsx';
import { useResolvedRows, type TableTap } from './EncounterTables.tsx';
import { useEyeTaps, type Explain } from './eyeTaps.tsx';
import type { TownNow } from './gmScenePageNow.tsx';
import type { AskWho } from './TownWho.tsx';
import { useSceneMover } from './sceneMove.tsx';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import './TownEncounter.css';

const TIME_NAMES: Record<TownCheckTime, string> = { day: 'Encounters, day', night: 'Encounters, night', whole: 'Encounters' };
/** What the switch's tap waits under in `useEyeTaps`. */
const SWITCH = 'encounters';

export interface TownEncounter {
  /** A check is due: the tile glows. */
  due: boolean;
  /** The setting's checks of this town; null while they are read. */
  checks: readonly TownCheck[] | null;
  /** The town couldn't be read; `retry` reads it again. */
  failed: boolean;
  retry: () => void;
  /** The town's switch; null where it can't be kept (a town of no pack). */
  switch: { on: boolean; flip: () => void } | null;
  /** The row the GM's roll gave for a check. */
  onHit: (check: TownCheck, tap: TableTap) => void;
  /** The check was rolled, and nobody comes. */
  onNone: (check: TownCheck) => void;
}

/** `town`: null while its pack is read, and for a place of no pack. `now`: null while the strip reads. */
export function useTownEncounter({ db, user, campaignId, group, town, now, askWho, explain, onChanged }: { db: Db; user: CurrentUser; campaignId: string; group: number; town: PackPlace | null; now: TownNow | null; askWho: AskWho; explain: Explain; onChanged: () => void }): TownEncounter {
  const show = useToast();
  const logChanged = useLogChanged();
  const { asked, tap } = useEyeTaps(explain);

  // The town's own entry, for its table and its chance, and the places it stands in, for the switch.
  const [tries, setTries] = useState(0);
  const key = town ? `${town.packId}/${town.entryId}#${tries}` : null;
  const [read, setRead] = useState<{ key: string; chain: ChainEntry[] | null } | null>(null);
  const packId = town?.packId;
  const entryId = town?.entryId;
  useEffect(() => {
    if (key === null || packId === undefined || entryId === undefined) return;
    let live = true;
    void loadPlaceChain(db, packId, entryId)
      .catch(() => null)
      .then((chain) => live && setRead({ key, chain }));
    return () => {
      live = false;
    };
  }, [db, key, packId, entryId]);
  const answered = read !== null && read.key === key;
  const chain = answered ? read.chain : null;

  // What this device rolled, undid and switched, until the strip's next read has it.
  const [mine, setMine] = useState<ReadonlyMap<string, { roll: TownRoll; stands: boolean }>>(new Map());
  const [flipped, setFlipped] = useState<{ of: string; on: boolean } | null>(null);
  const busy = useRef(false);

  const checks = !now ? null : now.checks.length === 0 ? [] : chain ? townChecksOf(now.checks, now.time, chain[0]?.data.encounterCheck) : null;
  const townId = now?.here.find(([g]) => g === group)?.[1] ?? null;
  const rollKey = (r: TownRoll) => `${townCheckKey(r.townId, r.checkId)}@${r.at}`;
  const rolls = [...(now?.rolls ?? []).filter((r) => !mine.has(rollKey(r))), ...[...mine.values()].filter((m) => m.stands).map((m) => m.roll)];

  const stored = now && chain ? regionAllows(chain, now.switches, 'encounters').on : true;
  const mineNow = flipped !== null && flipped.of === `${packId}/${entryId}` ? flipped.on : null;
  if (mineNow !== null && mineNow === stored) setFlipped(null);
  const on = asked.get(SWITCH) ?? mineNow ?? stored;

  const due = on && now && checks && townId ? townChecksDue(checks, { townId, rolls, now: now.now, hours: now.hours, units: now.units }) : [];

  const changed = () => {
    logChanged();
    onChanged();
  };

  /** Records a check's roll; the glow ends at the tap. A tap that isn't saved says so and puts it back. */
  async function roll(check: TownCheck, row: TableTap | null, who: readonly string[] | null = null) {
    if (!now || !townId) return;
    const said = row ? `${row.roll}: ${row.words}` : `${TIME_NAMES[check.time]}: no encounter`;
    const failed = (why: string) => show({ text: `${row ? said : `The check for ${TIME_NAMES[check.time]}`} wasn’t saved. ${why}`, error: true });
    if (busy.current) return failed('Another change was still saving. Try again.');
    busy.current = true;
    const here: TownRoll = { townId, checkId: check.id, at: now.now };
    const mark = (stands: boolean) => setMine((m) => new Map(m).set(rollKey(here), { roll: here, stands }));
    mark(true);
    const undone = async (type: string, on: ReturnType<typeof answeredRow>) => whyNotUndone(await undoAnswered((at) => undoLatest(registry, db, user, campaignId, type, at), on));
    try {
      const recorded = await runCommand(registry, db, user, recordCheck, { campaignId, record: { checkKey: townCheckKey(townId, check.id), name: check.name, source: 'location', outcome: row ? 'hit' : 'miss', modifiers: [], note: null, secret: true } });
      if (!recorded.ok) {
        mark(false);
        return failed(recorded.message);
      }
      const result = recorded.value;
      const problems: string[] = [];
      if (row) {
        const queued = await runCommand(registry, db, user, queueEncounter, { campaignId, result, who });
        if (!queued.ok) problems.push(queued.message);
      }
      const set = row && (await runCommand(registry, db, user, setCheckRoll, { campaignId, result, tableId: row.table.id, roll: row.roll, rowText: row.rowText }));
      if (set && !set.ok) problems.push(set.message);
      const undo = async () => {
        const why = (set?.ok ? await undone('check.setRoll', answeredRow(set)) : null) ?? (await undone('check.record', answeredRow(recorded)));
        if (why) show({ text: why, error: true });
        else mark(false);
        changed();
      };
      show({ text: problems.length > 0 ? `${check.name} is recorded, but not all of it was saved. ${problems.join(' ')}` : said, onUndo: () => void undo() });
      changed();
    } catch {
      mark(false);
      failed('Check your connection and try again.');
    } finally {
      busy.current = false;
    }
  }

  const flip = () => {
    if (packId === undefined || entryId === undefined) return;
    void tap(
      SWITCH,
      on,
      (want) => runCommand(registry, db, user, setRegionSwitch, { campaignId, packId, entryId, which: 'encounters', on: want }),
      (want) => {
        setFlipped({ of: `${packId}/${entryId}`, on: want });
        changed();
      },
    );
  };

  const failed = answered && chain === null;
  return { due: due.length > 0, checks: town ? checks : [], failed, retry: useCallback(() => setTries((n) => n + 1), []), switch: town && chain ? { on, flip } : null, onHit: (check, row) => askWho((who) => void roll(check, row, who)), onNone: (check) => void roll(check, null) };
}

/** The pop-up of M76. `onRead` opens a creature's stat block over it, `onStart` the encounter's own sheet. */
export function TownEncounterSheet({ checks: town, onRead, onStart, onClose }: { checks: TownEncounter; onRead: (statBlockId: string, button: Element, home: string | null) => void; onStart: (row: Element | null) => void; onClose: () => void }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const { checks } = town;
  const tables = useSceneMover()()?.encounterTables();
  const rows = (checks ?? []).flatMap((check) => {
    const table = check.tableId === null ? undefined : tables?.tables.get(check.tableId);
    return table ? [{ check, table }] : [];
  });
  // Two checks of one time of day are told apart by their own names.
  const nameOf = (check: TownCheck) => (rows.filter((r) => r.check.time === check.time).length > 1 ? check.name : TIME_NAMES[check.time]);
  const open = rows.find((r) => r.check.id === openId);
  const missing = tables && tables.tables.size > 0 ? (checks ?? []).filter((c) => c.tableId !== null && !tables.tables.has(c.tableId)) : [];

  if (open && tables) return <TownTable {...open} label={nameOf(open.check)} offer={tables} onBack={() => setOpenId(null)} onRead={onRead} onRoll={(row) => (onClose(), town.onHit(open.check, row))} onClose={onClose} />;
  return (
    <BookFacesScope.Provider value>
      <Dialog label="Encounter" onClose={onClose}>
        <div className="town-encounter book-faces">
          {town.failed ? (
            <div className="town-page__unread" role="alert">
              <p>Couldn’t read this town’s encounter checks. Check your connection and try again.</p>
              <button type="button" className="button-secondary" onClick={town.retry}>
                Try again
              </button>
            </div>
          ) : (
            checks === null && <p className="town-encounter__none">Still reading the encounter checks.</p>
          )}
          {missing.map((check) => (
            <p key={check.id} className="town-encounter__none">{`${check.name}: its table isn’t in your setting rules.`}</p>
          ))}
          <RowList label="Encounter">
            {rows.map(({ check, table }) => (
              <ListRow
                key={check.id}
                title={nameOf(check)}
                icon={<span className="town-encounter__table"><Icon name="table" size={28} /></span>}
                onOpen={() => setOpenId(check.id)}
                control={
                  <button type="button" className="town-encounter__die" aria-label={`${nameOf(check)}: rolled, no encounter`} onClick={() => (onClose(), town.onNone(check))}>
                    <DieGlyph die={dieOf(table.die ?? '') ?? 20} />
                  </button>
                }
              />
            ))}
            <ListRow title="Start an encounter" icon={<Icon name={ENCOUNTER_MARK} size={24} />} chevron={false} onOpen={() => onStart(tappedButton())} />
            {town.switch && (checks ?? []).length > 0 && <ListRow title="Encounter checks" icon={<DieGlyph die={20} />} control={<Switch bare label="Encounter checks" on={town.switch.on} onChange={town.switch.flip} />} />}
          </RowList>
        </div>
      </Dialog>
    </BookFacesScope.Provider>
  );
}

type Offer = NonNullable<ReturnType<NonNullable<ReturnType<ReturnType<typeof useSceneMover>>>['encounterTables']>>;

/** A check's table in the wide pop-up, Back in its first row: the chance over it, its creatures' words behind ⓘ, and the rows whose encounter has ended struck through. */
function TownTable({ check, table, label, offer, onBack, onRead, onRoll, onClose }: { check: TownCheck; table: ReadTable; label: string; offer: Offer; onBack: () => void; onRead: (statBlockId: string, button: Element, home: string | null) => void; onRoll: (row: TableTap) => void; onClose: () => void }) {
  const resolved = useResolvedRows(offer.loadResolved);
  const chance = checkChanceWords(check.chance);
  const reads = (row: TableRow) => {
    const id = row.statBlockId ?? row.creatures?.find((c) => c.statBlockId)?.statBlockId;
    return id ? () => onRead(id, tappedButton() ?? document.body, table.packId ?? null) : undefined;
  };
  return (
    <TablePath
      first={table}
      tables={offer.tables}
      describe={offer.describe}
      resolved={resolved}
      head={chance && <RollLine die={check.chance?.die ?? undefined}>{chance}</RollLine>}
      onBack={onBack}
      onRead={reads}
      onRoll={onRoll}
      frame={(back, rows) => (
        <BookFacesScope.Provider value>
          <SheetScope.Provider value>
            <Dialog label={label} wide firstRow={back} onClose={onClose}>
              <div className="encounter-sheet book-faces">{rows}</div>
            </Dialog>
          </SheetScope.Provider>
        </BookFacesScope.Provider>
      )}
    />
  );
}
