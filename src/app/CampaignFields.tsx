import { useId, useState, type ReactNode } from 'react';
import { readFieldInput, type FieldDefinition, type FieldInputs } from '../modules/characters/fields.ts';
import { traitRowName, type TraitList } from '../modules/characters/traitLists.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { ButtonRow, InfoButton, Switch, TypedStepper } from '../ui/parts.tsx';
import { useRefusal } from '../ui/refusal.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { SmallName } from '../ui/SmallName.tsx';

/** What a field can say beside its input: an ⓘ explanation (≤ 3 sentences) and a one-line hint under it. */
export interface FieldHelp {
  about?: string;
  hint?: string;
}

// A choice becomes a button row only when every option fits one row at Standard text size (ruled 2026-10-25,
// clarifying M4 gate 7): here, three or fewer short options; otherwise it stays a list.
const fitsOneRow = (choices: readonly string[]) => choices.length <= 3 && choices.every((c) => c.length <= 10);

export function CampaignFields({
  fields,
  inputs,
  onField,
  help = {},
  hide = () => false,
  traitLists = [],
  tiles,
}: {
  fields: FieldDefinition[];
  inputs: FieldInputs;
  onField: (key: string, value: string | boolean) => void;
  /** Explanations and hints by field key (guided creation, A5). */
  help?: Record<string, FieldHelp>;
  /** Fields not asked here (guided creation hides what the setting fills in, A5). */
  hide?: (field: FieldDefinition) => boolean;
  /** The setting's trait lists: a list field fed by one (`from`) offers its entries; without the list, free text. */
  traitLists?: TraitList[];
  /**
   * Creation's Who they are (106-3): each field in a raised tile, two in a row on a tablet, and `second` right after the
   * first. A group with the `step`'s own name has no heading, so it goes first: no other group's heading stands over it.
   */
  tiles?: { step: string; second: ReactNode };
}) {
  const shown = fields.filter((f) => !f.hidden && !hide(f));
  if (shown.length === 0) return tiles ? <div className="who-pair">{tiles.second}</div> : null;
  const groups: { name: string; fields: FieldDefinition[] }[] = [];
  for (const field of shown) {
    const group = groups.find((g) => g.name === field.group);
    if (group) group.fields.push(field);
    else groups.push({ name: field.group, fields: [field] });
  }
  const input = (field: FieldDefinition) => (
    <FieldInput key={field.id} field={field} value={inputs[field.key]} help={help[field.key]} list={field.from ? (traitLists.find((l) => l.id === field.from) ?? null) : null} onChange={(v) => onField(field.key, v)} tile={!!tiles} />
  );
  if (tiles) {
    const headed = (name: string) => name !== '' && name !== tiles.step;
    return [...groups.filter((g) => !headed(g.name)), ...groups.filter((g) => headed(g.name))].map((group, at) => (
      <TileGroup key={group.name || '(none)'} name={group.name} heading={headed(group.name)}>
        {group.fields.slice(0, 1).map(input)}
        {at === 0 && tiles.second}
        {group.fields.slice(1).map(input)}
      </TileGroup>
    ));
  }
  return (
    <>
      {groups.map((group) => (
        <fieldset key={group.name || '(none)'} className="campaign-fields">
          {group.name && <legend className="campaign-fields__legend">{group.name}</legend>}
          {group.fields.map(input)}
        </fieldset>
      ))}
    </>
  );
}

/** One group's tiles, under its section heading when it shows one. */
function TileGroup({ name, heading, children }: { name: string; heading: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" {...(heading ? { 'aria-labelledby': id } : name ? { 'aria-label': name } : {})}>
      {heading && (
        <SectionHeading level={2} id={id}>
          {name}
        </SectionHeading>
      )}
      <div className="who-pair">{children}</div>
    </div>
  );
}

