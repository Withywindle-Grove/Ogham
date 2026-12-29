// @vitest-environment jsdom
// Moving on, as parts (plan dec-7-linked-spots-screens.md piece 4a; mc-41, mc-41a, mc-42, mc-42a; mockup
// december/01 frames 11, 12, 13, F2, F2b). Callbacks and props only; an invented harbour.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ICON_SET } from './iconSet.ts';
import { StepIcon } from './icons.tsx';
import type { TravelRow } from '../modules/expedition/travelRows.ts';
import { CallerAskCard, ObstacleBlock, ProposalSheet, type WayMove } from './MoveOnParts.tsx';
import { TravelSheet } from './TravelSheet.tsx';

afterEach(cleanup);

const PLAIN: WayMove = { title: 'Rowing to 2. The wreck', takes: '1 turn.', then: 'Encounter check, 1 in 6.' };
const GAP: WayMove = {
  title: 'Rowing to 5. The sea cave',
  takes: '2 turns, and 2 more for the obstacle: 4 turns.',
  then: 'Encounter check, with the breakwater’s chance: 2 in 6.',
  obstacle: { name: 'the breakwater’s gap', extra: '2 turns more.', note: 'The gap takes a boat only at slack water.', needsApproval: true },
};

describe('the obstacle block (mc-41, mc-41a)', () => {
  // Purpose: it is headed "Obstacle: <name>" ("Obstacle" alone without a name), then the extra time and the book's note.
  it('is headed with its name, then the extra time and the note', () => {
    const { rerender } = render(<ObstacleBlock obstacle={GAP.obstacle!} />);
    const block = screen.getByRole('group', { name: 'Obstacle: the breakwater’s gap' });
    expect(block.textContent).toContain('2 turns more. The gap takes a boat only at slack water.');
    rerender(<ObstacleBlock obstacle={{ extra: '', note: 'Slippery stones.', needsApproval: false }} />);
    expect(screen.getByRole('group', { name: 'Obstacle' }).textContent).toBe('ObstacleSlippery stones.');
  });
});

