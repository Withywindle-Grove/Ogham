// Add item on the new Pack tab (docs/specs/pack-tab.md, PKT10; #1883; page 100, 100-P21, P22, Q21, Q22): the search, the strip
// of types, and every attached pack's things in one list. A plus adds one at once and becomes − N +; the row says where it
// went. A tap on a row opens the thing to read. A search that finds nothing offers to make it (`CustomItem`, #1884).
import { memo, useCallback, useId, useMemo, useState, type ReactNode } from 'react';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { isGm, type CurrentUser } from '../../core/commands.ts';
import { listWords, withThe } from '../../core/nameWords.ts';
import type { Db } from '../../core/supabase.ts';
import { baseArmourChoices } from '../../modules/characters/play.ts';
import { addItemRows, addItemTypes, type AddPlace } from '../../modules/inventory/addItemTable.ts';
import type { EncumbranceRules } from '../../modules/inventory/encumbrance.ts';
import type { InventoryLine, NamedCarrier } from '../../modules/inventory/inventory.ts';
import { shownName } from '../../modules/inventory/packView.ts';
import { entriesInPlay } from '../../modules/library/optionGate.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { entryByRef, type ResolvedEntry } from '../../modules/library/stack.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { Stepper } from '../../ui/parts.tsx';
import { searchDone } from '../../ui/searchDone.ts';
import { ThingRow } from '../../ui/ThingRow.tsx';
import { BaseArmourChoice } from '../BaseArmour.tsx';
import type { OpenCampaign } from '../Campaigns.tsx';
import { forSale } from '../../modules/library/forSale.ts';
import { bundleOf, copyOf } from '../itemCopy.ts';
import { ItemEntry } from '../ItemEntry.tsx';
import { itemKindIcon } from '../itemKindIcon.ts';
import { TypeStrip, type TypeTile } from './TypeStrip.tsx';
import { rowKey, useAddRuns, type AddedRow } from './useAddRuns.tsx';
import './PackAdd.css';

/** The most of one thing that one visit adds. */
const MOST = 999;

const iconOf = (entry: ResolvedEntry, rules: EncumbranceRules) => {
  const item = copyOf(entry);
  return itemKindIcon({ name: item.name, category: item.category, details: entry.data, stack: item.stack, qty: 1, equipped: false }, { rules });
};

