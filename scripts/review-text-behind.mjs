// The pull request's text behind its head, for scripts/review-covers.mjs (retro of Pack tab 10a, finding 4: fix round
// A's section was never appended, two departures went stale, and sitting C reads the text). A fix merge is a merge
// commit whose subject, before any " into ", names the branch `review-<pr>-fixes` or `review-<pr>-fixes-<letter>`;
// its letters are that branch's (a bare one is A) and those its subject names ("fix E", "fixes C and D", "fixes G to
// J", "part A"). The text names a letter in the same words ("## Fix round B", "Fixes L, M and N") or by the branch's
// name. CI's gallery redraws are plain commits, not fix merges.

/** Fix letters named in words: "fix E", "Fix round B", "fixes C and D", "Fixes L, M and N", "fixes G to J", "part A". */
const FIX_WORDS = /\b(?:[Ff]ix(?:es)?(?: rounds?)?|part) ([A-Z]\b(?:(?:, and |, | and | to )[A-Z]\b)*)/g;

/** The letters a run of fix words names, a range ("G to J") spelt out. */
function lettersIn(text) {
  const letters = new Set();
  for (const m of text.matchAll(FIX_WORDS)) {
    const parts = m[1].split(/(, and |, | and | to )/);
    for (let i = 0; i < parts.length; i += 2) {
      letters.add(parts[i]);
      if (parts[i - 1] === ' to ') for (let c = parts[i - 2].charCodeAt(0) + 1; c < parts[i].charCodeAt(0); c++) letters.add(String.fromCharCode(c));
    }
  }
  return letters;
}

/** The fix branches of pull request `n` a text names, as letters: `review-<n>-fixes` is A, `review-<n>-fixes-d` is D. */
function branchLetters(text, n) {
  const letters = new Set();
  for (const m of text.matchAll(new RegExp(`\\breview-${n}-fixes(?:-([a-z])\\b)?(?![\\w-])`, 'g'))) letters.add((m[1] ?? 'a').toUpperCase());
  return letters;
}

/**
 * The fix merges among a pull request's commits ([{ sha, message, merge }]): [{ sha, subject, letters: [letter] }],
 * for each merge whose subject, before any " into ", names a fix branch of pull request `n`.
 */
export function fixMerges(commits, n) {
  const out = [];
  for (const c of commits ?? []) {
    if (!c.merge) continue;
    const subject = (c.message ?? '').split('\n')[0];
    const from = subject.split(' into ')[0];
    const branches = branchLetters(from, n);
    if (branches.size === 0) continue;
    out.push({ sha: c.sha, subject, letters: [...new Set([...branches, ...lettersIn(from)])].sort() });
  }
  return out;
}

/** The fix letters a pull request's text names, in words or by branch. */
export function namedFixLetters(text, n) {
  return new Set([...lettersIn(text ?? ''), ...branchLetters(text ?? '', n)]);
}

/** The fix merges whose letters the text does not all name: [{ sha, subject, missing: [letter] }]. */
export function textBehind(commits, text, n) {
  const named = namedFixLetters(text, n);
  return fixMerges(commits, n)
    .map((m) => ({ ...m, missing: m.letters.filter((l) => !named.has(l)) }))
    .filter((m) => m.missing.length > 0);
}

/** Logs what textBehind found, with what to do; returns whether the text is behind. */
export function logTextBehind(n, behind, log) {
  if (behind.length === 0) return false;
  log(`review:covers: #${n}: the pull request's text is behind its head. It names no section for:`);
  for (const m of behind) log(`  fix ${m.missing.join(', ')}  (${m.sha.slice(0, 8)} ${m.subject})`);
  log(`Append each fix round's section (npm run pr-text:post -- ${n} <file> --append "Fix <letter>"), then run this again.`);
  return true;
}
