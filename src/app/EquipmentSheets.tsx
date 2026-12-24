// Equipment rules and Equipment lists, the two sheets the Pack tab opens (spec pack-tab-lists-and-rules, Solution:
// Equipment rules, Equipment lists; The screens, new sheets; page 85, frames 85-G1 and 85-G2, approved 2026-12-10;
// ticket LR-9, #1030). Each a wide sheet from the tab, closed by a plain ✕, at the larger reading size (mt-35).
//   - Equipment rules (85-G1): every attached pack's gear's rules word for word in the book format, the setting's
//     first, then each other pack's under its own name (B1; `equipmentChapter`); the headings are the contents, at the
//     left on a tablet, over the page on a phone. A panel the pack keeps for the GM (`gmOnly`) never reaches a player
//     (hard rule 5: the database keeps it back, LR-10, B7); the GM reads it with "Only you".
//   - Equipment lists (85-G2): the search with "All packs ▾" at its right end (LR-8's packs sheet, 85-G3), the type as
//     a J2 group, then one book table a type with the columns its items carry (`equipmentLists`); a row opens the
//     item's entry to read, with no Move to. "You have N" where the character has it.
//   - Its picking variant (`onPick`; MG-2, #1032, 85-D1's "Copy from an item in the lists"): the same lists, titled
//     "Copy from an item in the lists"; a row's tap hands its item back to the make sheet in place of opening it.
import { useId, useMemo, useState } from 'react';
import { countOf, packChoices } from '../modules/inventory/addItemTable.ts';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { blocksOfRead, tablesOf } from '../modules/expedition/placeRules.ts';
import { equipmentChapter, equipmentLists, type GearRuleSection, type GearRulesPack, type ListRow } from '../modules/library/gearRules.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { plainRuleBlocks } from '../modules/library/plainRuleText.ts';
import { ownEntriesOf, ruleSourcesOf, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { BookTable } from '../ui/creation.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { GmMark } from '../ui/GmLine.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import { forSale } from '../modules/library/forSale.ts';
import { PacksButton, PacksSheet, TypeGroup } from './EquipmentFilters.tsx';
import { ItemEntry } from './ItemEntry.tsx';
import { searchDone } from '../ui/searchDone.ts';
import './EquipmentSheets.css';

type Setting = Pick<CampaignSetting, 'packs' | 'all' | 'ownEntries' | 'ruleSources' | 'items' | 'rulesSets'>;

/**
 * The gear's rules this reader may read: the GM every section, "Only you" on one the pack keeps for the GM; anyone
 * else none of those (the database never sends them, B7; left out here too). A pack left with nothing is left out.
 */
export function gearRulesFor(setting: Setting, gm: boolean): GearRulesPack[] {
  const sources = setting.ruleSources ?? ruleSourcesOf(setting.packs, (packId) => setting.all.filter((e) => e.packId === packId), (packId) => ownEntriesOf(setting, packId));
  return equipmentChapter(sources, (packId) => ownEntriesOf(setting, packId))
    .map((pack) => ({ ...pack, sections: pack.sections.filter((s) => gm || !s.gmOnly) }))
    .filter((pack) => pack.sections.length > 0);
}

/** The source line under a page (85-G1, "Setting pack, Equipment"): the pack, the heading, then its pages as written. */
function sourceWords(pack: GearRulesPack, section: GearRuleSection): string {
  const pages = [...new Set(section.entries.map((e) => e.source).filter(Boolean))];
  return [pack.name, section.title, ...pages].join(', ');
}

/** Equipment rules (85-G1). */
export function EquipmentRules({ setting, gm, onClose }: { setting: Setting; gm: boolean; onClose: () => void }) {
  const packs = useMemo(() => gearRulesFor(setting, gm), [setting, gm]);
  const [at, setAt] = useState<string | null>(null);
  const headingId = useId();
  const all = packs.flatMap((pack) => pack.sections.map((section) => ({ pack, section })));
  const shown = all.find((s) => s.section.key === at) ?? all[0] ?? null;
  // A table the words name by id draws where it stands, the page's own pack's first (pp-9).
  const tableOf = shown ? tablesOf(setting.all, shown.pack.packId) : undefined;
  return (
    <Dialog label="Equipment rules" wide onClose={onClose}>
      {!shown ? (
        <p className="auth__meta">These setting rules have no equipment rules yet.</p>
      ) : (
        <div className="equipment-rules">
          <nav className="equipment-rules__contents" aria-label="Contents">
            {packs.map((pack) => (
              <div key={pack.packId} className="equipment-rules__pack">
                <h3 className="equipment-rules__pack-name">{pack.name}</h3>
                {pack.sections.map((section) => (
                  <button
                    key={section.key}
                    type="button"
                    className="equipment-rules__heading"
                    aria-current={section.key === shown.section.key ? 'true' : undefined}
                    onClick={() => setAt(section.key)}
                  >
                    <span>{section.title}</span>
                    {section.gmOnly && <GmMark />}
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <article className="equipment-rules__page book-faces" aria-labelledby={headingId}>
            <h3 id={headingId} className="book-heading equipment-rules__title">
              {shown.section.title}
              {shown.section.gmOnly && <GmMark />}
            </h3>
            {shown.section.entries.map((entry) => (
              <div key={entry.key} className="equipment-rules__entry">
                {entry.heading && <h4 className="book-subhead">{entry.heading}</h4>}
                {/* Plain words a line each, heading lines and a "|" table set out as the book does (F-072, #1367). */}
                <RuleText blocks={typeof entry.text === 'string' ? plainRuleBlocks(entry.text) : blocksOfRead(entry.text, tableOf)} className="rule-text--book" />
              </div>
            ))}
            <p className="auth__meta equipment-rules__source">{sourceWords(shown.pack, shown.section)}</p>
          </article>
        </div>
      )}
    </Dialog>
  );
}

/** Equipment lists (85-G2). `lines` are the character's own ("You have N"); none for a reader with no character. */
export function EquipmentLists({ setting, gm, lines, onClose, onPick }: {
  setting: Setting;
  gm: boolean;
  lines: readonly InventoryLine[];
  onClose: () => void;
  /** The picking variant (Copy from, MG-2): a row's tap hands its item back. */
  onPick?: (entry: ResolvedEntry) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [packsOpen, setPacksOpen] = useState(false);
  const [reading, setReading] = useState<ListRow | null>(null);

  // What Add item offers this reader (ruled 2026-10-23): the GM every item in play, a player what is for sale.
  const inPlay = entriesInPlay(setting.items);
  const offered = gm ? inPlay : inPlay.filter(forSale);
  const packs = setting.packs.map((p) => ({ packId: p.packId, name: p.name, shortName: p.shortName, priority: p.priority, kind: p.kind }));
  const choices = packChoices(offered, packs);
  // The rules sets give the types' names and order and the coins' words.
  const rulesSets = setting.all.filter((e) => e.kind === 'rulesSet');
  const types = equipmentLists(packs, [...offered, ...rulesSets]).map((t) => ({ id: t.id, name: t.name }));
  const words = query.trim().toLocaleLowerCase();
  const matching = offered.filter((e) => (!words || e.name.toLocaleLowerCase().includes(words)) && (ticked === null || ticked.has(e.packId)));
  const lists = equipmentLists(packs, [...matching, ...rulesSets]).filter((t) => type === null || t.id === type);
  const manyPacks = choices.length > 1;
  const searched = query.trim();

  const tableOf = (list: (typeof lists)[number]) =>
    list.rows.map((row) => {
      const have = countOf(row.entry as ResolvedEntry, lines);
      return [
        <button
          key="name"
          type="button"
          className="equipment-lists__open"
          aria-haspopup={onPick ? undefined : 'dialog'}
          aria-label={onPick ? `Copy ${row.name}` : undefined}
          onClick={() => (onPick ? onPick(row.entry as ResolvedEntry) : setReading(row))}
        >
          <b>{row.name}</b>
          {manyPacks && <span className="auth__meta">{row.pack}</span>}
        </button>,
        ...list.columns.map((c) => row.cells[c] ?? ''),
        have > 0 ? `You have ${have}` : '',
      ];
    });

  return (
    <Dialog label={onPick ? 'Copy from an item in the lists' : 'Equipment lists'} wide onClose={onClose}>
      <div className="add-item__search-row">
        <div className="field add-item__query">
          <label className="visually-hidden" htmlFor={`${id}-search`}>
            Search the lists
          </label>
          <input
            id={`${id}-search`}
            className="field__input"
            type="search" {...searchDone}
            autoComplete="off"
            placeholder="Search the lists"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        {choices.length > 0 && <PacksButton ticked={ticked} choices={choices} onOpen={() => setPacksOpen(true)} />}
      </div>
      {types.length > 0 && <TypeGroup types={types} type={type} onType={setType} look="chips" />}
      <div className="equipment-lists">
        {offered.length === 0 ? (
          <p className="auth__meta">The campaign’s setting rules have no items yet.</p>
        ) : lists.length === 0 ? (
          <p className="auth__meta" role="status">{`Nothing found${searched ? ` for “${searched}”` : ''}.`}</p>
        ) : (
          lists.map((list) => (
            <BookTable
              key={list.id}
              className="equipment-lists__table"
              title={list.name}
              titleStart
              head={['Item', ...list.columns, '']}
              wordsColumn={0}
              // The Item column keeps room for a name, and Qualities wrap, so the figures never squeeze the names (F-073, #1367).
              stack={['', ...list.columns.map((c) => (c === 'Qualities' ? 'equipment-lists__words' : '')), '']}
              rows={tableOf(list)}
            />
          ))
        )}
      </div>
      {packsOpen && (
        <PacksSheet
          choices={choices}
          ticked={ticked}
          onClose={() => setPacksOpen(false)}
          onShow={(next) => {
            setTicked(next);
            setPacksOpen(false);
          }}
        />
      )}
      {reading && (
        // Read only (spec, Equipment lists): the item's entry, no Move to. Opened from this sheet, so it keeps its own form.
        <SheetScope.Provider value={false}>
          <ItemEntry item={reading.entry} rulesSets={setting.rulesSets} onClose={() => setReading(null)} />
        </SheetScope.Provider>
      )}
    </Dialog>
  );
}
