// @vitest-environment jsdom
// The GM's line (page 32, M3g; fxl-2): its closed eye is spoken as the town place's GM line's eye is (tri-3), so a
// screen reader says the facts are hidden from the players, and no visible word says it (fixes loop FX3, ⚑ 1).
// Invented words only.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GM_ONLY_LABEL } from '../modules/expedition/personHolds.ts';
import { GmLine } from './GmLine.tsx';

afterEach(cleanup);

describe("the GM's line", () => {
  // Purpose: the closed eye has the town place's spoken name, "Only you see this.", and the line's visible text is the
  // hidden facts alone.
  it('names its eye as the town place does, with no visible label', () => {
    render(<GmLine>Cursed, 3 charges left.</GmLine>);
    const eye = screen.getByRole('img', { name: GM_ONLY_LABEL });
    expect(eye.getAttribute('aria-label')).toBe('Only you see this.');
    expect(eye.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelector('.gm-line')?.textContent).toBe('Cursed, 3 charges left.');
  });
});
