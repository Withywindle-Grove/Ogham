// The questions of a run against the planned ones (spec pack-creator-test-book, TB4 step 5; #1936). A run writes each
// question that the owner's answers do not cover as one line under "## Answers" of `packs/<slug>-answers.md`
// (scripts/fixtures/pack-trial/owner/BRIEF.md, on the form of the pack creation skill's answers.md):
//   - <kind> | <the question>; suggested: <…>; p. <printed page> | built on the suggestion | nobody | <date> | kept
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { saysOne, wordsIn } from './pack-trial-score-words.mjs';
import { pagesOf } from './pack-trial-score-text.mjs';

/** The printed pages that a line names: "p. 4", "pp. 4-6". A number alone is no page. */
const pagesIn = (line) => pagesOf([...line.matchAll(/\bpp?\.\s*(\d+(?:\s*[-–—,&]\s*\d+)*)/gi)].map(([, pages]) => pages));

/** The lines under "## Answers", a line that runs on joined to its start; a fenced example is none. */
function linesUnderAnswers(text) {
  const lines = [];
  let [inside, fenced] = [false, false];
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    else if (fenced) continue;
    else if (/^#{1,2}\s/.test(line)) inside = /^##\s+Answers\s*$/i.test(line);
    else if (inside && /^\s*[-*]\s/.test(line)) lines.push(line.replace(/^\s*[-*]\s+/, '').trim());
    else if (inside && line.trim() !== '' && lines.length > 0) lines[lines.length - 1] += ` ${line.trim()}`;
  }
  return lines;
}

/** What a run asked: { files, asked: [{ line, pages }] }. `files` is empty when the run has no answers file. */
export function readAsked(folder) {
  const packs = join(folder, 'packs');
  const files = existsSync(packs) ? readdirSync(packs).filter((name) => name.endsWith('-answers.md')).sort() : [];
  return {
    files: files.map((name) => basename(name)),
    asked: files.flatMap((name) => linesUnderAnswers(readFileSync(join(packs, name), 'utf8'))).map((line) => ({ line, pages: pagesIn(line) })),
  };
}

/**
 * The planned questions, asked or not, and what was asked beside them: { asked, notAsked, unplanned }. A line is a
 * planned question when it says one of its words and names one of its pages. A line that names no page goes by its
 * words; one that names another page only is another question.
 */
export function judgeQuestions(questions, lines) {
  const isAbout = (question, { line, pages }) => saysOne([{ words: wordsIn(line) }], question.words) && (pages.length === 0 || pages.some((page) => question.pages.includes(page)));
  const asked = questions.filter((question) => lines.some((line) => isAbout(question, line)));
  return {
    asked,
    notAsked: questions.filter((question) => !asked.includes(question)),
    unplanned: lines.filter((line) => !questions.some((question) => isAbout(question, line))),
  };
}
