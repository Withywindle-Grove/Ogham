// The layout page's scenes for #1133 part C, group b (`?la1133cB=<scene>`): states of the GM's entry editor, the
// optional rules and character creation that no world of the layout page reaches, drawn alone so their icons and ⓘ
// can be pictured for Francis (tests/layout/la1133cB.spec.ts; review of PR 1446, finding 1). Invented names only.
//   kept     the entry editor of a spell whose range is more detailed than the form (a label and its ⓘ, no box) and
//            whose duration differs by class, then a stat block whose ability's note is no plain words (a row's cell
//            that is only an ⓘ)
//   ask      an optional rule that warns: its other choice tapped asks "Change it" or "Keep" (R3-22)
//   names    Roll for a name over two name tables: the list with no "tables give names" line (R4-53)
//   parts    Roll for a name over one table of four parts and 20 rows, longer than the pop-up: every part's button shows,
//            and one pick counts of the first three (`oneOf`)
//   details  creation's Details step: Body with its ⓘ and its tiles, and two describing tables (R4-54; 106-4c, #2400)
//   nodie    the same with Body's measures as words only (no die the app draws): the pack's words, no die drawn
//   nodetail creation's Details step with no describing table and no Body: its one sentence (R4-54)
import { useState } from 'react';
import { tableOf, physicalOf, type CreationTable } from '../modules/characters/kindredTables.ts';
import type { Choices, OptionalRule } from '../modules/library/options.ts';
import { EntryEditor } from '../app/EntryEditor.tsx';
import { DetailsStep, NameRoll } from '../app/KindredTables.tsx';
import { OptionalRules } from '../app/OptionalRules.tsx';
import { CreationLeave } from '../ui/creation.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';

const nothing = () => undefined;
const saved = async () => null;

const spell = {
  kind: 'spell' as const,
  packEntryId: 'reed-ward',
  name: 'Ward of the long reeds',
  data: {
    id: 'reed-ward',
    name: 'Ward of the long reeds',
    range: { warden: '30 ft', reedblade: 'Touch' },
    duration: { warden: { value: 2, unit: 'turns' }, reedblade: { value: 1, unit: 'turns' } },
  },
};
const lurker = {
  kind: 'statBlock' as const,
  packEntryId: 'bog-lurker',
  name: 'Bog lurker',
  data: { id: 'bog-lurker', name: 'Bog lurker', abilities: [{ name: 'Mire grip', note: 42 }] },
};

const rule: OptionalRule = {
  id: 'raft-building',
  name: 'Raft building on the drowned causeway',
  choices: [
    { id: 'slow', name: 'Slow', notes: '' },
    { id: 'quick', name: 'Quick', notes: '' },
  ],
  defaultChoice: 'slow',
  changeLater: 'warn',
  notes: '',
  category: '',
  source: '',
  ruleKey: '',
  extends: '',
};

const nameTable = (id: string, name: string, first: string, second: string) =>
  tableOf({ packEntryId: id, name, data: { die: 'd4', rows: [{ min: 1, max: 2, result: first }, { min: 3, max: 4, result: second }] } })!;
const describing = (id: string, name: string): CreationTable =>
  tableOf({ packEntryId: id, name, data: { die: 'd12', rows: [{ min: 1, max: 12, result: `${name} worth noting` }] } })!;
const stoneKin = { data: { usual: { age: { unit: 'years', base: 0, dice: '3d6', times: 10 }, weight: { unit: 'lb', base: 150, dice: '3d10' } } } };

const PARTS = ['Heron folk', 'Otter folk', 'Any folk', 'Surname'];
const partsTable = tableOf({
  packEntryId: 'marsh-folk-names',
  name: 'Marsh folk names',
  data: { die: 'd20', columns: PARTS, oneOf: PARTS.slice(0, 3), description: 'Choose a first name and a surname, or roll for each.', rows: Array.from({ length: 20 }, (_, n) => ({ min: n + 1, max: n + 1, cells: PARTS.map((part) => `${part} ${n + 1}`) })) },
})!;

function Names({ tables }: { tables: readonly CreationTable[] }) {
  const [name, setName] = useState('');
  return (
    <section aria-label="Name">
      <label className="field">
        <span className="label">Name</span>
        <input className="field__input" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <NameRoll tables={tables} name={name} onName={setName} />
    </section>
  );
}

function Ask() {
  const [choices, setChoices] = useState<Choices>({});
  return <OptionalRules options={[rule]} choices={choices} attaching={false} onChange={setChoices} />;
}

export function La1133cBScene({ scene }: { scene: string }) {
  if (scene === 'details' || scene === 'nodie' || scene === 'nodetail') {
    const none = scene === 'nodetail';
    const physical = scene === 'nodie' ? physicalOf({ data: { age: '2d6 + 10 years', weight: '90 + 2d10 lb' } }) : physicalOf(stoneKin);
    return (
      <ToastHost>
        <CreationLeave onLeave={nothing}>
          <DetailsStep
            tables={{ names: null, trinket: null, details: none ? [] : [describing('face', 'Face'), describing('manner', 'Manner')], growth: null }}
            kindred="Stone kin"
            physical={none ? [] : physical}
            details={{ tables: {} }}
            title="Details"
            why="None of this changes the rules."
            help={null}
            counter={{ at: 8, of: 9 }}
            onBack={nothing}
            onSave={nothing}
          />
        </CreationLeave>
      </ToastHost>
    );
  }
  return (
    <ToastHost>
      <main>
        <h1>The Drowned Marches</h1>
        {scene === 'kept' && (
          <>
            <EntryEditor kind="spell" entry={spell} entries={[]} usedIds={new Set(['reed-ward'])} onSave={saved} onCancel={nothing} />
            <EntryEditor kind="statBlock" entry={lurker} entries={[]} usedIds={new Set(['bog-lurker'])} onSave={saved} onCancel={nothing} />
          </>
        )}
        {scene === 'ask' && <Ask />}
        {scene === 'names' && <Names tables={[nameTable('heron-names', 'Heron first names', 'Wren', 'Teal'), nameTable('marsh-names', 'Marsh family names', 'Reedwick', 'Mireford')]} />}
        {/* In creation's own wrappers, so the pop-up has creation's type and book look (#2741). */}
        {scene === 'parts' && (
          <CreationLeave onLeave={nothing}>
            <Names tables={[partsTable]} />
          </CreationLeave>
        )}
      </main>
    </ToastHost>
  );
}
