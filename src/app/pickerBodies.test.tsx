// @vitest-environment jsdom
// Creation's picker bodies outside the step shell (LU8, #825; spec docs/specs/level-up-loop.md, "Creation's pickers
// outside the step shell", seam 3). Each body takes its picks in and a done callback out, so the level-up preview
// (LU11) and the Magic tab can open it from a sheet. Invented content only (hard rule 2).
// Purposes:
//   The trait-list body renders inside a sheet with no creation step shell (no step section, no Next); its ✓ picks one
//   and the sheet's done hands the picks out.
//   The trait-list body's done with nothing picked says what is missing and hands nothing out.
//   The spells body with only a cantrip group (the cantrip picker) renders inside a sheet without the shell; a pick and
//   done hand out the book with that cantrip.
//   The expertise body renders inside a sheet without the shell; + on a skill and done hand out the points.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import type { Expertise } from '../modules/characters/expertise.ts';
import { NO_PICKS, firstSpellsPlan, type FirstSpellsPicks, type FirstSpellsPlan } from '../modules/characters/firstSpells.ts';
import { traitListsOf, type TraitPick } from '../modules/characters/traitLists.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { expertiseSetup, useExpertisePicker } from './ExpertiseStep.tsx';
import { useFirstSpellsPicker } from './firstSpellsPicker.tsx';
import { useTraitListPicker } from './traitListPicker.tsx';

afterEach(cleanup);

/** A plain sheet, as a caller outside creation would draw one: the body, its hint, and a Done that calls the body's done. */
function InSheet({ label, body, hint, done }: { label: string; body: ReactNode; hint: ReactNode; done: () => void }) {
  return (
    <Dialog label={label} onClose={() => undefined}>
      {body}
      <p data-testid="hint">{hint}</p>
      <button type="button" onClick={done}>
        Done
      </button>
    </Dialog>
  );
}

/** No creation step shell: no step section and no Next. */
function expectNoShell() {
  expect(document.querySelector('.creation-step')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
}

const [list] = traitListsOf([
  {
    kind: 'traitList',
    packEntryId: 'fen-signs',
    name: 'Fen signs',
    data: {
      entries: [
        { id: 'heron', name: 'Heron at dawn', blurb: 'Patient.' },
        { id: 'frog', name: 'Frog in frost', blurb: 'Hardy.' },
      ],
    },
  },
]);

function TraitSheet({ onDone }: { onDone: (picks: TraitPick[]) => Promise<boolean> }) {
  const picker = useTraitListPicker({ list: list!, chosen: [], onDone: (picks) => onDone(picks) });
  return <InSheet label="Fen signs" body={picker.body} hint={picker.hint} done={picker.done} />;
}

describe('the trait-list body in a sheet (LU8)', () => {
  it('renders without the step shell, picks one, and hands the pick out on done', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn(async () => true);
    render(
      <ToastHost>
        <TraitSheet onDone={onDone} />
      </ToastHost>,
    );
    const sheet = screen.getByRole('dialog', { name: 'Fen signs' });
    expectNoShell();
    await user.click(within(sheet).getByRole('checkbox', { name: /Frog in frost/ }));
    expect(screen.getByTestId('hint').textContent).toBe('Frog in frost picked');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledWith([{ entryId: 'frog' }]);
  });

  it('says what is missing when done is tapped with nothing picked, and hands nothing out', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn(async () => true);
    render(
      <ToastHost>
        <TraitSheet onDone={onDone} />
      </ToastHost>,
    );
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).not.toHaveBeenCalled();
    expect(await screen.findByText('Pick one to go on.')).toBeTruthy();
  });
});

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const entry = (e: Record<string, unknown>) => ({ packEntryId: String(e.id), name: String(e.name), data: e });
const witch = firstSpellsPlan(entry(pack.classes!.find((c) => c.id === 'reed-witch')!), 1, {
  spells: pack.spells!.map(entry),
  lists: pack.spellLists!.map(entry),
  tables: pack.tables!.map(entry),
  choices: {},
})!;
// The cantrip picker: the plan's cantrip group alone, as a level's new cantrip would ask.
const cantripsOnly: FirstSpellsPlan = { ...witch, given: [], kindredGiven: [], choose: null, rolls: [], learned: [] };

function CantripSheet({ onDone }: { onDone: (book: string[]) => Promise<boolean> }) {
  const [picks, setPicks] = useState<FirstSpellsPicks>(NO_PICKS);
  const picker = useFirstSpellsPicker({ plan: cantripsOnly, picks, onPicks: setPicks, title: 'Cantrips', level: 1, onDone });
  return <InSheet label="Cantrips" body={picker.body} hint={picker.hint} done={picker.done} />;
}

describe('the spells body, as the cantrip picker, in a sheet (LU8)', () => {
  it('renders the cantrip group without the step shell and hands the book out on done', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn<(book: string[]) => Promise<boolean>>(async () => true);
    render(
      <ToastHost>
        <CantripSheet onDone={onDone} />
      </ToastHost>,
    );
    expectNoShell();
    const first = cantripsOnly.cantrips!.options[0]!;
    const second = cantripsOnly.cantrips!.options[1]!;
    await user.click(screen.getByRole('checkbox', { name: new RegExp(first.name) }));
    await user.click(screen.getByRole('checkbox', { name: new RegExp(second.name) }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0]![0]).toEqual(expect.arrayContaining([first.id, second.id]));
  });
});

const prowler = expertiseSetup({
  id: 'fen-prowler',
  name: 'Fen Prowler',
  skills: { die: 'd6', names: { SW: 'Scale walls', SS: 'Spot snares' }, points: { atStart: 1, perLevel: 1, base: 1, best: 4, name: 'Expertise' } },
})!;

function ExpertiseSheet({ onDone }: { onDone: (points: Expertise) => Promise<boolean> }) {
  const picker = useExpertisePicker({ setup: prowler, level: 1, saved: {}, chosen: {}, who: { gm: false, approved: false }, title: 'Expertise', onDone });
  return <InSheet label="Expertise" body={[picker.body, picker.aside]} hint={picker.hint} done={picker.done} />;
}

describe('the expertise body in a sheet (LU8)', () => {
  it('renders without the step shell, spends a point, and hands the points out on done', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn(async () => true);
    render(
      <ToastHost>
        <ExpertiseSheet onDone={onDone} />
      </ToastHost>,
    );
    expectNoShell();
    await user.click(screen.getByRole('button', { name: 'More points on Spot snares' }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledWith({ SS: 1 });
  });
});
