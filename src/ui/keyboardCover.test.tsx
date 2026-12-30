// @vitest-environment jsdom
// The keyboard over a phone's sheet (#1797; SB25, 97-H62). Purposes, in plain words:
//   1. While the part is on screen the page knows how many pixels the keyboard covers, and 0 when it goes.
//   2. A pinch zoom is not taken for a keyboard.
//   3. When the part goes, so does the number.
//   4. A browser that cannot say gives no number, and nothing breaks.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useKeyboardCover } from './keyboardCover.ts';

function Sheet() {
  useKeyboardCover();
  return null;
}

const cover = () => document.documentElement.style.getPropertyValue('--keyboard-cover');

/** What the browser says is in view: `height` and `scale` can change, as a keyboard or a zoom changes them. */
function fakeView() {
  const seen = Object.assign(new EventTarget(), { height: window.innerHeight, scale: 1 });
  vi.stubGlobal('visualViewport', seen);
  return (height: number, scale = 1) => {
    Object.assign(seen, { height, scale });
    seen.dispatchEvent(new Event('resize'));
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useKeyboardCover', () => {
  it('gives the pixels the keyboard covers, and 0 when it goes', () => {
    const change = fakeView();
    render(<Sheet />);
    expect(cover()).toBe('0px');
    change(window.innerHeight - 336);
    expect(cover()).toBe('336px');
    change(window.innerHeight);
    expect(cover()).toBe('0px');
  });

  it('a pinch zoom is no keyboard', () => {
    const change = fakeView();
    render(<Sheet />);
    change(window.innerHeight / 2, 2);
    expect(cover()).toBe('0px');
  });

  it('takes the number away with the part', () => {
    fakeView();
    const { unmount } = render(<Sheet />);
    unmount();
    expect(cover()).toBe('');
  });

  it('gives no number where the browser cannot say', () => {
    vi.stubGlobal('visualViewport', undefined);
    render(<Sheet />);
    expect(cover()).toBe('');
  });
});
