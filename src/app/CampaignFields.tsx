import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { readFieldInput, type FieldDefinition, type FieldInputs } from '../modules/characters/fields.ts';
import { isFigureBox } from '../modules/characters/freeform.ts';
import { holdsSeveral, onceOnly, rolledAgain, takesOf, traitPickWords, traitPicksOf, traitRowName, traitValues, type TraitList, type TraitPick } from '../modules/characters/traitLists.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ButtonRow, InfoButton, ListRow, RowList, Switch, TypedStepper } from '../ui/parts.tsx';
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

const BOX = { plain: 'field', tile: 'who-tile tile-surface', line: 'freeform-line', figure: 'freeform-figure' } as const;
/** On the Freeform page a longer name stands over its line, and on a phone over its number. */
const LONG_NAME = 28;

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
    <FieldInput key={field.id} field={field} value={inputs[field.key]} help={help[field.key]} list={listOf(field, traitLists)} onChange={(v) => onField(field.key, v)} look={tiles ? 'tile' : 'plain'} />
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

/** The trait list that feeds a field (`from`), when the setting has it. */
const listOf = (field: FieldDefinition, lists: readonly TraitList[]) => (field.from ? (lists.find((l) => l.id === field.from) ?? null) : null);

/** A field of the Freeform page (106-6a): a figure over its name, or a line to write on. */
export function FreeformField({ field, inputs, traitLists, onField }: { field: FieldDefinition; inputs: FieldInputs; traitLists: readonly TraitList[]; onField: (key: string, value: string | boolean) => void }) {
  return <FieldInput field={field} value={inputs[field.key]} list={listOf(field, traitLists)} onChange={(v) => onField(field.key, v)} look={isFigureBox({ ask: 'field', field }) ? 'figure' : 'line'} />;
}

/** A list to pick from, "Choose…" first; `chevron` draws the app's own in place of the browser's (a line of the Freeform page). */
export function PickList({ id, value, onChange, chevron = true, children }: { id: string; value: string; onChange: (value: string) => void; chevron?: boolean; children: ReactNode }) {
  const list = (
    <select id={id} className="field__input" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose…</option>
      {children}
    </select>
  );
  if (!chevron) return list;
  return (
    <span className="freeform-line__pick">
      {list}
      <Icon name="chevron-down" size={20} />
    </span>
  );
}

