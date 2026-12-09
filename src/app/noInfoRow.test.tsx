// @vitest-environment jsdom
// cef-9 (creation-entry-format, sitting A, 2026-12-06; frame 70-F4): a row whose entry has nothing beyond its short
// line shows no ⓘ, on the steps that draw creation's Option rows; each caller passes the entry its pop-up shows.
// Invented content only (hard rule 2).
//
// The open check (the rulings' Caveat), run first against the build before cef-9 (base 99268ffa): no row dropped its
// ⓘ for an empty entry. Net mender's row below showed its ⓘ and opened "Your setting says nothing more about Net
// mender." (`PickRow` drew the ⓘ whenever a caller passed `onOpen`, and every caller with an entry passed it.)
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { traitListsOf, traitLines } from '../modules/characters/traitLists.ts';
import type { LanguagesPlan } from '../modules/characters/languagesStep.ts';
import { entryHasMore } from '../ui/entryHasMore.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { ItemEntry, itemEntryContent } from './ItemEntry.tsx';
import { LanguagesStep } from './LanguagesStep.tsx';
import { TraitListStep } from './TraitListStep.tsx';

afterEach(cleanup);

const rowOf = (name: string) => screen.getByRole('checkbox', { name: `Pick ${name}` }).closest('.pick-row') as HTMLElement;
const hasInfo = (name: string) => !!rowOf(name).querySelector('button.pick-row__body .icon');
const keepsRoom = (name: string) => !!rowOf(name).querySelector('.pick-row__no-info .icon');

// A list with no die, so no Roll line: Net mender has nothing but its name; Eel smoker has its rules.
const [list] = traitListsOf([
  {
    kind: 'traitList',
    packEntryId: 'fen-trades',
    name: 'Fen trades',
    data: {
      entries: [
        { id: 'net-mender', name: 'Net mender' },
        { id: 'eel-smoker', name: 'Eel smoker', blurb: 'Smoke and salt.', notes: 'Knows the smoking sheds.' },
      ],
    },
  },
]);

describe('cef-9 on a trait list', () => {
  it('an entry with nothing more: no ⓘ, its room kept, Pick picks; one with rules keeps its ⓘ and opens', async () => {
    // Purpose: on a trait step the empty entry's row is not a tap for nothing, and the rest open as before.
    const onSave = vi.fn(async () => true);
    render(
      <ToastHost>
        <TraitListStep list={list!} chosen={[]} {...traitLines(list!)} help={null} counter={{ at: 6, of: 8 }} itemName={() => undefined} onSave={onSave} onBack={() => undefined} />
      </ToastHost>,
    );
    const user = userEvent.setup();
    expect(hasInfo('Net mender')).toBe(false);
    expect(keepsRoom('Net mender')).toBe(true);
    expect(screen.queryByRole('button', { name: /Net mender/ })).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'Pick Net mender' }));
    expect(screen.getByRole('checkbox', { name: 'Pick Net mender' }).getAttribute('aria-checked')).toBe('true');
    expect(hasInfo('Eel smoker')).toBe(true);
    await user.click(screen.getByRole('button', { name: /Eel smoker/ }));
    expect(screen.getByText('Knows the smoking sheds.')).toBeTruthy();
    expect(screen.queryByText(/Your setting says nothing more/)).toBeNull();
  });
});

describe('cef-9 on Languages', () => {
  it('a language with no words of its own has no ⓘ; one with a note keeps it', () => {
    // Purpose: the Languages step passes its rows' entries, so a bare tongue is picked straight from the list.
    const plan: LanguagesPlan = {
      given: [{ id: 'reedspeech', name: 'Reedspeech', blurb: '', note: '', source: '', from: 'everyone' }],
      offered: [
        { id: 'heron-cant', name: 'Heron cant', blurb: '', note: '', source: '', range: '', leave: '' },
        { id: 'mudtongue', name: 'Mudtongue', blurb: '', note: 'Spoken only at low tide.', source: '', range: '', leave: '' },
      ],
      count: 1,
      ability: 'WIT',
      score: 13,
      die: '',
      closed: 0,
      closedRows: [],
    };
    render(
      <ToastHost>
        <LanguagesStep plan={plan} initial={{ chosen: [], others: [] }} title="Languages" why="What you speak." help={null} onSave={async () => true} onBack={() => undefined} />
      </ToastHost>,
    );
    expect(hasInfo('Heron cant')).toBe(false);
    expect(keepsRoom('Heron cant')).toBe(true);
    expect(hasInfo('Mudtongue')).toBe(true);
    // A given tongue's entry says where it comes from, so it keeps its ⓘ.
    expect(screen.getByRole('button', { name: /Reedspeech/ }).querySelector('.icon')).not.toBeNull();
  });
});

describe("cef-9 on an item's entry (weapon skills)", () => {
  const bare = { packEntryId: 'reed-spear', name: 'Reed spear', data: {} };
  const priced = { packEntryId: 'bog-sling', name: 'Bog sling', data: { value: 3, weightCoin: 10 } };

  it("counts an item's lines and source as more, as its pop-up draws them", () => {
    // Purpose: a weapon with no description but a cost or weight keeps its ⓘ, and its pop-up no longer says
    // "nothing more" above those lines.
    expect(entryHasMore(itemEntryContent(bare))).toBe(false);
    expect(entryHasMore(itemEntryContent(priced))).toBe(true);
    expect(entryHasMore(itemEntryContent({ ...bare, data: { source: 'Fen Rules, p. 40' } }))).toBe(true);
    render(<ItemEntry item={priced} onClose={() => {}} />);
    expect(screen.queryByText(/Your setting says nothing more/)).toBeNull();
    cleanup();
    render(<ItemEntry item={bare} onClose={() => {}} />);
    expect(screen.getByText('Your setting says nothing more about Reed spear.')).toBeTruthy();
  });
});
