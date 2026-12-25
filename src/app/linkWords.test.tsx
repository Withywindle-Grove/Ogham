// @vitest-environment jsdom
// A pack's text on a player's screen never shows a raw link mark (#2143; docs/07, Links): the server sends a player the
// marks of things, spells and rules they may open, so each part that draws a text with no links of its own draws a
// mark as its words. Invented names and words.
// Purposes:
//   1. An entry's panel, in the book format and out of it: the description, a line's words, a list's items.
//   2. A pick row's blurb, and a guided step's instruction.
//   3. An item's fields, and a Details line's own words.
//   4. A status's effect: a condition's text is its words, and the same words kept on the status match it.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { statusEffect } from '../modules/expedition/statusPlay.ts';
import type { ItemFields } from '../modules/library/itemFields.ts';
import { BookTypeScope } from '../ui/Dialog.tsx';
import { EntryPanel, PickRow } from '../ui/creation.tsx';
import { GuidedInstruction } from '../ui/parts.tsx';
import { ItemFieldLines } from './ItemFields.tsx';
import { PlayerDetails } from './player/PlayerDetails.tsx';
import { setDetailsOpen } from './player/detailsOpen.ts';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const RAW = 'Knows [[spell:marsh-light|a pale word]].';
const SAID = 'Knows a pale word.';
const nothing = () => undefined;
const shown = () => document.body.textContent ?? '';
const says = (times: number) => {
  expect(shown()).not.toContain('[[');
  expect(shown().split(SAID).length - 1).toBe(times);
};

describe('a link mark in a pack’s text is its words where no link is drawn', () => {
  it.each([true, false])('an entry’s panel (the book format: %s)', (book) => {
    render(
      <BookTypeScope.Provider value={book}>
        <EntryPanel
          name="Bog folk"
          description={[RAW]}
          headings={[
            { label: 'Speech', text: RAW },
            { label: 'Gifts', bullets: [{ name: 'Reed ear', effect: RAW }] },
          ]}
          onClose={nothing}
          asSheet={false}
        />
      </BookTypeScope.Provider>,
    );
    says(3);
  });

  it('a pick row’s blurb and a guided step’s instruction', () => {
    render(
      <>
        <GuidedInstruction>{RAW}</GuidedInstruction>
        <PickRow name="Bog folk" blurb={RAW} picked={false} onPick={nothing} onOpen={nothing} />
      </>,
    );
    says(2);
  });

  it('an item’s fields and a Details line', () => {
    const fields: ItemFields = { kind: 'gear', paragraphs: [], lines: [{ label: 'Range', value: RAW }], qualities: [{ label: 'Bright', value: RAW }], ammunition: null, figures: [], source: '' };
    setDetailsOpen('c1', true);
    render(
      <>
        <ItemFieldLines fields={fields} />
        <PlayerDetails characterId="c1" part={{ rows: [{ key: 'kindred', label: 'Kindred', value: 'Bog folk', entry: { name: 'Bog folk', line: RAW, open: nothing } }], story: '' }} />
      </>,
    );
    says(3);
  });

  it('a status’s effect', () => {
    const condition = { id: 'numb', name: 'Numb', note: RAW } as Parameters<typeof statusEffect>[1][number];
    expect(statusEffect({ conditionId: 'numb', note: SAID }, [condition])).toBe(SAID);
    expect(statusEffect({ conditionId: null, note: SAID }, [condition])).toBe(SAID);
  });
});
