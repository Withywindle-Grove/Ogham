// Reads a red layout shard's job log: did only gallery pictures fail, and is each one announced or waiting? Used by
// scripts/tip-green.mjs; its tests are in scripts/tip-green.test.mjs.
import path from 'node:path';
import { waitingPictures } from './gallery-waiting.mjs';

/** A GitHub Actions log line's time stamp, at its start. */
const STAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /;

/** Playwright's header of one failure: `1) [webkit] › tests/layout/gallery.spec.ts:55:7 › … › <title>`. */
const FAILURE = /^\s*\d+\) \[[^\]]+\] › (\S+?):\d+:\d+ › (.*?)\s*$/;

/** Playwright's end summary: `4 failed`, then one indented line per failed test. */
const SUMMARY = /^\s*(\d+) failed\s*$/;

/** A gallery picture comparison (tests/layout/gallery.spec.ts, "… matches the approved pictures"). */
const isGalleryComparison = (file, title) =>
  path.posix.basename(file.replace(/\\/g, '/')) === 'gallery.spec.ts' && / matches the approved pictures$/.test(title);

/** True when the text holds Playwright's "Expected an image AxB, received CxD" with the sizes differing. */
function changedSize(text) {
  for (const [, ew, eh, rw, rh] of text.matchAll(/Expected an image (\d+)px by (\d+)px, received (\d+)px by (\d+)px/g)) {
    if (ew !== rw || eh !== rh) return true;
  }
  return false;
}

/**
 * Reads a layout shard's job log: the gallery pictures its failures name, or the problems that keep it red. It fails
 * closed: anything it does not know for sure is a problem (review of PR 1396, finding 1).
 * GitHub stamps each line it logs. Each failure's block is its `##[error]` header line and the unstamped lines after
 * it (the github reporter's form; the plain report, every line stamped, repeats each failure and is not read). A block
 * must be a gallery comparison with one error, a picture error: `toHaveScreenshot` failed (a `Snapshot: <name>` line)
 * or `A snapshot doesn't exist at <path>, writing actual.` Red too: a log with no stamps; an `##[error]` line that is
 * neither a failure header nor `Process completed with exit code`; "not a part of any test", "interrupted" or "did
 * not run"; no "N failed" summary, or two that differ; a summary item with no block, or a block whose test is not in
 * the summary; N not equal to the items or to the tests in blocks; a `Snapshot:` name anywhere in the log that no
 * block read; no picture read.
 * Returns { pictures: [name, …], problems: [words, …] }.
 */
