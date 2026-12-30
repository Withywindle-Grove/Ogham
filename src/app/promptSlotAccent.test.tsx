// @vitest-environment jsdom
// One accent a screen where the cards change places (hard rule 7; review of PR 1056, finding 2; std-26, #2457). The rule
// itself is accentTurn.test.tsx's. The tests, purpose first:
//   - The prompt slot puts its newest prompt on top; the main color goes with the top one.
//   - The GM's main button (Move on, or Resume with no session) is quiet while a card on the page has the main color.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { AccentTurns, TurnButton } from './accentTurn.tsx';
import { GmBottomTiles } from './GmScenePage.tsx';
import { PromptSlot } from './PromptSlot.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => cleanup());

const inColor = () => [...document.querySelectorAll('.button-primary, .raised-tile--accent')].map((b) => b.textContent);

describe('the prompt slot’s accent (finding 2)', () => {
  const Prompt = ({ name, there = true }: { name: string; there?: boolean }) => (there ? <TurnButton>{name}</TurnButton> : null);
  const slot = (late: boolean): ReactElement => (
    <AccentTurns>
      <PromptSlot settleMs={0}>
        <Prompt key="old" name="Old" />
        <Prompt key="new" name="New" there={late} />
      </PromptSlot>
    </AccentTurns>
  );

  // Purpose: a prompt that comes later goes on top of the slot, and takes the main color from the one that had it.
  it('goes with the prompt on top', async () => {
    const { rerender } = render(slot(false));
    expect(inColor()).toEqual(['Old']);
    // The slot orders by the time each prompt came.
    await new Promise((done) => setTimeout(done, 5));
    rerender(slot(true));
    await waitFor(() => expect([...document.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['New', 'Old']));
    expect(inColor()).toEqual(['New']);
  });
});

describe('the GM’s Move on (std-26)', () => {
  const page = (card: boolean) => (
    <ToastHost>
      <AccentTurns>
        {card && <TurnButton>Eat</TurnButton>}
        <GmBottomTiles db={null as unknown as Db} user={{ id: 'gm', roles: {} } as CurrentUser} campaignId="c1" party={[]} onRegion={() => undefined} accent step="Next turn" onStep={() => undefined} onMoveOn={() => undefined} />
      </AccentTurns>
    </ToastHost>
  );

  // Purpose: Move on has the main color, is quiet while a card has it, and has it again when the card goes.
  it('is quiet while a card has the main color', () => {
    const { rerender } = render(page(false));
    expect(inColor()).toEqual(['Move on']);
    rerender(page(true));
    expect(inColor()).toEqual(['Eat']);
    expect(screen.getByRole('button', { name: 'Move on' }).className).toContain('raised-tile--quiet');
    rerender(page(false));
    expect(inColor()).toEqual(['Move on']);
  });
});
