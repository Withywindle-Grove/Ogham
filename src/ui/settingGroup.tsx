// A setting's group on the Optional rules list (docs/specs/setting-switches.md, C2 and C3, tickets #378 and #379; mockup
// december/57, frames 57-1 to 57-5, approved 2026-11-30), on the Rules tab and set-up step 3: the book's chapters, drawn from `settingChapters`' tree. Every
// word, line and count is the tree's; nothing is worked out here.
//   SettingGroup: the setting's name as a heading with its head line, the pack's presets, then a fold per chapter. In a
//     chapter every row sits one indent in; a fold of several optional rules has its own rows a step further, under its
//     name, so the rows after it read as outside it (sitting C of #459). A setting with
//     no choices says so in one line, its toolkit's row under it.
//   CoreRuleRow: a core rule, "Always on" in words where a switch would sit; only its ⓘ can be tapped (lb-11).
//   ToolkitRow: a GM toolkit part, the bare Switch beside its ⓘ (C6). Off and in use, it says so as any article (#328).
import { useId, useState, type ReactNode } from 'react';
import { usedByWords } from '../modules/library/pieceUsers.ts';
import type { ChoiceRow, CoreRow, SettingRow, SettingTree, ToolkitRow as Toolkit } from '../modules/library/settingChapters.ts';
import type { SupplementPart } from '../modules/library/supplementParts.ts';
import { Dialog } from './Dialog.tsx';
import { InfoButton, Switch, WarningLine } from './parts.tsx';
import { GroupToggle } from './ruleRows.tsx';
import './settingGroup.css';

/** What a toolkit's ⓘ says (57-1, C6). */
export const TOOLKIT_OFF_WORDS = 'Off, these are offered nowhere; the core rule stays.';

/** A part's row: its name with its ⓘ (none when there is nothing to say), its line, and what stands at the right. */
function PartRow({ name, line, about, used = 0, children }: { name: string; line: string; about: readonly string[]; used?: number; children: ReactNode }) {
  const [info, setInfo] = useState(false);
  return (
    <div className="rule-row setting-group__row" role="group" aria-label={name}>
      <div className="rule-row__text">
        <span className="rule-row__name">
          {name}
          {about.length > 0 && <InfoButton label={name} onOpen={() => setInfo(true)} />}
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
          {about.map((words) => (
            <p key={words} className="rule-sheet__about">
              {words}
            </p>
          ))}
        </Dialog>
      )}
    </div>
  );
}

function CoreRuleRow({ row }: { row: CoreRow }) {
  const { name, blurb, notes, source } = row.part;
  return (
    <PartRow name={name} line={row.line} about={[blurb, notes, source].filter((words) => words !== undefined)}>
      <span className="setting-group__always">
        <span className="visually-hidden">{name}: </span>
        {row.state}
      </span>
    </PartRow>
  );
}

function ToolkitRow({ row, used, onAllow }: { row: Toolkit; used: number; onAllow: (allowed: boolean) => void }) {
  return (
    <PartRow name={row.part.name} line={row.line} about={[TOOLKIT_OFF_WORDS]} used={row.on ? 0 : used}>
      <Switch bare label={row.part.name} on={row.on} onChange={onAllow} />
    </PartRow>
  );
}

export function SettingGroup({
  title,
  tree,
  startOpen = false,
  ruleRow,
  onAllowPart,
  partUsers,
  top,
}: {
  title: string;
  tree: SettingTree;
  /** The first chapter open from the start: set-up (57-3). */
  startOpen?: boolean;
  /** An optional rule or a pick-one, as `RuleRow` draws it in a chapter. */
  ruleRow: (row: ChoiceRow) => ReactNode;
  /** A toolkit part allowed or not: the caller saves it. */
  onAllowPart: (part: SupplementPart, allowed: boolean) => void;
  /** The characters holding something from a toolkit part, by name; none on set-up. */
  partUsers?: (part: SupplementPart) => readonly string[];
  /** Under the head: the pack's presets (`RulePresets`). */
  top?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState<readonly string[]>(() => (startOpen ? tree.chapters.slice(0, 1).map((chapter) => chapter.key) : []));
  const toggle = (key: string) => () => setOpen((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  const drawn = (chapter: string) => (row: SettingRow): ReactNode => {
    switch (row.kind) {
      case 'core':
        return <CoreRuleRow key={`part:${row.part.id}`} row={row} />;
      case 'toolkit':
        return <ToolkitRow key={`part:${row.part.id}`} row={row} used={partUsers?.(row.part).length ?? 0} onAllow={(allowed) => onAllowPart(row.part, allowed)} />;
      case 'rule':
      case 'pickOne':
        return ruleRow(row);
      case 'fold': {
        const key = `${chapter}/${row.key}`;
        const isOpen = open.includes(key);
        return (
          <div key={`fold:${row.key}`} className="supplement__topic" role="group" aria-label={`${row.name}, ${row.count}`}>
            <GroupToggle topic name={row.name} count={row.count} open={isOpen} onToggle={toggle(key)} />
            {isOpen && row.rows.map(ruleRow)}
          </div>
        );
      }
    }
  };
  return (
    <section className="rule-group supplement setting-group" aria-labelledby={id}>
      <div className="supplement__head">
        <h2 id={id} className="rule-group__heading rule-group__title">
          {title}
        </h2>
        <p className="supplement__line">{tree.head}</p>
      </div>
      {top}
      {tree.noChoices && <p className="setting-group__none">{tree.noChoices}</p>}
      {tree.loose.map(drawn(''))}
      {tree.chapters.map((chapter) => (
        <div key={chapter.key} className="supplement__kind" role="group" aria-label={chapter.name}>
          <GroupToggle name={chapter.name} count={chapter.count} open={open.includes(chapter.key)} onToggle={toggle(chapter.key)} />
          {open.includes(chapter.key) && <div className="supplement__rows">{chapter.rows.map(drawn(chapter.key))}</div>}
        </div>
      ))}
    </section>
  );
}