describe('the GM’s Move on (#1681, #2357; frame 97-G26; the step, frame 13)', () => {
  const rowOf = (id: string, key: string, place: string, words: string, more: Partial<TravelRow> = {}): TravelRow => ({ id, key, place, words, locked: false, opens: null, ...more });
  const ROWS: TravelRow[] = [
    rowOf('wreck', 'row', '2. The wreck', 'rowing, 10 minutes'),
    rowOf('wreck', 'swim', '2. The wreck', 'swimming, 30 minutes'),
    rowOf('shed', 'piles', '4. The customs shed', '20 minutes, through the shed door, locked', { locked: true }),
    rowOf('cave', 'row', '5. The sea cave', 'rowing, 40 minutes, past the breakwater’s gap'),
    rowOf('gate', 'walk', '6. The reed gate', 'not open: when three lamps are lit', { locked: true, opens: 'to-gate' }),
  ];
  const CAVE = '5. The sea cave – rowing, 40 minutes, past the breakwater’s gap';
  const sheet = (more: Partial<Parameters<typeof TravelSheet>[0]> = {}) => (
    <TravelSheet rows={ROWS} moveOf={(id) => (id === 'cave' ? GAP : PLAIN)} onMove={() => undefined} onAnswer={() => undefined} onOpenWay={() => undefined} onElsewhere={() => undefined} onClose={() => undefined} {...more} />
  );

  // Purpose (97-G26; headers rule #1745): one row a way, the place then the quiet words; no title is drawn (its name is
  // spoken) and the ✕ stands in the first row's line; no "Somewhere else" beside a way (#2177), and no End expedition unless the caller
  // gives one (a Location the pack marks a way out).
  it('lists a row a way, with no title, the ✕ beside the first row, and no Somewhere else', () => {
    render(sheet());
    const dialog = screen.getByRole('dialog', { name: 'Move on' });
    expect(within(dialog).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      '2. The wreck – rowing, 10 minutes',
      'Close',
      '2. The wreck – swimming, 30 minutes',
      '4. The customs shed – 20 minutes, through the shed door, locked',
      CAVE,
      'Open the way to 6. The reed gate',
    ]);
    expect(within(dialog).queryByRole('heading')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: /Somewhere else|End expedition/ })).toBeNull();
  });

  // Purpose (97-G26): a row whose lock is shut shows a door, and every other row the footprints; the picture is
  // decoration.
  it('draws a door on a locked row and footprints on the others', () => {
    render(sheet());
    const icons = [...document.querySelectorAll('.travel-row__icon')];
    const footprints = render(<StepIcon name="travel" size={24} />).container.innerHTML;
    expect(icons.map((i) => (i.innerHTML === footprints ? 'footprints' : i.querySelector('path')!.getAttribute('d') === ICON_SET['exit-door'].d ? 'door' : 'other'))).toEqual(['footprints', 'footprints', 'door', 'footprints', 'door']);
    expect(icons.every((i) => i.getAttribute('aria-hidden') === 'true')).toBe(true);
  });

  // Purpose (SB16): the way the caller asked for glows, with the caller's circle, and says who asks; no other row does,
  // the same place's other way included.
  it('glows the way the caller asked for, with who asks', () => {
    render(sheet({ asked: { id: 'wreck', key: 'swim', by: 'Wenna', circle: <span data-testid="circle">We</span> } }));
    expect(document.querySelectorAll('.travel-row--glowing')).toHaveLength(1);
    const asked = screen.getByRole('button', { name: '2. The wreck – swimming, 30 minutes, asked by Wenna' });
    expect(asked.className).toContain('travel-row--glowing');
    expect(within(asked).getByTestId('circle')).toBeTruthy();
    expect(screen.getAllByTestId('circle')).toHaveLength(1);
  });

  // Purpose (sf-11): a way that waits for the GM is no tap: its row carries Open the way, which names its route.
  it('a way not open yet is no tap, and Open the way names its route', async () => {
    const onMove = vi.fn();
    const onOpenWay = vi.fn();
    render(sheet({ onMove, onOpenWay }));
    await userEvent.click(screen.getByText('6. The reed gate'));
    expect(onMove).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Open the way to 6. The reed gate' }));
    expect(onOpenWay).toHaveBeenCalledWith('to-gate', '6. The reed gate');
  });

  // Purpose (sl-9; 81-4, F-013): a tap on a plain way moves at once: Move gets the way, and no second step opens (no
  // "Takes … Then …" summary, no Back, no Move button); the list stays until the caller closes it.
  it('a plain way: one tap moves, with no second step', async () => {
    const onMove = vi.fn();
    render(sheet({ onMove }));
    await userEvent.click(screen.getByRole('button', { name: '2. The wreck – swimming, 30 minutes' }));
    expect(onMove).toHaveBeenCalledWith('wreck', 'swim');
    expect(screen.getByRole('dialog', { name: 'Move on' })).toBeTruthy();
    expect(document.querySelector('.move-summary')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move' })).toBeNull();
  });

  // Purpose (sl-9): an obstacle the GM does not decide (it adds time only) moves at once too; only a way the GM decides
  // opens a step.
  it('an obstacle the GM doesn’t decide: one tap moves', async () => {
    const onMove = vi.fn();
    render(sheet({ onMove, moveOf: () => ({ ...GAP, obstacle: { ...GAP.obstacle!, needsApproval: false } }) }));
    await userEvent.click(screen.getByRole('button', { name: CAVE }));
    expect(onMove).toHaveBeenCalledWith('cave', 'row');
    expect(screen.queryByRole('dialog', { name: 'Move on: Rowing to 5. The sea cave' })).toBeNull();
  });

  // Purpose (sf-15; elb-6, 81-4 L): with an obstacle the GM decides, the tap still opens its step, and nothing moves
  // until the answer; Back is alone in the foot (std-6, #2321); No and Yes stay above.
  it('a way the GM decides: its step first, Back alone in the foot (PU1 A)', async () => {
    const onMove = vi.fn();
    render(sheet({ onMove }));
    await userEvent.click(screen.getByRole('button', { name: CAVE }));
    expect(onMove).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Move on: Rowing to 5. The sea cave' });
    expect([...dialog.querySelectorAll('.dialog__actions button')].map((b) => b.textContent)).toEqual(['Back']);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('dialog', { name: 'Move on' })).toBeTruthy();
  });

  // Purpose (frame 13): a way with an obstacle the GM decides says the obstacle first, then asks "Do they get through?"
  // with Yes and No equal and plain (no accent); no line explains the log (p2p-17) or No's time.
  it('a way with an obstacle: the obstacle first, then Yes and No, plain', async () => {
    const onAnswer = vi.fn();
    render(sheet({ onAnswer }));
    await userEvent.click(screen.getByRole('button', { name: CAVE }));
    const dialog = screen.getByRole('dialog', { name: 'Move on: Rowing to 5. The sea cave' });
    const block = within(dialog).getByRole('group', { name: 'Obstacle: the breakwater’s gap' });
    const lines = dialog.querySelector('.move-summary')!;
    expect(block.compareDocumentPosition(lines) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(dialog).getByText('Do they get through?')).toBeTruthy();
    expect(dialog.querySelector('.button-primary')).toBeNull();
    expect(dialog.textContent).not.toMatch(/logged/);
    expect(dialog.textContent).not.toMatch(/spends no time/);
    await userEvent.click(within(dialog).getByRole('button', { name: 'No' }));
    expect(onAnswer).toHaveBeenCalledWith('cave', 'row', false);
  });

  // Purpose (review of #755): a tap on a way and a tap on Back each keep the focus inside the pop-up (the list and the
  // step are pop-ups of their own), so Tab never leaves it for the page.
  it('keeps the focus inside the pop-up after a way and after Back', async () => {
    render(sheet());
    await userEvent.click(screen.getByRole('button', { name: CAVE }));
    const step = screen.getByRole('dialog', { name: 'Move on: Rowing to 5. The sea cave' });
    expect(step.contains(document.activeElement)).toBe(true);
    await userEvent.tab();
    expect(step.contains(document.activeElement)).toBe(true);
    await userEvent.click(within(step).getByRole('button', { name: 'Back' }));
    const list = screen.getByRole('dialog', { name: 'Move on' });
    expect(list.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
  });

  // Purpose (B10; p2p-22, page 24 WY1d): at a Location the pack marks a way out the list ends with End expedition,
  // with the door; a tap on it is the caller's (it ends the expedition).
  it('at a way out, ends with End expedition', async () => {
    const onEnd = vi.fn();
    render(sheet({ onEnd }));
    const dialog = screen.getByRole('dialog', { name: 'Move on' });
    const buttons = within(dialog).getAllByRole('button');
    const end = within(dialog).getByRole('button', { name: 'End expedition' });
    expect(buttons.at(-1)).toBe(end);
    expect(end.querySelector('svg')).toBeTruthy();
    await userEvent.click(end);
    expect(onEnd).toHaveBeenCalledOnce();
  });

  // Purpose (#1133 C-60; #2177): with no ways on from here, the list says so in one plain sentence, and under it
  // Somewhere else, whose tap is the caller's and moves nobody by itself; at a way out, End expedition stays the last row.
  it('with no ways on, says so in one sentence and offers Somewhere else, over End expedition', async () => {
    const onElsewhere = vi.fn();
    const onMove = vi.fn();
    const words = () => within(screen.getByRole('dialog', { name: 'Move on' })).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent);
    const { rerender } = render(sheet({ rows: [], onElsewhere, onMove }));
    expect(screen.getByText('No ways on from here in your packs.')).toBeTruthy();
    expect(words()).toEqual(['Close', 'Somewhere else – no time passes']);
    await userEvent.click(screen.getByRole('button', { name: 'Somewhere else – no time passes' }));
    expect(onElsewhere).toHaveBeenCalledOnce();
    expect(onMove).not.toHaveBeenCalled();
    rerender(sheet({ rows: [], onElsewhere, onEnd: () => undefined }));
    expect(words()).toEqual(['Close', 'Somewhere else – no time passes', 'End expedition']);
  });

  // Purpose (#1133 C-19; Francis, 2026-12-19): the way's Yes and No each carry their icon at the left of the word, the
  // tick and the cross in a circle.
  it('Yes and No carry the tick and the cross', async () => {
    render(sheet());
    await userEvent.click(screen.getByRole('button', { name: CAVE }));
    const dialog = screen.getByRole('dialog', { name: 'Move on: Rowing to 5. The sea cave' });
    const yes = within(dialog).getByRole('button', { name: 'Yes' });
    const no = within(dialog).getByRole('button', { name: 'No' });
    expect(yes.firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['check-mark'].d);
    expect(no.firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.cancel.d);
  });
});