function FieldInput({
  field,
  value,
  help,
  list,
  onChange,
  look,
}: {
  field: FieldDefinition;
  value: string | boolean | undefined;
  help?: FieldHelp;
  /** The trait list this field offers (M5b step 0b); null when it has none, or the setting lacks it (free text then). */
  list: TraitList | null;
  onChange: (value: string | boolean) => void;
  /**
   * Its box and its name: `tile`, a raised tile of its own with the shared small name (creation's Who they are); `line`
   * and `figure`, inside a tile of the Freeform page (FreeformPage.css); `plain`, on an older page.
   */
  look: 'plain' | 'tile' | 'line' | 'figure';
}) {
  const id = `campaign-field-${field.key}`;
  const [open, setOpen] = useState(false);
  const inTile = look !== 'plain';
  const name = inTile ? <SmallName>{field.label}</SmallName> : field.label;
  const labelClass = inTile ? undefined : 'label';
  const about = help?.about && <InfoButton label={field.label} onOpen={() => setOpen(true)} />;
  const under = (
    <>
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
    </>
  );
  const describedBy = help?.hint ? `${id}-hint` : undefined;
  if (field.type === 'checkbox') {
    const on = value === true;
    // With an ⓘ the name stands outside the toggle, so the two are two buttons side by side; its tap still turns it.
    const toggle = about ? (
      <div className="campaign-fields__toggle">
        <span className="campaign-fields__label">
          <label className={labelClass} htmlFor={id}>
            {name}
          </label>
          {about}
        </span>
        <Switch bare label={field.label} id={id} on={on} describedBy={describedBy} onChange={onChange} />
      </div>
    ) : (
      <Switch label={inTile ? name : <span className="label">{name}</span>} on={on} describedBy={describedBy} onChange={onChange} />
    );
    if (look === 'plain' && !help) return toggle;
    return (
      <div className={BOX[look]}>
        {toggle}
        {under}
      </div>
    );
  }
  const text = typeof value === 'string' ? value : '';
  // A list fed by a trait list: its entries (the value is the entry's id); without the list, typed like text.
  const choices = list ? list.entries.map((e) => ({ value: e.id, label: traitRowName(list, e) })) : field.choices.map((c) => ({ value: c, label: c }));
  const asList = field.type === 'list' && (!field.from || !!list);
  const several = list && field.type === 'list' && holdsSeveral(list) ? list : null;
  const asRow = asList && !several && fitsOneRow(choices.map((c) => c.label));
  const label = (
    <span className="campaign-fields__label">
      {asRow ? (
        <span className={labelClass} id={`${id}-label`}>
          {name}
        </span>
      ) : (
        <label className={labelClass} htmlFor={id}>
          {name}
        </label>
      )}
      {about}
    </span>
  );
  return (
    <div className={(look === 'line' || look === 'figure') && field.label.length > LONG_NAME ? `${BOX[look]} ${BOX[look]}--long` : BOX[look]}>
      {label}
      {several ? (
        <SeveralPicks id={id} field={field} list={several} value={text} chevron={look === 'line'} onChange={onChange} />
      ) : asRow ? (
        <ButtonRow label={field.label} options={choices} value={text || null} onChange={onChange} />
      ) : asList ? (
        <PickList id={id} value={text} onChange={onChange} chevron={look === 'line'}>
          {/* A value the list doesn't have (typed before the list existed) stays as it is, shown as typed. */}
          {text && !choices.some((c) => c.value === text) && <option value={text}>{text}</option>}
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </PickList>
      ) : field.type === 'longtext' ? (
        <textarea id={id} className="field__input field__textarea" rows={3} value={text} onChange={(event) => onChange(event.target.value)} />
      ) : field.type === 'number' ? (
        <NumberInput id={id} field={field} text={text} describedBy={describedBy} onChange={onChange} />
      ) : (
        <input id={id} className="field__input" type="text" autoComplete="off" value={text} onChange={(event) => onChange(event.target.value)} />
      )}
      {under}
    </div>
  );
}

/**
 * A field that may hold more than one pick of its list (#2571): each pick on a row with Remove, and Add one, which opens
 * the list. Empty, the list stands open, as any other field's. A row that says to roll again is no result: it is never
 * offered, and one saved while its rolls were still to make goes with the first change.
 */
function SeveralPicks({ id, field, list, value, chevron, onChange }: { id: string; field: FieldDefinition; list: TraitList; value: string; chevron: boolean; onChange: (value: string) => void }) {
  const step = { id: list.id, list, field, keeps: 'id' as const };
  const picks = traitPicksOf(step, value);
  const [adding, setAdding] = useState(false);
  // The tapped button goes with its row, so the keyboard's place moves to what stands under the rows now.
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) document.getElementById(id)?.focus();
    moved.current = false;
  });
  const keep = (next: TraitPick[]) => {
    moved.current = true;
    setAdding(false);
    onChange(traitValues(step, rolledAgain(list, next).made));
  };
  const openList = () => {
    moved.current = true;
    setAdding(true);
  };
  const offered = list.entries.filter((e) => !e.again && !(onceOnly(list, e.id) && takesOf(picks, e.id) > 0));
  const open = adding || picks.length === 0;
  return (
    <div className="several-picks">
      {picks.length > 0 && (
        <RowList label={field.label}>
          {picks.map((pick, at) => {
            const words = traitPickWords(list, pick);
            return <ListRow key={at} title={words} action="Remove" actionLabel={`Remove ${words}`} onAction={() => keep(picks.filter((_, i) => i !== at))} />;
          })}
        </RowList>
      )}
      {open ? (
        <PickList id={id} value="" onChange={(entryId) => entryId && keep([...picks, { entryId }])} chevron={chevron}>
          {offered.map((e) => (
            <option key={e.id} value={e.id}>
              {traitRowName(list, e)}
            </option>
          ))}
        </PickList>
      ) : offered.length === 0 ? null : (
        <button type="button" id={id} className="button-secondary several-picks__add" aria-label={`Add one to ${field.label}`} onClick={openList}>
          <Icon name="plus" size={20} />
          Add one
        </button>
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
