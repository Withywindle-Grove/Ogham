// @vitest-environment jsdom
// A tap shown at once, as a screen shows it (perf P7b, #730; pst-1, pst-5, pst-9; ⚑ 1 of P7b, ruled C). Purposes:
//   1. A tap that went back says one sentence per kind: someone changed it first (with the value now where known),
//      no right, a retired campaign (⚑ 2), no answer; any other failure "Not saved. Try again." (⚑ 3).
//   2. The tap's toast shows at once; refused, it turns into the error toast in its place, with no Undo; if it has gone,
//      a fresh error toast shows.
//   3. On something taken away (a silent go-back, pst-5), no toast at all.
//   4. The toast's Undo waits for the tap's answer and does nothing when the tap went back.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_ANSWER, type WentBack } from '../core/commandQueue.ts';
import { notAllowed, ok, RETIRED, stale, type CommandResult } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { ToastHost, useToast } from '../ui/ToastHost.tsx';
import { inRefusalWords, NOT_ALLOWED_WORDS, NOT_SAVED_WORDS, RETIRED_WORDS, STALE_WORDS, useTapState, useTapToast, wentBackWords } from './tapShown.tsx';

const went = vi.hoisted(() => ({ back: null as WentBack | null }));
vi.mock('../core/commandQueue.ts', async (original) => ({ ...(await original<typeof import('../core/commandQueue.ts')>()), lastWentBack: () => went.back }));

afterEach(() => {
  cleanup();
  went.back = null;
});

const db = {} as Db;
const of = { db, campaignId: 'camp-reed', keys: ['coin:wren'] };

describe('the words of a tap that went back', () => {
  it('says one sentence per kind, with the value now on a stale refusal where it is known', () => {
    const refused = (result: CommandResult<null>) => result as { reason: string; message: string };
    expect(wentBackWords(refused(stale()))).toBe(STALE_WORDS);
    expect(wentBackWords(refused(stale()), '20')).toBe("Someone changed this first. It's 20 now.");
    expect(wentBackWords(refused(notAllowed()))).toBe(NOT_ALLOWED_WORDS);
    expect(wentBackWords(refused(notAllowed(RETIRED)))).toBe('This campaign is retired.');
    expect(RETIRED_WORDS).toBe('This campaign is retired.');
    expect(wentBackWords({ reason: 'failed', message: NO_ANSWER })).toBe("Not saved: the server didn't answer.");
    expect(wentBackWords({ reason: 'failed', message: 'Say how many: a whole number, 1 or more.' })).toBe('Not saved. Try again.');
    expect(NOT_SAVED_WORDS).toBe('Not saved. Try again.');
  });

  // Purpose (⚑ 1, Francis: A): a spend refused as short reads as someone changing it first, with the coin now.
  it('says a spend refused as short as changed first, with the value now', () => {
    expect(wentBackWords({ reason: 'stale', message: 'Not enough herons.' }, '8 herons')).toBe("Someone changed this first. It's 8 herons now.");
  });

  // Purpose (⚑ 4): a caller that waits for the answer gets the same sentences on a refusal, and an agreed result as it was.
  it("puts a waiting caller's refusal in the same sentences", () => {
    expect(inRefusalWords(notAllowed(RETIRED))).toMatchObject({ ok: false, message: RETIRED_WORDS });
    expect(inRefusalWords(stale())).toMatchObject({ ok: false, reason: 'stale', message: STALE_WORDS });
    expect(inRefusalWords(ok(3))).toEqual({ ok: true, value: 3 });
  });
});

/** A screen that makes one tap whose answer the test gives, and can show another toast meanwhile. */
function Tapper({ tap, onUndo, atOnce = false }: { tap: Promise<CommandResult<null>>; onUndo: () => void; atOnce?: boolean }) {
  const tapToast = useTapToast();
  const show = useToast();
  return (
    <>
      <button type="button" onClick={() => void tapToast(tap, { text: 'Wren spent 4 herons', onUndo }, atOnce ? { ...of, undoAtOnce: true } : of)}>
        Spend
      </button>
      <button type="button" onClick={() => show({ text: 'Wren lit a reed lamp' })}>
        Light
      </button>
    </>
  );
}

