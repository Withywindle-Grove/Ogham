// @vitest-environment jsdom
// The optional rules list reads only the choices that were made (ticket #499): an option id is a pack author's word, so
// it may also be a name every object inherits ("constructor").
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { OptionalRule } from '../modules/library/options.ts';
import { OptionalRules } from './OptionalRules.tsx';

afterEach(() => cleanup());

const rule: OptionalRule = {
  id: 'constructor',
  name: 'Raft building',
  choices: [
    { id: 'slow', name: 'Slow', notes: '' },
    { id: 'quick', name: 'Quick', notes: '' },
  ],
  defaultChoice: 'slow',
  changeLater: 'allow',
  notes: '',
  category: '',
  source: '',
  ruleKey: '',
  extends: '',
};

describe('OptionalRules', () => {
  it('shows an option with the id "constructor" and no stored choice at its default, and counts no change', () => {
    render(<OptionalRules options={[rule]} choices={{}} packName="Fen Rules" onChange={() => {}} />);
    expect(screen.getByRole('button', { name: /^Slow/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('All defaults')).toBeTruthy();
  });
});
