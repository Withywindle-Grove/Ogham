import { useMemo, useState, type ChangeEvent } from 'react';
import type { LibraryPack } from '../modules/library/library.ts';
import type { Choices, OptionalRule } from '../modules/library/options.ts';
import { ruleWordsOf } from '../modules/library/ruleWords.ts';
import type { Adding } from './LoadQuestion.tsx';
import { OptionalRules } from './OptionalRules.tsx';
import { wholeCounts } from './SettingRulesPack.tsx';
import { ErrorToast } from '../ui/ToastHost.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import './SettingRules.css';

/** Setting rules being added that have optional rules: they're picked first. imported: just put in the library. */
export interface Choosing extends Adding {
  options: OptionalRule[];
  choices: Choices;
}

// Campaign → Setting rules → "Add more setting rules": from your library (an inline list with Add), or by
// importing a file (previewed first, by Setting rules).
export function SettingRulesAdd({
  notYetAttached,
  busy,
  onAdd,
  onFile,
}: {
  /** The GM's library packs this campaign doesn't use yet. */
  notYetAttached: LibraryPack[];
  busy: boolean;
  onAdd: (pack: LibraryPack) => void;
  onFile: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="setting-rules__add">
      {/* #1133 C, R4-18 (Francis, 2026-12-19: "take your advice"): where they come from and where they sit, behind the ⓘ
          beside the heading. */}
      <div className="setting-rules__label-info">
        <SectionHeading level={3}>Add more setting rules</SectionHeading>
        <InfoWords title="Add more setting rules" words="From your library, or import a JSON or Markdown file. Newer additions sit on top, under any homebrew." />
      </div>
      {adding ? (
        notYetAttached.length === 0 ? (
          <p className="gm__meta">Everything in your library is already in this campaign.</p>
        ) : (
          <ul className="setting-rules__library tile-surface">
            {notYetAttached.map((pack) => (
              <li key={pack.id} className="setting-rules__library-row">
                <span className="setting-rules__library-text">
                  <span className="setting-rules__name">{pack.name}</span>
                  <span className="gm__meta">{wholeCounts(pack.counts)}</span>
                </span>
                <button type="button" className="button-secondary" aria-label={`Add ${pack.name} to this campaign`} aria-busy={busy} onClick={() => onAdd(pack)}>
                  Add
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
      <div className="setting-rules__actions">
        <ButtonGroup className="setting-rules__foot">
          <button type="button" className="button-secondary" onClick={() => setAdding(!adding)} aria-expanded={adding}>
            From your library
          </button>
          <label className="button-secondary setting-rules__file-button">
            Import a file
            <input
              className="setting-rules__file"
              type="file"
              // No "accept" list: on an iPhone, files from Google Drive can show greyed out with one (M4b gate); the import reads and checks the file.
              onChange={onFile}
            />
          </label>
        </ButtonGroup>
      </div>
    </div>
  );
}

/** The optional rules of setting rules being added, every one open (even those locked once in the campaign). */
export function ChooseOptions({
  choosing,
  busy,
  problem,
  onChange,
  onAdd,
  onCancel,
}: {
  choosing: Pick<Choosing, 'packId' | 'name' | 'options' | 'choices' | 'imported' | 'entries'>;
  busy: boolean;
  problem: string | null;
  onChange: (choices: Choices) => void;
  onAdd: () => void;
  onCancel: () => void;
}) {
  const { packId, entries, options } = choosing;
  // The book's words of its own rules; one that names a rule of another pack shows once the two are in the campaign.
  const words = useMemo(() => ruleWordsOf([{ packId, entries, rules: options }], () => undefined).get(packId), [packId, entries, options]);
  return (
    <div className="setting-rules setting-rules--page">
      <SectionHeading level={3}>Optional rules for {choosing.name}</SectionHeading>
      <OptionalRules options={choosing.options} choices={choosing.choices} packName={choosing.name} words={words} onChange={onChange} />
      <ErrorToast message={problem} />
      <div className="setting-rules__actions">
        <ButtonGroup className="setting-rules__foot">
          <button type="button" className="button-secondary" aria-busy={busy} onClick={onCancel}>
            <Icon name="cancel" size={20} />
            Cancel
          </button>
          <button type="button" className="button-secondary" aria-busy={busy} onClick={onAdd}>
            {/* #1133 C, R3-29: the plus and the cancel at the left of their words. */}
            <Icon name="plus" size={20} />
            Add to this campaign
          </button>
        </ButtonGroup>
      </div>
    </div>
  );
}
