// A setting's group on the Optional rules list (docs/specs/setting-switches.md, C2 and C3, tickets #378 and #379; mockup
// december/57, frames 57-1 to 57-5, approved 2026-11-30), on the Rules tab and set-up step 3: the book's chapters, drawn from `settingChapters`' tree. Every
// word, line and count is the tree's; nothing is worked out here.
//   SettingGroup: the setting's name as a heading with its head line, the pack's presets, then a fold per chapter. In a
//     chapter every row sits one indent in; a fold of several optional rules has its own rows a step further, under its
//     name, so the rows after it read as outside it (sitting C of #459). A setting with
//     no choices says so in one line, its toolkit's row under it.
//   CoreRuleRow: a core rule, "Always on" in words where a switch would sit; only its ⓘ can be tapped (lb-11).
//   ToolkitRow: a GM toolkit part, the bare Switch beside its ⓘ (C6), which says the pack's words, then what Off does (#595). Off and in use, it says so as any article (#328).
//     Its switch's change taken, its row glows once, no toast (92-6, #1360).
//   A pick list: the built `PickListRow` under the core rule it limits, its line and its ⓘ (page 62, 62-1 and 62-3,
//     approved 2026-12-04; critique finding 2); with none of it allowed, the tree's Warning line (62-4, ds4-words). The Adventures: one fold after the last chapter, the built `PartRows`
//     as a supplement draws them, an adventure's own rules one indent in, at its row's edge (critique finding 6).
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { usedByWords } from '../modules/library/pieceUsers.ts';
import type { ChoiceRow, CoreRow, PickRow, SettingRow, SettingTree, ToolkitRow as Toolkit } from '../modules/library/settingChapters.ts';
import { pickAgainWords } from '../modules/library/goneChoices.ts';
import type { PickMember, SupplementItem } from '../modules/library/supplementList.ts';
import type { SupplementPart } from '../modules/library/supplementParts.ts';
import { Dialog } from './Dialog.tsx';
import { InfoButton, Switch, WarningLine } from './parts.tsx';
import { GroupToggle, PartRows, PickListRow, ROW_GLOW, RuleGroupTile, RuleThenOff, useRowGlow, type PickChange } from './ruleRows.tsx';
import { SectionHeading } from './SectionHeading.tsx';
import './settingGroup.css';

/** What a toolkit's ⓘ says off does, smaller, under the pack's own words (57-1, C6; #595, 134-1). */
export const TOOLKIT_OFF_WORDS = 'Off: these are offered nowhere. The core rule stays.';

/** What the pack says of a part, for an ⓘ: its line, its notes and its page; none where the pack has no words (134-3). */
const partWords = (part: SupplementPart | undefined): string[] => [part?.blurb, part?.notes, part?.source].filter((words) => words !== undefined);

/**
 * What a pick list's ⓘ says off does (critique finding 2 of page 62, taken 4 December): nobody new picks it (sp-11), a
 * character already made keeps it (pc-1) and the GM is told (sp-15).
 */
export const PICK_OFF_WORDS = 'Off: nobody new can pick it. A character who has it keeps it, and you are told.';

/** A pick list as its caller reads and saves it: its members, and the built row's handlers (`PickListRow`). */
export interface PickList {
  members: readonly PickMember[];
  onChange: PickChange;
  blocked?: string;
  onBlocked?: (why: string) => void;
}

/** A part's row: its name with its ⓘ (none when there is nothing to say), its line, and what stands at the right. */
function PartRow({ name, line, about, off, used = 0, glowing = false, children }: { name: string; line: string; about: readonly string[]; /** What Off does, last in the ⓘ. */ off?: string; used?: number; glowing?: boolean; children: ReactNode }) {
  const [info, setInfo] = useState(false);
  return (
    <div className={glowing ? `rule-row setting-group__row ${ROW_GLOW}` : 'rule-row setting-group__row'} role="group" aria-label={name}>
      <div className="rule-row__text">
        <span className="rule-row__name">
          {name}
          {(about.length > 0 || off) && <InfoButton label={name} onOpen={() => setInfo(true)} />}
        </span>
        <span className="rule-row__source">{line}</span>
        {used > 0 && (
          <span className="rule-row__used">
            <WarningLine>{usedByWords(used)}</WarningLine>
          </span>
        )}
      </div>
      <div className="rule-row__control rule-row__control--switch">{children}</div>
      {info && (
        <Dialog label={name} onClose={() => setInfo(false)}>
          <RuleThenOff about={about} off={off} />
        </Dialog>
      )}
    </div>
  );
}

/** The Adventures fold's key among the open folds: a chapter's is a group id or "category:…", never this. */
const ADVENTURES = 'the adventures';

function CoreRuleRow({ row }: { row: CoreRow }) {
  const { name } = row.part;
  return (
    <PartRow name={name} line={row.line} about={partWords(row.part)}>
      <span className="setting-group__always">
        <span className="visually-hidden">{name}: </span>
        {row.state}
      </span>
    </PartRow>
  );
}

// A switch tapped: no toast (page 92 part 2, 92-6; #1360); its row glows once when its switch and line change (the glow
// `PartRows`' rows use, which still light on the tap itself). A tap the caller refuses (a retired campaign) or fails to
// save changes nothing, so nothing glows.
function ToolkitRow({ row, used, onAllow }: { row: Toolkit; used: number; onAllow: (allowed: boolean) => void }) {
  const [glowing, glow] = useRowGlow();
  // What the last tap asked for, until the row shows it; a later tap replaces it.
  const asked = useRef<boolean | null>(null);
  const { on } = row;
  const { id } = row.part;
  useEffect(() => {
    if (asked.current !== on) return;
    asked.current = null;
    glow(id);
  }, [on, id, glow]);
  return (
    <PartRow name={row.part.name} line={row.line} about={partWords(row.part)} off={TOOLKIT_OFF_WORDS} used={row.on ? 0 : used} glowing={glowing !== null}>
      <Switch
        bare
        label={row.part.name}
        on={row.on}
        onChange={(allowed) => {
          asked.current = allowed;
          onAllow(allowed);
        }}
      />
    </PartRow>
  );
}

