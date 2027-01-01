// A character field's form (split from FieldsEditor.tsx, #1133 c): its name, its type, a list's choices, its category
// and whether it shows on the character card. Adds a field, or saves one that is open for editing.
import { useId, useState, type FormEvent } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { cleanChoices, createField, FIELD_TYPE_LABELS, FIELD_TYPES, updateField, type FieldDefinition, type FieldType } from '../modules/characters/fields.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { registry } from './services.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { sayFailed } from '../ui/onScreen.ts';
import { tappedButton } from '../ui/refusal.tsx';
import { InfoButton, Switch } from '../ui/parts.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
/** The Type's ⓘ (#1133 c, R4-23, R4-24; Francis's pick of 2026-12-19): why a made field's type stays, what a number holds. */
export const FIELD_FORM_WORDS = {
  typeFixed: "Can't be changed; hide this field and add a new one instead.",
  numbers: 'Whole numbers; negatives are fine.',
} as const;

/** The category picker's "New category…" choice (never a category name: it can't be typed in 40 letters as-is). */
const NEW_GROUP = '\0new';

export function FieldForm({
  db,
  user,
  campaign,
  field,
  groups,
  onDone,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  field?: FieldDefinition;
  groups: string[];
  onDone: (message?: string) => void;
}) {
  const id = useId();
  const [label, setLabel] = useState(field?.label ?? '');
  const [type, setType] = useState<FieldType>(field?.type ?? 'text');
  const [choices, setChoices] = useState(field?.choices.join('\n') ?? '');
  const [group, setGroup] = useState(field?.group ?? '');
  const [newGroup, setNewGroup] = useState(false);
  const [onCard, setOnCard] = useState(field?.showOnCard ?? false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const blocked = useBlockedSheet();
  const typeWords = [field ? FIELD_FORM_WORDS.typeFixed : '', (field ? field.type : type) === 'number' ? FIELD_FORM_WORDS.numbers : ''].filter(Boolean);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const button = tappedButton();
    setBusy(true);
    const list = cleanChoices(choices);
    const result = field
      ? await runCommand(registry, db, user, updateField, {
          field,
          changes: { label, group, showOnCard: onCard, ...(field.type === 'list' ? { choices: list } : {}) },
        })
      : await runCommand(registry, db, user, createField, {
          campaignId: campaign.id,
          label,
          type,
          choices: list,
          group,
          showOnCard: onCard,
        });
    setBusy(false);
    if (result.ok) onDone(field ? `${label.trim()} was saved.` : `${label.trim()} was added.`);
    else sayFailed(blocked.explain, toast, result.message, button);
  }

  return (
    <form className="fields__form" onSubmit={(event) => void save(event)} noValidate>
      <p className="gm__row-name">{field ? `Edit ${field.label}` : 'New field'}</p>
      <div className="field">
        <label className="label" htmlFor={`${id}-label`}>
          Name
        </label>
        <input
          id={`${id}-label`}
          className="field__input"
          type="text"
          autoComplete="off"
          maxLength={60}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
      </div>
      <div className="field">
        <span className="fields__label-row">
          <label className="label" htmlFor={`${id}-type`}>
            Type
          </label>
          {typeWords.length > 0 && <InfoButton label="the type" onOpen={() => blocked.explain('Type', typeWords.join(' '), tappedButton())} />}
        </span>
        {field ? (
          <p id={`${id}-type`} className="gm__meta">
            {FIELD_TYPE_LABELS[field.type]}
          </p>
        ) : (
          <select
            id={`${id}-type`}
            className="field__input field__input--short-select"
            value={type}
            onChange={(event) => setType(event.target.value as FieldType)}
          >
            {FIELD_TYPES.map((t) => (
              <option key={t} value={t}>
                {FIELD_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        )}
      </div>
      {(field ? field.type : type) === 'list' && (
        <div className="field">
          <label className="label" htmlFor={`${id}-choices`}>
            Choices, one per line
          </label>
          <textarea
            id={`${id}-choices`}
            className="field__input field__textarea"
            rows={4}
            value={choices}
            onChange={(event) => setChoices(event.target.value)}
          />
        </div>
      )}
      <div className="field">
        <label className="label" htmlFor={`${id}-group`}>
          Category (optional)
        </label>
        {/* Picked from the categories in use, or "New category…" to type one (ruled 2026-10-26): no typos. */}
        <select
          id={`${id}-group`}
          className="field__input"
          value={newGroup ? NEW_GROUP : group}
          onChange={(event) => {
            const picked = event.target.value;
            setNewGroup(picked === NEW_GROUP);
            setGroup(picked === NEW_GROUP ? '' : picked);
          }}
        >
          <option value="">No category</option>
          {groups.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
          <option value={NEW_GROUP}>New category…</option>
        </select>
      </div>
      {newGroup && (
        <div className="field">
          <label className="label" htmlFor={`${id}-new-group`}>
            New category
          </label>
          <input
            id={`${id}-new-group`}
            className="field__input"
            type="text"
            autoComplete="off"
            maxLength={40}
            value={group}
            onChange={(event) => setGroup(event.target.value)}
          />
        </div>
      )}
      <div className="fields__on-card">
        <Switch label="Show on the character card" on={onCard} onChange={setOnCard} />
      </div>
      {blocked.sheet}
      <ButtonGroup className="fields__form-foot">
        <button type="button" className="button-secondary" aria-busy={busy} onClick={() => onDone()}>
          <Icon name="cancel" size={20} />
          Cancel
        </button>
        <button type="submit" className="button-primary" aria-busy={busy}>
          <Icon name={field ? 'check-mark' : 'plus'} size={20} />
          {busy ? 'Saving…' : field ? 'Save' : 'Add field'}
        </button>
      </ButtonGroup>
    </form>
  );
}
