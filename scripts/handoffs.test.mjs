// Tests for the hand-off check (scripts/handoffs.mjs; retro of Magic 9b, finding 1), on invented texts, an injected
// GitHub reader and a throwaway briefs folder.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { closedTickets, handoffLines, inBrief, readBriefs, run, unreadLines } from './handoffs.mjs';

const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** A briefs folder holding the given files ({ 'name.md': text }; a name with `/` makes its folder). */
function briefsFolder(files) {
  const root = mkdtempSync(join(tmpdir(), 'handoffs-'));
  roots.push(root);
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
    // 21 and 12 are not 212: the number needs its own edges on both sides.
    const other = readBriefs(briefsFolder({ 'b.md': 'Row: #212\nNothing here.' }));
    expect(inBrief({ ticket: 21, duty: 'Nothing here' }, other)).toBeNull();
    expect(inBrief({ ticket: 12, duty: 'Nothing here' }, other)).toBeNull();
  });

  // A brief in a subfolder counts.
  it('reads briefs in subfolders', () => {
    const briefs = readBriefs(briefsFolder({ 'tickets/brief-213.md': 'Row: #213\nKeep the order.\n' }));
    expect(inBrief({ ticket: 213, duty: 'Keep the order' }, briefs)).toBe('tickets/brief-213.md');
  });

  // A numbered line or a colon after the mark still reads as a hand-off line.
  it('reads a numbered hand-off line and one with a colon', () => {
    expect(handoffLines('1. [hand-off #212]: Pass the flag\n2) **[hand-off #213]**: Keep the order')).toEqual([
      { ticket: 212, duty: 'Pass the flag' },
      { ticket: 213, duty: 'Keep the order' },
    ]);
  });

  // A line that looks like a hand-off but does not fit the form, or any other line under a Hand-offs heading, is
  // listed as not read (review of PR 1479, Important 2): a dropped line was the retro's fault with a green tool.
  it('lists near-miss hand-off lines as not read', () => {
    const text = [
      '- [handoff #212] no hyphen',
      '- [hand-off MP-3] a key, not a number',
      '- [ ] [hand-off #213] a checkbox',
      '- [note] [hand-off #214] behind another tag',
      '[hand-off #215, #216] two tickets',
      'A mention of [hand-off #217] mid-line is not read.',
      '## Hand-offs',
      '- [hand-off #218] Pass the flag',
      '- MP-4 must keep the order',
      'None',
      '',
      '## Manual checks',
      '1. Open the sheet',
    ].join('\n');
    expect(handoffLines(text)).toEqual([{ ticket: 218, duty: 'Pass the flag' }]);
    expect(unreadLines(text)).toEqual([
      '- [handoff #212] no hyphen',
      '- [hand-off MP-3] a key, not a number',
      '- [ ] [hand-off #213] a checkbox',
      '- [note] [hand-off #214] behind another tag',
      '[hand-off #215, #216] two tickets',
      '- MP-4 must keep the order',
    ]);
  });

  // A near-miss line that also reads as a heading is listed, not taken as a heading (delta review of PR 1479,
  // Important 1: the heading rule ran first and dropped it); so are near-misses behind a quote, backticks or italics.
  it('lists a near-miss line that reads as a heading', () => {
    const text = [
      '1. **[hand-off MP-3]** Pass the flag',
      '**[hand-off MP-3] Pass the flag**',
      '### [hand-off #212, #213] duty',
      '- [note] **[hand-off #214]** bold after a tag',
      '> [hand-off #215]: quoted, with a colon',
      '`[hand-off #216]` in backticks',
      '*[hand-off #217]* in italics',
    ].join('\n');
    expect(handoffLines(text)).toEqual([]);
    expect(unreadLines(text)).toHaveLength(7);
  });

  // Under a Hand-offs heading, a numbered bold line that names no status section is listed and does not end the
  // section; a status section's own heading ends it.
  it('keeps the Hand-offs section open past a bold line that is not a status heading', () => {
    const text = ['### Hand-offs', '1. **MP-4** must keep the order', 'MP-5 must trim', '6. **Manual checks**', '1. Open the sheet'].join('\n');
    expect(unreadLines(text)).toEqual(['1. **MP-4** must keep the order', 'MP-5 must trim']);
  });

  // Only a heading whose words are "Hand-offs" alone opens the section: a ticket title naming hand-offs does not
  // (delta review of PR 1479, nit 1).
  it('opens the section only on a Hand-offs heading', () => {
    expect(unreadLines('# #1470 Hand-off lines between tickets\nModel: Opus\n**Hand-offs:**\nNone.\nMP-3 must trim')).toEqual(['MP-3 must trim']);
  });

  // A numbered heading opens the section (`### 5. Hand-offs`), and a status heading with its number inside the bold
  // closes it (`**5. ⚑ for Francis**`); a bold or italic "None." passes (delta review 2 of PR 1479, nits 1 and 2).
  it('reads numbered Hand-offs headings and a marked None', () => {
    const text = ['### 4b. Hand-offs', '**None.**', '_None._', 'MP-3 must trim', '**5. ⚑ for Francis**', 'None, nothing raised'].join('\n');
    expect(unreadLines(text)).toEqual(['MP-3 must trim']);
  });

  // A duty the driver put into the review's fix-lines file counts as carried (review of PR 1479, Important 1).
  it('counts a duty in the fix-lines file', () => {
    const folder = briefsFolder({ 'briefs/brief-1.md': 'Row: #1\n', 'review/fix-lines.md': '- [fix] #212: pass the reversed flag\n' });
    const lines = [];
    const code = run(['88', '--briefs', join(folder, 'briefs'), '--fix-lines', join(folder, 'review', 'fix-lines.md')], {
      reader: reader({ body: '[hand-off #212] Pass the reversed flag' }),
      log: (line) => lines.push(line),
    });
    expect(code).toBe(0);
    expect(lines.join('\n')).toContain('in fix-lines (fix-lines.md)');
  });

  // A near-miss line makes the run exit 1, even when no well-formed line is there.
  it('exits 1 on a line it cannot read', () => {
    const folder = briefsFolder({});
    const lines = [];
    expect(run(['88', '--briefs', folder], { reader: reader({ body: '- [hand-off MP-3] Pass the flag' }), log: (l) => lines.push(l) })).toBe(1);
    expect(lines.join('\n')).toContain('not read: - [hand-off MP-3] Pass the flag (from pull request 88)');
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