describe('a proposed way’s sheet (F2, F2b; mc-42, mc-42a)', () => {
  // Purpose: it says who proposes over the title and who asked in its lines, counts the queue beside the ✕, and Not now
  // is in its foot.
  it('names who proposed, counts the queue, and offers Not now', async () => {
    const onNotNow = vi.fn();
    render(<ProposalSheet id="p-wren" askedBy="Wren" move={GAP} count="1 of 3" onAnswer={() => undefined} onNotNow={onNotNow} onClose={() => undefined} />);
    const dialog = screen.getByRole('dialog', { name: 'Wren proposes: Rowing to 5. The sea cave' });
    expect(within(dialog).getByText('1 of 3')).toBeTruthy();
    expect(within(dialog).getByText('Wren.')).toBeTruthy();
    expect(within(dialog).getByText('Do they get through?')).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Not now' }));
    expect(onNotNow).toHaveBeenCalledOnce();
  });

  // Purpose (F2b): a proposed way with no obstacle asks "Do they go?", Yes the accent; no count when only one waits.
  it('no obstacle: Do they go?, Yes the accent', async () => {
    const onAnswer = vi.fn();
    render(<ProposalSheet id="p-ash" askedBy="Ash" move={PLAIN} onAnswer={onAnswer} onNotNow={() => undefined} onClose={() => undefined} />);
    const dialog = screen.getByRole('dialog', { name: 'Ash proposes: Rowing to 2. The wreck' });
    expect(within(dialog).getByText('Do they go?')).toBeTruthy();
    expect(within(dialog).queryByRole('group', { name: /^Obstacle/ })).toBeNull();
    const yes = within(dialog).getByRole('button', { name: 'Yes' });
    expect(yes.className).toContain('button-primary');
    expect(dialog.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(dialog.textContent).not.toMatch(/in the log/);
    expect(dialog.querySelector('.move-sheet__count')).toBeNull();
    await userEvent.click(yes);
    expect(onAnswer).toHaveBeenCalledWith(true);
  });
});

describe("the caller's ask (#1133 C-19)", () => {
  // Purpose (#1133 C-19; Francis, 2026-12-19): the caller's card's Not now carries the cross and Move the footprints,
  // as Move on does, each at the left of its word.
  it('Not now carries the cross and Move the footprints', () => {
    render(<CallerAskCard title="Wenna, the caller: move on" line="To 4. The Miller’s Loft." onNotNow={() => {}} onMove={() => {}} />);
    const notNow = screen.getByRole('button', { name: 'Not now' });
    const move = screen.getByRole('button', { name: 'Move' });
    expect(notNow.firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.cancel.d);
    const footprints = render(<StepIcon name="travel" size={20} />).container.querySelector('svg')!;
    expect(move.firstElementChild!.innerHTML).toBe(footprints.innerHTML);
  });
});

describe('the focus from one ask to the next (the re-review of #755)', () => {
  // Purpose: when another ask takes the sheet's place, its sheet opens as a pop-up of its own: the focus is inside it and
  // starts again at its first control (not left on the old sheet's Not now), and Tab never leaves it.
  it('starts the focus again inside the next ask’s sheet', async () => {
    const sheet = (id: string, askedBy: string) => <ProposalSheet id={id} askedBy={askedBy} move={PLAIN} onAnswer={() => undefined} onNotNow={() => undefined} onClose={() => undefined} />;
    const { rerender } = render(sheet('p-wren', 'Wren'));
    await userEvent.click(within(screen.getByRole('dialog', { name: /Wren proposes/ })).getByRole('button', { name: 'Not now' }));
    rerender(sheet('p-ash', 'Ash'));
    const ash = screen.getByRole('dialog', { name: /Ash proposes/ });
    // No is the first control since #2321 (plain first, main last).
    expect(document.activeElement).toBe(within(ash).getByRole('button', { name: 'No' }));
    for (let i = 0; i < 4; i += 1) {
      await userEvent.tab();
      expect(ash.contains(document.activeElement)).toBe(true);
    }
  });
});

describe('no part is ever disabled', () => {
  // Purpose: every button in every part can be pressed (a blocked action explains itself; it is never greyed).
  it('has no disabled button', () => {
    render(<ProposalSheet id="p-wren" askedBy="Wren" move={GAP} count="1 of 3" onAnswer={() => undefined} onNotNow={() => undefined} onClose={() => undefined} />);
    expect(document.querySelectorAll('button[disabled], [aria-disabled="true"]')).toHaveLength(0);
  });
});
