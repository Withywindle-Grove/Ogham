// @vitest-environment jsdom
// The gallery's players page draws the Player tab's light tile (lsc-1 to lsc-4; page 91, 91-L2b). Purposes: three lit
// lights draw the 96 px ring glowing with the turns inside it: one just lit (a full arc), one on its last turn ("Last
// turn" with the warning sign, never colour alone), one that never runs out (a dashed track, no arc, "burns on"); then
// one light not lit (no arc, no glow), several (the flame), a holder burnt out ("Burnt out", no buttons), and the messy
// one (a long name, 999 turns). Each row is the ring, then the name and the warning line where due, nothing else.
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { PlayersStandardSpecimens } from './PlayersStandardSpecimens.tsx';

afterEach(cleanup);

function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <figure>
      <figcaption>{name}</figcaption>
      <div className="stage">{children}</div>
    </figure>
  );
}

/** What the light ring shows inside it ("6 turns"; "burns on"). */
const ringWords = (ring: Element) => [ring.querySelector('.light-ring__figure')?.textContent, ring.querySelector('.light-ring__word')?.textContent].filter(Boolean).join(' ');

describe('the gallery’s light tile', () => {
  it('draws the lit rings glowing with their turns, the last turn warned, a dashed light, the three not burning and the messy one', () => {
    render(<PlayersStandardSpecimens Specimen={Specimen} />);
    const [full, low, endless, messy] = screen.getAllByRole('button', { name: /^Put out / });
    const block = (ring: Element) => ring.closest('.light-block')!;

    expect(full!.getAttribute('aria-label')).toBe('Put out Storm lantern');
    expect(full!.querySelector('.status-ring__arc')).not.toBeNull();
    expect(full!.querySelector('.light-ring__mark--lit')).not.toBeNull();
    expect(ringWords(full!)).toBe('6 turns');
    expect(block(full!).querySelector('.warning-sign')).toBeNull();

    expect(ringWords(low!)).toBe('1 turn');
    expect(block(low!).querySelector('.light-block__name')!.textContent).toBe('Rushlight');
    expect(block(low!).querySelector('.light-block__words')!.textContent).toBe('Last turn');
    expect(block(low!).querySelector('.light-block__words .warning-sign')).not.toBeNull();

    expect(endless!.querySelector('.status-ring__track--endless')).not.toBeNull();
    expect(endless!.querySelector('.status-ring__arc')).toBeNull();
    expect(ringWords(endless!)).toBe('burns on');

    expect(ringWords(messy!)).toBe('999 turns');
    expect(block(messy!).querySelector('.light-block__name')!.textContent).toBe('Hooded lantern of the drowned bell');

    const torch = screen.getByRole('button', { name: 'Light Torch' });
    expect(torch.querySelector('.status-ring__arc')).toBeNull();
    expect(torch.querySelector('.light-ring__mark--lit')).toBeNull();
    expect(screen.getByRole('button', { name: 'Light: choose which' })).toBeTruthy();
    const burnt = screen.getByRole('button', { name: 'Light Storm lantern' });
    expect(ringWords(burnt)).toBe('0 turns');
    expect(block(burnt).querySelector('.light-block__words')!.textContent).toBe('Burnt out');
    // No "Light" heading on any of them (lt-4).
    expect(screen.queryAllByRole('heading', { name: 'Light' })).toHaveLength(0);
  });

  // Purpose (lsc-1, lsc-4): each row is the ring, then the name and the warning line where due; no toggle, no Refill,
  // no Light another, and nothing under a row.
  it('puts the ring at the left of each row, the name beside it, and no other control', () => {
    render(<PlayersStandardSpecimens Specimen={Specimen} />);
    const rows = document.querySelectorAll('.light-block__row');
    expect(rows.length).toBe(7);
    for (const row of rows) {
      const [ring, body, ...rest] = [...row.children];
      expect(ring!.classList.contains('light-ring')).toBe(true);
      expect(body!.classList.contains('light-block__body')).toBe(true);
      expect(rest).toHaveLength(0);
      expect(within(row as HTMLElement).queryByRole('switch')).toBeNull();
      expect(within(row as HTMLElement).queryByRole('button', { name: /Refill|Light another|Use a charge/ })).toBeNull();
      expect(row.nextElementSibling).toBeNull();
    }
  });
});