export function shardPictures(log) {
  const lines = String(log ?? '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/);
  const problems = [];
  if (!lines.some((line) => STAMP.test(line))) {
    return { pictures: [], problems: ['its log has no time stamps, so its failures cannot be told apart'] };
  }
  const bare = (line) => line.replace(STAMP, '').replace(/^##\[\w+\]/, '');
  const pictures = new Set();
  const blockTests = new Set();
  let summary = null;
  const counts = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = bare(lines[i]);
    if (/not a part of any test/i.test(line)) problems.push('an error outside any test ("not a part of any test")');
    if (/^\s*\d+ interrupted\s*$/.test(line)) problems.push('a test was interrupted');
    if (/^\s*\d+ did not run\s*$/.test(line)) problems.push('some tests did not run');
    const count = SUMMARY.exec(line);
    if (count) {
      counts.add(Number(count[1]));
      if (summary === null) {
        summary = [];
        for (let j = i + 1; j < lines.length; j++) {
          const item = bare(lines[j]).trim();
          if (!item.startsWith('[')) break;
          summary.push(item);
        }
      }
      continue;
    }
    const error = /^##\[error\]/.test(lines[i].replace(STAMP, ''));
    if (!error) continue;
    if (/^Process completed with exit code \d+\.?\s*$/.test(line)) continue;
    const header = FAILURE.exec(line);
    if (!header) {
      problems.push(`an error line that is not a test's failure: ${line.trim().slice(0, 120)}`);
      continue;
    }
    const [, file, title] = header;
    blockTests.add(`${file} › ${title}`);
    const block = [];
    for (let j = i + 1; j < lines.length && !STAMP.test(lines[j]); j++) block.push(lines[j]);
    const text = block.join('\n');
    if (!isGalleryComparison(file, title)) {
      problems.push(`"${title}" failed`);
      continue;
    }
    const errors = block.filter((l) => /^\s*Error:/.test(l));
    if (errors.length !== 1) {
      problems.push(`"${title}": a failure with ${errors.length} errors in one block`);
      continue;
    }
    const named = [];
    const missing = /A snapshot doesn't exist at (\S+?), writing actual/.exec(errors[0]);
    if (missing) named.push(path.posix.basename(missing[1].replace(/\\/g, '/')));
    else if (!/toHaveScreenshot/.test(errors[0])) problems.push(`"${title}": failed on something other than a picture`);
    if ((/^\s*Timeout:/m.test(text) && !changedSize(text)) || /stable screenshots/i.test(text)) {
      problems.push(`"${title}": a picture never held still`);
    }
    for (const m of text.matchAll(/^\s*Snapshot: (\S+)\s*$/gm)) named.push(m[1]);
    if (named.length !== 1) problems.push(`"${title}": a failure that names ${named.length ? 'more than one picture' : 'no picture'}`);
    named.forEach((name) => pictures.add(name));
  }
  if (summary === null) {
    problems.push('its log has no "N failed" summary (it stopped before its tests ended, or failed outside them)');
  } else {
    const [n] = counts;
    if (counts.size > 1) problems.push(`its "N failed" lines differ (${[...counts].join(', ')})`);
    if (summary.length !== n) problems.push(`its summary says ${n} failed but lists ${summary.length}`);
    if (blockTests.size !== n) problems.push(`its summary says ${n} failed but ${blockTests.size} failed tests have an error block`);
    const listed = new Set();
    for (const item of summary) {
      const m = /^\[[^\]]+\] › (\S+?):\d+:\d+ › (.*?)\s*$/.exec(item);
      if (!m || !isGalleryComparison(m[1], m[2])) {
        problems.push(`${item} failed`);
        continue;
      }
      const test = `${m[1]} › ${m[2]}`;
      listed.add(test);
      if (!blockTests.has(test)) problems.push(`${item}: no error block for it`);
    }
    for (const test of blockTests) if (!listed.has(test)) problems.push(`${test}: an error block for a test the summary does not list as a failed gallery comparison`);
  }
  // Every `Snapshot:` name in the log, on any line, stamped or not, must be a picture read from a failure's block: a
  // picture failure in a form the blocks do not hold must not pass unread (review of PR 1396, round 2, nit 7).
  for (const line of lines) {
    const snapshot = /^\s*Snapshot: (\S+)\s*$/.exec(bare(line));
    if (snapshot && !pictures.has(snapshot[1])) problems.push(`a Snapshot line names ${snapshot[1]}, which no failure's block read`);
  }
  if (!pictures.size) problems.push('no picture was read from its failures');
  return { pictures: [...pictures].sort(), problems: [...new Set(problems)] };
}

/**
 * Whether a red shard's failures are all allowed pictures: announced on the pull request's text, or on the waiting
 * list. Returns { ok, words } (words for the job's line).
 */
export function excuseShard(log, { announced = new Set(), waiting = waitingPictures() } = {}) {
  const { pictures, problems } = shardPictures(log);
  const unannounced = pictures.filter((name) => !announced.has(name) && !waiting.has(name));
  if (problems.length || unannounced.length) {
    const why = [...unannounced.map((name) => `${name} differs and is not announced or waiting`), ...problems];
    return { ok: false, words: `red: ${why.join('; ')}` };
  }
  return { ok: true, words: `red only on announced or waiting pictures (counted green): ${pictures.join(', ')}` };
}
