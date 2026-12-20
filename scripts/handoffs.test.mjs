// Tests for the hand-off check (scripts/handoffs.mjs; retro of Magic 9b, finding 1), on invented texts, an injected
// GitHub reader and a throwaway briefs folder.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { closedTickets, handoffLines, inBrief, readBriefs, run } from './handoffs.mjs';

let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

/** A briefs folder holding the given files ({ 'name.md': text }; a name with `/` makes its folder). */
function briefsFolder(files) {
  root = mkdtempSync(join(tmpdir(), 'handoffs-'));
  for (const [name, text] of Object.entries(files)) {
    const path = join(root, name);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, text);
  }
  return root;
}

/** A GitHub reader over invented texts: the pull request's body and each ticket's comments. */
function reader({ body, comments = {} }) {
  return { pullBody: () => body, issueComments: (n) => comments[n] ?? [] };
}

describe('the hand-off check', () => {
  // A hand-off line names its ticket and its duty, with or without a bullet or bold; other lines are not read.
  it('reads hand-off lines and only them', () => {
    const text = [
      '## Hand-offs',
      '- [hand-off #212] The Lantern Warden button must pass the `reversed` flag.',
      '**[hand-off #213]** Bog lurker rows keep their order',
      '[hand-off #214]   Trim the name ',
      '- [ticket] #215: not a hand-off',
      'See [hand-off #216] in the middle of a line.',
    ].join('\n');
    expect(handoffLines(text)).toEqual([
      { ticket: 212, duty: 'The Lantern Warden button must pass the `reversed` flag.' },
      { ticket: 213, duty: 'Bog lurker rows keep their order' },
      { ticket: 214, duty: 'Trim the name' },
    ]);
  });

  // The tickets a pull request closes are read from its Closes, Fixes and Resolves lines, each once.
  it('reads the tickets a pull request closes', () => {
    expect(closedTickets('Closes #10\ncloses #11, fixes #12\nResolves #10\nSee #99')).toEqual([10, 11, 12]);
  });

  // A brief holds a duty when one file holds the ticket's number and the duty's words; case, spaces, backticks and a
  // last full stop do not count. The number alone, or the words in another ticket's brief, do not count.
  it('finds a duty in a brief only with its number and its words in one file', () => {
    const folder = briefsFolder({
      'brief-212.md': 'Row: #212\nMust do: the lantern warden button must pass the reversed\n  flag\n',
      'sub/brief-213.md': 'Row: #213\nNothing here.\n',
      'brief-300.md': 'Row: #300\nBog lurker rows keep their order\n',
    });
    const briefs = readBriefs(folder);
    expect(inBrief({ ticket: 212, duty: 'The Lantern Warden button must pass the `reversed` flag.' }, briefs)).toBe('brief-212.md');
    expect(inBrief({ ticket: 213, duty: 'Bog lurker rows keep their order' }, briefs)).toBeNull();
    // 2120 is not 212.
    expect(inBrief({ ticket: 21, duty: 'Nothing here' }, readBriefs(briefsFolder({ 'b.md': 'Row: #212\nNothing here.' })))).toBeNull();
  });

  // The check reads the pull request's text and each closed ticket's comments; exit 1 lists the duty no brief holds.
  it('lists a duty not in a brief and exits 1', () => {
    const folder = briefsFolder({ 'brief-212.md': 'Row: #212\nMust do: pass the reversed flag.\n' });
    const lines = [];
    const code = run(['88', '--briefs', folder], {
      reader: reader({
        body: 'Closes #211\nCloses #212\n[hand-off #212] Pass the reversed flag',
        comments: { 211: ['## #211\n[hand-off #212] Pass the reversed flag\n[hand-off #213] Keep the order'] },
      }),
      log: (line) => lines.push(line),
    });
    expect(code).toBe(1);
    const out = lines.join('\n');
    expect(out).toContain('[hand-off #212] Pass the reversed flag: in brief (brief-212.md)');
    expect(out).toContain('[hand-off #213] Keep the order: not in brief');
    // The same line in the pull request's text and in a ticket comment is listed once.
    expect(out.match(/#212\] Pass/g)).toHaveLength(1);
  });

  // Every duty in a brief, or no hand-off line at all, exits 0.
  it('exits 0 when every duty is in a brief', () => {
    const folder = briefsFolder({ 'brief-212.md': 'Row: #212\nPass the reversed flag\n' });
    const lines = [];
    expect(run(['88', '--briefs', folder], { reader: reader({ body: '[hand-off #212] Pass the reversed flag' }), log: (l) => lines.push(l) })).toBe(0);
    expect(run(['88', '--briefs', folder], { reader: reader({ body: 'Closes #212' }), log: (l) => lines.push(l) })).toBe(0);
    expect(lines.at(-1)).toContain('No hand-off lines');
  });

  // Missing arguments, an unreadable GitHub or an unreadable folder exit 2: not checked.
  it('exits 2 when it cannot check', () => {
    const log = () => {};
    const ok = reader({ body: '' });
    expect(run(['88'], { reader: ok, log })).toBe(2);
    expect(run(['--briefs', 'x'], { reader: ok, log })).toBe(2);
    const failing = { pullBody: () => { throw new Error('HTTP 404'); }, issueComments: () => [] };
    expect(run(['88', '--briefs', briefsFolder({})], { reader: failing, log })).toBe(2);
    expect(run(['88', '--briefs', join(tmpdir(), 'handoffs-no-such-folder')], { reader: ok, log })).toBe(2);
  });
});
