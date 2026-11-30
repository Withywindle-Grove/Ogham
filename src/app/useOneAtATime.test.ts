// @vitest-environment jsdom
// The one-change-at-a-time guard the town's screens share (cs-7): a second change before the first lands is ignored,
// and once the first lands (or fails) the next one runs.
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useOneAtATime } from './useOneAtATime.ts';

describe('one change at a time (useOneAtATime)', () => {
  // Purpose: a second change while the first is running is ignored (null); after it lands, and after one that throws, the next runs.
  it('ignores a second change until the first lands, even when the first fails', async () => {
    const { result } = renderHook(() => useOneAtATime());
    const once = result.current;
    let land!: () => void;
    const first = once(() => new Promise<string>((resolve) => (land = () => resolve('first'))));
    expect(await once(async () => 'second')).toBeNull();
    land();
    expect(await first).toBe('first');
    await expect(once(() => Promise.reject(new Error('Failed to fetch')))).rejects.toThrow('Failed to fetch');
    expect(await once(async () => 'third')).toBe('third');
  });
});
