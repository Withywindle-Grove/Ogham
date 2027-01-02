import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { readSourceTitles, type SourceTitles } from '../modules/library/sourceTitles.ts';
import type { LibraryPack } from '../modules/library/library.ts';
import { shownEntryName } from '../core/storedWords.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import type { Db } from '../core/supabase.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { categoryWord } from '../modules/library/categoryWord.ts';
import { skillName } from '../modules/library/skillName.ts';
import { describeEntry, hasFormula, sourceLine, type Line } from '../modules/library/describe.ts';
import type { EntryKind, PackEntry } from '../modules/library/packFile.ts';
import { NOT_IN_CAMPAIGN, notInCampaignWords } from '../modules/library/partRows.ts';
import { entryKey, resolveStack, type ResolvedEntry } from '../modules/library/stack.ts';
import { partOf } from '../modules/library/supplementParts.ts';
import { layOutStatBlock, type StatBlockLayout } from '../modules/library/statBlockLayout.ts';
import { StatBlock } from './StatBlock.tsx';
import { LinkedNote } from './LinkedNote.tsx';
import type { LinkDetails } from './placeLinesAtHand.ts';
import { linkDetailsOf } from './placeLinesAtHand.ts';
import { tablesOf, type TableOf } from '../modules/expedition/placeRules.ts';
import { RuleText } from '../ui/RuleText.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { KIND_WORDS } from './PackPreview.tsx';
import { TopRow } from './TopRow.tsx';
import { useWide } from './useWide.ts';
import { searchDone } from '../ui/searchDone.ts';
import { BookFacesScope } from '../ui/Dialog.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import '../ui/bookFaces.css';
import './RulesBrowser.css';
import { ErrorToast } from '../ui/ToastHost.tsx';
import { asOfWords, loadCampaignPacksAndEntries } from './campaignSetting.ts';
import { bookView, withRulesSetsInForce } from '../modules/library/settingInPlay.ts';
import { useLogUserId } from './campaignLog.tsx';
import { withThe, withTheStart } from '../core/nameWords.ts';
import { Icon } from '../ui/icons.tsx';
import { PillStep } from '../ui/Stepper.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';

export type BrowsedEntry = PackEntry & { packId?: string };
type Shown = BrowsedEntry & { alsoIn: string[]; preferred: boolean };

/** The GM's exception for one entry: these setting rules' version (a link id), or back to the order (null). */
export type OnPrefer = (entry: { key: string; name: string }, campaignPackId: string | null) => Promise<string | null>;

// Routes (December step 4a) are left out until the Move on sheet (piece b) gives them words: a route has only ids,
// and the GM reads the ways on there (review of #634). Calls to adventure (dec-12 B) have their own sheet, from the place.
// A pack's maps (dec-7 5m-1) are a place's, from its page (5m-2), never a rules entry to browse. Nor a pack's people
// (dec-3, W8): the town's, from its people; nor its shops (dec-3, W9, sh-1): a place's, from its stock table.
const HIDDEN_KINDS: readonly EntryKind[] = ['route', 'adventureHook', 'map', 'npc', 'shop'];
const ORDER = (Object.keys(KIND_WORDS) as EntryKind[]).filter((kind) => !HIDDEN_KINDS.includes(kind));
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
/** An entry's place in the list: optional rules are each pack's own, so theirs includes the pack. */
const keyOf = (entry: BrowsedEntry) => (entry.kind === 'option' ? `${entryKey(entry)}@${entry.packId ?? ''}` : entryKey(entry));

/**
 * Why an entry isn't in the campaign (sp-12; 60-5): the toolkit or adventure article it comes with, which the campaign
 * doesn't allow. '' for an entry in play, and for one another choice switches off (an option, a pick list).
 */
function articleWords(entry: BrowsedEntry, stack: readonly CampaignPack[] | undefined): string {
  if (!stack || !entry.packId || !notInCampaignWords({ packId: entry.packId, data: entry.data }, stack)) return '';
  const article = stack.find((pack) => pack.packId === entry.packId)?.parts?.find((part) => part.id === partOf(entry.data));
  return `It comes with ${article?.name ?? partOf(entry.data)}, which is not allowed.`;
}

/**
 * The stack's winners as the campaign plays them (settingInPlay): a copy in an article not allowed never wins over another
 * pack's copy in play, whatever the order; it stays among the other versions, so the GM can read it. Patches and
 * options never compete.
 */
