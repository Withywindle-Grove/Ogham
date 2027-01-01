// The book's words on a light (#2463), as the light's pop-up and the Scene's line read them. Invented packs only.
import { describe, expect, it } from 'vitest';
import { lightRuleOf, lightRuleWords } from './lightRule.ts';
import type { ResolvedEntry } from './stack.ts';

const PACKS = [{ packId: 'pack-fen', shortName: 'Fen rules' }, { packId: 'pack-road', shortName: 'Lantern road' }];
const light = (data: Record<string, unknown>, packId = 'pack-fen') =>
  ({ packId, kind: 'lightType', packEntryId: 'reed-lamp', name: 'Reed lamp', data: { id: 'reed-lamp', name: 'Reed lamp', ...data } }) as unknown as ResolvedEntry;
const table = (packId: string, cell: string) =>
  ({ packId, kind: 'table', packEntryId: 'wicks', name: 'Wicks', data: { id: 'wicks', name: 'Wicks', die: 'd6', rows: [{ min: 1, max: 6, result: cell }] } }) as unknown as ResolvedEntry;
const read = (data: Record<string, unknown>) => lightRuleOf([light(data)], PACKS, 'reed-lamp');

const BLOCKS = { blocks: [{ lead: 'Wick', text: 'Trim it [[mark:b|each dawn]].' }, { list: ['It floats.', 'It [[item:lamp-oil|drinks oil]].'] }] };

describe('the words behind the open book of a light', () => {
  // Purpose: a light type's rule is drawn as the book sets it, bold and a list kept, a link as plain words, with its book and page.
  it('reads the rule in blocks, with its page', () => {
    expect(read({ rule: { text: BLOCKS, source: 'p. 12' } })).toEqual({
      name: 'Reed lamp',
      blocks: [{ kind: 'p', lead: 'Wick', text: 'Trim it [[mark:b|each dawn]].' }, { kind: 'list', items: ['It floats.', 'It drinks oil.'] }],
      source: 'Fen rules, p. 12',
    });
  });

  // Purpose: with both, the rule is read and the notes are not said a second time; with only notes, they are, as plain words.
  it('reads the rule before the notes, and the notes alone as plain words', () => {
    expect(read({ notes: 'It is dim.', rule: { text: 'Trim it at dawn.' } })!.blocks).toEqual([{ kind: 'p', lead: '', text: 'Trim it at dawn.' }]);
    expect(read({ notes: 'It is dim.', source: 'p. 3' })).toEqual({ name: 'Reed lamp', blocks: [{ kind: 'p', lead: '', text: 'It is dim.' }], source: 'Fen rules, p. 3' });
  });

  // Purpose: the page comes from the rule, else from the light type; a text that ends with its own source is not given a second.
  it('names one source', () => {
    expect(read({ source: 'p. 3', rule: { text: 'Trim it.', source: 'p. 12' } })!.source).toBe('Fen rules, p. 12');
    expect(read({ source: 'p. 3', rule: { text: 'Trim it.' } })!.source).toBe('Fen rules, p. 3');
    expect(read({ source: 'p. 3', rule: { text: { blocks: [{ p: 'Trim it.' }, { source: 'Old almanac, p. 9' }] } } })!.source).toBeNull();
    expect(read({ rule: { text: 'Trim it.' } })!.source).toBeNull();
  });

  // Purpose: no words, no book: nothing to read, a rule the reader can't use, or a thing that names no light type it has.
  it('is null with no words', () => {
    for (const data of [{}, { notes: '  ' }, { rule: {} }, { rule: 'Trim it.' }, { rule: null }, { rule: { text: { blocks: [] } } }]) expect(read(data)).toBeNull();
    expect(lightRuleOf([light({ notes: 'It is dim.' })], PACKS, 'brass-lamp')).toBeNull();
    expect(lightRuleOf([light({ notes: 'It is dim.' })], PACKS, undefined)).toBeNull();
    expect(lightRuleOf(null, PACKS, 'reed-lamp')).toBeNull();
  });

  // Purpose: a table named by its id is drawn from the rule's own pack, though another pack's comes first.
  it('draws a table it names from its own pack', () => {
    const entries = [table('pack-road', 'Flax'), table('pack-fen', 'Rush'), light({ rule: { text: { blocks: [{ tableRef: 'wicks' }] } } })];
    const [drawn] = lightRuleOf(entries, PACKS, 'reed-lamp')!.blocks;
    expect(JSON.stringify(drawn)).toContain('Rush');
    expect(JSON.stringify(drawn)).not.toContain('Flax');
  });
});

describe('the Scene’s line "The rule."', () => {
  // Purpose: the line keeps the notes as written; a pack that gives only the rule still has its words there, as plain words.
  it('says the notes, else the rule as plain words', () => {
    expect(lightRuleWords({ notes: 'It is [[rule:dark|dim]].', rule: { text: BLOCKS } })).toBe('It is [[rule:dark|dim]].');
    expect(lightRuleWords({ rule: { text: BLOCKS } })).toMatch(/^Wick\.? Trim it each dawn\./);
    expect(lightRuleWords({})).toBe('');
  });
});
