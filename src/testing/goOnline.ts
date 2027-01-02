// The connection of a screen test, as a browser has it: what `navigator.onLine` says, and the event. A test that sends the
// event alone says two things at once (`useOnline`, src/ui/creation.tsx). `vi.restoreAllMocks()` puts it back.
import { vi } from 'vitest';

export function goOnline(online: boolean): void {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}
