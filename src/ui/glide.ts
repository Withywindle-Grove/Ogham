// The gliding mark (std-42; docs/specs/motion.md, MOT1): a row's picked part draws its own mark, in CSS alone, so at
// rest nothing is measured and the mark can never stand beside its part. Only when the pick changes is the distance
// read, once, and the new part's mark then travels from the old part's place to its own.
import { useLayoutEffect, useRef, type RefObject } from 'react';

interface Glide {
  move: Animation;
  /** How far from its own place the mark began: left, top, and how much wider and higher than its own size. */
  from: readonly [number, number, number, number];
}

const gliding = new WeakMap<Element, Glide>();

/** A time token in milliseconds ("220ms", or ".22s" as a build may write it); 0 where there is none. */
export function milliseconds(time: string): number {
  const number = parseFloat(time);
  return Number.isNaN(number) ? 0 : /\dms\s*$/.test(time) ? number : number * 1000;
}

/** Whether the device, or the gallery's still page, asks for no movement. */
const still = (el: Element) => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || el.closest('.motion-still') !== null;

/** Puts a mark that is under way in its place: for a measure of the row, which its way would make too wide. */
export function endGlide(row: Element): void {
  gliding.get(row)?.move.cancel();
  gliding.delete(row);
}

function glide(row: Element, was: HTMLElement, now: HTMLElement, mark: '::before' | '::after'): void {
  const old = gliding.get(row);
  // A tap while the mark is under way: it goes on from where it is.
  const left = old ? 1 - (old.move.effect?.getComputedTiming().progress ?? 1) : 0;
  endGlide(row);
  if (typeof now.animate !== 'function' || still(row) || !now.offsetWidth || !was.offsetWidth) return;
  const boxes = [was.offsetLeft - now.offsetLeft, was.offsetTop - now.offsetTop, was.offsetWidth - now.offsetWidth, was.offsetHeight - now.offsetHeight] as const;
  const [x, y, wider, higher] = boxes.map((n, i) => n + left * (old?.from[i] ?? 0)) as [number, number, number, number];
  const start: Keyframe = { transform: `translate(${x}px, ${y}px)` };
  const end: Keyframe = { transform: 'translate(0, 0)' };
  if (Math.abs(wider) >= 1 || Math.abs(higher) >= 1) {
    const own = getComputedStyle(now, mark);
    [start.width, end.width] = [`${parseFloat(own.width) + wider}px`, own.width];
    [start.height, end.height] = [`${parseFloat(own.height) + higher}px`, own.height];
  }
  const tokens = getComputedStyle(document.documentElement);
  const move = now.animate([start, end], { pseudoElement: mark, duration: milliseconds(tokens.getPropertyValue('--move-glide')), easing: tokens.getPropertyValue('--move-curve').trim() || 'ease-out' });
  gliding.set(row, { move, from: [x, y, wider, higher] });
}

/**
 * Lets the mark of the row's picked part glide when the pick goes from one part to another. `at` is the picked part's
 * place among the row's children, -1 for none: a first pick shows its mark in place.
 */
export function useGlide(ref: RefObject<HTMLElement | null>, at: number, mark: '::before' | '::after' = '::before'): void {
  const last = useRef<HTMLElement | null>(null);
  // After every draw: the parts may be others at the same place. It reads no size unless the pick is another part.
  useLayoutEffect(() => {
    const row = ref.current;
    const now = (row?.children[at] as HTMLElement | undefined) ?? null;
    const was = last.current;
    last.current = now;
    if (!row || was === now) return;
    if (was && now && row.contains(was)) glide(row, was, now, mark);
    else endGlide(row);
  });
}
