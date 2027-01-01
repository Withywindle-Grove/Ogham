// @vitest-environment jsdom
// Whether the device is online, as each screen reads it (useOnline, creation.tsx).
import { act, cleanup, render, screen } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { goOnline } from '../testing/goOnline.ts';
import { useOnline } from './creation.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Says({ drawn }: { drawn?: () => void }) {
  const online = useOnline();
  // Runs after the first draw and before the hook listens.
  useLayoutEffect(() => drawn?.(), [drawn]);
  return <p>{online ? 'online' : 'offline'}</p>;
}

// Purpose: a connection that drops just after a screen is drawn, before it listens, is still seen: the money changer's
// pop-up said "Check your connection" with Try again, not "You’re offline" (a red browser check of PR 2354).
it('sees a connection that dropped before it listened', () => {
  const drop = () => goOnline(false);
  render(<Says drawn={drop} />);
  expect(screen.getByText('offline')).toBeTruthy();
});

// Purpose: it follows the connection when it goes and when it comes back.
it('follows the connection', () => {
  render(<Says />);
  expect(screen.getByText('online')).toBeTruthy();
  act(() => goOnline(false));
  expect(screen.getByText('offline')).toBeTruthy();
  act(() => goOnline(true));
  expect(screen.getByText('online')).toBeTruthy();
});
