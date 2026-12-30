// The Pack's give in the speed runs (scripts/perf-give.mjs; #1672). No browser: a stand-in page that notes each tap.
// Purpose, in plain words: the item, Give in its pop-up, and the first person in the Give sheet are tapped before the clock
// starts, and the sheet's own Give is not: it is handed back for the timed step.
import { expect, it } from 'vitest';
import { readyToGive } from './perf-give.mjs';

it('opens the item’s Give sheet, picks the first person, and hands back Give untapped', async () => {
  const taps = [];
  const button = (name) => ({ click: async () => void taps.push(name), first: () => button(name) });
  const sheet = (title) => ({ getByRole: (role, options) => button(`${title}: ${options?.name ?? role}`) });
  const page = { getByRole: (role, { name }) => (role === 'dialog' ? sheet(name) : button(String(name))) };
  const give = await readyToGive(page, 'Reed lamp');
  const before = ['/^Reed lamp/', 'Give Reed lamp', 'Give the Reed lamp: radio'];
  expect(taps).toEqual(before);
  await give.click();
  expect(taps).toEqual([...before, 'Give the Reed lamp: Give']);
});
