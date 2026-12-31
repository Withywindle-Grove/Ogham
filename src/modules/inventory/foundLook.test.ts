// What of a look tells an unidentified item's secret (#2285, foundLook.ts). Every name is invented.
import { describe, expect, it } from 'vitest';
import { tellingWords } from './foundLook.ts';

describe('the words of a look that tell what the item is', () => {
  const face = ['Necklace', 'jewelry', 'Jewelry'];
  const told = (look: string, ...truths: string[]) => tellingWords(look, truths, face);

  // Purpose: words that only describe the thing tell nothing, so players may read them.
  it('finds none in a plain description', () => {
    expect(told('A tarnished heron brooch', 'Tear of the Weir')).toEqual([]);
    expect(told('Two rusty hooks, 3 inches long', 'Tear of the Weir')).toEqual([]);
    expect(told('A salt-stained box', 'Tear of the Weir')).toEqual([]);
  });

  // Purpose: a word shared with a true name is found in any case, as one or as more, split or joined at a hyphen or an
  // apostrophe, and in full-width letters.
  it('finds a word of a true name however it is written', () => {
    expect(told('A brooch with a WEIR on it', 'Tear of the Weir')).toEqual(['weir']);
    expect(told('A brooch of three herons', 'Heron pin')).toEqual(['herons']);
    expect(told('A berry of glass', 'Berries of Sleep')).toEqual(['berry']);
    expect(told('The bogwarden’s pin', 'Bog-warden pin')).toContain('pin');
    expect(told('A pin of the bogwarden', 'Seal of the Bog-warden')).toContain('bogwarden');
    expect(told('A ｗｅｉｒ pin', 'Tear of the Weir')).toEqual(['weir']);
    expect(told('A we\u00ADir pin', 'Tear of the Weir'), 'a soft hyphen').toEqual(['weir']);
  });

  // Purpose: a word that its general name or its shown category says already tells nothing new; one that only the true name
  // says does.
  it('passes over a word that players read of it anyway', () => {
    expect(told('A necklace of teeth', 'Necklace of Drowning')).toEqual([]);
    expect(told('A necklace for drowning in', 'Necklace of Drowning')).toEqual(['drowning']);
  });

  // Purpose: a true name of short or common words gives no word to compare, so the look must not hold it whole; part of
  // another word is not it.
  it('finds a true name of short words when the look holds it whole', () => {
    expect(told('The Ox of brass', 'Ox')).toEqual(['Ox']);
    expect(told('A brass oxbow', 'Ox')).toEqual([]);
  });

  // Purpose: a conclusion tells whatever the names are: magic, a curse, a mind, a bonus of either sign; a hyphen between
  // two numbers is none.
  it('finds a conclusion', () => {
    for (const look of ['A magic pin', 'A magical pin', 'A cursed pin', 'An Enchanted pin', 'A sentient pin', 'A pin + 1', 'A pin -1', 'A pin (−2)']) expect(told(look, 'Tear of the Weir'), look).toHaveLength(1);
    expect(told('A pin 2-3 inches long', 'Tear of the Weir')).toEqual([]);
  });
});
