// How the trial's score reads the words of a pack (spec pack-creator-test-book, TB4 step 3; #1935).
//
// `evenedOut` is `norm` of the pack creation skill's text check
// (.claude/skills/pack-creation/scripts/text_fidelity.py), in JavaScript. The skill's file is the home of the rules:
// change them there, then here. pack-trial-score-text.test.mjs runs both on one list of texts and fails when they part.

const EVEN = [
  ['\u2019', "'"], ['\u2018', "'"], ['\u201c', '"'], ['\u201d', '"'], ['\u2013', '-'],
  ['\u2014', '-'], ['\u2032', "'"], ['\u25b6', ' '], ['\u00a0', ' '],
];

/** A function of one text that keeps its answers: the score asks for the same few thousand texts again and again. */
export function remembered(read) {
  const answers = new Map();
  return (text) => {
    if (!answers.has(text)) answers.set(text, read(text));
    return answers.get(text);
  };
}

/** A text with its quotes, dashes, spaces, line-end hyphens and capitals evened out. */
export const evenedOut = remembered((text) => {
  let even = text.replace(/\u00ad\s*/gu, '');
  for (const [from, to] of EVEN) even = even.replaceAll(from, to);
  return even
    .replace(/([\p{L}\p{N}_])-\s+([\p{L}\p{N}_])/gu, '$1$2')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
});

/** A link inside a text (07, Links): [[kind:id|label]], [[kind:pack:id|label]] or [[ref:CODE|p. N]]. */
const LINK = /\[\[([^|\]:]*):([^|\]]*)\|([^\]]*)\]\]/g;

/** A text's words as the table reads them (a link as its label), and the things its links point at, in order. */
export function readText(text) {
  return {
    words: evenedOut(text.replace(LINK, '$3')),
    links: [...text.matchAll(LINK)].map(([, kind, id]) => ({ kind, id })),
  };
}

/** The printed pages that a `source` names: "p. 4" gives 4, "pp. 4-6" gives 4, 5 and 6; none when it names no page. */
export function pagesOf(source) {
  const pages = new Set();
  for (const part of [source].flat()) {
    if (typeof part !== 'string') continue;
    for (const [, first, last] of evenedOut(part).matchAll(/(\d+)(?:\s*-\s*(\d+))?/g)) {
      const from = Number(first);
      const to = last === undefined ? from : Number(last);
      pages.add(from);
      // A range of more than a book's pages is not a range of pages.
      if (to > from && to - from < 1000) for (let page = from + 1; page <= to; page += 1) pages.add(page);
    }
  }
  return [...pages].sort((a, b) => a - b);
}
