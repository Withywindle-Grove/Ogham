// The hand of the pack walk (`npm run pack:walk`, #2867): it finds what stands on the page and taps it. It knows the
// shape of a creation step and of a pop-up, never a name of a pack. Queries are plain selectors, not roles: a walk of a
// whole pack makes thousands of taps, and a role query reads the whole page each time.
import { act, fireEvent } from '@testing-library/react';
import type { About } from './report.ts';

/** The walk can go no further on this page. Its message is one of the app's places ("class", "level"), never the page's words. */
export class Stuck extends Error {
  readonly at: About;
  constructor(at: About) {
    super(at);
    this.at = at;
  }
}

const LONGEST_WAIT = 4000;

/** Waits until `ready` answers, letting React and the stand-in's answers through; false when it never does. */
export async function until(ready: () => unknown, longest = LONGEST_WAIT): Promise<boolean> {
  const end = Date.now() + longest;
  for (let wait = 0; ; wait = Math.min(wait + 1, 20)) {
    if (ready()) return true;
    if (Date.now() > end) return false;
    await act(() => new Promise<void>((done) => setTimeout(done, wait)));
  }
}

export const all = (selector: string, within: ParentNode = document): HTMLElement[] => [...within.querySelectorAll<HTMLElement>(selector)];
export const one = (selector: string, within: ParentNode = document): HTMLElement | null => within.querySelector<HTMLElement>(selector);

/** What the element says it is. */
const nameOf = (element: HTMLElement): string => (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
export const buttons = (words: RegExp, within: ParentNode = document): HTMLElement[] => all('button', within).filter((b) => words.test(nameOf(b)));

/** One tap, and what it sets off at once. */
export async function tap(element: HTMLElement): Promise<void> {
  await act(async () => {
    fireEvent.click(element);
    await Promise.resolve();
  });
}

export async function type(input: HTMLElement, text: string): Promise<void> {
  await act(async () => {
    fireEvent.change(input, { target: { value: text } });
    await Promise.resolve();
  });
}

/** The pop-up on top, if one is open. */
export const popUp = (): HTMLElement | null => all('[role="dialog"]').at(-1) ?? null;

/** Closes what a refused tap said (the card beside the button). */
export async function closeTip(): Promise<void> {
  if (!one('[role="status"] > strong')) return;
  await act(async () => {
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await Promise.resolve();
  });
}

const isOpen = (pick: HTMLElement) => pick.getAttribute('aria-checked') === 'false' && pick.getAttribute('aria-disabled') !== 'true';
/** The picks still open on the page or in a pop-up. */
export const openPicks = (within: ParentNode = document): HTMLElement[] => all('[role="checkbox"], [role="radio"]', within).filter(isOpen);

/** The names of what stands picked on the page or in a pop-up, as it is left. */
export const pickedNames = (within: ParentNode = document): string[] =>
  [...all('.pick-row--picked .pick-row__name', within), ...all('[aria-checked="true"] .option-row__name', within)]
    // A numbered row's name may begin with its numbers on the die.
    .map((e) => (e.textContent ?? '').trim().replace(/^\d+(–\d+)?: /, ''))
    .filter(Boolean);

/** Raises each number on the page by a few steps, as dice rolled over their average; each then counts as touched. */
export async function raiseAll(within: ParentNode = document, steps = 3): Promise<boolean> {
  const raises = buttons(/^Raise /, within);
  for (const raise of raises) {
    for (let n = 0; n < steps; n += 1) await tap(raise);
    await closeTip();
  }
  return raises.length > 0;
}

/** What a pop-up shows beside its picks: it changes when Next opened the next roll. */
const partOf = (open: HTMLElement) => one('.roll-sequence__line', open)?.textContent ?? '';

/**
 * Answers the pop-up on top, whatever asks: a kit's rolls, a detail's table, a level's pick. One pick, then its button;
 * a pop-up that wants more gets the next pick, then a number raised, then the same row again (a die rolled twice).
 * Gives the names of what was picked in it.
 */
export async function answerPopUp(): Promise<string[]> {
  const open = popUp();
  if (!open) return [];
  const names = new Set<string>();
  const here = () => popUp() === open;
  let part = partOf(open);
  const tried = new Set<string>();
  for (let n = 0; n < 80 && here(); n += 1) {
    if (partOf(open) !== part) {
      part = partOf(open);
      tried.clear();
    }
    const words = (pick: HTMLElement) => pick.getAttribute('aria-label') ?? pick.textContent ?? '';
    const picks = all('[role="checkbox"], [role="radio"]', open);
    const next = openPicks(open).find((p) => !tried.has(words(p))) ?? (n % 2 === 0 && (await raiseAll(open, 1)) ? null : picks[0]);
    if (next) {
      tried.add(words(next));
      await tap(next);
      await closeTip();
    }
    pickedNames(open).forEach((name) => names.add(name));
    if (!here()) break;
    const go = buttons(/^(Next|Done|Take it)$/, open).at(-1);
    if (go) await tap(go);
    await until(() => !here() || one('[role="status"] > strong') || partOf(open) !== part, go ? 60 : 0);
    await closeTip();
  }
  if (here()) throw new Stuck('pop-up');
  return [...names];
}
