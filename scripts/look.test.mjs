// Tests for the scripts that hold the look: the page and its look commits (look-page.mjs), the old-branch check
// (look-behind.mjs) and the words of the look check (look-check.mjs; what it reads on a drawn page is tested in a
// browser, tests/layout/lookCheck.spec.ts).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { missingLook } from './look-behind.mjs';
import { parseArgs, report } from './look-check.mjs';
import { AGAIN_AFTER, lastSummary, LOOK_PAGE, lookCommits, lookPageProblems, pageForSession } from './look-page.mjs';

let folder;
let repo;
let notes;
let lookCommit;
let count = 0;

const run = (...args) => execFileSync('git', args, { cwd: repo, env: withoutGitVariables(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/** A page of the look that names the one look commit, with more lines at its end. */
const pageWith = (more) => `# The look\n\n**Look commits,** the merges.\n- \`${lookCommit}\` round buttons (PR 1)\n\n${more}`;

/** Commits a new page on main and makes it origin/main, as a fetch would. */
function publish(page) {
  writeFileSync(join(repo, LOOK_PAGE), page);
  run('add', '.');
  run('commit', '-qm', 'page');
  run('update-ref', 'refs/remotes/origin/main', 'HEAD');
}

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'look-'));
  repo = join(folder, 'repo');
  notes = join(folder, 'notes');
  mkdirSync(join(repo, 'docs/design'), { recursive: true });
  run('init', '-q', '-b', 'main');
  run('config', 'user.email', 'test@example.com');
  run('config', 'user.name', 'Test');
  run('commit', '-q', '--allow-empty', '-m', 'before the look changed');
  run('branch', 'old');
  run('commit', '-q', '--allow-empty', '-m', 'the look changed');
  lookCommit = run('rev-parse', 'HEAD');
  publish(pageWith(''));
});

afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe('the page of the look', () => {
  it('is refused by the docs check when it is too long or its look commits cannot be read', () => {
    // Purpose: the page works because it is short; past 70 lines or 9,000 characters a rule must go before one comes.
    const lines = (count) => pageWith('A rule.\n'.repeat(count - pageWith('').trimEnd().split('\n').length - 1));
    expect(lookPageProblems(lines(70))).toEqual([]);
    expect(lookPageProblems(lines(71))).toEqual([expect.stringContaining('71 lines')]);
    expect(lookPageProblems(pageWith('x'.repeat(9_000)))).toEqual([expect.stringContaining('characters')]);
    expect(lookPageProblems('# The look\n')).toEqual([expect.stringContaining('no list')]);
  });

  it('refuses a look commit written in another form, and a page without the list', () => {
    // Purpose: a reworded line must stop the old-branch check, never make it pass every branch.
    const list = (line) => `**Look commits,** the merges.\n- \`abc1234\` round buttons (PR 1)\n${line}\n\nMore.\n`;
    for (const line of ['- `abc1235`: town', '* `abc1235` town', '- `abc12` town', '- town']) expect(() => lookCommits(list(line)), line).toThrow('another form');
    expect(() => lookCommits('# The look\n\n- `abc1234` round buttons\n')).toThrow('no list');
  });
});

describe('the hook that gives the page', () => {
  it('still gives the warning of a long session when it cannot give the page', () => {
    // Purpose: the page was added to a hook that did other work; a failure of the page must not stop that.
    const record = join(folder, 'long.jsonl');
    writeFileSync(record, `${JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 200_000 } } })}\n`);
    const said = execFileSync('node', ['scripts/context-warn.mjs'], { input: JSON.stringify({ session_id: 'not/a/name', transcript_path: record }), encoding: 'utf8' });
    expect(said).toContain('about 200,000 tokens');
    expect(said).not.toContain('The look');
  });
});

