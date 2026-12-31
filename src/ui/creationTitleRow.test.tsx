// @vitest-environment jsdom
// The title of creation's bar (`CreationBar`, #2402): a word wider than the room between Back and ⋯ gives the title a row
// of its own. jsdom draws no layout, so the room and the word's width are given. Purpose:
//   * a font that loads after the bar opened makes the title measured again (Safari never fires `loadingdone`), but one
//     that changes no word writes nothing to the page: each measure lays the whole page out twice, and Safari tells of
//     many such loads (the gallery's pictures moved while they were taken, run 52925937464).
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CreationBar } from './creation.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const rect = (width: number) => ({ top: 0, bottom: 24, height: 24, left: 0, right: width, width, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

it('measures the title again after a font that changes its words, and writes nothing after one that changes none', async () => {
  let arrive = () => {};
  const fonts = Object.assign(new EventTarget(), { ready: Promise.resolve() });
  Object.defineProperty(document, 'fonts', { value: fonts, configurable: true });
  try {
    const room = 100;
    let word = 80;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return rect(this.closest('.creation-step__bar--measure') ? word : room);
    });
    // jsdom draws no words, so it has no box for them.
    Object.defineProperty(Range.prototype, 'getBoundingClientRect', { value: () => rect(word), configurable: true });
    const { container } = render(<CreationBar title="Bartholomew" onBack={() => {}} />);
    const bar = container.querySelector('.creation-step__bar')!;
    const ownRow = () => bar.classList.contains('creation-step__bar--title-row');
    await fonts.ready;
    expect(ownRow(), 'the word fits').toBe(false);

    const writes = new MutationObserver(() => {});
    writes.observe(bar, { attributes: true });
    fonts.dispatchEvent(new Event('loading'));
    await fonts.ready;
    expect(writes.takeRecords(), 'the same words: nothing written').toEqual([]);
    writes.disconnect();

    fonts.ready = new Promise<void>((done) => (arrive = done));
    fonts.dispatchEvent(new Event('loading'));
    word = 140;
    arrive();
    await waitFor(() => expect(ownRow(), 'the word is wider than the room').toBe(true));
  } finally {
    cleanup();
    Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
    Reflect.deleteProperty(document, 'fonts');
  }
});
