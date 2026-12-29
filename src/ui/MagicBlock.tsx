import { useTabState } from './tabShown.ts';
import { tabLabel, type Magic, type MagicRow } from '../modules/characters/magic.ts';
import { EntryList } from './creation.tsx';
import { Embers } from './Embers.tsx';
import { ButtonRow } from './parts.tsx';
import './MagicBlock.css';

/** How many rows a tab shows before it folds (the mockup's note: "long lists fold after 8"). */
export const MAGIC_FOLD = 8;

/**
 * The full sheet's Magic section (sr-4; mockup sheet/01 "4 · Magic · A"), inside the sheet's own section and heading:
 * the spells a day as embers per level in the caster's blue or gold, plain green with no kind (the app's one uses
 * mark, lsc-6; never a second mark), then a tab per kind
 * of magic the character has ("Spell book: 4", "Prepared: 1", "Glamours: 2") as the row of choices, its spells one row
 * each, each opening its entry. A tab longer than eight
 * folds, "N more" (a small button) opening it in place. Reading only: Cast and Prepare stay in M7.
 */
export function MagicBlock({ magic, onOpen }: { magic: Magic; onOpen: (row: MagicRow) => void }) {
  // Back to its start when its tab hides, as when a tab change unmounted it (useTabState; the review of PR 906).
  const [tabId, setTabId] = useTabState(magic.tabs[0]?.id ?? '');
  const [unfolded, setUnfolded] = useTabState<ReadonlySet<string>>(() => new Set());
  const tab = magic.tabs.find((t) => t.id === tabId) ?? magic.tabs[0];
  const open = !!tab && (unfolded.has(tab.id) || tab.rows.length <= MAGIC_FOLD);
  const rows = tab ? (open ? tab.rows : tab.rows.slice(0, MAGIC_FOLD)) : [];
  return (
    <div className="magic">
      {magic.perDay.length > 0 && (
        <div className="magic__per-day">
          <span className="magic__per-day-label" aria-hidden="true">
            Spells a day
          </span>
          {/* A screen reader hears the list "Spells a day", then each level as "Level 1, 3 a day" (the pips are hidden). */}
          <ul className="magic__levels" aria-label="Spells a day">
            {magic.perDay.map((p) => (
              <li key={p.level} className="magic__level">
                {p.title}
                <Embers left={p.count} spent={0} kind={magic.kind ?? 'plain'} />
                <span className="visually-hidden">, {p.count} a day</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {magic.tabs.length > 1 ? (
        <ButtonRow label="Kinds of magic" options={magic.tabs.map((t) => ({ value: t.id, label: tabLabel(t) }))} value={tab?.id ?? null} onChange={setTabId} />
      ) : (
        tab && <h3 className="magic__tab-title">{tabLabel(tab)}</h3>
      )}
      {tab &&
        (tab.rows.length === 0 ? (
          <p className="magic__empty">{tab.empty}</p>
        ) : (
          <EntryList
            label={tab.title}
            rows={rows.map((r) => ({
              key: r.key,
              name: r.times > 1 ? `${r.name} ×${r.times}` : r.name,
              facts: r.facts,
              ...(r.given ? { tag: 'given' } : {}),
              onOpen: () => onOpen(r),
            }))}
          />
        ))}
      {tab && !open && (
        <button type="button" className="button-secondary button-secondary--small magic__fold" onClick={() => setUnfolded((u) => new Set([...u, tab.id]))}>
          {`${tab.rows.length - MAGIC_FOLD} more`}
        </button>
      )}
    </div>
  );
}
