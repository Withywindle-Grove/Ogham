import { useEffect, useState } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import {
  deleteField,
  FIELD_TYPE_LABELS,
  loadFieldDefinitions,
  loadUsedFieldKeys,
  reorderFields,
  updateField,
  type FieldDefinition,
} from '../modules/characters/fields.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { registry } from './services.ts';
import './FieldsEditor.css';
import { useLogVersion } from './campaignLog.tsx';
import { moved, SortableList } from '../ui/SortableList.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { sayFailed } from '../ui/onScreen.ts';
import { tappedButton } from '../ui/refusal.tsx';
import { InfoButton } from '../ui/parts.tsx';
import { Icon } from '../ui/icons.tsx';
import { FieldForm } from './FieldForm.tsx';

/**
 * The explainer words, each behind an ⓘ (#1133 c; Francis's pick of 2026-12-19): `about` in the heading's ⓘ before how
 * to move a field (R4-20); `empty` beside + Add a field (R4-21); `hidden` beside Hidden fields (R4-22).
 */
export const FIELDS_WORDS = {
  about: 'Every character in this campaign has these. Players fill them in when they make a character.',
  move: 'Hold a field about half a second, then drag it.',
  empty: 'Add the things your setting tracks, like abilities, a class or an oath.',
  hidden: 'Not shown to players. Characters keep their values.',
} as const;

