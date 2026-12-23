// How the trial's score finds words in a pack (spec pack-creator-test-book, TB4 step 5; #1936): for a secret, a trap
// or a question the score asks "does this text say that?", never "is it the same text?".
//
// <words> in the answer sheet is a list. Each member alone is enough: a phrase, or a list of phrases that say it only
// together, all in one thing (["Corrin Ashe", "the miller"]: a picture's title and its alt; one block of book text).
import { isObject } from './pack-trial-score-shapes.mjs';
import { evenedOut, readText, remembered } from './pack-trial-score-text.mjs';

/** A text's words: letters and numbers alone, in small letters, accents and joined letters (ﬁ) evened out. */
const splitUp = remembered((text) => evenedOut(text.normalize('NFKD').replace(/\p{M}/gu, '')).match(/[\p{L}\p{N}]+/gu) ?? []);

/** The words a reader of a text gets: a link in it as its label. */
export const wordsIn = (text) => splitUp(readText(text).words);

export const isPhrase = (value) => typeof value === 'string' && splitUp(value).length > 0;
/** Whether a value of the answer sheet is <words>. */
export const isWords = (value) =>
  Array.isArray(value) && value.length > 0 && value.every((one) => isPhrase(one) || (Array.isArray(one) && one.length > 1 && one.every(isPhrase)));

/**
 * Whether words (from `wordsIn`) hold a phrase, from the start of a word to the end of one. Where the words are cut
 * does not count, so "secret-steps", "secretsteps" and "sec- ret steps" all hold "secret steps"; "hospital" holds no
 * "pit".
 */
export function holds(words, phrase) {
  const wanted = splitUp(phrase).join('');
  return words.some((_, start) => {
    let run = '';
    for (let i = start; i < words.length && run.length < wanted.length; i += 1) run += words[i];
    return run === wanted;
  });
}

/**
 * Every text inside a value, as { text, words, path, field, holder }. `holder` is the object the text stands in, so
 * the texts of one thing can be read together; a list belongs to the object that holds it. A field's own name is a
 * text too, with no `field`: a label ("fields": { "Cursed": … }) is read as any other. `opens(path, thing)`, when given, says whether a
 * value is read from there on down (`thing`: the value itself when it is an object, else its holder).
 */
export function* textsIn(value, { path = [], holder = null, opens = null, open = opens === null } = {}) {
  if (Array.isArray(value)) {
    for (const member of value) yield* textsIn(member, { path, holder, opens, open });
    return;
  }
  const read = open || opens(path, isObject(value) ? value : holder);
  if (isObject(value)) {
    for (const [name, inner] of Object.entries(value)) {
      if (read) yield { text: name, words: wordsIn(name), path: [...path, name].join('.'), field: null, holder: value };
      yield* textsIn(inner, { path: [...path, name], holder: value, opens, open: read });
    }
  } else if (read && (typeof value === 'string' || typeof value === 'number')) {
    const text = String(value);
    yield { text, words: wordsIn(text), path: path.join('.'), field: path.at(-1) ?? null, holder };
  }
}

/** The texts of each thing apart: a list of lists. */
export const byThing = (texts) => [...Map.groupBy(texts, ({ holder }) => holder).values()];

/** Whether the texts of one thing say one of <words>. */
export const saysOne = (texts, words) => words.some((one) => [one].flat().every((phrase) => texts.some((text) => holds(text.words, phrase))));