function FieldInput({
  field,
  value,
  help,
  list,
  onChange,
  tile = false,
}: {
  field: FieldDefinition;
  value: string | boolean | undefined;
  help?: FieldHelp;
  /** The trait list this field offers (M5b step 0b); null when it has none, or the setting lacks it (free text then). */
  list: TraitList | null;
  onChange: (value: string | boolean) => void;
  /** In a raised tile, its label the shared small name (creation's Who they are). */
  tile?: boolean;
}) {
  const id = `campaign-field-${field.key}`;
  const [open, setOpen] = useState(false);
  const name = tile ? <SmallName>{field.label}</SmallName> : field.label;
  if (field.type === 'checkbox') {
    const toggle = <Switch label={tile ? name : <span className="label">{name}</span>} on={value === true} onChange={onChange} />;
    return tile ? <div className="who-tile tile-surface">{toggle}</div> : toggle;
  }
  const text = typeof value === 'string' ? value : '';
  // A list fed by a trait list: its entries (the value is the entry's id); without the list, typed like text.
  const choices = list ? list.entries.map((e) => ({ value: e.id, label: traitRowName(list, e) })) : field.choices.map((c) => ({ value: c, label: c }));
  const asList = field.type === 'list' && (!field.from || !!list);
  const asRow = asList && fitsOneRow(choices.map((c) => c.label));
  const label = (
    <span className="campaign-fields__label">
      {asRow ? (
        <span className={tile ? undefined : 'label'} id={`${id}-label`}>
          {name}
        </span>
      ) : (
        <label className={tile ? undefined : 'label'} htmlFor={id}>
          {name}
        </label>
      )}
      {help?.about && <InfoButton label={field.label} onOpen={() => setOpen(true)} />}
    </span>
  );
  return (
    <div className={tile ? 'who-tile tile-surface' : 'field'}>
      {label}
      {asRow ? (
        <ButtonRow label={field.label} options={choices} value={text || null} onChange={onChange} />
      ) : asList ? (
        <select id={id} className="field__input" value={text} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose…</option>
          {/* A value the list doesn't have (typed before the list existed) stays as it is, shown as typed. */}
          {text && !choices.some((c) => c.value === text) && <option value={text}>{text}</option>}
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      ) : field.type === 'longtext' ? (
        <textarea id={id} className="field__input field__textarea" rows={3} value={text} onChange={(event) => onChange(event.target.value)} />
      ) : field.type === 'number' ? (
        <NumberInput id={id} field={field} text={text} describedBy={help?.hint ? `${id}-hint` : undefined} onChange={onChange} />
      ) : (
        <input id={id} className="field__input" type="text" autoComplete="off" value={text} onChange={(event) => onChange(event.target.value)} />
      )}
      {help?.hint && (
        <p className="auth__meta" id={`${id}-hint`}>
          {help.hint}
        </p>
      )}
      {open && help?.about && (
        <Dialog label={field.label} onClose={() => setOpen(false)}>
          <p className="reading">{help.about}</p>
        </Dialog>
      )}
    </div>
  );
}

/** Four digits or more: a sum or a year, not a thing to count one by one. */
const isLong = (text: string) => /\d{4}/.test(text);

/**
 * A number field: between − and + (std-20), typed too. A plain box where one tap makes no sense: a number the rules work
 * out (`fill`), and one that is long when the page opens (it stays as it opened while a person types; #2483).
 */
function NumberInput({ id, field, text, describedBy, onChange }: { id: string; field: FieldDefinition; text: string; describedBy: string | undefined; onChange: (value: string) => void }) {
  const [openedLong] = useState(() => isLong(text));
  const { tip, refuse } = useRefusal();
  if (field.fill || openedLong)
    return <input id={id} className="field__input field__input--short" type="text" autoComplete="off" aria-describedby={describedBy} value={text} onChange={(event) => onChange(event.target.value)} />;
  const step = (by: 1 | -1) => {
    const read = readFieldInput(field, text);
    if ('error' in read) return refuse(read.error);
    // An empty field counts as 0.
    onChange(String(Number(read.value ?? 0) + by));
  };
  return (
    <>
      <TypedStepper id={id} label={field.label} value={text} describedBy={describedBy} onChange={onChange} onStep={step} />
      {tip}
    </>
  );
}
