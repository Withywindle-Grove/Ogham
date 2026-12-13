// @vitest-environment jsdom
// The Parties rule's ⓘ (A14, text ruled 2026-10-26; #1133 A swaps "company" for "party" in it, review finding 5 of
// PR 1261): the ruled sentence, with only that word swapped.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CompaniesAbout } from './appRules.tsx';

afterEach(cleanup);

// Purpose: the ⓘ reads the ruled sentence word for word, with only "company" and "companies" swapped for "party" and "parties".
it('the Parties ⓘ reads the ruled sentence with only the word swapped', () => {
  render(<CompaniesAbout onClose={() => undefined} />);
  const dialog = screen.getByRole('dialog', { name: 'Parties' });
  expect(dialog.querySelector('.reading')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
    "A party is the party's shared charter: how treasure is split and how votes go. You can play without one; the GM turns parties on in Rules for this campaign.",
  );
});
