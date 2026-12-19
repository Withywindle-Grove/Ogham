// The filters Add item and Equipment lists share (spec pack-tab-lists-and-rules, Add item and Equipment lists; page
// 85, 85-C1, 85-G2, 85-G3, 85-P2, approved 2026-12-10): "All packs ▾" at the right end of the search row, which opens
// the packs sheet, a tick a pack (pt-31, pt-44); and the type as a J2 group (pt-38): All, then each type the packs
// have. Built by LR-8 (#1029); Equipment lists (LR-9, #1030) reads the same three parts. Equipment lists' type is
// wrapped chips on a tablet and a PC, one "Type: … ▾" picker on a phone (ff-8; F-074; page 94, 94-8B and 94-P4,
// approved 2026-12-18; FB-8, #1374); Add item keeps the J2 group.
import { useId, useState } from 'react';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { Chip, ListRow, RowList } from '../ui/parts.tsx';
import { PickTick } from '../ui/creation.tsx';
import { packsWords, type PackChoice } from '../modules/inventory/addItemTable.ts';
import { usePhone } from './useWide.ts';
import './EquipmentFilters.css';

/** "All packs ▾", or what the ticks show ("2 packs ▾", one pack's name): it opens the packs sheet (pt-31). */
export function PacksButton({ ticked, choices, onOpen }: { ticked: ReadonlySet<string> | null; choices: readonly PackChoice[]; onOpen: () => void }) {
  return (
    <button type="button" className="button-secondary button-secondary--small equipment-filters__packs" aria-haspopup="dialog" onClick={onOpen}>
      <Icon name="spell-book" size={20} />
      {`${packsWords(ticked, choices)} ▾`}
    </button>
  );
}

/**
 * The packs sheet (85-G3): every loaded pack with a tick and how many items it gives; All ticks every one, and the
 * accent shows what is ticked ("Show 3 packs"). ✕ leaves the choice as it was. Every pack ticked is `null`: no narrowing.
 * Opened from inside a sheet, so it keeps its own form (a card, never the sheet from the bottom).
 */
export function PacksSheet({
  choices,
  ticked,
  onShow,
  onClose,
}: {
  choices: readonly PackChoice[];
  ticked: ReadonlySet<string> | null;
  onShow: (ticked: ReadonlySet<string> | null) => void;
  onClose: () => void;
}) {
  const [on, setOn] = useState<ReadonlySet<string>>(() => ticked ?? new Set(choices.map((c) => c.packId)));
  const blocked = useBlockedSheet();
  const count = choices.filter((c) => on.has(c.packId)).length;
  const toggle = (packId: string) => {
    const next = new Set(on);
    if (next.has(packId)) next.delete(packId);
    else next.add(packId);
    setOn(next);
  };
  return (
    <SheetScope.Provider value={false}>
      <Dialog label="Packs" onClose={onClose}>
        {/* `packs-sheet` scopes the ticks' filled look (85-G3: the accent, a white ✓) to this sheet. Each pack's count
            stands under its name, beside the tick; the rows' rules are dotted with none over the first (85-G3;
            ruling 13 of sitting C on PR 1053). */}
        <div className="packs-sheet">
          <RowList label="Packs" dotted>
            {choices.map((c) => (
              <ListRow
                key={c.packId}
                lead={<PickTick name={c.name} picked={on.has(c.packId)} onPick={() => toggle(c.packId)} />}
                title={
                  <span className="packs-sheet__words">
                    <span className="packs-sheet__name">{c.name}</span>
                    <span className="packs-sheet__count">{c.count === 1 ? '1 item' : `${c.count} items`}</span>
                  </span>
                }
                chevron={false}
              />
            ))}
          </RowList>
        </div>
        {blocked.sheet}
        <div className="dialog__actions">
          <button type="button" className="button-secondary" onClick={() => setOn(new Set(choices.map((c) => c.packId)))}>
            All
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={() => {
              if (count === 0) return blocked.explain('No pack ticked', 'Tick a pack to see its items.');
              onShow(count === choices.length ? null : on);
            }}
          >
            {count === 1 ? 'Show 1 pack' : `Show ${count} packs`}
          </button>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}

type TypeChoice = { id: string | null; name: string };

/**
 * The type, All first, then each type; `null` is All. `look` "track" is the J2 group (pt-38), the chosen one pressed
 * (Add item). `look` "chips" (Equipment lists; ff-8, 94-8B) is chips that wrap, every type in view, the chosen one
 * filled in the accent with ✓; on a phone one picker, "Type: … ▾" (94-P4).
 */
export function TypeGroup({
  types,
  type,
  onType,
  look = 'track',
}: {
  types: readonly { id: string; name: string }[];
  type: string | null;
  onType: (type: string | null) => void;
  look?: 'track' | 'chips';
}) {
  const phone = usePhone();
  const all: TypeChoice[] = [{ id: null, name: 'All' }, ...types];
  // All is keyed apart: a type may have the empty id (things with no type).
  const keyOf = (t: TypeChoice) => (t.id === null ? 'all' : `type:${t.id}`);
  if (look === 'chips' && phone) return <TypePicker all={all} type={type} onType={onType} keyOf={keyOf} />;
  if (look === 'chips')
    return (
      <div className="equipment-filters__types equipment-filters__chips" role="group" aria-label="Type">
        {all.map((t) => {
          const chosen = t.id === type;
          return (
            <Chip key={keyOf(t)} className="equipment-filters__chip" pressed={chosen} onClick={() => onType(t.id)}>
              {chosen && <span aria-hidden="true">✓ </span>}
              {t.name}
            </Chip>
          );
        })}
      </div>
    );
  return (
    <div className="equipment-filters__types" role="group" aria-label="Type">
      <ButtonGroup variant="track">
        {all.map((t) => (
          <button key={keyOf(t)} type="button" className="button-secondary button-secondary--small" aria-pressed={t.id === type} onClick={() => onType(t.id)}>
            {t.name}
          </button>
        ))}
      </ButtonGroup>
    </div>
  );
}

/**
 * The phone's one picker (94-P4): "Type: Fen gear ▾" across the sheet, the device's own list under it. The select lies
 * unseen over the drawn face, so one tap opens the list and a screen reader hears "Type" and the chosen type.
 */
function TypePicker({ all, type, onType, keyOf }: { all: TypeChoice[]; type: string | null; onType: (type: string | null) => void; keyOf: (t: TypeChoice) => string }) {
  const id = useId();
  const chosen = all.find((t) => t.id === type) ?? all[0]!;
  return (
    <div className="equipment-filters__types equipment-filters__picker">
      <label className="visually-hidden" htmlFor={id}>
        Type
      </label>
      <select id={id} className="equipment-filters__select" value={keyOf(chosen)} onChange={(e) => onType(all.find((t) => keyOf(t) === e.target.value)?.id ?? null)}>
        {all.map((t) => (
          <option key={keyOf(t)} value={keyOf(t)}>
            {t.name}
          </option>
        ))}
      </select>
      <span className="button-secondary equipment-filters__face" aria-hidden="true">
        <span className="equipment-filters__face-words">
          <span className="equipment-filters__face-label">Type: </span>
          {chosen.name}
        </span>
        <span>▾</span>
      </span>
    </div>
  );
}
