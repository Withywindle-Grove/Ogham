// Tests for scripts/pr-text-post.mjs: posting a pull request's or an issue's text after the scan (retro of 6 Dec).
// The names here are invented, and `gh` is always a stand-in: these tests never reach the network.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { addOpenFlags, appendSection, collapseFooters, joinGalleryLines, openFlags, run, ticketSummary, unreadGalleryLines } from './pr-text-post.mjs';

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

  // A plain post over a spec's text that holds each ticket's appended status wiped it at sitting C (retro of
  // encounter loop B, finding 7): it is refused, and only --replace replaces such a body.
  it('refuses to replace a body with appended sections unless --replace is given', () => {
    const body = '# Spec: bog loop\n\n## Open flags\n\n- #7: a flag\n\n## #7\n\nThe Lantern Warden row.\n';
    const file = textFile('## Spec: bog loop\nThe new top.\n');
    const refused = fakeGh(body);
    const result = runWith(['42', file], { gh: refused.gh });
    expect(result.code).toBe(1);
    expect(result.err).toMatch(/appended sections the file drops \(## Open flags, ## #7\)/);
    expect(result.err).toMatch(/--replace/);
    expect(patches(refused.calls)).toEqual([]);

    const replaced = fakeGh(body);
    expect(runWith(['42', file, '--replace'], { gh: replaced.gh }).code).toBe(0);
    expect(JSON.parse(patches(replaced.calls)[0].input)).toEqual({ body: '## Spec: bog loop\nThe new top.\n' });
  });

  // Review of #922: the driver edits the whole body (a struck "Seen, not fixed" line); a file that keeps every
  // appended heading posts without --replace, so --replace does not become a habit.
  it('posts a whole-body edit that keeps every appended section', () => {
    const body = '# Spec: bog loop\n\n## Open flags\n\n- #7: a flag\n\n## #7\n\nThe Lantern Warden row.\n';
    const { gh, calls } = fakeGh(body);
    const file = textFile(body.replace('The Lantern Warden row.', '~~The Lantern Warden row.~~ Filed as #9.'));
    expect(runWith(['42', file], { gh }).code).toBe(0);
    expect(JSON.parse(patches(calls)[0].input).body).toMatch(/Filed as #9/);
  });

  // The harness adds a footer after each post, so a body copied back for the next plain post holds two footer lines:
  // the post keeps the first and drops the rest with their "---" rule, instead of the scan refusing a second footer
  // (retro of Magic 9a, finding 3).
  it('collapses repeated footer lines to the first one before the scan, on a plain post and on --replace', () => {
    const footer = '🤖 Generated with [Claude Code](https://claude.com/claude-code)';
    const harness = '---\n_Generated by [Claude Code](https://claude.ai/code)_';
    const file = textFile(`The Lantern Warden row.\n\n${footer}\n\n${harness}\n\n${harness}\n`);
    for (const argv of [['42', file], ['42', file, '--replace']]) {
      const { gh, calls } = fakeGh();
      const result = runWith(argv, { gh });
      expect(result.err).toBe('');
      expect(result.code).toBe(0);
      expect(JSON.parse(patches(calls)[0].input).body).toBe(`The Lantern Warden row.\n\n${footer}\n`);
    }
  });

  // A text with one footer, or none, is posted as it is: nothing above the footer moves.
  it('leaves a text with one footer line, or none, as it is', () => {
    expect(collapseFooters('Row.\n\n---\n\n_Generated by [Claude Code](https://claude.ai/code)_\n')).toBe(
      'Row.\n\n---\n\n_Generated by [Claude Code](https://claude.ai/code)_\n',
    );
    expect(collapseFooters('Row.\n\n---\n\nMore.\n')).toBe('Row.\n\n---\n\nMore.\n');
    expect(collapseFooters('- Generated by hand: a list item.\n- Generated by hand again.\n')).toBe(
      '- Generated by hand: a list item.\n- Generated by hand again.\n',
    );
  });

  // A body with no appended section is replaced as before: a heading such as "## Spec" or "## 1." is not one.
  it('replaces a body with no appended section, and refuses --replace with more words after it', () => {
    const { gh, calls } = fakeGh('## Spec\n\n## 1. What is built\nOld.\n');
    const file = textFile('New.\n');
    expect(runWith(['42', file], { gh }).code).toBe(0);
    expect(JSON.parse(patches(calls)[0].input)).toEqual({ body: 'New.\n' });
    expect(runWith(['42', file, '--replace', 'extra'], { gh }).code).toBe(2);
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

  // Purpose (retro of the level-up loop, finding 4): a shape rule added later (a "Screens affected" line still "?",
  // an untagged Not done) does not refuse a section the body already holds; the same fault in the appended file still
  // refuses, named by the file's line; a private name in the old body still refuses.
  it('holds the appended file, not the sections already posted, to the shape rules', () => {
    const old = '## #7\n\n### Screens affected\n- BogScreen: ?\n\n### 4. Not done\n- The lantern row.\n';
    const passed = fakeGh(old);
    expect(runWith(['42', textFile('The second row.\n'), '--append', 'Row #8'], { gh: passed.gh }).code).toBe(0);
    expect(patches(passed.calls)).toHaveLength(1);
    const refused = fakeGh(old);
    const result = runWith(['42', textFile('Row.\n\n### Screens affected\n- FenCard: ?\n'), '--append', 'Row #8'], { gh: refused.gh });
    expect(result.code).toBe(1);
    expect(result.err).toMatch(/pr-text\.md:4: screen without picture/);
    expect(result.err).not.toMatch(/joined body/);
    expect(patches(refused.calls)).toEqual([]);
    const named = fakeGh(`${old}- From the Gloomwater Codex.\n`);
    expect(runWith(['42', textFile('Row.\n'), '--append', 'Row #8'], { gh: named.gh }).err).toMatch(/joined body of #42:\d+: private name/);
  });

  // A ticket's [ticket] item reaches the spec's pull request only with its filed issue's number (retro of the
  // clock-step loop, finding 5); a plain post (a ticket's own comment, written by the builder) is not held to it.
  it('refuses an appended text whose [ticket] item names no filed issue first', () => {
    const unfiled = '### 4. Not done\n- [ticket] The trigger test, owed once #944 is on main.\n';
    const filed = '### 4. Not done\n- [ticket] #1130: the trigger test, owed once #944 is on main.\n';
    const first = fakeGh('');
    const refused = runWith(['42', textFile(unfiled), '--append', '#7'], { gh: first.gh });
    expect(refused.code).toBe(1);
    expect(refused.err).toMatch(/pr-text\.md:2: unfiled ticket/);
    expect(patches(first.calls)).toEqual([]);
    expect(runWith(['42', textFile(filed), '--append', '#7'], { gh: fakeGh('').gh }).code).toBe(0);
    expect(runWith(['42', textFile(unfiled)], { gh: fakeGh('').gh }).code).toBe(0);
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

// The shapes below follow a real spec pull request's text (#671): a ticket's section 5 as a "### 5." heading with a
// numbered list or "None.", or as an inline "5. **⚑ for Francis.** None." line. The words are invented.
const ticketWithFlags = [
  '## LW2 (#902): the Lantern Warden\'s roll',
  '',
  '### 4. Not done, fragile or a workaround',
  '- [note] A long roll is not cut.',
  '',
  '### 5. ⚑ for Francis',
  '1. **A Bog lurker\'s hide picked under "Import the .zip…".** Keep the damaged-zip words,',
  '   or give it its own?',
  '',
  '2. **The mark over the button.** Keep the scales or a plain button?',
  '',
  '### 6. Manual checks',
  '1. Open the Rules library.',
  '',
].join('\n');

describe('reading the open flags of a ticket\'s text', () => {
  // Each item under the "⚑ for Francis" heading is a flag; its first line is enough, and the next heading ends them.
  it('reads each numbered item under the heading, first line only, and stops at the next heading', () => {
    expect(openFlags(ticketWithFlags)).toEqual([
      '1. **A Bog lurker\'s hide picked under "Import the .zip…".** Keep the damaged-zip words,',
      '2. **The mark over the button.** Keep the scales or a plain button?',
    ]);
  });

  // "None." under the heading, or inline on a numbered "5." line, is no flag.
  it('reads no flag from "None.", under a heading or inline', () => {
    expect(openFlags('### 5. ⚑ for Francis\nNone.\n\n### 6. Manual checks\n1. Open it.\n')).toEqual([]);
    expect(openFlags('4. **Not done.** Nothing.\n5. **⚑ for Francis.** None.\n6. **Manual checks.** (1) Open it.\n')).toEqual([]);
    expect(openFlags('No such heading.\n- A list item.\n')).toEqual([]);
    expect(openFlags('### 5. ⚑ for Francis\n- None new from this build. Departure 1 is for the designer.\n')).toEqual([]);
  });

  // Bulleted items count as numbered ones do.
  it('reads bulleted items too', () => {
    expect(openFlags('### 5. ⚑ for Francis\n- The Lantern Warden\'s eye: a spoken name?\n* A second one.\n')).toEqual([
      '- The Lantern Warden\'s eye: a spoken name?',
      '* A second one.',
    ]);
  });

  // Only a list item whose number is followed by the mark is an inline flag; a mention in other words is not.
  it('reads an inline flag only when the mark follows the list number', () => {
    expect(openFlags('5. **⚑ for Francis.** Keep the damaged-zip words?\n')).toEqual(['Keep the damaged-zip words?']);
    expect(openFlags('- The Lantern Warden: see the ⚑ for Francis in section 5.\n')).toEqual([]);
  });

  // A sub-bullet under a flag is part of that flag, and "None from this ticket." is no flag.
  it('takes only the items at the first item\'s indent and reads "None from this ticket." as none', () => {
    expect(openFlags('### 5. ⚑ for Francis\n1. A Bog lurker question.\n   - the detail of it\n2. A second.\n')).toEqual([
      '1. A Bog lurker question.',
      '2. A second.',
    ]);
    expect(openFlags('### 5. ⚑ for Francis\n- None from this ticket.\n')).toEqual([]);
  });

  // A flag longer than 200 characters is cut there, with "…".
  it('cuts a long first line at 200 characters with "…"', () => {
    const long = `1. ${'a'.repeat(300)}`;
    const [flag] = openFlags(`### 5. ⚑ for Francis\n${long}\n`);
    expect(flag).toHaveLength(200);
    expect(flag.endsWith('…')).toBe(true);
  });
});

describe('gathering the open flags at the top', () => {
  // With no "## Open flags" yet, one is made just before the body's first "##", after the title block.
  it('makes "## Open flags" before the first heading, each flag prefixed with its section\'s heading', () => {
    const body = 'The loop\'s one pull request.\n\nGallery pictures expected to change: none\n\n## Not done\n- [note] Later.\n';
    expect(addOpenFlags(body, 'LW2 #902', ['1. A first.', '2. A second.'])).toBe(
      'The loop\'s one pull request.\n\nGallery pictures expected to change: none\n\n## Open flags\n\n- LW2 #902: 1. A first.\n- LW2 #902: 2. A second.\n\n## Not done\n- [note] Later.\n',
    );
  });

  // An "## Open flags" already there is extended at its end, and a flag already listed is not added twice.
  it('extends the list already there and adds no flag twice', () => {
    const body = 'Top.\n\n## Open flags\n\n- LW1 #901: 1. Old.\n\n## Not done\n';
    expect(addOpenFlags(body, 'LW1 #901', ['1. Old.', '2. New.'])).toBe(
      'Top.\n\n## Open flags\n\n- LW1 #901: 1. Old.\n- LW1 #901: 2. New.\n\n## Not done\n',
    );
  });

  // A list that ends the body (no heading after it) is extended at its end.
  it('extends an "## Open flags" list that ends the body', () => {
    expect(addOpenFlags('Top.\n\n## Open flags\n\n- LW1 #901: 1. Old.\n', 'LW2 #902', ['1. New.'])).toBe(
      'Top.\n\n## Open flags\n\n- LW1 #901: 1. Old.\n- LW2 #902: 1. New.\n',
    );
  });

  // No flag leaves the body as it is: no empty heading.
  it('leaves the body as it is when there is no flag', () => {
    expect(addOpenFlags('Top.\n\n## Not done\n', 'LW1 #901', [])).toBe('Top.\n\n## Not done\n');
  });

  // The whole --append run: the ticket's section goes at the end and its flags at the top, both in the posted body.
  it('posts the appended section with its flags gathered at the top', () => {
    const { gh, calls } = fakeGh('The loop\'s one pull request.\n\n## Not done\n- [note] Later.\n');
    const file = textFile(ticketWithFlags);
    expect(runWith(['42', file, '--append', 'LW2 #902'], { gh }).code).toBe(0);
    const body = JSON.parse(patches(calls)[0].input).body;
    expect(body.startsWith('The loop\'s one pull request.\n\n## Open flags\n\n- LW2 #902: 1. **A Bog lurker')).toBe(true);
    expect(body).toContain('- LW2 #902: 2. **The mark over the button.** Keep the scales or a plain button?\n\n## Not done');
    expect(body).toContain('## LW2 #902\n\n## LW2 (#902)');
  });

  // A second ticket appended after the first adds its flags to the same list, and a ticket with no flag adds none.
  it('gathers a second ticket\'s flags into the same list, and an --append with no flags adds no list', () => {
    const first = fakeGh('Top.\n\n## Not done\n');
    expect(runWith(['42', textFile(ticketWithFlags), '--append', 'LW2 #902'], { gh: first.gh }).code).toBe(0);
    const once = JSON.parse(patches(first.calls)[0].input).body;
    const second = fakeGh(once);
    const other = '### 5. ⚑ for Francis\n1. A third question.\n';
    expect(runWith(['42', textFile(other), '--append', 'LW3 #903'], { gh: second.gh }).code).toBe(0);
    const twice = JSON.parse(patches(second.calls)[0].input).body;
    expect(twice.match(/## Open flags/g)).toHaveLength(1);
    expect(twice).toContain('- LW3 #903: 1. A third question.');
    const none = fakeGh('Top.\n\n## Not done\n');
    expect(runWith(['42', textFile('### 5. ⚑ for Francis\nNone.\n'), '--append', 'LW4 #904'], { gh: none.gh }).code).toBe(0);
    expect(JSON.parse(patches(none.calls)[0].input).body).not.toContain('## Open flags');
  });

  // --append "#<n>" appends a summary: the head, a link to the ticket's comment, Departures, ⚑ and the gallery line;
  // not the built list, tests or manual checks (retro of the look of the app, finding 5: a 106,844-character text).
  it('appends only a summary of a ticket\'s text for a "#<n>" heading, linking the ticket\'s comment', () => {
    const calls = [];
    const gh = (args, input) => {
      calls.push({ args, input });
      if (args.includes('PATCH')) return '';
      if (args[1].includes('/comments')) return 'https://github.com/o/r/issues/902#issuecomment-1\n';
      return 'The loop\'s one pull request.\n';
    };
    const text = [
      '## LW2 (#902): the Lantern Warden\'s roll',
      '',
      'Builder: Opus, medium. Branch `lw2`.',
      '',
      '### 1. What\'s built',
      '- A long description of the build.',
      '',
      '### 5. ⚑ for Francis',
      '1. Keep the scales?',
      '',
      '### 6. Manual checks',
      '1. Open the roll.',
      '',
      'Gallery pictures expected to change: none',
      '',
      '### 7. Departures',
      '- The roll shows its total.',
      '',
      '### 8. One number',
      '1',
    ].join('\n');
    expect(runWith(['42', textFile(text), '--append', '#902'], { gh }).code).toBe(0);
    const body = JSON.parse(patches(calls)[0].input).body;
    expect(body).toContain("## #902\n\n## LW2 (#902): the Lantern Warden's roll\n\nBuilder: Opus, medium. Branch `lw2`.\n\nFull status: [the comment on #902](https://github.com/o/r/issues/902#issuecomment-1).");
    expect(body).toContain('### 5. ⚑ for Francis\n1. Keep the scales?');
    expect(body).toContain('### 6. Manual checks\n1. Open the roll.');
    expect(body).toContain('Gallery pictures expected to change: none');
    expect(body).toContain('### 7. Departures\n- The roll shows its total.');
    expect(body).not.toContain('A long description');
    expect(body).not.toContain('One number');
    // The lookup asks the ticket's comments for a line equal to the title.
    const lookup = calls.find((call) => call.args[1].includes('/comments'));
    expect(lookup.args[1]).toBe('repos/{owner}/{repo}/issues/902/comments?per_page=100');
    expect(lookup.args[3]).toContain('index("## LW2 (#902): the Lantern Warden\'s roll")');
  });

  // A text whose title is "# " and whose sections are "## " (as #896 and #899 were) keeps its title, Departures and
  // pictures; a section ends at the next heading of its level, and a "#" line in a code block is no heading.
  it('reads a "# " title with "## " sections, and the bold section form', () => {
    const shape = [
      '# #896 Lantern row: the warden\'s lamp',
      'Builder: Opus. Branch `lr-896`.',
      '',
      '## 1. What\'s built',
      '- A long description.',
      '',
      '## 7. Departures',
      '- The lamp is round.',
      '```',
      '# not a heading',
      '```',
      '### Built beside approved',
      '- `lamp.png` beside frame 3.',
      '',
      '## 8. Pictures: built beside approved',
      '- `lamp-dark.png`',
      '',
      '## 9. One number',
      '0',
    ].join('\n');
    const summary = ticketSummary(shape, '#896');
    expect(summary.startsWith("# #896 Lantern row: the warden's lamp\n\nBuilder: Opus. Branch `lr-896`.\n\nFull status: #896.")).toBe(true);
    expect(summary).toContain('## 7. Departures\n- The lamp is round.\n```\n# not a heading\n```\n### Built beside approved\n- `lamp.png` beside frame 3.');
    expect(summary).toContain('## 8. Pictures: built beside approved\n- `lamp-dark.png`');
    expect(summary).not.toContain('A long description');
    expect(summary).not.toContain('One number');
    const bold = '## LW5 (#905)\nBuilt.\n\n1. **What is built** A row.\n\n7. **Departures** The row is wide.\n\n8. **One number** 0\n';
    expect(ticketSummary(bold, '#905')).toContain('7. **Departures** The row is wide.');
    expect(ticketSummary(bold, '#905')).not.toContain('One number');
  });

  // Purpose: a "### Frames" section (one line per frame: id, URL, selector, each ≠ line marked fixed or departure) stays in
  // a ticket's summary, because the review brief copies it (retro of Magic 9b, finding 2).
  it('keeps a Frames section in a ticket summary', () => {
    const text = [
      '# #1320 Patron row',
      'Builder: Opus.',
      '',
      '## 1. What\'s built',
      '- A long description.',
      '',
      '## 4. Departures',
      'none',
      '',
      '### Frames',
      '- 84-N1 http://localhost/gallery#patron `.patron-card`: `font-size 14px ≠ 16px` fixed',
      '',
      '## 9. One number',
      '0',
    ].join('\n');
    const summary = ticketSummary(text, '#1320');
    expect(summary).toContain('### Frames\n- 84-N1 http://localhost/gallery#patron');
    expect(summary).not.toContain('A long description');
    const own = text.replace('### Frames', '## 5. Frames');
    expect(ticketSummary(own, '#1320')).toContain('## 5. Frames\n- 84-N1');
  });

  // A text with no Departures section this can read gives no summary, and the whole text goes in, said in one line.
  it('appends the whole text when the summary finds no Departures section', () => {
    expect(ticketSummary('## LW6 (#906)\n\n### 1. What is built\n- A row.\n', '#906')).toBeNull();
    const calls = [];
    const gh = (args, input) => {
      calls.push({ args, input });
      if (args.includes('PATCH')) return '';
      return args[1].includes('/comments') ? 'https://github.com/o/r/issues/906#issuecomment-2\n' : 'Top.\n';
    };
    const result = runWith(['42', textFile('## LW6 (#906)\n\n### 1. What is built\n- A row.\n'), '--append', '#906'], { gh });
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/no Departures section this can read, so the whole text goes in/);
    expect(JSON.parse(patches(calls)[0].input).body).toContain('### 1. What is built\n- A row.');
  });

  // With no comment on the ticket that holds the title, the whole text goes in, said in one line.
  it('appends the whole text when no comment on the ticket holds its title', () => {
    const calls = [];
    const gh = (args, input) => {
      calls.push({ args, input });
      return args.includes('PATCH') || args[1].includes('/comments') ? '' : 'Top.\n';
    };
    const result = runWith(['42', textFile(ticketWithFlags), '--append', '#902'], { gh });
    expect(result.code).toBe(0);
    expect(result.out).toMatch(/no comment on #902 holds the line .*so the whole text goes in/);
    expect(JSON.parse(patches(calls)[0].input).body).toContain('### 6. Manual checks');
  });

  // When gh fails on the lookup, it says so, and the whole text goes in.
  it('appends the whole text, saying why, when the lookup fails', () => {
    const calls = [];
    const gh = (args, input) => {
      calls.push({ args, input });
      if (args[1].includes('/comments')) throw new Error('proxy refused');
      return args.includes('PATCH') ? '' : 'Top.\n';
    };
    const result = runWith(['42', textFile(ticketWithFlags), '--append', '#902'], { gh });
    expect(result.code).toBe(0);
    expect(result.err).toMatch(/the ticket's comments could not be read \(proxy refused\)/);
    expect(JSON.parse(patches(calls)[0].input).body).toContain('### 6. Manual checks');
  });

  // --full appends the whole text even when a summary could be made.
  it('appends the whole text with --full', () => {
    const full = fakeGh('Top.\n');
    expect(runWith(['42', textFile(ticketWithFlags), '--append', '#902', '--full'], { gh: full.gh }).code).toBe(0);
    expect(JSON.parse(patches(full.calls)[0].input).body).toContain('### 6. Manual checks');
    expect(full.calls.some((call) => call.args[1].includes('/comments'))).toBe(false);
  });

  // A summary leaves sections out of the body, so the file is scanned whole too: a private name there stops the post.
  it('scans the whole file when only a summary goes in', () => {
    const calls = [];
    const gh = (args, input) => {
      calls.push({ args, input });
      if (args.includes('PATCH')) return '';
      return args[1].includes('/comments') ? 'https://github.com/o/r/issues/907#issuecomment-3\n' : 'Top.\n';
    };
    const text = '## LW7 (#907)\n\n### 1. What is built\n- The Gloomwater Codex row.\n\n### 7. Departures\n- None.\n';
    expect(runWith(['42', textFile(text), '--append', '#907'], { gh }).code).toBe(1);
    expect(patches(calls)).toHaveLength(0);
  });

  // Plain mode posts the file as it is, flags and all, with no list made.
  it('leaves plain mode unchanged', () => {
    const { gh, calls } = fakeGh();
    const file = textFile(ticketWithFlags);
    expect(runWith(['42', file], { gh }).code).toBe(0);
    expect(JSON.parse(patches(calls)[0].input).body).toBe(ticketWithFlags);
  });
});
