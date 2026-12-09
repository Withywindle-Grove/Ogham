// @vitest-environment jsdom
// Review of encounter-loop-b, finding 1: after a change of method the band counts from the change (EB7), which rarely
// lands on a step's edge, so a due time is printed on the step it fires on, never the one before. Invented names.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardLine } from '../modules/expedition/card.ts';
import { ReminderCard } from './ReminderCard.tsx';

afterEach(cleanup);

const MINUTE = 60;
const WATCH = 240 * MINUTE;

const wandering = (nextAt: number): CardLine => ({
  key: 'check:wandering',
  group: 'procedure',
  decision: 'check',
  name: 'Bog lurkers',
  icon: 'encounter',
  count: 1,
  stepId: null,
  note: null,
  check: {
    checkId: 'c1',
    source: 'mode',
    chance: null,
    always: true,
    ruledOut: false,
    modifiers: [],
    hit: { tables: [], tableFrom: null, pick: false, column: null, columns: [], regionTable: null, regionTables: false, swap: null, noteOnly: true, candidates: [], note: null },
    encounter: true,
    secret: false,
    again: false,
  },
  tableId: null,
  recharge: null,
  nextAt,
});

const actions = () => ({
  onHit: vi.fn(),
  onMiss: vi.fn(),
  onDone: vi.fn(),
  onAllDone: vi.fn(),
  onModifier: vi.fn(),
  onRecharge: vi.fn(),
  onRoll: vi.fn(),
  onCheckAgain: vi.fn(),
});

describe('"next at" after a change of method (review finding 1)', () => {
  // Purpose: the method changed 70 minutes into the expedition, so the band's watch 1 runs from 70 to 310 minutes; a
  // check due at 240 minutes fires on reaching watch 2 (at 310), so the card says "next at watch 2", not "watch 1".
  it.fails('names the watch the check fires on', () => {
    render(<ReminderCard title="Next watch" card={[wandering(240 * MINUTE)]} stepSeconds={WATCH} startedAt={70 * MINUTE} stepWord="watch" pace="day" {...actions()} />);
    expect(screen.getByText('next at watch 2')).toBeTruthy();
  });
});