function setUp(atOnce = false) {
  let answer: (result: CommandResult<null>) => void = () => undefined;
  const tap = new Promise<CommandResult<null>>((done) => (answer = done));
  const onUndo = vi.fn();
  render(
    <ToastHost>
      <Tapper tap={tap} onUndo={onUndo} atOnce={atOnce} />
    </ToastHost>,
  );
  return { answer: (result: CommandResult<null>) => act(async () => answer(result)), onUndo, user: userEvent.setup() };
}

describe("a tap's toast", () => {
  it('shows at once and turns into the error toast in its place when refused, with no Undo', async () => {
    const t = setUp();
    await t.user.click(screen.getByRole('button', { name: 'Spend' }));
    expect(screen.getByRole('status').textContent).toContain('Wren spent 4 herons');
    await t.answer(notAllowed());
    expect(screen.getByRole('alert').textContent).toBe(`Problem: ${NOT_ALLOWED_WORDS}`);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.queryByText('Wren spent 4 herons')).toBeNull();
  });

  it('shows a fresh error toast when another toast has taken its place', async () => {
    const t = setUp();
    await t.user.click(screen.getByRole('button', { name: 'Spend' }));
    await t.user.click(screen.getByRole('button', { name: 'Light' }));
    await t.answer({ reason: 'failed', message: NO_ANSWER, ok: false });
    expect(screen.getByRole('alert').textContent).toBe(`Problem: ${NO_ANSWER}`);
  });

  it('shows no toast for a tap that went back silently (pst-5)', async () => {
    const t = setUp();
    await t.user.click(screen.getByRole('button', { name: 'Spend' }));
    went.back = { reason: 'refused', silent: true, message: 'No.', at: Date.now() };
    await t.answer(notAllowed());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it("waits for the tap's answer before its Undo runs, and runs none when the tap went back", async () => {
    const saved = setUp();
    await saved.user.click(screen.getByRole('button', { name: 'Spend' }));
    await saved.user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(saved.onUndo).not.toHaveBeenCalled();
    await saved.answer(ok(null));
    expect(saved.onUndo).toHaveBeenCalledTimes(1);
    cleanup();

    const refused = setUp();
    await refused.user.click(screen.getByRole('button', { name: 'Spend' }));
    await refused.user.click(screen.getByRole('button', { name: 'Undo' }));
    await refused.answer(stale());
    expect(refused.onUndo).not.toHaveBeenCalled();
  });

  it('runs an Undo that shows at once itself at its tap, while the tap still waits (story 31; review S14)', async () => {
    // Purpose: the light's and the coin's Undo shows the value back at once; it waits for the queue on its own.
    const t = setUp(true);
    await t.user.click(screen.getByRole('button', { name: 'Spend' }));
    await t.user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(t.onUndo).toHaveBeenCalledTimes(1);
    await t.answer(ok(null));
    expect(t.onUndo).toHaveBeenCalledTimes(1);
  });
});

describe("a value's fade (pst-8)", () => {
  function Coin() {
    const { returnedAt } = useTapState(db, 'camp-reed', ['coin:wren']);
    return <span data-testid="returned">{returnedAt}</span>;
  }

  // Purpose: a value that went back after a refusal or no answer fades; one that went back silently (pst-5) never does.
  it('gives the time it went back for the fade, and none for a silent go-back', () => {
    went.back = { reason: 'refused', silent: false, message: 'No.', at: 1234 };
    render(<Coin />);
    expect(screen.getByTestId('returned').textContent).toBe('1234');
    cleanup();
    went.back = { reason: 'refused', silent: true, message: 'No.', at: 1234 };
    render(<Coin />);
    expect(screen.getByTestId('returned').textContent).toBe('0');
  });
});
