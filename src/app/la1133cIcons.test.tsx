// @vitest-environment jsdom
// #1133 part C, group f (Francis, 2026-12-19, "Take your advice" on the whole list): the button groups of the place,
// Player tab and Pack tab sheets that are drawn from their props alone each carry their icon at the left of the word
// (rule 3), and a line the advice ruled off the face is gone (rule 4). The sheets that need a campaign are tested in
// their own files.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { InventoryLine } from '../modules/inventory/inventory.ts';
import { ICON_SET, type SetIconName } from '../ui/iconSet.ts';
import { Icon, type IconName } from '../ui/icons.tsx';
import { MapWanted } from '../ui/MapParts.tsx';
import { RollPrompt } from '../ui/RollPrompt.tsx';
import { EquipWarningCard, type EquipCheck } from './EquipWarning.tsx';
import type { Db } from '../core/supabase.ts';
import { GiveSheet } from './GiveSheet.tsx';
import { PackFoot } from './PackParts.tsx';

afterEach(cleanup);

const nothing = () => undefined;

/** The icon a button draws first, as its svg's inner markup. */
const firstIcon = (button: HTMLElement) => button.firstElementChild!.innerHTML;

/** What the app's `Icon` draws for this name, at the buttons' 20 px. */
const drawn = (name: IconName | SetIconName) => render(<Icon name={name} size={20} />).container.querySelector('svg')!.innerHTML;

/** The set's shape (a filled icon): its one path. */
const setPath = (button: HTMLElement) => button.firstElementChild!.querySelector('path')!.getAttribute('d');

describe('the roll prompt (#1133 C-23)', () => {
  // Purpose: Save carries the tick and Cancel the cross, each at the left of its word.
  it('Save carries the tick and Cancel the cross', () => {
    render(<RollPrompt label="Charges" expression="2d10" onRolled={nothing} onCancel={nothing} />);
    expect(setPath(screen.getByRole('button', { name: 'Save' }))).toBe(ICON_SET['check-mark'].d);
    expect(setPath(screen.getByRole('button', { name: 'Cancel' }))).toBe(ICON_SET.cancel.d);
  });
});

describe('a map the place wants (#1133 C-22)', () => {
  // Purpose: the add button carries the easel; "or choose a file" stays the retry's quiet second way, words alone (an
  // underlined line is a sentence's way on, never a button with an icon: fl-1).
  it('the add button carries the easel; "or choose a file" stays words alone', () => {
    render(<MapWanted title="The cellar" file="cellar.dd2vtt" sending={false} addLabel="Add the map file" onAdd={nothing} onChoose={nothing} />);
    expect(setPath(screen.getByRole('button', { name: 'Add the map file' }))).toBe(ICON_SET.easel.d);
    expect(screen.getByRole('button', { name: 'or choose a file' }).querySelector('svg')).toBeNull();
  });
});

describe('the wear warning (#1133 C-30)', () => {
  // Purpose: each way out carries its icon: Stow the bag (as Put in), Swap the refresh arrow (as Pick another file),
  // Do it anyway the tick and Keep things as they are the cross.
  it('each button carries its icon at the left of its words', () => {
    const shield = { name: 'Reed shield' } as InventoryLine;
    const armour = { name: 'Bog-iron coat' } as InventoryLine;
    const check = {
      blocked: [],
      blocks: [],
      stopsCasting: null,
      skipped: [],
      warnings: [
        { id: 'hands', message: 'Two hands are needed.', offer: 'stowOther', inTheWay: ['shield'] },
        { id: 'coat', message: 'One coat at a time.', offer: 'swap', inTheWay: ['armour'] },
      ],
      equipped: { shield, armour },
    } as unknown as EquipCheck;
    render(<EquipWarningCard itemName="Long pike" check={check} busy={false} onAnyway={nothing} onOffer={nothing} onKeep={nothing} />);
    const dialog = screen.getByRole('dialog', { name: 'Put on Long pike?' });
    expect(setPath(within(dialog).getByRole('button', { name: 'Stow the Reed shield' }))).toBe(ICON_SET['swap-bag'].d);
    expect(firstIcon(within(dialog).getByRole('button', { name: 'Swap for the Bog-iron coat' }))).toBe(drawn('refresh'));
    expect(setPath(within(dialog).getByRole('button', { name: 'Do it anyway' }))).toBe(ICON_SET['check-mark'].d);
    expect(setPath(within(dialog).getByRole('button', { name: 'Keep things as they are' }))).toBe(ICON_SET.cancel.d);
  });
});

describe("the Pack's foot (#1133 C-32)", () => {
  // Purpose: Add item carries the plus at the left of its words, beside Make an item's quill.
  it('Add item carries the plus', () => {
    render(<PackFoot onAdd={nothing} onMake={nothing} />);
    expect(firstIcon(screen.getByRole('button', { name: 'Add item' }))).toBe(drawn('plus'));
  });
});

describe('the Give sheet with nobody to give to (#1133 C-65)', () => {
  // Purpose: with no character to take it, the Give sheet says so in one sentence, and Send to party stash says the rest.
  it('with no character, one sentence and Send to party stash', () => {
    render(<GiveSheet db={{} as Db} campaignId="campaign-reedmouth" titleOf={() => 'Give the silver ring'} remember="treasure" people={[]} busy={false} onGive={nothing} onStash={nothing} onSomeoneElse={null} onClose={nothing} />);
    const dialog = screen.getByRole('dialog', { name: 'Give the silver ring' });
    expect(within(dialog).getByText('No character can take it yet.')).toBeTruthy();
    expect(within(dialog).getAllByText(/party stash/).map((words) => words.textContent)).toEqual(['Send to party stash']);
  });
});