// GM: Campaign → Rules → Rules for this campaign → Character fields (a collapsible group there, ruled 2026-10-28,
// N20). Add, edit, reorder, hide, or delete fields nobody has filled in.
export function FieldsEditor({
  db,
  user,
  campaign,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  /** A field was added, changed or removed (so the group's count follows). */
  onChanged?: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  const [fields, setFields] = useState<FieldDefinition[] | null | 'error'>(null);
  const [used, setUsed] = useState<Set<string>>(new Set());
  const [version, setVersion] = useState(0);
  const logVersion = useLogVersion();
  const [editing, setEditing] = useState<FieldDefinition | 'new' | null>(null);
  // A save says itself in the quiet "Saved" beside the screen's heading (`onChanged`; page 92 part 2, ⚑ 11; review
  // Important 4): no toast. A refusal is the pop-up from the tapped button, else the error toast (table 92-T).
  const reload = (changed = false) => {
    setVersion((v) => v + 1);
    if (changed) onChanged?.();
  };

  useEffect(() => {
    let current = true;
    Promise.all([loadFieldDefinitions(db, campaign.id), loadUsedFieldKeys(db, campaign.id)]).then(
      ([found, keys]) => {
        if (!current) return;
        setFields(found ?? 'error');
        setUsed(keys ?? new Set());
      },
      () => current && setFields('error'),
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, version, logVersion]);

  const list = Array.isArray(fields) ? fields : [];
  const shown = list.filter((f) => !f.hidden);
  const hidden = list.filter((f) => f.hidden);
  const groups = [...new Set(list.map((f) => f.group).filter(Boolean))];

  async function run(work: () => Promise<{ ok: boolean; message?: string }>) {
    const button = tappedButton();
    const result = await work();
    if (result.ok) reload(true);
    else sayFailed(blocked.explain, toast, result.message ?? 'Something went wrong. Please try again.', button);
  }

  // Hold a field to move it (ruled 2026-10-25, replacing ↑↓): the shown fields in their new order, hidden ones after.
  function moveShown(from: number, to: number) {
    const order = moved(shown, from, to);
    const ids = [...order, ...list.filter((f) => !order.includes(f))].map((f) => f.id);
    void run(() => runCommand(registry, db, user, reorderFields, { campaignId: campaign.id, ids }));
  }

  const hide = (field: FieldDefinition, hiddenNow: boolean) =>
    void run(() => runCommand(registry, db, user, updateField, { field, changes: { hidden: hiddenNow } }));

  const remove = (field: FieldDefinition) =>
    void run(() => runCommand(registry, db, user, deleteField, { field }));

  return (
    <div className="fields">
      <div className="fields__head">
        {/* Setting rules → the homebrew's "Edit character fields" brings the GM here. */}
        {/* The group's toggle names it ("Character fields"), so no heading here. "Hold to move" lives behind an ⓘ
            (ruled 2026-10-25: reorderable lists explain it there). */}
        {/* #1133 c, R4-20: the line moved into the ⓘ that held "Hold to move". */}
        <div className="campaign-fields__label">
          <InfoButton label="character fields" onOpen={() => blocked.explain('Character fields', `${FIELDS_WORDS.about} ${FIELDS_WORDS.move}`, tappedButton())} />
        </div>
      </div>
      {fields === null && <p role="status">Opening…</p>}
      {fields === 'error' && (
        <>
          <p className="form-error" role="alert">
            Couldn't load the fields. Check your connection and try again.
          </p>
          <button type="button" className="button-secondary" onClick={() => reload()}>
            Try again
          </button>
        </>
      )}
      {Array.isArray(fields) && shown.length === 0 && editing === null && (
        <p className="gm__meta">No fields yet.</p>
      )}

      {blocked.sheet}
      {shown.length > 0 && (
        <>
        <SortableList
          items={shown.map((f) => ({ key: f.id, label: f.label, field: f }))}
          label="Character fields"
          blocked={editing !== null}
          onBlocked={() => blocked.explain("Can't move fields now", 'A field is open for editing. Save or cancel it, then move the fields.')}
          onMove={moveShown}
          render={({ field }) =>
            editing !== 'new' && editing?.id === field.id ? (
              <div className="fields__row">
                <FieldForm
                  db={db}
                  user={user}
                  campaign={campaign}
                  field={field}
                  groups={groups}
                  onDone={(message) => {
                    setEditing(null);
                    if (message) reload(true);
                  }}
                />
              </div>
            ) : (
              <div className="fields__row gm__row">
                {/* Tapping the row opens the field, as Edit does (ruled 2026-10-26). */}
                <button type="button" className="gm__row-main fields__open" onClick={() => setEditing(field)}>
                  <span className="gm__row-name">{field.label}</span>
                  <span className="gm__meta">{describeField(field)}</span>
                </button>
                <span className="gm__actions">
                  <button type="button" className="button-secondary button-secondary--small" aria-label={`Edit ${field.label}`} onClick={() => setEditing(field)}>
                    <Icon name="edit" size={20} />
                    Edit
                  </button>
                  <button type="button" className="button-secondary button-secondary--small" aria-label={`Hide ${field.label}`} onClick={() => hide(field, true)}>
                    <Icon name="eye-shut" size={20} />
                    Hide
                  </button>
                  {!used.has(field.key) && (
                    <button type="button" className="button-secondary button-secondary--small" aria-label={`Delete ${field.label}`} onClick={() => remove(field)}>
                      <Icon name="delete" size={20} />
                      Delete
                    </button>
                  )}
                </span>
              </div>
            )
          }
        />
        </>
      )}

      {editing === 'new' ? (
        <FieldForm
          db={db}
          user={user}
          campaign={campaign}
          groups={groups}
          onDone={(message) => {
            setEditing(null);
            if (message) reload(true);
          }}
        />
      ) : (
        Array.isArray(fields) && (
          // #1133 c, R4-21: with no field yet, what to add opens from the ⓘ beside + Add a field.
          <div className="fields__add-row">
            <button type="button" className="picker__new" onClick={() => setEditing('new')}>
              + Add a field
            </button>
            {shown.length === 0 && <InfoButton label="adding a field" onOpen={() => blocked.explain('Add a field', FIELDS_WORDS.empty, tappedButton())} />}
          </div>
        )
      )}

      {hidden.length > 0 && (
        // The ⓘ stands beside the fold, never inside its summary: a tap there would also open or close it (review of
        // PR 1446, nit 6).
        <div className="fields__hidden">
        <InfoButton label="hidden fields" onOpen={() => blocked.explain('Hidden fields', FIELDS_WORDS.hidden, tappedButton())} />
        <details className="archived">
          <summary className="archived__summary">Hidden fields ({hidden.length})</summary>
          <ul className="gm__list">
            {hidden.map((field) => (
              <li key={field.id} className="gm__row">
                <span className="gm__row-main">
                  <span className="gm__row-name">{field.label}</span>
                  <span className="gm__meta">{describeField(field)}</span>
                </span>
                <span className="gm__actions">
                  <button type="button" className="button-secondary button-secondary--small" aria-label={`Show ${field.label}`} onClick={() => hide(field, false)}>
                    <Icon name="eye" size={20} />
                    Show
                  </button>
                  {!used.has(field.key) && (
                    <button type="button" className="button-secondary button-secondary--small" aria-label={`Delete ${field.label}`} onClick={() => remove(field)}>
                      <Icon name="delete" size={20} />
                      Delete
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </details>
        </div>
      )}
    </div>
  );
}

/** "List: Lantern Warden, Reedblade · Abilities · on the card · required" (not every field is optional; M4b gate). */
export function describeField(field: FieldDefinition): string {
  const type = field.type === 'list' ? `List: ${field.choices.join(', ')}` : FIELD_TYPE_LABELS[field.type];
  return [type, field.group, field.showOnCard ? 'on the card' : '', field.required ? 'required' : ''].filter(Boolean).join(', ');
}
