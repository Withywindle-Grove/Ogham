// @vitest-environment jsdom
// The Languages step's empty lines (#1133 A: they named Other as it reads; #1133 R4-55, Francis 2026-12-19: now the
// fact only, the how-to sentence gone; each keeps its full stop). Invented content only (hard rule 2).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import type { LanguagesPlan } from '../modules/characters/languagesStep.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LanguagesStep } from './LanguagesStep.tsx';

afterEach(cleanup);

const plan = (offered: number): LanguagesPlan => ({
  given: [],
  offered: Array.from({ length: offered }, (_, i) => ({ id: `tongue-${i}`, name: `Marsh tongue ${i + 1}`, blurb: '', note: '', source: '', range: '', leave: '' })),
  count: 1,
  ability: 'WIT',
  score: 13,
  die: '',
  closed: 0,
  closedRows: [],
});

const step = (offered: number) =>
  render(
    <ToastHost>
      <LanguagesStep plan={plan(offered)} initial={{ chosen: [], others: [] }} title="Languages" why="What you speak." help={null} onSave={async () => true} onBack={() => undefined} />
    </ToastHost>,
  );

// Purpose: a search that finds nothing says so in one sentence, the fact only (#1133 R4-55: the how-to went; the
// Other button is on the screen).
it('a search with no match: "No language by that name."', () => {
  step(13);
  fireEvent.change(screen.getByLabelText('Search languages'), { target: { value: 'Heron' } });
  expect(screen.getByText('No language by that name.')).toBeTruthy();
  expect(screen.queryByText(/Type it with Other/)).toBeNull();
});

// Purpose: with no language offered, the line says so, the fact only (#1133 R4-55).
it('no language offered: "Your setting lists no other language."', () => {
  step(0);
  expect(screen.getByText('Your setting lists no other language.')).toBeTruthy();
  expect(screen.queryByText(/Type one with Other/)).toBeNull();
});
