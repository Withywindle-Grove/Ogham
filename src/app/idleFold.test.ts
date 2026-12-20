// @vitest-environment jsdom
// The GM's "Fold the header when idle" switch, kept on the device (FB-14, #1412; ff-6): off unless turned on.
import { afterEach, describe, expect, it } from 'vitest';
import { getIdleFold, setIdleFold } from './idleFold.ts';

afterEach(() => {
  localStorage.clear();
  setIdleFold(false);
  localStorage.clear();
});

describe('idle fold setting', () => {
  // Purpose: a device that never turned the switch on does not fold when idle (ff-6: off unless the GM turns it on).
  it('is off on a new device', () => {
    expect(getIdleFold()).toBe(false);
  });

  // Purpose: the GM's choice is remembered on the device, on and off again.
  it('remembers the choice', () => {
    setIdleFold(true);
    expect(getIdleFold()).toBe(true);
    expect(localStorage.getItem('grimoire.idleFold')).toBe('on');
    setIdleFold(false);
    expect(getIdleFold()).toBe(false);
  });
});
