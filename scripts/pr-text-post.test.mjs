// Tests for scripts/pr-text-post.mjs: posting a pull request's or an issue's text after the scan (retro of 6 Dec).
// The names here are invented, and `gh` is always a stand-in: these tests never reach the network.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { appendSection, joinGalleryLines, run, unreadGalleryLines } from './pr-text-post.mjs';

const dirs = [];
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

/** A file holding the text, in a fresh temporary folder. */
function textFile(text) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-text-post-'));
  dirs.push(dir);
  const file = join(dir, 'pr-text.md');
  writeFileSync(file, text);
  return file;
}

/** A stand-in for `gh`: records each call, answers a GET with `body`, and answers a PATCH with nothing. */
function fakeGh(body = '') {
  const calls = [];
  const gh = (args, input) => {
    calls.push({ args, input });
    return args.includes('PATCH') ? '' : body;
  };
  return { gh, calls };
}

/** Runs the command with a stand-in `gh` and the given private names, collecting what it prints. */
function runWith(argv, { gh, names = ['Gloomwater Codex'] }) {
  const out = [];
  const err = [];
  const code = run(argv, {
    gh,
    names: () => ({ names }),
    log: (line) => out.push(line),
    error: (line) => err.push(line),
  });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

const patches = (calls) => calls.filter((call) => call.args.includes('PATCH'));

describe('posting a pull request text', () => {
  // A clean text goes to the pull request's body through the REST API, never GraphQL.
  it('posts a clean file as the body through gh api, with PATCH', () => {
    const { gh, calls } = fakeGh();
    const file = textFile('## 1. What is built\nThe Lantern Warden row.\n');
    const result = runWith(['42', file], { gh });
    expect(result.code).toBe(0);
    const [patch] = patches(calls);
    expect(patch.args).toContain('repos/{owner}/{repo}/issues/42');
    expect(patch.args.join(' ')).not.toMatch(/graphql/);
    expect(JSON.parse(patch.input)).toEqual({ body: '## 1. What is built\nThe Lantern Warden row.\n' });
  });

  // A text the scan would refuse is not posted: the findings are printed and the exit is not zero.
  it('refuses a text with a local path or a private name, printing the scan findings and posting nothing', () => {
    const { gh, calls } = fakeGh();
    const file = textFile('fine\nsee /home/someone/x\nthe Gloomwater Codex\n');
    const result = runWith(['42', file], { gh });
    expect(result.code).toBe(1);
    expect(result.err).toMatch(/:2: local path/);
    expect(result.err).toMatch(/:3: private name/);
    expect(result.err).not.toMatch(/Gloomwater/);
    expect(calls).toEqual([]);
  });

  // The scan's paperwork errors (a second gallery line, a second footer) also stop a post.
  it('refuses a text with two gallery lines', () => {
    const { gh, calls } = fakeGh();
    const file = textFile('Gallery pictures expected to change: none\nGallery pictures expected to change: a.png\n');
    const result = runWith(['42', file], { gh });
    expect(result.code).toBe(1);
    expect(result.err).toMatch(/second gallery line/);
    expect(calls).toEqual([]);
  });

  // Without the private list in a cloud session the scan cannot be trusted, so nothing is posted.
  it('refuses when the names list could not be read and the scan says so', () => {
    const { gh, calls } = fakeGh();
    const file = textFile('clean\n');
    const err = [];
    const code = run(['42', file], {
      gh,
      names: () => ({ names: [], error: 'no private names list' }),
      log: () => {},
      error: (line) => err.push(line),
    });
    expect(code).toBe(1);
    expect(err.join('\n')).toMatch(/no private names list/);
    expect(calls).toEqual([]);
  });

  // Outside a cloud session a missing names list is only a warning to the scan, but a post must not go out unchecked.
  it('refuses, with a plain message, when the names list is missing outside a cloud session', () => {
    const { gh, calls } = fakeGh();
    const file = textFile('clean\n');
    const err = [];
    const code = run(['42', file], {
      gh,
      names: () => ({ names: [], warning: 'WARNING: no private list here, so names were not checked; only local paths were.' }),
      log: () => {},
      error: (line) => err.push(line),
    });
    expect(code).toBe(1);
    expect(err.join('\n')).toMatch(/no private list/);
    expect(err.join('\n')).toMatch(/nothing was posted/);
    expect(calls).toEqual([]);
  });

  // A wrong call (no number, a number that is not one, a missing file, --append with no heading) says how to call it.
  it('prints its usage and exits 2 on a wrong call', () => {
    const { gh, calls } = fakeGh();
    const file = textFile('x\n');
    for (const argv of [[], ['42'], ['abc', file], ['42', join(tmpdir(), 'no-such-file-pr-text.md')], ['42', file, '--append']]) {
      expect(runWith(argv, { gh }).code).toBe(2);
    }
    expect(calls).toEqual([]);
  });

  // When gh fails (offline, no such pull request), the command says so and exits 1.
  it('reports a gh failure and exits 1', () => {
    const file = textFile('clean\n');
    const gh = () => {
      throw new Error('HTTP 404: Not Found');
    };
    const result = runWith(['42', file], { gh });
    expect(result.code).toBe(1);
    expect(result.err).toMatch(/404/);
  });
});

describe('appending a section', () => {
  // --append fetches the current body and posts it with the heading and the file added at its end.
  it('fetches the body, adds "## <heading>" and the file, and posts the whole', () => {
    const { gh, calls } = fakeGh('## Spec\nThe first row.\n');
    const file = textFile('The second row is built.\n');
    const result = runWith(['42', file, '--append', 'Row #7'], { gh });
    expect(result.code).toBe(0);
    expect(calls[0].args).toContain('repos/{owner}/{repo}/issues/42');
    expect(calls[0].args).not.toContain('PATCH');
    const [patch] = patches(calls);
    expect(JSON.parse(patch.input).body).toBe('## Spec\nThe first row.\n\n## Row #7\n\nThe second row is built.\n');
  });

  // The harness adds a footer after each post, so a new section goes before the body's first footer line, and the
  // appended file's own footer is dropped: the body keeps one footer, at its end.
  it('puts the new section before the body\'s footer and drops the file\'s own footer', () => {
    const footer = '🤖 Generated with [Claude Code](https://claude.com/claude-code)';
    const harness = '---\n_Generated by [Claude Code](https://claude.ai/code)_';
    const { gh, calls } = fakeGh(`The first row.\n\n${footer}\n\n${harness}\n`);
    const file = textFile(`The second row.\n\n${footer}\n`);
    const result = runWith(['42', file, '--append', 'Row #7'], { gh });
    expect(result.code).toBe(0);
    expect(JSON.parse(patches(calls)[0].input).body).toBe(
      `The first row.\n\n## Row #7\n\nThe second row.\n\n${footer}\n\n${harness}\n`,
    );
  });

  // The joined body above the footer is still scanned: a private name already in the fetched body stops the post.
  it('scans the joined body and refuses a private name already in the body', () => {
    const footer = '🤖 Generated with [Claude Code](https://claude.com/claude-code)';
    const { gh, calls } = fakeGh(`The first row, from the Gloomwater Codex.\n\n${footer}\n`);
    const file = textFile('The second row.\n');
    const result = runWith(['42', file, '--append', 'Row #7'], { gh });
    expect(result.code).toBe(1);
    expect(result.err).toMatch(/joined body of #42:1: private name/);
    expect(patches(calls)).toEqual([]);
  });

  // A gallery line with words the CI cannot read would be joined into "none" and lose them, so it stops the post.
  it('refuses a gallery line with words that are neither picture names nor "none", quoting the line', () => {
    const { gh, calls } = fakeGh('Top.\nGallery pictures expected to change: none\n');
    const file = textFile('Row.\nGallery pictures expected to change: the atoms pictures\n');
    const result = runWith(['42', file, '--append', 'Row #7'], { gh });
    expect(result.code).toBe(1);
    expect(result.err).toContain('Gallery pictures expected to change: the atoms pictures');
    expect(patches(calls)).toEqual([]);
  });

  // Two gallery lines become one, in the first one's place, so the joined body passes the scan and the CI reads one.
  it('joins the gallery lines of the body and the file into one, in the first one\'s place', () => {
    const { gh, calls } = fakeGh('Top.\nGallery pictures expected to change: phone-light-atoms.png\nEnd.\n');
    const file = textFile('Row.\nGallery pictures expected to change: tablet-dark-atoms.png, phone-light-atoms.png\n');
    expect(runWith(['42', file, '--append', 'Row #7'], { gh }).code).toBe(0);
    expect(JSON.parse(patches(calls)[0].input).body).toBe(
      'Top.\nGallery pictures expected to change: phone-light-atoms.png, tablet-dark-atoms.png\nEnd.\n\n## Row #7\n\nRow.\n',
    );
  });

  it('keeps the body as it is apart from the new section, and reads a body with Windows line ends', () => {
    expect(appendSection('A\r\nB', 'Row', 'C\n')).toBe('A\nB\n\n## Row\n\nC\n');
  });
});

describe('joining the gallery lines', () => {
  // The union of the picture names, in the order first seen; "none" drops out when any name is present.
  it('takes the union of the names and drops "none" when any name is present', () => {
    const text = [
      'Gallery pictures expected to change: none',
      'middle',
      '- gallery pictures expected to change: `phone-light-atoms.png`, tablet-dark-atoms.png.',
      'Gallery pictures expected to change: phone-light-atoms.png',
    ].join('\n');
    expect(joinGalleryLines(text)).toBe(
      'Gallery pictures expected to change: phone-light-atoms.png, tablet-dark-atoms.png\nmiddle',
    );
  });

  it('gives one "none" when every line says none', () => {
    const text = 'a\nGallery pictures expected to change: none\nb\nGallery pictures expected to change: none.';
    expect(joinGalleryLines(text)).toBe('a\nGallery pictures expected to change: none\nb');
  });

  // A list mark or bold before the words stays as the first line had it.
  it('keeps what stood before the words on the first line', () => {
    expect(joinGalleryLines('- Gallery pictures expected to change: none\nGallery pictures expected to change: a.png')).toBe(
      '- Gallery pictures expected to change: a.png',
    );
  });

  // The bold form is read as the plain one: "none" after it is "none", not a word the CI cannot read.
  it('joins a bold "none" line like a plain one', () => {
    expect(joinGalleryLines('**Gallery pictures expected to change:** none\nGallery pictures expected to change: a.png')).toBe(
      '**Gallery pictures expected to change:** a.png',
    );
  });

  // Never turn a line with unreadable words into "none" silently: the join refuses, naming the line.
  it('refuses to join a line with words that are neither picture names nor "none"', () => {
    expect(() => joinGalleryLines('Gallery pictures expected to change: none\nGallery pictures expected to change: see below')).toThrow(
      /Gallery pictures expected to change: see below/,
    );
  });

  it('leaves a text with one gallery line, or none, as it is', () => {
    expect(joinGalleryLines('a\nGallery pictures expected to change: `a.png`')).toBe('a\nGallery pictures expected to change: `a.png`');
    expect(joinGalleryLines('a\nb')).toBe('a\nb');
  });
});

describe('reading the gallery lines', () => {
  // Picture names, "none" and the bold or list marks around them are read; anything else is reported, line and all.
  it('reports only the lines with words that are neither picture names nor "none"', () => {
    const text = [
      '**Gallery pictures expected to change:** none',
      '- Gallery pictures expected to change: `phone-light-atoms.png`, tablet-dark-atoms.png.',
      'Gallery pictures expected to change: phone-light-atoms.png and more',
      'Gallery pictures expected to change: ../x.png',
      'Gallery pictures expected to change:',
    ].join('\n');
    expect(unreadGalleryLines(text)).toEqual([
      'Gallery pictures expected to change: phone-light-atoms.png and more',
      'Gallery pictures expected to change: ../x.png',
    ]);
  });
});
