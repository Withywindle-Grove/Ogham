// The list of Add item (#1883; page 100, 100-P21, P22, Q21, Q22): the search on the ✕'s line, the strip of types, every
// attached pack's things from A to Z, and at the foot Custom item, or Make when a search finds nothing. A tap on a row opens
// the thing to read. What stands at a row's end is the caller's: the Pack tab's plus and minus (PackAdd.tsx), or a shop's
// plus (GmShopAdd.tsx, #2260).
import { useId, useMemo, useState, type ReactNode } from 'react';
import { addItemRows, addItemTypes } from '../../modules/inventory/addItemTable.ts';
import type { EncumbranceRules } from '../../modules/inventory/encumbrance.ts';
import type { InventoryLine } from '../../modules/inventory/inventory.ts';
import { entriesInPlay } from '../../modules/library/optionGate.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import type { ResolvedEntry } from '../../modules/library/stack.ts';
import { Dialog, SheetScope } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { searchDone } from '../../ui/searchDone.ts';
import { forSale } from '../../modules/library/forSale.ts';
import { copyOf } from '../itemCopy.ts';
import { acStyleOf } from '../fromSetting.ts';
import { ItemEntry } from '../ItemEntry.tsx';
import { itemKindIcon } from '../itemKindIcon.ts';
import { TypeStrip, type TypeTile } from './TypeStrip.tsx';
import './PackAdd.css';

export const itemIconOf = (entry: ResolvedEntry, rules: EncumbranceRules) => {
  const item = copyOf(entry);
  return itemKindIcon({ name: item.name, category: item.category, details: entry.data, stack: item.stack, qty: 1, equipped: false }, { rules });
};

/** The icon that most of these things have. */
function commonIcon(entries: readonly ResolvedEntry[], rules: EncumbranceRules): TypeTile['icon'] {
  const counts = new Map<TypeTile['icon'], number>();
  for (const e of entries) counts.set(itemIconOf(e, rules), (counts.get(itemIconOf(e, rules)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'swap-bag';
}

export function AddItemList({ label, setting, gm, lines, rowOf, onCustom, onClose, over }: {
  /** Its spoken name: no title is drawn. */
  label: string;
  setting: CampaignSetting;
  gm: boolean;
  /** What the character has, for `youHave`. */
  lines: InventoryLine[];
  rowOf: (entry: ResolvedEntry, youHave: number, onOpen: (entry: ResolvedEntry) => void) => ReactNode;
  /** Make a thing that is not in the rules; the name is the search that found nothing, or ''. */
  onCustom: (name: string) => void;
  onClose: () => void;
  /** The caller's pop-ups over this one. */
  over?: ReactNode;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [type, setType] = useState<string | null>(null);
  const [reading, setReading] = useState<ResolvedEntry | null>(null);
  const rules = setting.encumbrance;

  // A player sees what is for sale, the GM everything (ruled 2026-10-23).
  const offered = useMemo(() => {
    const inPlay = entriesInPlay(setting.items);
    return gm ? inPlay : inPlay.filter(forSale);
  }, [setting.items, gm]);
  const types = useMemo(
    () => addItemTypes(offered, setting.itemCategories).map((t) => ({ ...t, icon: commonIcon(offered.filter((e) => (e.data.category ?? '') === t.id), rules) })),
    [offered, setting.itemCategories, rules],
  );
  const found = useMemo(
    () => addItemRows(offered, [], { search: query, packs: null, type }, lines, setting).sort((a, b) => a.name.localeCompare(b.name)),
    [offered, query, type, lines, setting],
  );

  const searched = query.trim();
  let list: ReactNode;
  if (offered.length === 0) list = <p className="pack-add__none">The campaign’s setting rules have no items yet.</p>;
  else if (found.length === 0) {
    const within = types.find((t) => t.id === type)?.name;
    list = <p className="pack-add__none">{`Nothing named “${searched}” in ${within ?? 'your rules'}.`}</p>;
  } else list = found.map(({ entry, youHave }) => rowOf(entry, youHave, setReading));
  const nothing = found.length === 0 && searched !== '';

  return (
    <Dialog
      label={label}
      wide
      onClose={onClose}
      firstRow={
        <div className="pack-add__head">
          <div className="pack-add__search">
            <label className="visually-hidden" htmlFor={`${id}-search`}>
              Search items
            </label>
            <Icon name="search" />
            <input id={`${id}-search`} className="field__input" type="search" {...searchDone} autoComplete="off" placeholder="Search items" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          {types.length > 0 && <TypeStrip types={types} type={type} onType={setType} />}
        </div>
      }
    >
      <div className="tile-surface pack-place pack-add__list" role={found.length === 0 ? 'status' : undefined}>
        {list}
      </div>
      {/* A pop-up over this one keeps its own form (the sheet's scope ends here). */}
      <SheetScope.Provider value={false}>
        {reading && <ItemEntry item={reading} rulesSets={setting.rulesSets} acStyle={acStyleOf(setting)} onClose={() => setReading(null)} />}
        {over}
      </SheetScope.Provider>
      <div className="dialog__actions" data-toast-clear="">
        {nothing ? (
          <button type="button" className="button-primary" onClick={() => onCustom(searched)}>
            <Icon name="quill-ink" />
            <span className="pack-add__make">{`Make “${searched}”`}</span>
          </button>
        ) : (
          <button type="button" className="button-secondary" onClick={() => onCustom('')}>
            <Icon name="plus" />
            Custom item
          </button>
        )}
      </div>
    </Dialog>
  );
}
