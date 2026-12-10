// The encounter rules reader (spec encounter-steps, ES1; es-3; Testing Decisions, Seam 1): the setting's encounter
// procedure and its encounter section, as the book format's blocks, with their source line. Every setting, page and
// word here is invented.
import { describe, expect, it } from 'vitest';
import { encounterRules } from './encounterRules.ts';

const fen = { shortName: 'Fen Almanac' };

describe('the encounter rules a setting gives', () => {
  // Purpose: a rules set with only the encounter procedure gives its words as paragraphs, a sub-heading for each of its keys, its lists as lists, and its page on the source line.
  it('reads procedures.encounter alone', () => {
    const rules = {
      procedures: {
        encounter: {
          note: 'An encounter begins when two sides first notice each other.',
          order: ['Surprise. Each side rolls.', 'Distance. How far apart they are.'],
          lightAndSurprise: 'A party with a light never surprises anyone in the dark.',
          source: 'p. 40',
        },
      },
    };
    expect(encounterRules([{ ...fen, rules }])).toEqual({
      blocks: [
        { kind: 'p', text: 'An encounter begins when two sides first notice each other.' },
        { kind: 'h', text: 'Order' },
        { kind: 'list', items: ['Surprise. Each side rolls.', 'Distance. How far apart they are.'], numbered: false },
        { kind: 'h', text: 'Light and surprise' },
        { kind: 'p', text: 'A party with a light never surprises anyone in the dark.' },
      ],
      source: 'Fen Almanac, p. 40',
    });
  });

  // Purpose: a rules set with only the free-form encounter section gives its words, a paragraph to each line, and the pack's name as the source line when it names no page.
  it('reads encounter alone', () => {
    expect(encounterRules([{ ...fen, rules: { encounter: 'Roll for their mood.\n\nA side not surprised may slip away.' } }])).toEqual({
      blocks: [
        { kind: 'p', text: 'Roll for their mood.' },
        { kind: 'p', text: 'A side not surprised may slip away.' },
      ],
      source: 'Fen Almanac',
    });
  });

  // Purpose: with both sections, the procedure comes first, then the encounter section; rule text in blocks keeps its blocks, and its source block joins the source line.
  it('reads both, the procedure first', () => {
    const rules = {
      encounter: { blocks: [{ h: 'Ending an encounter' }, { p: 'It ends when either side leaves.' }, { source: 'p. 41' }] },
      procedures: { encounter: { text: 'Play it in this order.', source: 'p. 40' } },
    };
    expect(encounterRules([{ ...fen, rules }])).toEqual({
      blocks: [
        { kind: 'p', text: 'Play it in this order.' },
        { kind: 'h', text: 'Ending an encounter' },
        { kind: 'p', text: 'It ends when either side leaves.' },
      ],
      source: 'Fen Almanac, pp. 40 to 41',
    });
  });

  // Purpose (review fix 6): one pack's pages from two sections read as one source: pages that run on as "pp. 40 to 41",
  // others as "pp. 40, 44"; a section with no page adds no bare pack name beside the other's page.
  it("joins one pack's pages, and names the pack alone only when it gives no page", () => {
    const paged = (encounter: unknown, procedure: unknown) => encounterRules([{ ...fen, rules: { encounter, procedures: { encounter: procedure } } }])?.source;
    expect(paged({ text: 'It ends.', source: 'p. 44' }, { text: 'Play it in order.', source: 'p. 40' })).toBe('Fen Almanac, pp. 40, 44');
    expect(paged({ text: 'It ends.' }, { text: 'Play it in order.', source: 'p. 40' })).toBe('Fen Almanac, p. 40');
    expect(paged({ text: 'It ends.', source: 'p. 40' }, { text: 'Play it in order.', source: 'p. 40' })).toBe('Fen Almanac, p. 40');
    expect(paged({ text: 'It ends.' }, { text: 'Play it in order.' })).toBe('Fen Almanac');
  });

  // Purpose: with neither section in any rules set, or only empty ones, there are no encounter rules (the counter's word stays plain).
  it('gives nothing with neither section', () => {
    expect(encounterRules([])).toBeNull();
    expect(encounterRules([{ ...fen, rules: { surprise: 'Each side rolls.', procedures: { dungeon: 'Map as you go.' } } }])).toBeNull();
    expect(encounterRules([{ ...fen, rules: { encounter: '  ', procedures: { encounter: { source: 'p. 40' } } } }])).toBeNull();
  });

  // Purpose: with two packs, the top pack's sections come first, each pack's page under its own name; a code its sources map names reads as the book's title.
  it('reads two packs, top pack first', () => {
    const marsh = { shortName: 'Marsh Supplement', titles: { ms: 'The Marsh Book' }, rules: { encounter: { text: 'In the marsh, sides meet closer.', source: 'ms p. 7' } } };
    const base = { ...fen, rules: { procedures: { encounter: { text: 'Play it in this order.', source: 'p. 40' } } } };
    expect(encounterRules([marsh, base])).toEqual({
      blocks: [
        { kind: 'p', text: 'In the marsh, sides meet closer.' },
        { kind: 'p', text: 'Play it in this order.' },
      ],
      source: 'The Marsh Book, p. 7; Fen Almanac, p. 40',
    });
  });

  // Purpose: a section's nested group reads as lead-ins under its sub-heading, and a list of named steps as lead-ins; bookkeeping keys and odd values are left out, never shown raw.
  it('reads nested groups as lead-ins and leaves odd values out', () => {
    const rules = {
      procedures: {
        encounter: {
          gmOnly: true,
          reactions: { hostile: 'Attacks at once.', friendly: 'Offers to talk.', odd: 7 },
          steps: [{ name: 'Surprise', text: 'Each side rolls.' }, { name: 'Nothing here' }, 12],
          empty: {},
        },
      },
    };
    expect(encounterRules([{ ...fen, rules }])?.blocks).toEqual([
      { kind: 'h', text: 'Reactions' },
      { kind: 'lead', lead: 'Hostile', text: 'Attacks at once.' },
      { kind: 'lead', lead: 'Friendly', text: 'Offers to talk.' },
      { kind: 'h', text: 'Steps' },
      { kind: 'lead', lead: 'Surprise', text: 'Each side rolls.' },
    ]);
  });
});
