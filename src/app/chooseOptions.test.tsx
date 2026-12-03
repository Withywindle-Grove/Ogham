// @vitest-environment jsdom
// The optional rules of setting rules being added to a running campaign (ticket #444; mockup december/60, frame 60-2,
// approved 2026-12-03): the shared rule rows, "Use all defaults" and its count. Invented rules.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultChoices, type Choices, type OptionalRule } from '../modules/library/options.ts';
import { ChooseOptions } from './SettingRulesAdd.tsx';

afterEach(cleanup);

const ON_OFF = [{ id: 'off', name: 'Off', notes: '' }, { id: 'on', name: 'On', notes: '' }];
const rule = (over: Partial<OptionalRule> & { id: string; name: string }): OptionalRule => ({
  choices: ON_OFF, defaultChoice: 'off', changeLater: 'allow', notes: '', category: '', source: '', ruleKey: '', extends: '', ...over,
});
const TIDES = rule({ id: 'tides', name: 'Tides', source: 'p. 4', changeLater: 'warn' });
const TOLLS = rule({ id: 'tolls', name: 'Ferry tolls', source: 'p. 6', changeLater: 'lock' });
const REEDS = rule({ id: 'reeds', name: 'Reed cutting' });

const onAdd = vi.fn<(choices: Choices) => void>();
function Step({ options, start = defaultChoices(options) }: { options: OptionalRule[]; start?: Choices }) {
  const [choices, setChoices] = useState(start);
  return (
    <ChooseOptions
      choosing={{ packId: 'pack-almanac', name: 'Salt Marsh Almanac', options, choices, imported: false }}
      busy={false}
      problem={null}
      onChange={setChoices}
      onAdd={() => onAdd(choices)}
      onCancel={() => undefined}
    />
  );
}
const row = (name: string) => screen.getByRole('group', { name });

describe('optional rules while adding setting rules mid-campaign', () => {
  // Purpose: each row says its page, and only a rule that locks says it can't change once added; the old explaining
  // line above the list is gone.
  it('says "Can\'t change once added" on the rules that lock, and nowhere else', () => {
    render(<Step options={[TIDES, TOLLS]} />);
    expect(row('Ferry tolls').textContent).toBe("Ferry tollsp. 6. Can't change once added");
    expect(row('Tides').textContent).toBe('Tidesp. 4');
    expect(screen.queryByText(/Pick them now/)).toBeNull();
  });

  // Purpose: a rule with no page says the setting rules' name, so a changed one never starts with a comma.
  it('a rule without a page says where it comes from, changed or not', async () => {
    const user = userEvent.setup();
    render(<Step options={[REEDS]} />);
    expect(row('Reed cutting').textContent).toBe('Reed cuttingSalt Marsh Almanac');
    await user.click(screen.getByRole('switch', { name: 'Reed cutting' }));
    expect(row('Reed cutting').textContent).toBe('Reed cuttingSalt Marsh Almanac, changed (the book: Off)');
  });

  // Purpose: every rule is open here, one that locks afterwards too; what is added is every rule's choice, as before;
  // "Use all defaults" puts them all back, and the count follows.
  it('adds every choice, a locking one changed too; "Use all defaults" puts them back', async () => {
    const user = userEvent.setup();
    render(<Step options={[TIDES, TOLLS]} />);
    expect(screen.getByText('All defaults')).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: 'Ferry tolls' }));
    expect(screen.getByText('1 choice changed from the defaults')).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: 'Tides' }));
    expect(screen.getByText('2 choices changed from the defaults')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add to this campaign' }));
    expect(onAdd).toHaveBeenLastCalledWith({ tides: 'on', tolls: 'on' });
    await user.click(screen.getByRole('button', { name: 'Use all defaults' }));
    expect(screen.getByText('All defaults')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add to this campaign' }));
    expect(onAdd).toHaveBeenLastCalledWith({ tides: 'off', tolls: 'off' });
  });

  // Purpose (#499): an option whose id is a name every object inherits, with no choice stored, is at its default.
  it('an option with the id "constructor" and no stored choice is at its default, and counts no change', () => {
    render(<Step options={[rule({ id: 'constructor', name: 'Raft building' })]} start={{}} />);
    expect(within(row('Raft building')).getByRole('switch').getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('All defaults')).toBeTruthy();
  });
});
