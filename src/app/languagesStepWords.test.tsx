// @vitest-environment jsdom
// The Languages step's lines that name the Other button (#1133 A: no "…" in a button's words, so a line names it as
// it now reads, 06 rule 20; review nit 8 of PR 1261: the line keeps its full stop). Invented content only (hard rule 2).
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

// Purpose: a search that finds nothing says so in a whole sentence that names Other as the button reads.
it('a search with no match: "No language by that name. Type it with Other."', () => {
  step(13);
  fireEvent.change(screen.getByLabelText('Search languages'), { target: { value: 'Heron' } });
  expect(screen.getByText('No language by that name. Type it with Other.')).toBeTruthy();
});

// Purpose: with no language offered, the line names Other as the button reads, with no "…".
it('no language offered: the line names Other with no "…"', () => {
  step(0);
  expect(screen.getByText('Your setting lists no other language. Type one with Other, or ask your GM.')).toBeTruthy();
});
