// Coming back to the app, for a test that does so more than once: events close together count as one return
// (src/core/comingBack.ts, #1602), so each call first lets the last return's window pass.
import { act } from '@testing-library/react';
import { RETURN_WINDOW } from '../core/comingBack.ts';

export async function comeBack(): Promise<void> {
  await act(async () => {
    await new Promise((done) => setTimeout(done, RETURN_WINDOW + 10));
    window.dispatchEvent(new Event('focus'));
  });
}
