// @vitest-environment jsdom
// The log from the top row (ruled 2026-10-23; full screen everywhere, 2026-10-24): over the screen, which keeps
// its place; it follows a finger dragged down from its top and closes on a long enough drag. Live updates: a new
// log entry from any device reloads the screens behind, once per burst.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { noteOwnRequest, ownWriteDone } from '../core/ownWrites.ts';
import { CampaignLog, LogButton, useLogVersion } from './campaignLog.tsx';

// The log itself is tested elsewhere; here it's a stand-in that can report an undo.
vi.mock('./LogView.tsx', () => ({
  LogView: ({ onChanged }: { onChanged?: () => void }) => (
    <section aria-label="Log">
      <h2>Log</h2>
      <button type="button" onClick={onChanged}>
        Undo
      </button>
    </section>
  ),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const user = { id: 'user-sam', roles: {} } as unknown as CurrentUser;
// A stand-in for the live connection: `arrive` plays a new log entry from another device.
const listeners = new Set<(payload: { new: Record<string, unknown> }) => void>();
const arrive = (targetTable = 'actors', requestId?: string) => {
  for (const listener of listeners) listener({ new: { target_table: targetTable, request_id: requestId } });
};
const db = {
  channel: () => {
    let listener: ((payload: { new: Record<string, unknown> }) => void) | null = null;
    const channel = {
      on: (_kind: string, filter: { table?: string }, onNew: (payload: { new: Record<string, unknown> }) => void) => {
        // Only the log's lines are played here; the rows players follow directly are another channel.
        if (filter.table === 'events') listener = onNew;
        return channel;
      },
      subscribe: () => {
        if (listener) listeners.add(listener);
        return channel;
      },
      unsubscribe: () => listener && listeners.delete(listener),
    };
    return channel;
  },
  removeChannel: async (channel: { unsubscribe: () => void }) => channel.unsubscribe(),
} as unknown as Db;

/** A screen with something typed into it and its own count of undos, the way a real screen keeps its place. */
function Screen() {
  const [typed, setTyped] = useState('');
  const version = useLogVersion();
  return (
    <main>
      <LogButton />
      <label>
        Draft
        <input value={typed} onChange={(event) => setTyped(event.target.value)} />
      </label>
      <p>Reloaded {version} times</p>
    </main>
  );
}

/** Two screen parts that name their tables: one reads characters, one reads sessions. */
function Parts() {
  const actors = useLogVersion(['actors']);
  const sessions = useLogVersion(['sessions']);
  return (
    <main>
      <p>Characters reloaded at {actors}</p>
      <p>Sessions reloaded at {sessions}</p>
    </main>
  );
}

function parts() {
  return render(
    <CampaignLog db={db} user={user} campaignId="campaign-reedmouth">
      <Parts />
    </CampaignLog>,
  );
}

function app() {
  return render(
    <CampaignLog db={db} user={user} campaignId="campaign-reedmouth">
      <Screen />
    </CampaignLog>,
  );
}

const drag = (handle: HTMLElement, from: number, to: number) => {
  fireEvent.pointerDown(handle, { clientY: from, pointerId: 1 });
  fireEvent.pointerMove(handle, { clientY: to, pointerId: 1 });
  fireEvent.pointerUp(handle, { clientY: to, pointerId: 1 });
};

describe('the Log button in the top row', () => {
  it('shows only inside a campaign', () => {
    render(<LogButton />);
    expect(screen.queryByRole('button', { name: 'Log' })).toBeNull();
    cleanup();
    app();
    expect(screen.getByRole('button', { name: 'Log' })).toBeTruthy();
  });

  it('opens full screen over the screen; closing it leaves the screen as it was', async () => {
    const person = userEvent.setup();
    app();
    await person.type(screen.getByLabelText('Draft'), 'Owes the ferryman');
    await person.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByRole('dialog', { name: 'Log' }).className).toBe('log-panel');
    // The screen behind is still there, untouched.
    expect((screen.getByLabelText('Draft') as HTMLInputElement).value).toBe('Owes the ferryman');

    await person.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Log' })).toBeNull();
    expect((screen.getByLabelText('Draft') as HTMLInputElement).value).toBe('Owes the ferryman');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Log' }));
  });

  it('follows a finger dragged down from its top; a short drag springs back, a long one closes it', async () => {
    const person = userEvent.setup();
    app();
    await person.click(screen.getByRole('button', { name: 'Log' }));
    const top = screen.getByTestId('log-sheet-handle');
    fireEvent.pointerDown(top, { clientY: 40, pointerId: 1 });
    fireEvent.pointerMove(top, { clientY: 70, pointerId: 1 });
    expect(screen.getByRole('dialog', { name: 'Log' }).style.transform).toBe('translateY(30px)');
    fireEvent.pointerUp(top, { clientY: 70, pointerId: 1 });
    expect(screen.getByRole('dialog', { name: 'Log' }).style.transform).toBe('');
    // Dragging up does nothing: it's already full screen.
    drag(top, 300, 100);
    expect(screen.getByRole('dialog', { name: 'Log' })).toBeTruthy();
    drag(top, 40, 300);
    expect(screen.queryByRole('dialog', { name: 'Log' })).toBeNull();
  });

  it('tapping outside or Escape closes it; tapping inside doesn’t', async () => {
    const person = userEvent.setup();
    app();
    await person.click(screen.getByRole('button', { name: 'Log' }));
    await person.click(screen.getByRole('heading', { name: 'Log' }));
    expect(screen.getByRole('dialog', { name: 'Log' })).toBeTruthy();
    await person.click(screen.getByRole('dialog', { name: 'Log' }).parentElement!);
    expect(screen.queryByRole('dialog', { name: 'Log' })).toBeNull();

    await person.click(screen.getByRole('button', { name: 'Log' }));
    await person.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Log' })).toBeNull();
  });

  it('a new log entry from another device reloads the screen behind, once for a burst', async () => {
    vi.useFakeTimers();
    try {
      app();
      expect(screen.getByText('Reloaded 0 times')).toBeTruthy();
      act(() => {
        arrive();
        arrive();
        arrive();
      });
      expect(screen.getByText('Reloaded 0 times')).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Reloaded 1 times')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // A tap on this device reloads the screens once, at the moment its command answers, and not again for the
  // command's own log lines coming back over the live connection, before or after the answer.
  it('this device’s own command reloads the screen behind once, at its answer, and its own lines reload nothing more', () => {
    vi.useFakeTimers();
    try {
      app();
      noteOwnRequest('request-own');
      act(() => arrive('actors', 'request-own'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Reloaded 0 times')).toBeTruthy();
      act(() => ownWriteDone());
      expect(screen.getByText('Reloaded 1 times')).toBeTruthy();
      act(() => arrive('inventory_lines', 'request-own'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Reloaded 1 times')).toBeTruthy();
      act(() => arrive('events', 'request-own'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Reloaded 1 times')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // Each command that answers reloads the screens for its own answer: three answers, three reloads, and no more
  // after the wait.
  it('each own command that answers reloads the screen behind once', () => {
    vi.useFakeTimers();
    try {
      app();
      act(() => ownWriteDone());
      act(() => ownWriteDone());
      act(() => ownWriteDone());
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Reloaded 3 times')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // A line of another device's command (another request id, or none) still reloads, as before.
  it('a line with another request id still reloads the screen behind', () => {
    vi.useFakeTimers();
    try {
      app();
      noteOwnRequest('request-own');
      act(() => arrive('actors', 'request-of-another-device'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Reloaded 1 times')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // A change to the setting rules forgets the kept copy only when its line arrives, so that line reloads even when
  // the command was this device's own.
  it('an own line about the setting rules still reloads the screen behind', () => {
    vi.useFakeTimers();
    try {
      app();
      noteOwnRequest('request-rules');
      act(() => arrive('library_entries', 'request-rules'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Reloaded 1 times')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // Reload by table (fix A1): a part that names its tables reloads only when one of them changed. One tap must not
  // reload the parts that read nothing it wrote.
  it('an own command that tells its tables reloads only the parts that read them', () => {
    parts();
    act(() => ownWriteDone('request-move', ['actors', 'inventory_lines']));
    expect(screen.getByText('Characters reloaded at 1')).toBeTruthy();
    expect(screen.getByText('Sessions reloaded at 0')).toBeTruthy();
  });

  // When the tables are not known, every part reloads, as before: the safe side.
  it('an own command whose tables are not known reloads every part', () => {
    parts();
    act(() => ownWriteDone('request-function'));
    expect(screen.getByText('Characters reloaded at 1')).toBeTruthy();
    expect(screen.getByText('Sessions reloaded at 1')).toBeTruthy();
  });

  // Another device's change comes as log lines, each naming its table: only the parts that read those tables reload.
  it('a line from another device reloads only the parts that read its table', () => {
    vi.useFakeTimers();
    try {
      parts();
      act(() => arrive('sessions', 'request-of-another-device'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Characters reloaded at 0')).toBeTruthy();
      expect(screen.getByText('Sessions reloaded at 1')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // A change of the setting rules changes what many parts show from the kept rules: it is never by table.
  it('a line about the setting rules reloads every part', () => {
    vi.useFakeTimers();
    try {
      parts();
      act(() => arrive('library_entries', 'request-of-another-device'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Characters reloaded at 1')).toBeTruthy();
      expect(screen.getByText('Sessions reloaded at 1')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  // The safety net: an own command wrote a table it did not tell. Its log line names the table, and the part that
  // reads it reloads then; the part the answer already reloaded does not reload again.
  it('an own line that names a table the answer did not cover reloads the parts that read it, late', () => {
    vi.useFakeTimers();
    try {
      parts();
      noteOwnRequest('request-short-list');
      act(() => ownWriteDone('request-short-list', ['actors']));
      expect(screen.getByText('Sessions reloaded at 0')).toBeTruthy();
      act(() => arrive('actors', 'request-short-list'));
      act(() => arrive('sessions', 'request-short-list'));
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.getByText('Characters reloaded at 1')).toBeTruthy();
      expect(screen.getByText('Sessions reloaded at 2')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('an undo in the log reloads the screen behind in place', async () => {
    const person = userEvent.setup();
    app();
    expect(screen.getByText('Reloaded 0 times')).toBeTruthy();
    await person.click(screen.getByRole('button', { name: 'Log' }));
    await person.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('Reloaded 1 times')).toBeTruthy();
  });

  it('after an undo, focus stays where it was in the log', async () => {
    const person = userEvent.setup();
    app();
    await person.click(screen.getByRole('button', { name: 'Log' }));
    await person.click(screen.getByRole('button', { name: 'Undo' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo' }));
  });

  it('Tab moves round the log and doesn’t leave it while it’s open', async () => {
    const person = userEvent.setup();
    app();
    await person.click(screen.getByRole('button', { name: 'Log' }));
    await person.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    await person.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo' }));
    await person.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    await person.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo' }));
  });

  it('the page behind doesn’t scroll while the log is open, and scrolls again after', async () => {
    const person = userEvent.setup();
    app();
    await person.click(screen.getByRole('button', { name: 'Log' }));
    expect(document.body.style.overflow).toBe('hidden');
    await person.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.body.style.overflow).toBe('');
  });
});
