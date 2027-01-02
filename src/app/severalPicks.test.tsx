// @vitest-environment jsdom
// A field that holds several picks of its list (#2571), in creation and in Edit. Invented content only.
//   Purpose: in creation, the row "Roll for two crafts" asks for two results and is never saved as one; in Edit, each
//   pick has its own Remove and Add one opens the list, so a change to one pick no longer loses the others.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { traitLines, traitListsOf, type TraitPick } from '../modules/characters/traitLists.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignFields } from './CampaignFields.tsx';
import { TraitListStep } from './TraitListStep.tsx';

afterEach(cleanup);

const crafts = (data: Record<string, unknown> = {}) =>
  traitListsOf([
    {
      kind: 'traitList',
      packEntryId: 'mire-crafts',
      name: 'Mire crafts',
      data: {
        die: 'd4',
        entries: [
          { id: 'bell-founder', name: 'Bell founder', min: 1, max: 1 },
          { id: 'salt-boiler', name: 'Salt boiler', min: 2, max: 2 },
          { id: 'well-digger', name: 'Well digger', min: 3, max: 3 },
          { id: 'two-crafts', name: 'Roll for two crafts', min: 4, max: 4, instruction: true },
        ],
        ...data,
      },
    },
  ])[0]!;

describe('the step, with a row that says to roll for two', () => {
  function renderStep(chosen: TraitPick[] = []) {
    const onSave = vi.fn(async () => true);
    const onLater = vi.fn();
    render(
      <ToastHost>
        <TraitListStep list={crafts()} chosen={chosen} {...traitLines(crafts())} help={null} counter={{ at: 6, of: 8 }} onSave={onSave} onLater={onLater} onBack={() => undefined} />
      </ToastHost>,
    );
    return { onSave, onLater, tap: userEvent.setup() };
  }
  const pick = (name: RegExp) => screen.getByRole('checkbox', { name });

  // Purpose: the tap asks for two; Next says what is missing; the two results alone are saved.
  it('asks for two results and saves only those', async () => {
    const { onSave, tap } = renderStep();
    await tap.click(pick(/^Pick 4: Roll for two crafts/));
    expect(screen.getAllByText(/0 of 2 picked/).length).toBeGreaterThan(0);
    await tap.click(screen.getByRole('button', { name: 'Next' }));
    expect(await tipSays(/2/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
    await closeTip(tap);
    await tap.click(pick(/^Pick 1: Bell founder/));
    await tap.click(pick(/^Pick 3: Well digger/));
    await tap.click(screen.getByRole('button', { name: 'Next' }));
    expect(onSave).toHaveBeenCalledWith([{ entryId: 'bell-founder' }, { entryId: 'well-digger' }], null);
  });

  // Purpose: opened again on two results saved, one is changed for another and both are saved: neither is lost.
  it('opened again, changes one of the two and keeps the other', async () => {
    const { onSave, tap } = renderStep([{ entryId: 'bell-founder' }, { entryId: 'salt-boiler' }]);
    await tap.click(screen.getByRole('checkbox', { name: /1: Bell founder/ }));
    expect(screen.getAllByText(/1 of 2 picked/).length).toBeGreaterThan(0);
    await tap.click(pick(/^Pick 3: Well digger/));
    await tap.click(screen.getByRole('button', { name: 'Next' }));
    expect(onSave).toHaveBeenCalledWith([{ entryId: 'salt-boiler' }, { entryId: 'well-digger' }], null);
  });

  // Purpose: one result made and the other put off: the row is kept, so the step asks for the second when it opens again.
  it('Decide later keeps the row until both are made', async () => {
    const { onLater, tap } = renderStep();
    await tap.click(pick(/^Pick 4: Roll for two crafts/));
    await tap.click(pick(/^Pick 1: Bell founder/));
    await tap.click(screen.getByRole('button', { name: 'Decide later' }));
    const kept = onLater.mock.calls[0]![0] as TraitPick[];
    expect(kept).toEqual([{ entryId: 'two-crafts' }, { entryId: 'bell-founder' }]);
    cleanup();
    renderStep(kept);
    expect(screen.getAllByText(/1 of 2 picked/).length).toBeGreaterThan(0);
  });
});

describe('Edit, on a field that holds several picks', () => {
  const field: FieldDefinition = { id: 'craft', campaignId: 'c1', key: 'craft', label: 'Craft', type: 'list', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: 'mire-crafts' };

  function renderField(first: string, data: Record<string, unknown> = {}) {
    const saved = vi.fn();
    function Form() {
      const [value, setValue] = useState(first);
      return (
        <CampaignFields
          fields={[field]}
          inputs={{ craft: value }}
          onField={(_, next) => {
            saved(next);
            setValue(String(next));
          }}
          help={undefined}
          traitLists={[crafts(data)]}
        />
      );
    }
    render(
      <ToastHost>
        <Form />
      </ToastHost>,
    );
    return { saved, tap: userEvent.setup() };
  }

  // Purpose: both picks are seen, and each change keeps the other pick.
  it('takes one off and adds one, and keeps the rest', async () => {
    const { saved, tap } = renderField('bell-founder; salt-boiler');
    const picks = screen.getByRole('group', { name: 'Craft' });
    expect(within(picks).getByText('Bell founder')).toBeTruthy();
    await tap.click(screen.getByRole('button', { name: 'Remove Bell founder' }));
    expect(saved).toHaveBeenLastCalledWith('salt-boiler');
    // The keyboard's place is not lost with the row that went.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add one to Craft' }));
    await tap.click(screen.getByRole('button', { name: 'Add one to Craft' }));
    await tap.selectOptions(screen.getByRole('combobox'), 'well-digger');
    expect(saved).toHaveBeenLastCalledWith('salt-boiler; well-digger');
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  // Purpose: the row that says to roll again is no craft, so Edit never offers it; with none picked the list is open.
  it('never offers the row that says to roll again', () => {
    renderField('');
    const names = within(screen.getByRole('combobox')).getAllByRole('option').map((o) => o.textContent);
    expect(names.some((n) => n?.includes('Bell founder'))).toBe(true);
    expect(names.some((n) => n?.includes('Roll for two'))).toBe(false);
  });

  // Purpose: on a list whose picks must differ, one already picked is not offered again.
  it('offers no second take where the picks must differ', async () => {
    const { tap } = renderField('bell-founder', { distinct: true });
    await tap.click(screen.getByRole('button', { name: 'Add one to Craft' }));
    const names = within(screen.getByRole('combobox')).getAllByRole('option').map((o) => o.textContent);
    expect(names.some((n) => n?.includes('Bell founder'))).toBe(false);
    expect(names.some((n) => n?.includes('Salt boiler'))).toBe(true);
  });

  // Purpose (#2675): one the pack lets a character take again (`repeats`) is still offered on such a list.
  it('offers a second take of one that may repeat', async () => {
    const entries = [{ id: 'bell-founder', name: 'Bell founder', repeats: true }, { id: 'salt-boiler', name: 'Salt boiler' }, { id: 'two-crafts', name: 'Roll for two crafts', instruction: true }];
    const { saved, tap } = renderField('bell-founder; salt-boiler', { distinct: true, entries });
    await tap.click(screen.getByRole('button', { name: 'Add one to Craft' }));
    const names = within(screen.getByRole('combobox')).getAllByRole('option').map((o) => o.textContent);
    expect(names.some((n) => n?.includes('Salt boiler'))).toBe(false);
    await tap.selectOptions(screen.getByRole('combobox'), 'bell-founder');
    expect(saved).toHaveBeenLastCalledWith('bell-founder; salt-boiler; bell-founder');
  });
});