describe('giving a session the page', () => {
  const ask = (record) => pageForSession({ session: `s${count}`, record, cwd: repo, notes });
  const summary = (uuid) => JSON.stringify({ type: 'system', subtype: 'compact_boundary', uuid });

  it('gives it with the first message and not with the second', () => {
    // Purpose: each session reads the page once, and does not pay for it with every message.
    count += 1;
    expect(ask('')).toContain('round buttons (PR 1)');
    expect(ask('')).toBe('');
  });

  it('gives it again after a summary replaced the history', () => {
    // Purpose: a long session loses the page at a summary, so it must come back.
    count += 1;
    ask('');
    expect(ask(`${summary('a')}\n`)).toContain('round buttons');
    expect(ask(`${summary('a')}\n`)).toBe('');
  });

  it('gives it again after three hours to a session with no record, and only to that one', () => {
    // Purpose: a cloud session's summary cannot be seen, so the page must come back by itself; where the record can be
    // read, time alone must not repeat it.
    const at = (record, time) => pageForSession({ session: `s${count}`, record, cwd: repo, notes, time });
    count += 1;
    expect(at(null, 1)).toContain('round buttons');
    expect(at(null, AGAIN_AFTER)).toBe('');
    expect(at(null, AGAIN_AFTER + 2)).toContain('round buttons');
    expect(at(null, AGAIN_AFTER + 3)).toBe('');
    expect(at('', 3 * AGAIN_AFTER)).toBe('');
  });

  it('gives it once more to a session with no record whose note holds no time', () => {
    // Purpose: notes from before the three hours hold a count and no time; such a session must not wait for ever.
    count += 1;
    const session = `s${count}`;
    const again = () => pageForSession({ session, record: null, cwd: repo, notes, time: 5 });
    again();
    const note = join(notes, session);
    writeFileSync(note, readFileSync(note, 'utf8').split(' ').slice(0, 2).join(' '));
    expect(again()).toContain('round buttons');
    expect(again()).toBe('');
  });

  it('gives it again when the page on main changed', () => {
    // Purpose: a new ruling reaches a session that is already at work.
    count += 1;
    ask('');
    publish(pageWith('No Light tile.\n'));
    expect(ask('')).toContain('No Light tile.');
  });

  it('gives nothing for a session id that is no plain name', () => {
    // Purpose: the id becomes a file name, so it must not lead out of the notes folder.
    expect(pageForSession({ session: '../s', record: '', cwd: repo, notes })).toBe('');
    expect(pageForSession({ session: undefined, record: '', cwd: repo, notes })).toBe('');
  });

  it('does not give it again when the summary has moved out of the part of the record that is read', () => {
    // Purpose: only the end of a long record is read, so a summary that is no longer in it is not a new one.
    count += 1;
    ask('');
    ask(`${summary('a')}\n`);
    expect(ask('')).toBe('');
    expect(ask(`${summary('b')}\n`)).toContain('round buttons');
  });

  it('knows the last real summary, not a message that speaks of one', () => {
    // Purpose: a session that reads this script must not get the page again for it.
    const talk = JSON.stringify({ type: 'user', uuid: 'talk', message: { content: 'the "compact_boundary" line' } });
    expect(lastSummary([summary('a'), summary('b'), talk, '"subtype":"compact_boundary"}'].join('\n'))).toBe('b');
    expect(lastSummary(talk)).toBe('');
  });
});

describe('a branch from before the look changed', () => {
  it('lacks the look commit, and main does not', () => {
    // Purpose: a picture from an old branch is stopped before Francis sees an old look.
    expect(missingLook('old', repo)).toEqual([{ sha: lookCommit, what: 'round buttons (PR 1)' }]);
    expect(missingLook('main', repo)).toEqual([]);
  });

  it('is an error, not a pass, when the name is unknown or the history is cut off', () => {
    // Purpose: "could not tell" must never read as "nothing missing", nor as a branch that is behind.
    expect(() => missingLook('no-such-branch', repo)).toThrow('does not know');
    writeFileSync(join(repo, '.git/shallow'), `${run('rev-parse', 'old')}\n`);
    try {
      expect(() => missingLook('old', repo)).toThrow('only part of the history');
    } finally {
      rmSync(join(repo, '.git/shallow'));
    }
  });
});

describe('the look check’s words', () => {
  it('names each rule once, the sure ones first, with three places at most', () => {
    // Purpose: a page with 80 old letters gives one line to act on, not 80.
    const faults = [
      { rule: 'tile in a tile', sure: false, what: 'div "a"' },
      ...['b', 'c', 'd', 'e'].map((name) => ({ rule: 'square button', sure: true, what: `button "${name}"` })),
    ];
    expect(report(faults)).toEqual([
      'off: square button (4): button "b"; button "c"; button "d"; and 1 more',
      'look at: tile in a tile (1): div "a"',
    ]);
  });

  it('reads the buttons to press in order, and refuses what it does not know', () => {
    // Purpose: a mistyped option must not check the wrong screen and pass.
    expect(parseArgs(['http://localhost:5173/layout.html', '--tap', 'Menu', '--tap', 'Log', '--dark'])).toMatchObject({ taps: ['Menu', 'Log'], dark: true, width: 1180 });
    expect(parseArgs([]).error).toBeTruthy();
    expect(parseArgs(['a.html', '--drak']).error).toContain('--drak');
    expect(parseArgs(['a.html', '--width', 'wide']).error).toContain('--width');
  });
});
