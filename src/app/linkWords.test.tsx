// @vitest-environment jsdom
// A pack's text on a player's screen never shows a raw link mark (#2143; docs/07, Links): the server sends a player the
// marks of things, spells and rules they may open, so each part that draws a text with no links of its own draws a
// mark as its words. Invented names and words.
// Purposes:
//   1. An entry's panel, in the book format and out of it: the description, a line's words, a list's items.
//   2. A pick row's blurb, and a guided step's instruction.
//   3. An item's fields, and a line of a page of Details whose link opens nothing.
//   4. A status's effect: a condition's text is its words, and the same words kept on the status match it.
//   5. A figure's breakdown, the help for a choice, a warning and a blocked action's reason (#2203).
//   6. The readers whose words go to a screen as a plain line; and the first lines that keep their mark for its tap.
//   7. A thing's pop-up from the Player tab, and the name of a skill that points are spent on.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { abilityBlurb } from '../modules/characters/creation.ts';
import { blurbOf, stepGuide } from '../modules/characters/creationGuide.ts';
import { alignmentAbout, literacyAbout } from '../modules/characters/guidance.ts';
import { partyXpWords } from '../modules/characters/partyXpRead.ts';
import { patronRowLine, readPatron } from '../modules/characters/patrons.ts';
import { alignmentLine } from '../modules/characters/whoTheyAre.ts';
import { healingText } from '../modules/expedition/play.ts';
import { statusEffect } from '../modules/expedition/statusPlay.ts';
import type { ItemFields } from '../modules/library/itemFields.ts';
import { readStoredMap } from '../modules/library/packMaps.ts';
import { BlockedSheet } from '../ui/BlockedSheet.tsx';
import { BreakdownSheet } from '../ui/BreakdownSheet.tsx';
import { BookTypeScope } from '../ui/Dialog.tsx';
import { EntryPanel, PickRow } from '../ui/creation.tsx';
import { GuidedInstruction, HelpMeChoose, WarningLine } from '../ui/parts.tsx';
import { expertiseSetup } from './ExpertiseStep.tsx';
import { ItemFieldLines } from './ItemFields.tsx';
import { ItemPopUp } from './ItemPopUp.tsx';
import { BookEntry } from './playerPage/BookEntry.tsx';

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
    render(
      <>
        <ItemFieldLines fields={fields} />
        <BookEntry blocks={[{ kind: 'lead', lead: 'Kindred', text: RAW }]} source="" packId={null} setting={null} links={null} onOpenLink={nothing} />
      </>,
    );
    says(3);
  });

  it('a thing’s pop-up: its lines and its qualities', () => {
    const part = { icon: 'flame' as const, inHand: false, left: null, act: null, weapon: null, rows: null };
    const fields = { lines: [{ label: 'Range', value: RAW }], qualities: [{ label: 'Bright', value: RAW }] };
    render(<ItemPopUp part={part} name="Eel lamp" problem={null} words={null} fields={fields} changed={[]} source={null} onPutAway={null} onGive={null} onDrop={null} onClose={nothing} />);
    says(2);
  });

  it('the name of a skill that points are spent on', () => {
    const klass = { skills: { die: 'd6', names: { CM: 'Climb a [[item:mast|mast]]' }, points: { atStart: 1, perLevel: 1, base: 1, best: 4 } } };
    expect(expertiseSetup(klass)!.skills.map((s) => s.name)).toEqual(['Climb a mast']);
  });

  it('a status’s effect', () => {
    const condition = { id: 'numb', name: 'Numb', note: RAW } as Parameters<typeof statusEffect>[1][number];
    expect(statusEffect({ conditionId: 'numb', note: SAID }, [condition])).toBe(SAID);
    expect(statusEffect({ conditionId: null, note: SAID }, [condition])).toBe(SAID);
  });

  it('a figure’s breakdown: its first line, a worked-out line, a modifier and the rule', () => {
    render(<BreakdownSheet title="Wit" lead={RAW} modifiers={[RAW]} lines={[RAW]} rule={[RAW]} onClose={nothing} preview />);
    says(4);
  });

  it('the help for a choice, a warning and a blocked action’s reason', () => {
    render(
      <>
        <HelpMeChoose help={RAW} defaultOpen />
        <HelpMeChoose help={null} choices={[{ name: 'Bog folk', blurb: RAW }]} defaultOpen />
        <WarningLine>{RAW}</WarningLine>
        <BlockedSheet title="Not now" why={RAW} onClose={nothing} />
      </>,
    );
    says(4);
  });

  const rules = [
    {
      alignmentNotes: { general: RAW },
      literacyNote: RAW,
      healing: RAW,
      abilities: [{ key: 'WIT', blurb: RAW }],
      xp: { treasure: { note: RAW } },
      creationGuide: { who: { why: RAW, help: RAW } },
    },
  ];
  it.each([
    ['the alignment’s line', () => alignmentLine(rules)],
    ['the alignment’s ⓘ', () => alignmentAbout(rules).replace(/^general: /, '')],
    ['literacy’s ⓘ', () => literacyAbout(rules)],
    ['an ability’s blurb', () => abilityBlurb(rules, 'WIT')],
    ['the healing rule', () => healingText(rules)],
    ['the party XP rule', () => partyXpWords(rules).rule[0]],
    ['a creation step’s why', () => stepGuide(rules, 'who').why],
    ['a creation step’s help', () => stepGuide(rules, 'who').help],
    ['a patron’s row in creation', () => patronRowLine(readPatron({ packId: 'fen', packEntryId: 'heron', name: 'The Still Heron', data: { blurb: RAW } }))],
    ['a map’s words for who can’t see it', () => readStoredMap({ packEntryId: 'weir', name: 'Weir', data: { alt: RAW } }).alt],
  ])('%s', (_, read) => {
    expect(read()).toBe(SAID);
  });

  // An entry's first line draws its links (EntryPanel's `lead`): a reader that made them words would take the tap away.
  it('keeps the mark in a kindred’s and a patron’s first line, which draw it as a tap', () => {
    expect(blurbOf({ blurb: RAW })).toBe(RAW);
    expect(readPatron({ packId: 'fen', packEntryId: 'heron', name: 'The Still Heron', data: { blurb: RAW } }).blurb).toBe(RAW);
  });
});
