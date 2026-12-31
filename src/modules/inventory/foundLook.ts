// Whether the book's words for a thing as found would tell the secret of an item that starts unidentified (#2285; hard
// rule 5): players read them as its look, unless they share a telling word with a true name of it, or draw a conclusion.
// One meaning in three places: the database decides (private.look_tells, 20270102001570_items_2285_found_look.sql), the
// stand-in and the pack checker (scripts/pack-hidden-scan.mjs, pack-found-look.mjs) read this file. Pure.

/** Common words that hint at nothing, whatever the item. */
const COMMON_WORDS = new Set(['the', 'and', 'for', 'with', 'from', 'into', 'onto', 'its', 'his', 'her', 'their', 'that', 'this', 'not']);

/** As its letters read: without the characters nobody sees (a soft hyphen, a zero-width space), which would cut a word in two. */
const plain = (text: string): string => text.replace(/[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '').normalize('NFKC').toLowerCase();
const wordsOf = (text: string): string[] => plain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * The words of an id or a name, lower case: three letters or more, common words aside. Each word is taken both split at
 * its apostrophes (’ or ') and hyphens and with them folded away (#176), so "Warden’s" gives "warden" and "wardens",
 * and "Bog-warden’s" also "bogwardens": an id spelling either way is caught.
 */
export function hintWords(text: string): Set<string> {
  return new Set([...wordsOf(text), ...wordsOf(text.replace(/[’'-]+/gu, ''))].filter((word) => [...word].length >= 3 && !COMMON_WORDS.has(word)));
}

/** Conclusions a player's words must not draw (07 `noticed`: the senses only, never magic, cursed, enchanted, sentient or a bonus: "+1", "-1"). */
export const LEAKS = /\b(magic(?:al)?|cursed|enchanted|sentient)\b|\+\s*\d+|(?<=^|[\s(])[-−–]\d+/giu;

/** One form for a word's one and its more, so "herons" tells "heron" ("torches", "torch"; "berries", "berry"). */
const stem = (word: string): string => word.replace(/(?:e?s)*e?$/, '').replace(/y$/, 'i');

/**
 * What of a look tells the item's secret: its words that a true name has too (`truths`: the item's names, the magic item's)
 * and that nothing players read of it anyway says (`face`: its general name, its shown category), then its conclusions.
 * A true name of short or common words only is told when the look holds it whole. None: players may read the look.
 */
export function tellingWords(look: string, truths: readonly string[], face: readonly string[]): string[] {
  const stems = (texts: readonly string[]) => new Set(texts.flatMap((text) => [...hintWords(text)].map(stem)));
  const [secret, shown] = [stems(truths), stems(face)];
  const spaced = (text: string) => ` ${wordsOf(text).join(' ')} `;
  const whole = truths.filter((name) => wordsOf(name).length > 0 && spaced(look).includes(spaced(name)) && !face.some((text) => spaced(text).includes(spaced(name))));
  const shared = [...hintWords(look)].filter((word) => secret.has(stem(word)) && !shown.has(stem(word)));
  const leaks = [...plain(look).matchAll(LEAKS)].map(([word]) => word.replace(/\s+/g, ''));
  return [...new Set([...(shared.length > 0 ? shared : whole), ...leaks])];
}
