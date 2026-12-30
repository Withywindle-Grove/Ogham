// @vitest-environment jsdom
// #1133 rules 3 and 4 on the GM's fields, entries and rules (group b; Francis's pick of 2026-12-19, "Take your advice"):
// each button in a group has its icon left of its words, and each explainer line has left the screen for an ⓘ beside
// the thing it explains. Every name here is invented.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { OptionalRule } from '../modules/library/options.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Icon, type IconName } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { ENTRY_EDITOR_WORDS, EntryEditor } from './EntryEditor.tsx';
import { FIELD_FORM_WORDS } from './FieldForm.tsx';
import { FIELDS_WORDS } from './FieldsEditor.tsx';
import { OptionalRules } from './OptionalRules.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(() => cleanup());

/** The icon a button draws, as markup, to compare with the icon it should be. */
const drawn = (button: HTMLElement) => button.querySelector('svg')?.outerHTML ?? '';
function iconMarkup(name: IconName | SetIconName): string {
  const holder = document.createElement('div');
  const { container, unmount } = render(<Icon name={name} size={20} />, { container: holder });
  const markup = container.querySelector('svg')!.outerHTML;
  unmount();
  return markup;
}
const hasIcon = (button: HTMLElement, name: IconName | SetIconName) => expect(drawn(button)).toBe(iconMarkup(name));

