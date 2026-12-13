// @vitest-environment jsdom
// The Parties rule's ⓘ (A14, text ruled 2026-10-26; #1133 A, PR 1261): the sentence Francis chose on 13 Dec 2026
// ("A party has a shared charter: …"), in place of the word-swapped one that said "party" twice.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CompaniesAbout } from './appRules.tsx';

afterEach(cleanup);

// Purpose: the ⓘ reads, word for word, the sentence Francis chose on 13 Dec 2026.
it('the Parties ⓘ reads the sentence Francis chose on 13 Dec 2026', () => {
  render(<CompaniesAbout onClose={() => undefined} />);
  const dialog = screen.getByRole('dialog', { name: 'Parties' });
  expect(dialog.querySelector('.reading')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
    "A party has a shared charter: how treasure is split and how votes go. You can play without one; the GM turns parties on in Rules for this campaign.",
  );
});