function winnersOf(entries: CampaignEntry[], stack: CampaignPack[]): ResolvedEntry[] {
  const out = new Set(entries.filter((entry) => entry.kind !== 'option' && entry.kind !== 'patch' && articleWords(entry, stack)));
  const inPlay = new Set(entries.filter((entry) => !out.has(entry)).map(entryKey));
  const beaten = new Map<string, string[]>();
  for (const entry of out) if (inPlay.has(entryKey(entry))) beaten.set(entryKey(entry), [...(beaten.get(entryKey(entry)) ?? []), entry.packId]);
  return resolveStack(entries.filter((entry) => !out.has(entry) || !inPlay.has(entryKey(entry))), stack).map((entry) => ({ ...entry, alsoIn: [...entry.alsoIn, ...(beaten.get(entryKey(entry)) ?? [])] }));
}

// Read-only: what's in setting rules, one folded group per kind ("Classes · 22"), with a search. Tap an entry
// for its details in plain words; on a landscape tablet they show beside the list. Optional rules aren't listed
// (they're chosen on the Campaign screen). What a player is sent is already limited by the database.
// With a campaign's stack, each entry shows once (the winning version) and says where else it is; the other
// versions can be read, and the GM can make an exception for one entry (onPrefer). An entry with formulas
// gets a level picker, and each formula shows its worked value at that level. The GM can edit an entry of the
// kinds the editor covers: the campaign's homebrew version in place, anything else as a new homebrew version.
//   In a campaign, an entry of an article it doesn't allow is marked "Not in this campaign" for the GM and left out of a
// player's list (60-5, ticket #447).
export function RulesBrowser({
  entries: given,
  stack,
  gm,
  onPrefer,
  editable = [],
  onEdit,
  onDeleteHomebrew,
  initialSelected,
  startLevel = 1,
  headingLevel = 2,
  ownPack = false,
  statBlockLayout = null,
  pack,
}: {
  entries: BrowsedEntry[];
  /** The campaign's setting rules, top first; without it the entries are one pack's. */
  stack?: CampaignPack[];
  gm: boolean;
  onPrefer?: OnPrefer;
  /** The kinds the GM can edit here (none: read only). */
  editable?: EntryKind[];
  /** Opens the editor on this version of an entry. */
  onEdit?: (entry: BrowsedEntry) => void;
  /** Deletes the campaign's homebrew version of an entry; returns a problem, or null. */
  onDeleteHomebrew?: (entry: BrowsedEntry) => Promise<string | null>;
  /** The entry shown first (after coming back from editing it). */
  initialSelected?: string;
  /** The level formulas are first worked out at (a player's character's level). */
  startLevel?: number;
  headingLevel?: 2 | 3;
  /** Every entry here is the GM's own pack, being edited (Rules library → Edit pack): plain Edit, optional rules too. */
  ownPack?: boolean;
  /** Without a stack (one pack's entries): how that pack lays out its stat blocks (07 `meta.statBlockLayout`, pf-13). */
  statBlockLayout?: StatBlockLayout | null;
  /**
   * Without a stack, the one pack these entries are from (the Rules library's Browse, the set-up step's): the source
   * line names it, by its short name, and reads its sources map (fix-library-source-and-count, fault 1).
   */
  pack?: Pick<LibraryPack, 'name' | 'extraMeta'>;
}) {
  const wide = useWide();
  const [level, setLevel] = useState(startLevel);
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(initialSelected ?? null);

  // A player's list leaves out the entries of an article not allowed (60-5), before the stack is read: another pack's
  // copy of one shows. Nor does it list a GM reference panel: since LR-10 (#1054, G-247) a player's device receives the
  // panels not marked GM-only, for the equipment chapter, but no approved mockup draws them in this list (⚑ to Design).
  const entries = useMemo(
    () => (gm ? given : given.filter((entry) => entry.kind !== 'gmReferencePanel' && (!stack || !articleWords(entry, stack)))),
    [given, stack, gm],
  );
  const shown = useMemo<Shown[]>(() => {
    const listed = stack
      ? winnersOf(
          entries.map((entry) => ({ ...entry, packId: entry.packId ?? '' })),
          stack,
        )
      : entries.map((entry) => ({ ...entry, alsoIn: [], preferred: false }));
    // Optional rules are chosen on the Campaign screen; the GM sees the campaign's own homebrew ones here, to edit them.
    const ownHomebrew = (packId: string | undefined) => ownPack || Boolean(stack?.find((pack) => pack.packId === packId)?.campaignHomebrew);
    return listed.filter((entry) => entry.kind !== 'option' || (gm && editable.includes('option') && ownHomebrew(entry.packId))).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  }, [entries, stack, gm, editable, ownPack]);
  const nameOf = useMemo(() => {
    const names = new Map<string, string>();
    for (const entry of given) if (!names.has(entry.packEntryId)) names.set(entry.packEntryId, entry.name);
    return (id: string) => names.get(id);
  }, [given]);
  // The reader of a link's book entry over these setting rules (#2071). One pack's entries alone (the library) have none:
  // a link there is its label.
  const links = useMemo(() => (stack ? linkDetailsOf({ packs: stack, entries: entries.flatMap((e) => (e.packId ? [{ ...e, packId: e.packId }] : [])), gm }) : null), [stack, entries, gm]);
  // An item's "Category" (fxl-5; SB-5): the shared rule (`categoryWord`) over the rules sets here, lowest first: in a
  // campaign the stack's in force (#2048), so the highest that names the category wins; in the Rules library the browsed pack's own.
  // A kindred's skill targets (#2101) take each skill's name from the same rules sets.
  const { categoryOf, skillOf } = useMemo(() => {
    const rank = (packId: string | undefined) => {
      const at = stack?.findIndex((pack) => pack.packId === packId) ?? -1;
      return at < 0 ? Number.MAX_SAFE_INTEGER : at;
    };
    const counted: readonly BrowsedEntry[] = stack ? withRulesSetsInForce(stack, given.flatMap((e) => (e.packId ? [{ ...e, packId: e.packId }] : []))) : given;
    const sets = counted.filter((entry) => entry.kind === 'rulesSet').sort((a, b) => rank(b.packId) - rank(a.packId)).map((entry) => entry.data);
    return { categoryOf: (category: string) => categoryWord(category, sets), skillOf: (id: string) => skillName(id, sets) };
  }, [given, stack]);
  // One pack's entries without a stack (the library): its own name, short name and sources map, never "other setting rules".
  const single = !stack && pack ? pack : null;
  const singleShort = single && typeof single.extraMeta.shortName === 'string' && single.extraMeta.shortName.trim() ? single.extraMeta.shortName.trim() : (single?.name ?? null);
  const packName = (packId: string | undefined) => (single ? single.name : (stack?.find((pack) => pack.packId === packId)?.name ?? 'other setting rules'));
  const shortName = (packId: string | undefined) => (single ? singleShort! : (stack?.find((pack) => pack.packId === packId)?.shortName ?? packName(packId)));
  // A pack's sources map (07 meta.sourceTitles, G-212): its codes read as the books' titles at the foot.
  const titlesOf = (packId: string | undefined): SourceTitles =>
    single ? readSourceTitles(single.extraMeta) : (stack?.find((pack) => pack.packId === packId)?.sourceTitles ?? {});
  // A pack's stat block layout (pf-13): the stack's pack's, or the one pack's being browsed.
  const layoutOf = (packId: string | undefined): StatBlockLayout | null =>
    stack ? (stack.find((pack) => pack.packId === packId)?.statBlockLayout ?? null) : statBlockLayout;
  const isHomebrew = (packId: string | undefined) => ownPack || Boolean(stack?.find((pack) => pack.packId === packId)?.campaignHomebrew);
  const manyPacks = new Set(shown.map((entry) => entry.packId)).size > 1;
  const from = (entry: BrowsedEntry) => (manyPacks && entry.packId ? `From ${packName(entry.packId)}` : null);

  const listLine = (entry: BrowsedEntry) => [from(entry), articleWords(entry, stack) && NOT_IN_CAMPAIGN].filter(Boolean).join('. ');

  const needle = query.trim().toLowerCase();
  const matching = needle ? shown.filter((entry) => entry.name.toLowerCase().includes(needle)) : shown;
  const groups = ORDER.map((kind) => [kind, matching.filter((entry) => entry.kind === kind)] as const).filter(([, list]) => list.length > 0);
  const chosen = shown.find((entry) => keyOf(entry) === selected) ?? null;

  if (shown.length === 0) return <p className="auth__meta">There's nothing to look through in these setting rules yet.</p>;

  const detail = chosen && (
    <EntryDetail
      key={keyOf(chosen)}
      entry={chosen}
      versions={chosen.kind === 'option' ? [chosen] : entries.filter((entry) => entryKey(entry) === entryKey(chosen))}
      packName={packName}
      shortName={shortName}
      titlesOf={titlesOf}
      layoutOf={layoutOf}
      tableOf={tablesOf(shown, chosen.packId ?? null)}
      from={from(chosen)}
      notAllowed={(entry) => articleWords(entry, stack)}
      gm={gm}
      nameOf={nameOf}
      links={links}
      categoryOf={categoryOf}
      skillOf={skillOf}
      level={level}
      onLevel={setLevel}
      headingLevel={headingLevel}
      onPrefer={onPrefer && stack ? (packId) => onPrefer({ key: entryKey(chosen), name: chosen.name }, stack.find((pack) => pack.packId === packId)?.id ?? null) : undefined}
      onBack={wide ? undefined : () => setSelected(null)}
      editing={
        gm && onEdit && editable.includes(chosen.kind) && (chosen.kind !== 'option' || isHomebrew(chosen.packId))
          ? { isHomebrew, onEdit, onDelete: onDeleteHomebrew }
          : undefined
      }
    />
  );
  if (chosen && !wide)
    return (
      <BookFacesScope.Provider value>
        <div className="rules-browser book-faces">{detail}</div>
      </BookFacesScope.Provider>
    );

  return (
    <BookFacesScope.Provider value>
      <div className={`rules-browser book-faces${wide ? ' rules-browser--wide' : ''}`}>
        <div className="rules-browser__list">
          <div className="field">
            <label className="label" htmlFor={searchId}>
              Search these rules
            </label>
            <input id={searchId} className="field__input" type="search" {...searchDone} autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          {groups.length === 0 && <p className="auth__meta">Nothing called “{query.trim()}”.</p>}
          {groups.length > 0 && (
            <div className="rules-browser__groups tile-surface">
              {groups.map(([kind, list]) => (
                <details key={kind} className="rules-browser__group" open={needle ? true : undefined}>
                  <summary className="rules-browser__summary">
                    <span className="rules-browser__chevron">
                      <Icon name="chevron" size={20} />
                    </span>
                    {capital(KIND_WORDS[kind][1])}: {list.length}
                  </summary>
                  <ul className="rules-browser__entries">
                    {list.map((entry) => [entry, listLine(entry)] as const).map(([entry, line]) => (
                      <li key={keyOf(entry)}>
                        <button
                          type="button"
                          className="rules-browser__entry"
                          aria-current={keyOf(entry) === selected ? 'true' : undefined}
                          onClick={() => setSelected(keyOf(entry))}
                        >
                          <span>{shownEntryName(entry)}</span>
                          {line && <span className="auth__meta">{line}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          )}
        </div>
        {wide && <div className="rules-browser__detail">{/* Nothing in its place until an entry is tapped (#1133 C, R4-28: the list says it). */}{detail}</div>}
      </div>
    </BookFacesScope.Provider>
  );
}

function EntryDetail({
  entry,
  versions,
  packName,
  shortName,
  titlesOf,
  layoutOf,
  tableOf,
  from,
  notAllowed,
  gm,
  nameOf,
  links,
  categoryOf,
  skillOf,
  level,
  onLevel,
  headingLevel,
  onPrefer,
  onBack,
  editing,
}: {
  /** The winning version. */
  entry: Shown;
  /** Every version of this entry in the campaign's setting rules. */
  versions: BrowsedEntry[];
  packName: (packId: string | undefined) => string;
  /** A pack's short name, for the page reference at the foot. */
  shortName: (packId: string | undefined) => string;
  /** A pack's sources map, for the same line (G-212). */
  titlesOf: (packId: string | undefined) => SourceTitles;
  /** A pack's stat block layout (pf-13), for a stat block. */
  layoutOf: (packId: string | undefined) => StatBlockLayout | null;
  /** The tables these setting rules hold, the entry's own pack's first: a table its text names by id draws (pp-9). */
  tableOf: TableOf;
  from: string | null;
  /** Why a version isn't in the campaign (`articleWords`); '' while it is. */
  notAllowed: (entry: BrowsedEntry) => string;
  gm: boolean;
  nameOf: (id: string) => string | undefined;
  /** The reader of a link's book entry (#2071); null: a link is its label. */
  links: LinkDetails | null;
  /** An item category's word (fxl-5), for an item's "Category". */
  categoryOf: (category: string) => string;
  /** An everyone's skill's name by its id (#2101), for a kindred's "Skill targets"; undefined where no rules set names it. */
  skillOf: (id: string) => string | undefined;
  level: number;
  onLevel: (level: number) => void;
  headingLevel: 2 | 3;
  /** The GM picks this pack's version (its pack id), or back to the order (null). Returns a problem, or null. */
  onPrefer?: (packId: string | null) => Promise<string | null>;
  /** On a phone or portrait tablet, back to the list. */
  onBack?: () => void;
  /** The GM's editing, for kinds the editor covers. */
  editing?: {
    isHomebrew: (packId: string | undefined) => boolean;
    onEdit: (entry: BrowsedEntry) => void;
    onDelete?: (entry: BrowsedEntry) => Promise<string | null>;
  };
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const blocked = useBlockedSheet();
  const [deleting, setDeleting] = useState(false);
  // Another pack's version being read (undefined: the one used).
  const [reading, setReading] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = (reading && versions.find((version) => version.packId === reading)) || entry;
  const winning = shown.packId === entry.packId;
  const whyNot = notAllowed(shown);
  // The stack's order isn't what decides against a version the campaign doesn't allow.
  const byOrder = !versions.some((version) => version.packId !== entry.packId && notAllowed(version));
  const formulas = hasFormula(shown);
  const { notes, lines } = describeEntry(shown, nameOf, { gm, level: formulas ? level : undefined, categoryWord: categoryOf, skillName: skillOf });

  const focusOnOpen = Boolean(onBack);
  useEffect(() => {
    if (focusOnOpen) heading.current?.focus();
  }, [entry, focusOnOpen]);

  async function remove() {
    if (!editing?.onDelete) return;
    setBusy(true);
    setProblem(null);
    const failed = await editing.onDelete(shown);
    setBusy(false);
    if (failed) setProblem(failed);
    else {
      setDeleting(false);
      setReading(undefined);
    }
  }
  const homebrewHere = editing?.isHomebrew(shown.packId) ?? false;
  const otherVersion = [entry.packId, ...entry.alsoIn].find((packId) => packId !== shown.packId);

  async function prefer(packId: string | null) {
    if (!onPrefer) return;
    setBusy(true);
    setProblem(null);
    const failed = await onPrefer(packId);
    setBusy(false);
    if (failed) setProblem(failed);
    else setReading(undefined);
  }

  return (
    <>
      {onBack && (
        <button type="button" className="button-quiet rules-browser__back" onClick={onBack}>
          ‹ Back to the list
        </button>
      )}
      <article className="rules-browser__article tile-surface" aria-label={shownEntryName(entry)}>
        <SectionHeading level={headingLevel} focusRef={heading}>
          {shownEntryName(shown)}
        </SectionHeading>
        <p className="auth__meta">
          {winning
            ? homebrewHere && entry.alsoIn.length > 0
              ? `${capital(KIND_WORDS[entry.kind][0])}, Your version (${packName(shown.packId)})`
              : [capital(KIND_WORDS[entry.kind][0]), from].filter(Boolean).join(', ')
            : `${withTheStart(packName(shown.packId))} version, not used`}
        </p>
        {whyNot && <p className="auth__meta">{`${NOT_IN_CAMPAIGN}. ${whyNot}`}</p>}

        {entry.alsoIn.length > 0 && (
          <div className="rules-browser__versions" role="group" aria-label="Other versions">
            <p className="auth__meta">
              {winning
                ? entry.preferred
                  ? `Also in ${entry.alsoIn.map(packName).join(', ')}. ${packName(entry.packId)} wins for this one, by your choice.`
                  : `Also in ${entry.alsoIn.map(packName).join(', ')}.${byOrder ? ` ${packName(entry.packId)} wins: it's higher in the stack.` : ''}`
                : `${withTheStart(packName(entry.packId))} version is the one used.`}
            </p>
            {/* Each row of buttons is one button group (la-4): one height, 8 px apart. */}
            <div className="rules-browser__version-actions">
              <ButtonGroup>
                {[entry.packId, ...entry.alsoIn]
                  .filter((packId) => packId !== shown.packId)
                  .map((packId) => (
                    <button key={packId} type="button" className="button-secondary button-secondary--small" onClick={() => setReading(packId === entry.packId ? undefined : packId)}>
                      {/* #1133 C, R3-33 (Francis, 2026-12-19: "take your advice"): back, the tick, back. */}
                      <Icon name="back" size={20} />
                      {packId === entry.packId ? 'Back to the one used' : `See ${withThe(packName(packId))} version`}
                    </button>
                  ))}
                {gm && onPrefer && !winning && (
                  <button type="button" className="button-secondary" aria-busy={busy} onClick={() => (whyNot ? blocked.explain(NOT_IN_CAMPAIGN, whyNot) : void prefer(shown.packId ?? null))}>
                    <Icon name="check-mark" size={20} />
                    Use this version
                  </button>
                )}
                {gm && onPrefer && winning && entry.preferred && (
                  <button type="button" className="button-secondary" aria-busy={busy} onClick={() => void prefer(null)}>
                    <Icon name="back" size={20} />
                    Back to the stack order
                  </button>
                )}
              </ButtonGroup>
            </div>
            <ErrorToast message={problem} />
          </div>
        )}

        {formulas && (
          <div className="rules-browser__level" role="group" aria-label="Work out at level">
            <span className="label">At level</span>
            <span className="stepper">
              <PillStep sign="minus" label="Lower level" onClick={() => (level <= 1 ? blocked.explain("Can't go lower", 'Level 1 is the lowest.') : onLevel(level - 1))} />
              <span className="stepper__value" aria-live="polite">
                {level}
              </span>
              <PillStep sign="plus" label="Higher level" onClick={() => (level >= 99 ? blocked.explain("Can't go higher", 'Level 99 is the highest the app works out.') : onLevel(level + 1))} />
            </span>
          </div>
        )}
        {blocked.sheet}
        {editing &&
          (deleting ? (
            <div className="rules-browser__versions" role="group" aria-label={`Delete ${shown.name} from the homebrew`}>
              <p>
                Delete <strong>{shown.name}</strong> from this campaign’s homebrew?
                {otherVersion ? ` ${withTheStart(packName(otherVersion))} version applies again.` : ''} The log keeps a copy.
              </p>
              <div className="rules-browser__version-actions">
                <ButtonGroup>
                  {/* #1133 C, R3-35: the bin and the cancel at the left of their words. */}
                  <button type="button" className="button-secondary" aria-busy={busy} onClick={() => void remove()}>
                    <Icon name="delete" size={20} />
                    Delete
                  </button>
                  <button type="button" className="button-secondary button-secondary--small" aria-busy={busy} onClick={() => setDeleting(false)}>
                    <Icon name="cancel" size={20} />
                    Cancel
                  </button>
                </ButtonGroup>
              </div>
            </div>
          ) : (
            <div className="rules-browser__version-actions">
              <ButtonGroup>
                {/* #1133 C, R3-35: Edit takes the edit icon too (the list thought it had one), so the pair both have one. */}
                <button type="button" className="button-secondary" onClick={() => editing.onEdit(shown)}>
                  <Icon name="edit" size={20} />
                  {homebrewHere ? 'Edit' : 'Edit as homebrew'}
                </button>
                {homebrewHere && editing.onDelete && (
                  <button type="button" className="button-secondary button-secondary--small" onClick={() => setDeleting(true)}>
                    <Icon name="delete" size={20} />
                    Delete from homebrew
                  </button>
                )}
              </ButtonGroup>
            </div>
          ))}
        {problem && !entry.alsoIn.length && (
          <p className="form-error" role="alert">
            {problem}
          </p>
        )}
        {shown.kind === 'statBlock' ? (
          // A stat block is the shared part (December 5c), laid out as its pack says, as View shows it.
          <StatBlock
            shown={layOutStatBlock(shown.data, layoutOf(shown.packId), nameOf, gm || !Array.isArray(shown.data.gmOnly) ? [] : shown.data.gmOnly.map(String))}
            source={sourceLine(shown.data.source, shortName(shown.packId), nameOf, undefined, titlesOf(shown.packId))}
          />
        ) : (
          <>
            {notes.map((note) => (
              <p key={note} className="rules-browser__notes">
                <LinkedNote text={note} home={shown.packId ?? null} links={links} />
              </p>
            ))}
            {lines.length > 0 && <Lines lines={lines} tableOf={tableOf} links={links} home={shown.packId ?? null} />}
            {sourceLine(shown.data.source, shortName(shown.packId), nameOf, undefined, titlesOf(shown.packId)) && <p className="auth__meta">{sourceLine(shown.data.source, shortName(shown.packId), nameOf, undefined, titlesOf(shown.packId))}</p>}
          </>
        )}
      </article>
    </>
  );
}

/**
 * An entry's details as label and value lines (also the Pack tab's item sheet). Variant `kv` (the item sheet, Design
 * on #552): each line a kv row, the label at the left and the value at the right edge ("Slot", "hand"), as the sheet's
 * How many row; a nested group still sits under its label. A link in a value is the Link in text where `links` can open
 * it (`home`: the entry's own pack), else its label (#2071).
 */
export function Lines({ lines, kv = false, tableOf, links, home = null }: { lines: Line[]; kv?: boolean; tableOf?: TableOf; links?: LinkDetails | null; home?: string | null }) {
  return (
    <dl className={kv ? 'rules-browser__lines rules-browser__lines--kv' : 'rules-browser__lines'}>
      {lines.map((line, index) => (
        <div key={`${line.label}-${index}`} className={line.lines && line.label === 'Abilities' ? 'rules-browser__line rules-browser__line--heading' : 'rules-browser__line'}>
          <dt>{line.label}</dt>
          <dd>{line.lines ? <Lines lines={line.lines} tableOf={tableOf} links={links} home={home} /> : line.text ? <LineText text={line.text} tableOf={tableOf} links={links} home={home} /> : line.value && <LinkedNote text={line.value} home={home} links={links} />}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A line's rule text in blocks (a spell's notes, a class ability's note): its other words, then its blocks set out as
 * the book does (RuleText), a table it names by id drawn there from `tableOf` (pp-9).
 */
function LineText({ text, tableOf, links, home }: { text: NonNullable<Line['text']>; tableOf: TableOf | undefined; links: LinkDetails | null | undefined; home: string | null }) {
  return (
    <>
      {text.rest && (
        <p className="rules-browser__line-rest">
          <LinkedNote text={text.rest} home={home} links={links} />
        </p>
      )}
      <RuleText text={text.blocks} tableOf={tableOf} />
    </>
  );
}

// A campaign's setting rules on a screen of their own (a player's ⋯ → Setting rules): everything this person
// may see, from every pack the campaign uses, as the stack resolves it.
export function CampaignRules({
  db,
  campaign,
  level,
  backLabel,
  onBack,
}: {
  db: Db;
  campaign: OpenCampaign;
  /** The player's active character's level, for working out formulas. */
  level?: number;
  backLabel: string;
  onBack: () => void;
}) {
  const [loaded, setLoaded] = useState<{ entries: CampaignEntry[]; packs: CampaignPack[]; asOf?: string } | null | 'error'>(null);
  const userId = useLogUserId();

  useEffect(() => {
    let current = true;
    // The kept copy of the setting rules when there is one (perf fix 2a), through the device's store (2b).
    loadCampaignPacksAndEntries(db, userId, campaign.id).then(
      (rows) => {
        if (!current) return;
        // Only the entries in play, as the setting in play gates them, with the book's own fields (ap4-1, X3): worked
        // out once here, not on each render.
        setLoaded(rows ? { ...rows, entries: bookView(rows.packs, rows.entries) } : 'error');
      },
      () => current && setLoaded('error'),
    );
    return () => {
      current = false;
    };
  }, [db, userId, campaign.id]);

  return (
    <BookFacesScope.Provider value>
      <section className="rules-screen book-faces">
        <TopRow back={backLabel} onBack={onBack} />
        <h1 className="rules-screen__title">Setting rules</h1>
        <p className="auth__meta">{campaign.name}</p>
        {loaded === null && <p role="status">Opening…</p>}
        {loaded === 'error' && (
          <p className="form-error" role="alert">
            Couldn't load the setting rules. Check your connection and try again.
          </p>
        )}
        {loaded && loaded !== 'error' && loaded.asOf && (
          // Offline on the device's stored copy (ruled 2026-11-07, ⚑ 4 B): one quiet line, gone when online.
          <p className="auth__meta" role="status">
            {asOfWords(loaded.asOf)}
          </p>
        )}
        {loaded && loaded !== 'error' && <RulesBrowser entries={loaded.entries} stack={loaded.packs} gm={campaign.role === 'gm'} startLevel={level} />}
      </section>
    </BookFacesScope.Provider>
  );
}