describe('the entry editor (R3-15, R4-25 to R4-27)', () => {
  const item = { kind: 'item' as const, packEntryId: 'reed-lamp', name: 'Reed lamp', data: { id: 'reed-lamp', name: 'Reed lamp', category: 'gear' } };

  // Purpose: Save and Cancel carry the tick and the cross; where it is saved is gone from the form and opens from the ⓘ
  // beside Save, in 06's reading pop-up (InfoWords: titled by what it is about); a field's hint is gone
  // from under it and opens from the ⓘ beside its label, the hint the ⓘ's spoken name.
  it('draws Save and Cancel with their icons, and opens the saved line and each hint from an InfoWords ⓘ', async () => {
    const user = userEvent.setup();
    render(<EntryEditor kind="item" entry={item} entries={[]} usedIds={new Set(['reed-lamp'])} onSave={async () => null} onCancel={() => {}} />);
    hasIcon(screen.getByRole('button', { name: 'Save' }), 'check-mark');
    hasIcon(screen.getByRole('button', { name: 'Cancel' }), 'cancel');
    expect(screen.queryByText(/Saved in this campaign/)).toBeNull();
    expect(screen.queryByText('For example gear, weapon, armour.')).toBeNull();

    // The saved line is the ⓘ's spoken name, as every InfoWords ⓘ (06, ⓘ variant words).
    await user.click(screen.getByRole('button', { name: ENTRY_EDITOR_WORDS.saved(true) }));
    const saved = await screen.findByRole('dialog', { name: 'Where this is saved' });
    expect(within(saved).getByText(ENTRY_EDITOR_WORDS.saved(true))).toBeTruthy();
    await user.click(within(saved).getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'For example gear, weapon, armour.' }));
    expect(within(await screen.findByRole('dialog', { name: 'Category' })).getByText('For example gear, weapon, armour.')).toBeTruthy();
  });

  // Purpose: a new entry's saved line has no "wins over" half (nothing to win over yet).
  it('says a new entry is saved in the homebrew, with no "wins over" half', async () => {
    const user = userEvent.setup();
    render(<EntryEditor kind="item" entries={[]} usedIds={new Set()} onSave={async () => null} onCancel={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Saved in this campaign’s homebrew.' }));
    expect(within(await screen.findByRole('dialog', { name: 'Where this is saved' })).getByText('Saved in this campaign’s homebrew.')).toBeTruthy();
  });

  // Purpose: words the form can't show have no box and no line under the label: why they are kept opens from its ⓘ,
  // first (the ⓘ's spoken name), with the field's hint under it.
  it('opens "kept as it is" from the ⓘ of a field the form cannot show', async () => {
    const user = userEvent.setup();
    const detailed = { ...item, data: { ...item.data, category: { warden: 'gear', reedblade: 'weapon' } } };
    render(<EntryEditor kind="item" entry={detailed} entries={[]} usedIds={new Set(['reed-lamp'])} onSave={async () => null} onCancel={() => {}} />);
    expect(screen.queryByText(ENTRY_EDITOR_WORDS.detailed)).toBeNull();
    await user.click(screen.getByRole('button', { name: ENTRY_EDITOR_WORDS.detailed }));
    const about = within(await screen.findByRole('dialog', { name: 'Category' }));
    expect(about.getByText('For example gear, weapon, armour.')).toBeTruthy();
    expect(about.getByText(ENTRY_EDITOR_WORDS.detailed)).toBeTruthy();
  });

  // Purpose: a duration that differs by class has no box and no line: "Different for each class; kept as it is." opens
  // from the ⓘ beside Duration, with the field's hint under it (R4-27, the duration's place).
  it('opens a per-class duration\'s "kept as it is" from the ⓘ beside Duration', async () => {
    const user = userEvent.setup();
    const spell = { kind: 'spell' as const, packEntryId: 'reed-ward', name: 'Reed ward', data: { id: 'reed-ward', name: 'Reed ward', duration: { warden: { value: 2, unit: 'turns' }, reedblade: { value: 1, unit: 'turns' } } } };
    render(<EntryEditor kind="spell" entry={spell} entries={[]} usedIds={new Set(['reed-ward'])} onSave={async () => null} onCancel={() => {}} />);
    expect(screen.queryByText(ENTRY_EDITOR_WORDS.perClass)).toBeNull();
    await user.click(screen.getByRole('button', { name: ENTRY_EDITOR_WORDS.perClass }));
    const about = within(await screen.findByRole('dialog', { name: 'Duration' }));
    expect(about.getByText(ENTRY_EDITOR_WORDS.perClass)).toBeTruthy();
    expect(about.getByText('A number, or a formula like 2 + level.')).toBeTruthy();
  });

  // Purpose: a row's cell the form can't show and that has no words of its own is only an ⓘ in its place; the tap
  // opens why it is kept, titled by the cell's name (R4-27, a row's cell).
  it('draws an ⓘ in place of a row cell the form cannot show, and opens why it is kept', async () => {
    const user = userEvent.setup();
    const lurker = { kind: 'statBlock' as const, packEntryId: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker', name: 'Bog lurker', abilities: [{ name: 'Mire grip', note: 42 }] } };
    render(<EntryEditor kind="statBlock" entry={lurker} entries={[]} usedIds={new Set(['bog-lurker'])} onSave={async () => null} onCancel={() => {}} />);
    expect(screen.queryByText(ENTRY_EDITOR_WORDS.detailed)).toBeNull();
    await user.click(screen.getByRole('button', { name: ENTRY_EDITOR_WORDS.detailed }));
    expect(within(await screen.findByRole('dialog', { name: 'Abilities 1: What it does' })).getByText(ENTRY_EDITOR_WORDS.detailed)).toBeTruthy();
  });
});

describe('optional rules (R3-22)', () => {
  const rule: OptionalRule = {
    id: 'raft-building',
    name: 'Raft building',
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

  // Purpose: the ask before a change mid-campaign draws Change it with the edit mark and Keep with the tick.
  it('draws Change it and Keep with their icons', async () => {
    const user = userEvent.setup();
    render(<OptionalRules options={[rule]} choices={{}} attaching={false} onChange={() => {}} />);
    await user.click(screen.getByRole('button', { name: /^Quick/ }));
    const ask = within(screen.getByRole('alertdialog', { name: 'Change Raft building?' }));
    hasIcon(ask.getByRole('button', { name: 'Change it' }), 'edit');
    hasIcon(ask.getByRole('button', { name: 'Keep' }), 'check-mark');
  });
});

describe('character fields (R3-16 to R3-18, R4-20 to R4-24)', () => {
  // Purpose: the fields editor's explainers open from the ⓘ after the fold's words, + Add a field, Type and Hidden fields, and
  // no longer stand on the screen; each row's and the form's buttons carry their icons.
  it('moves every explainer behind an ⓘ and draws each button with its icon', async () => {
    world.signInAs(world.addPerson('wren@lantern.example', 'Wren'));
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
    await user.type(screen.getByLabelText('Campaign name'), 'The Reed Road');
    await user.click(screen.getByRole('button', { name: 'Create campaign now' }));
    await openTab(user, 'Rules');
    await user.click(await screen.findByRole('button', { name: 'Character fields, None yet' }));

    // Empty: the first sentence stays; the second opens from the ⓘ beside + Add a field.
    expect(await screen.findByText('No fields yet.')).toBeTruthy();
    expect(screen.queryByText(FIELDS_WORDS.empty)).toBeNull();
    expect(screen.queryByText(FIELDS_WORDS.about)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About adding a field' }));
    expect(await tipSays('Add a field')).toBeTruthy();
    expect(screen.getByText(FIELDS_WORDS.empty)).toBeTruthy();
    await closeTip(user);

    // The heading's ⓘ holds the line that stood under it, then how to move a field.
    await user.click(screen.getByRole('button', { name: 'About character fields' }));
    expect(await tipSays('Character fields')).toBeTruthy();
    expect(screen.getByText(`${FIELDS_WORDS.about} ${FIELDS_WORDS.move}`)).toBeTruthy();
    await closeTip(user);

    // The form: Add field with the plus, Cancel with the cross; a number's words behind the ⓘ beside Type.
    await user.click(screen.getByRole('button', { name: '+ Add a field' }));
    await user.type(screen.getByLabelText('Name'), 'Grit');
    await user.selectOptions(screen.getByLabelText('Type'), 'Number');
    expect(screen.queryByText(FIELD_FORM_WORDS.numbers)).toBeNull();
    hasIcon(screen.getByRole('button', { name: 'Add field' }), 'plus');
    hasIcon(screen.getByRole('button', { name: 'Cancel' }), 'cancel');
    await user.click(screen.getByRole('button', { name: 'About the type' }));
    expect(await tipSays('Type')).toBeTruthy();
    expect(screen.getByText(FIELD_FORM_WORDS.numbers)).toBeTruthy();
    await closeTip(user);
    await user.click(screen.getByRole('button', { name: 'Add field' }));

    // A row: Edit, Hide and Delete with their icons; the ⓘ beside + Add a field is gone once a field is there.
    hasIcon(await screen.findByRole('button', { name: 'Edit Grit' }), 'edit');
    hasIcon(screen.getByRole('button', { name: 'Hide Grit' }), 'eye-shut');
    hasIcon(screen.getByRole('button', { name: 'Delete Grit' }), 'delete');
    expect(screen.queryByRole('button', { name: 'About adding a field' })).toBeNull();

    // Open for editing: Save with the tick; the type stays, why behind the ⓘ with the number's words.
    await user.click(screen.getByRole('button', { name: 'Edit Grit' }));
    hasIcon(screen.getByRole('button', { name: 'Save' }), 'check-mark');
    expect(screen.getByText('Number')).toBeTruthy();
    expect(screen.queryByText(/can't be changed/i)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'About the type' }));
    expect(screen.getByText(`${FIELD_FORM_WORDS.typeFixed} ${FIELD_FORM_WORDS.numbers}`)).toBeTruthy();
    await closeTip(user);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Hidden: the fold opens and closes on its words; Show with the open eye; what hiding does opens from the ⓘ after the
    // fold's words, a button of its own beside the fold's (std-21; review of PR 1446, nit 6), and leaves the fold as it is.
    await user.click(screen.getByRole('button', { name: 'Hide Grit' }));
    const fold = await screen.findByRole('button', { name: 'Hidden fields (1)' });
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Show Grit' })).toBeNull();
    await user.click(fold);
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByText(FIELDS_WORDS.hidden)).toBeNull();
    hasIcon(screen.getByRole('button', { name: 'Show Grit' }), 'eye');
    expect(fold.contains(screen.getByRole('button', { name: 'About hidden fields' }))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'About hidden fields' }));
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    expect(await tipSays('Hidden fields')).toBeTruthy();
    expect(screen.getByText(FIELDS_WORDS.hidden)).toBeTruthy();
  });
});
