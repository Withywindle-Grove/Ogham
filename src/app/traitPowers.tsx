// The Powers list of a trait entry's pop-up (mg-12; finding 6 of creation-entry-format sitting A, frame 70-A1), for
// `useTraitListPicker`: as the Advantages are, each power a bold lead-in and its uses, then "Casts <spell>." with the
// spell a Link in text to its entry; a spell the setting lacks is left out, the power's own words alone (review finding 9
// of the magic loop: 68-E1 draws no words for it).
import type { SpellChoice } from '../modules/characters/firstSpells.ts';
import type { TraitHeading } from '../modules/characters/traitLists.ts';
import type { EntrySection } from '../ui/creation.tsx';
import { LinkInText } from '../ui/LinkInText.tsx';

/** A heading as the pop-up draws it: a list of powers with their spells' links, any other as it is. */
export function withPowers(h: TraitHeading, powerSpell: (spellId: string) => SpellChoice | null, onCast: (spellId: string) => void): EntrySection {
  if (!h.bullets) return h;
  return {
    label: h.label,
    bullets: h.bullets.map(({ name, effect, spellId }) => {
      const spell = spellId ? powerSpell(spellId) : null;
      if (!spell || !spellId) return { name, effect };
      return {
        name,
        effect,
        after: (
          <>
            {' Casts '}
            <LinkInText text={`[[spell:x|${spell.name.replace(/\]/g, '')}]]`} canOpen={() => true} onOpen={() => onCast(spellId)} />.
          </>
        ),
      };
    }),
  };
}
