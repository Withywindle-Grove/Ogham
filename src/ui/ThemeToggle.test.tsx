// @vitest-environment jsdom
// The dark mode wipe (std-46; docs/specs/motion.md, MOT7): when the theme row asks the browser for a wipe, and that the
// theme changes in every case. How it looks is a real browser's to show (tests/layout/themeWipe.spec.ts). Purposes:
//   1. A tap that changes the theme wipes, from the tap's own place.
//   2. A key press wipes from the middle of its part.
//   3. "Device" wipes only when the theme really changes.
//   4. A browser without View Transitions changes at once.
//   5. With Reduce Motion on, nothing wipes and the theme changes at once.
//   6. Two taps before the browser is ready: the newest choice stands, also when it is the theme that still shows.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from './ThemeToggle.tsx';

const root = document.documentElement;
/** What each wipe asked for does to the page, run when the browser is ready. */
let wipes: (() => void)[] = [];
let reduced = false;
let deviceDark = false;

const ready = () => wipes.forEach((change) => change());
const tap = (name: string, at: MouseEventInit = { detail: 1, clientX: 30, clientY: 40 }) => fireEvent.click(screen.getByRole('button', { name }), at);
const circle = () => ['--wipe-x', '--wipe-y', '--wipe-reach'].map((name) => root.style.getPropertyValue(name));

beforeEach(() => {
  wipes = [];
  reduced = false;
  deviceDark = false;
  vi.stubGlobal('innerWidth', 330);
  vi.stubGlobal('innerHeight', 440);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') ? reduced : query.includes('dark') && deviceDark }));
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    value: (change: () => void) => {
      wipes.push(change);
      return { ready: Promise.reject(new Error('left out')) };
    },
  });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'startViewTransition');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  root.removeAttribute('data-theme');
  root.removeAttribute('style');
  localStorage.clear();
});

describe('the dark mode wipe', () => {
  it('starts at the tap and reaches the farthest corner, and the pick shows at once', () => {
    render(<ThemeToggle />);
    tap('Dark');
    expect(screen.getByRole('button', { name: 'Dark' }).getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem('grimoire.theme')).toBe('dark');
    expect(circle()).toEqual(['30px', '40px', '500px']);
    expect(wipes).toHaveLength(1);
    ready();
    expect(root.dataset.theme).toBe('dark');
  });

  it('starts at the middle of the part for a key press', () => {
    render(<ThemeToggle />);
    vi.spyOn(screen.getByRole('button', { name: 'Dark' }), 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 200, 60, 48));
    tap('Dark', { detail: 0 });
    expect(circle().slice(0, 2)).toEqual(['130px', '224px']);
    ready();
  });

  it('wipes to Device only when the theme changes', () => {
    root.dataset.theme = 'light';
    render(<ThemeToggle />);
    tap('Light');
    tap('Device');
    expect(wipes).toHaveLength(0);
    expect(root.dataset.theme).toBeUndefined();

    tap('Light');
    deviceDark = true;
    tap('Device');
    expect(wipes).toHaveLength(1);
    ready();
    expect(root.dataset.theme).toBeUndefined();
  });

  it('changes at once in a browser without View Transitions', () => {
    Reflect.deleteProperty(document, 'startViewTransition');
    render(<ThemeToggle />);
    tap('Dark');
    expect(root.dataset.theme).toBe('dark');
  });

  it('changes at once with Reduce Motion on', () => {
    reduced = true;
    render(<ThemeToggle />);
    tap('Dark');
    expect(wipes).toHaveLength(0);
    expect(root.dataset.theme).toBe('dark');
  });

  it('ends on the newest of two quick taps', () => {
    render(<ThemeToggle />);
    tap('Dark');
    tap('Light');
    ready();
    expect(root.dataset.theme).toBe('light');
    tap('Dark');
    tap('Light');
    tap('Dark');
    ready();
    expect(root.dataset.theme).toBe('dark');
  });
});
