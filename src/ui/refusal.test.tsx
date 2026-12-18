// @vitest-environment jsdom
// Page 92 part 2, ⚑ 10 (92-8, 92-T): a refusal is said from the tapped button, also where the tap reaches its handler
// through a part that passes no event (a step's Next, a pick row); with no tapped control left on the page, it falls
// back to a toast (a plain one for a refusal, the error toast for a failure).
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useEffect, useState } from 'react';
import { useRefusal } from './refusal.tsx';
import { ToastHost } from './ToastHost.tsx';

afterEach(cleanup);

/** A Next that refuses through a callback with no event, as a creation step's foot does. */
function Step({ onNext }: { onNext: () => void }) {
  return (
    <button type="button" onClick={() => onNext()}>
      Next
    </button>
  );
}

function Screen() {
  const { tip, refuse, failed } = useRefusal();
  const [gone, setGone] = useState(false);
  return (
    <>
      {!gone && <Step onNext={() => refuse('Pick one first.')} />}
      <button
        type="button"
        onClick={(e) => {
          const at = e.currentTarget;
          void Promise.resolve().then(() => failed('Couldn’t save that. Try again.', at));
        }}
      >
        Save
      </button>
      <button type="button" onClick={() => setGone(true)}>
        Hide Next
      </button>
      {tip}
    </>
  );
}

describe('useRefusal', () => {
  // Purpose: a refusal from a Next whose handler gets no event is said beside that Next, its words in bold, and no toast
  // shows.
  it('says a refusal from the tapped button with no event passed', async () => {
    render(
      <ToastHost>
        <Screen />
      </ToastHost>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    const words = screen.getByText('Pick one first.', { selector: 'strong' });
    expect(words.closest('[role="status"]')).not.toBeNull();
    expect(screen.getAllByText('Pick one first.')).toHaveLength(1);
  });

  // Purpose: the next tap closes the pop-up and does nothing else (Hide Next does not run).
  it('closes at the next tap, which does nothing else', async () => {
    render(
      <ToastHost>
        <Screen />
      </ToastHost>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hide Next' }));
    expect(screen.queryByText('Pick one first.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Next' })).not.toBeNull();
  });

  // Purpose: a failure back while the tapped button is still on the page is the pop-up from that button.
  it('says a failure from its button while the button is on the page', async () => {
    render(
      <ToastHost>
        <Screen />
      </ToastHost>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Couldn’t save that. Try again.', { selector: 'strong' })).not.toBeNull();
  });

  // Purpose: a refusal said outside any tap (nothing tapped, nothing focused) is a plain toast, as before.
  it('falls back to a toast when no control was tapped', async () => {
    const said: { refuse: ((text: string) => void) | null } = { refuse: null };
    function Bare() {
      const { tip, refuse } = useRefusal();
      useEffect(() => {
        said.refuse = refuse;
      }, [refuse]);
      return <>{tip}</>;
    }
    render(
      <ToastHost>
        <Bare />
      </ToastHost>,
    );
    act(() => said.refuse!('Pick one first.'));
    const toast = screen.getByText('Pick one first.');
    expect(toast.closest('strong')).toBeNull();
    expect(toast.closest('[role="status"]')).not.toBeNull();
  });

  // Purpose: a failure whose button has left the page is the error toast (92-10), heard as an alert.
  it('falls back to the error toast when the button has gone', async () => {
    function Gone() {
      const { tip, failed } = useRefusal();
      const [shown, setShown] = useState(true);
      return (
        <>
          {shown && (
            <button
              type="button"
              onClick={(e) => {
                const at = e.currentTarget;
                setShown(false);
                setTimeout(() => failed('Couldn’t save that. Try again.', at), 0);
              }}
            >
              Done
            </button>
          )}
          {tip}
        </>
      );
    }
    render(
      <ToastHost>
        <Gone />
      </ToastHost>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('Couldn’t save that. Try again.'));
  });
});