/** The icon that most of these things have. */
function commonIcon(entries: readonly ResolvedEntry[], rules: EncumbranceRules): TypeTile['icon'] {
  const counts = new Map<TypeTile['icon'], number>();
  for (const e of entries) counts.set(iconOf(e, rules), (counts.get(iconOf(e, rules)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'swap-bag';
}

/** "in the backpack", "worn": a plain container's name in small letters, a name of its own ("Wren's Sack") as it is. */
function whereWords(place: AddPlace): string {
  if (place.kind === 'worn') return 'worn';
  if (place.kind === 'inHand') return 'in hand';
  if (place.kind !== 'container') return 'carried loose';
  const name = shownName(place.line?.name ?? '');
  return `in ${withThe(/^\p{Lu}[\p{Ll} -]*$/u.test(name) ? name.toLocaleLowerCase() : name)}`;
}

function haveWords(have: number, places: readonly AddPlace[]): string {
  if (have === 0) return '';
  const where = [...new Set(places.map(whereWords))];
  return `You have ${have.toLocaleString('en')}${where.length > 0 ? `, ${listWords(where)}` : ''}`;
}

const AddRow = memo(function AddRow({
  entry,
  have,
  row,
  rules,
  onOpen,
  onCount,
  onMost,
}: {
  entry: ResolvedEntry;
  /** How many the character has, as last read. */
  have: number;
  row: AddedRow | undefined;
  rules: EncumbranceRules;
  onOpen: (entry: ResolvedEntry) => void;
  /** `first`: this pop-up has not added it before. */
  onCount: (entry: ResolvedEntry, before: number, added: number, first: boolean) => void;
  onMost: (most: number) => void;
}) {
  const bundle = bundleOf(entry);
  const added = row?.added ?? 0;
  const most = Math.max(1, Math.floor(MOST / bundle));
  const name = shownName(entry.name);
  return (
    <ThingRow
      star={false}
      beside
      icon={iconOf(entry, rules)}
      name={name}
      line={haveWords(row ? row.before + added : have, added > 0 ? row!.places : [])}
      onOpen={() => onOpen(entry)}
      end={
        <Stepper
          fromPlus
          label={name}
          value={added / bundle}
          figure={added.toLocaleString('en')}
          min={0}
          max={most}
          onChange={(count) => onCount(entry, row?.before ?? have, count * bundle, row === undefined)}
          onLimit={() => onMost(most * bundle)}
        />
      }
    />
  );
});

export function PackAdd({
  db,
  user,
  campaign,
  carrier,
  setting,
  mode,
  lines,
  onClose,
  onCustom,
  onChanged,
  onAdded,
}: {
  db: Db;
  user: CurrentUser;
  campaign: Pick<OpenCampaign, 'id'>;
  carrier: NamedCarrier;
  setting: CampaignSetting;
  mode: EncumbranceMode;
  /** The character's own lines. */
  lines: InventoryLine[];
  onClose: () => void;
  /** Make a thing that is not in the rules; the name is the search that found nothing, or ''. */
  onCustom: (name: string) => void;
  /** After each saved change. */
  onChanged: () => void;
  /** Each line that an add answered. */
  onAdded: (line: InventoryLine) => void;
}) {
  const id = useId();
  const blocked = useBlockedSheet();
  const [query, setQuery] = useState('');
  const [type, setType] = useState<string | null>(null);
  const [reading, setReading] = useState<ResolvedEntry | null>(null);
  /** Magic armour whose base is picked when it is found: asked with its first plus. */
  const [asking, setAsking] = useState<{ entry: ResolvedEntry; before: number; choices: readonly string[] } | null>(null);
  const { rows: added, setAdded } = useAddRuns({ db, user, campaignId: campaign.id, carrier, setting, mode, lines, onChanged, onAdded });
  const rules = setting.encumbrance;

  // A player sees what is for sale, the GM everything (ruled 2026-10-23).
  const gm = isGm(user, campaign.id);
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

  const count = useCallback(
    (entry: ResolvedEntry, before: number, next: number, first: boolean) => {
      const choices = first ? baseArmourChoices(entry.data.armour) : null;
      if (choices) setAsking({ entry, before, choices });
      else setAdded(entry, before, next);
    },
    [setAdded],
  );
  const { explain } = blocked;
  const mostAdded = useCallback((most: number) => explain(`${most} at most`, 'Close Add item and open it again to add more.'), [explain]);

  const searched = query.trim();
  const answerBase = (base: string | null) => {
    if (asking) setAdded(asking.entry, asking.before, bundleOf(asking.entry), base);
    setAsking(null);
  };
  let list: ReactNode;
  if (offered.length === 0) list = <p className="pack-add__none">The campaign’s setting rules have no items yet.</p>;
  else if (found.length === 0) {
    const within = types.find((t) => t.id === type)?.name;
    list = <p className="pack-add__none">{`Nothing named “${searched}” in ${within ?? 'your rules'}.`}</p>;
  } else list = found.map(({ entry, youHave }) => <AddRow key={rowKey(entry)} entry={entry} have={youHave} row={added.get(rowKey(entry))} rules={rules} onOpen={setReading} onCount={count} onMost={mostAdded} />);
  const nothing = found.length === 0 && searched !== '';

  return (
    <Dialog
      label="Add item"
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
        {reading && <ItemEntry item={reading} rulesSets={setting.rulesSets} onClose={() => setReading(null)} />}
        {asking && (
          <Dialog label="Which base armour?" onClose={() => setAsking(null)}>
            <BaseArmourChoice choices={asking.choices} nameOf={(ref) => entryByRef(setting.items, 'item', ref)?.name ?? ref} selected={null} onPick={answerBase} />
            <div className="dialog__actions">
              <button type="button" className="button-secondary" onClick={() => answerBase(null)}>
                Choose later
              </button>
            </div>
          </Dialog>
        )}
        {blocked.sheet}
      </SheetScope.Provider>
      <div className="dialog__actions">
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
