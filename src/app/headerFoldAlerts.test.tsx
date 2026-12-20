// @vitest-environment jsdom
// The folded header's alert watcher (FB-6, #1372; F-082 ruled 17 Dec; frame 94-6): a new item waiting, urgent or slow,
// brings the folded band back; what was already waiting, or an item going, does not.
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

let ids: string[] = [];
vi.mock('./sceneWaiting.tsx', () => ({
  useWaitingPopUps: () => ({ all: ids.map((id) => ({ id })) }),
}));

const { HeaderFoldAlerts } = await import('./headerFold.tsx');

describe('HeaderFoldAlerts', () => {
  // Purpose: what waits when Scene opens is the baseline; a new id later is one alert, and nothing else is.
  it('alerts once for each new item, never for the first read or an item going', () => {
    const alert = vi.fn();
    ids = ['encounter:1'];
    const view = render(<HeaderFoldAlerts fold={{ alert }} />);
    expect(alert).not.toHaveBeenCalled();
    ids = ['encounter:1', 'rest:2'];
    view.rerender(<HeaderFoldAlerts fold={{ alert }} />);
    expect(alert).toHaveBeenCalledTimes(1);
    ids = ['rest:2'];
    view.rerender(<HeaderFoldAlerts fold={{ alert }} />);
    ids = ['rest:2'];
    view.rerender(<HeaderFoldAlerts fold={{ alert }} />);
    expect(alert).toHaveBeenCalledTimes(1);
  });
});
