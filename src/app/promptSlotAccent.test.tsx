// @vitest-environment jsdom
// One accent a screen on the players' Scene (hard rule 7; review of PR 1056, finding 2). The tests, purpose first:
//   - The prompt slot says whether a prompt in it holds an accent button now, and again when that changes.
//   - The players' Move on is the accent by default, and plain when told another part holds the accent.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { PlayersMoveOn } from './PlayersWhereTo.tsx';
import { PromptSlot } from './PromptSlot.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => cleanup());

// The props as the fix gives them, read loosely so this file builds before the fix.
const Slot = PromptSlot as unknown as (props: { children: ReactNode; onAccent?: (held: boolean) => void; settleMs?: number }) => ReactElement;
const MoveOn = PlayersMoveOn as unknown as (props: Record<string, unknown>) => ReactElement;

describe('the prompt slot’s accent (finding 2)', () => {
  // Purpose: a prompt with an accent button makes the slot say so; with none it says not; the change is told again.
  it('says whether a prompt holds the accent', async () => {
    const onAccent = vi.fn();
    const { rerender } = render(
      <Slot onAccent={onAccent} settleMs={0}>
        <div key="rest">
          <button type="button" className="button-primary">
            Rest
          </button>
        </div>
      </Slot>,
    );
    expect(onAccent).toHaveBeenLastCalledWith(true);
    rerender(
      <Slot onAccent={onAccent} settleMs={0}>
        <div key="rest">
          <button type="button" className="button-secondary">
            Got it
          </button>
        </div>
      </Slot>,
    );
    // The slot watches its prompts as they change (a mutation is told after the render).
    await waitFor(() => expect(onAccent).toHaveBeenLastCalledWith(false));
  });
});

describe('the players’ Move on (finding 2)', () => {
  const props = {
    db: null as unknown as Db,
    user: { id: 'sam', roles: {} } as CurrentUser,
    campaignId: 'c1',
    read: { ways: [], failed: false, retry: () => undefined },
    group: 1,
    here: 'The jetty',
    caller: null,
  };

  // Purpose: Move on is the accent unless told another part holds it; then it is plain.
  it('is plain when another part holds the accent', () => {
    const { rerender } = render(
      <ToastHost>
        <MoveOn {...props} />
      </ToastHost>,
    );
    expect(screen.getByRole('button', { name: 'Move on' }).className).toContain('raised-tile--accent');
    rerender(
      <ToastHost>
        <MoveOn {...props} accent={false} />
      </ToastHost>,
    );
    const plain = screen.getByRole('button', { name: 'Move on' });
    expect(plain.className).toContain('raised-tile--quiet');
    expect(plain.className).not.toContain('raised-tile--accent');
  });
});