export function SettingGroup({
  title,
  tree,
  ownTile = false,
  startOpen = false,
  phone = false,
  ruleRow,
  pickList,
  adventureRule,
  onAllowPart,
  partUsers,
  top,
  gone,
}: {
  title: string;
  tree: SettingTree;
  /** Its rows on a tile of its own under the heading (New campaign's step 3, #2525); without it the caller's tile holds both. */
  ownTile?: boolean;
  /** The first chapter open from the start, and the Adventures: set-up (57-3, 62-3). */
  startOpen?: boolean;
  /** A chapter's line in its phone form, one line at 375 px ("3 off", Q-crit-2). */
  phone?: boolean;
  /** An optional rule or a pick-one, as `RuleRow` draws it in a chapter. */
  ruleRow: (row: ChoiceRow) => ReactNode;
  /** A pick list's members and handlers; its row draws nothing without them. */
  pickList?: (row: PickRow) => PickList | null;
  /** An adventure's own rule, "From <adventure>", as a supplement's (56-3). */
  adventureRule: (item: Extract<SupplementItem, { kind: 'rule' }>) => ReactNode;
  /** A toolkit part allowed or not: the caller saves it. */
  onAllowPart: (part: SupplementPart, allowed: boolean) => void;
  /** The characters holding something from a toolkit part, by name; none on set-up. */
  partUsers?: (part: SupplementPart) => readonly string[];
  /** Under the head: the pack's presets (`RulePresets`). */
  top?: ReactNode;
  /** The rules whose stored choice the pack no longer has, by id (#2634; 134-4): each fold with one says "1 to pick again". */
  gone?: ReadonlySet<string>;
}) {
  const id = useId();
  const [open, setOpen] = useState<readonly string[]>(() => (startOpen ? [...tree.chapters.slice(0, 1).map((chapter) => chapter.key), ADVENTURES] : []));
  const toggle = (key: string) => () => setOpen((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  const againIn = (rows: readonly SettingRow[]) =>
    pickAgainWords(rows.flatMap((row) => (row.kind === 'fold' ? row.rows : row.kind === 'rule' || row.kind === 'pickOne' ? [row] : [])).map((row) => row.rule), gone);
  const drawn = (chapter: string) => (row: SettingRow): ReactNode => {
    switch (row.kind) {
      case 'core':
        return <CoreRuleRow key={`part:${row.part.id}`} row={row} />;
      case 'toolkit':
        return <ToolkitRow key={`part:${row.part.id}`} row={row} used={partUsers?.(row.part).length ?? 0} onAllow={(allowed) => onAllowPart(row.part, allowed)} />;
      case 'rule':
      case 'pickOne':
        return ruleRow(row);
      case 'pick': {
        const list = pickList?.(row);
        return list && <PickListRow key={`pick:${row.group.id}`} name={row.group.name} line={row.line} about={partWords(row.core)} off={PICK_OFF_WORDS} nobody={row.nobody} {...list} />;
      }
      case 'fold': {
        const key = `${chapter}/${row.key}`;
        const isOpen = open.includes(key);
        return (
          <div key={`fold:${row.key}`} className="supplement__topic" role="group" aria-label={`${row.name}, ${row.count}`}>
            <GroupToggle topic name={row.name} count={row.count} open={isOpen} onToggle={toggle(key)} again={againIn(row.rows)} />
            {isOpen && row.rows.map(ruleRow)}
          </div>
        );
      }
    }
  };
  const body = (
    <>
      {tree.noChoices && <p className="setting-group__none">{tree.noChoices}</p>}
      {tree.loose.map(drawn(''))}
      {tree.chapters.map((chapter) => (
        <div key={chapter.key} className="supplement__kind" role="group" aria-label={chapter.name}>
          <GroupToggle name={chapter.name} count={phone ? chapter.shortCount : chapter.count} open={open.includes(chapter.key)} onToggle={toggle(chapter.key)} again={againIn(chapter.rows)} />
          {open.includes(chapter.key) && <div className="supplement__rows">{chapter.rows.map(drawn(chapter.key))}</div>}
        </div>
      ))}
      {tree.adventures && (
        <div className="supplement__kind">
          <GroupToggle name="Adventures" count={tree.adventures.count} open={open.includes(ADVENTURES)} onToggle={toggle(ADVENTURES)} again={pickAgainWords(tree.adventures.rows.flatMap((r) => (r.allowed ? r.rules.map((item) => item.rule) : [])), gone)} />
          {open.includes(ADVENTURES) && <PartRows rows={tree.adventures.rows} onAllow={onAllowPart} users={partUsers} ruleRow={adventureRule} />}
        </div>
      )}
    </>
  );
  // Every rule of it asked elsewhere, and nothing else to set: its heading alone.
  const empty = !tree.noChoices && !tree.adventures && tree.loose.length === 0 && tree.chapters.length === 0;
  return (
    <section className="rule-group supplement setting-group" aria-labelledby={id}>
      <div className="supplement__head">
        <SectionHeading level={2} id={id}>
          {title}
        </SectionHeading>
        <p className="supplement__line">{tree.head}</p>
      </div>
      {top}
      {empty ? null : ownTile ? (
        <RuleGroupTile>
          <div className="setting-group">{body}</div>
        </RuleGroupTile>
      ) : (
        body
      )}
    </section>
  );
}
