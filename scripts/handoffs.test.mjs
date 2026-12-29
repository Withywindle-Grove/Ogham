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

/**
 * A GitHub reader over invented texts: the pull request's body, each ticket's comments (a text, or [text, hour]; hour 5
 * with none) and the hour each closed ticket was closed.
 */
function reader({ body, comments = {}, closed = {} }) {
  const at = (hour) => `2026-12-29T${String(hour).padStart(2, '0')}:00:00Z`;
  return {
    pullBody: () => body,
    issueComments: (n) => (comments[n] ?? []).map((one) => (Array.isArray(one) ? { body: one[0], created_at: at(one[1]) } : { body: one, created_at: at(5) })),
    closedAt: (n) => (n in closed ? at(closed[n]) : null),
  };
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

  /** Runs the check on a body and comments with the given briefs, and returns its exit code and its lines as one text. */
  function check(world, briefs = {}, more = []) {
    const lines = [];
    const code = run(['88', '--briefs', briefsFolder(briefs), ...more], { reader: reader(world), log: (line) => lines.push(line) });
    return { code, out: lines.join('\n') };
  }
  const GIVE = '- [hand-off #212] `wardWay` takes the way of the group.';
  const GIVE_BACK = '- [hand-off #211] Pass `wardWay` once both branches meet.';

  // Two tickets that hand each other duties about the same code name are both marked bounced, also when a brief holds
  // one of them; the run ends red and prints the line that settles each (#2231).
  it('marks a duty bounced when two tickets hand the same name to each other', () => {
    const world = { body: 'Closes #211\nCloses #212', comments: { 211: [GIVE], 212: [GIVE_BACK] } };
    const { code, out } = check(world, { 'brief-212.md': 'Row: #212\n`wardWay` takes the way of the group.\n' });
    expect(code).toBe(1);
    expect(out).toContain('takes the way of the group.: bounced (from #211)');
    expect(out).toContain('once both branches meet.: bounced (from #212)');
    expect(out).toContain('- [settled #212] wardway takes the way of the group: <where');
    expect(out).toContain('- [settled #211] pass wardway once both branches meet: <where');
  });

  // Not bounced: two tickets that hand each other duties with no code name in common (each is its own duty), and a
  // plain word that both write inside other code.
  it('marks no bounce without a shared code name', () => {
    const world = { body: 'Closes #211\nCloses #212', comments: { 211: ['[hand-off #212] Call `bogStep({ place: null })`'], 212: ['[hand-off #211] Draw `lampRow(place)` in the `lurker` list'] } };
    expect(check(world).out).not.toContain('bounced');
  });

  // A duty in no brief is late when it was written after its ticket finished: after its status comment, or after GitHub
  // closed it. One written before that, or for a ticket still open, is "not in brief". A comment that is no status does
  // not finish a ticket.
  it('marks a duty late when it was written after its ticket finished', () => {
    const body = 'Closes #211\nCloses #212';
    const STATUS = "Model: Opus\n\n1. **What's built**: the lamp row";
    const given = (hour, more, closed) => check({ body, comments: { 211: [[GIVE, hour]], 212: more }, closed }).out;
    expect(given(7, [[STATUS, 6]])).toContain(': late (from #211)');
    expect(given(5, [[STATUS, 6]])).toContain(': not in brief (from #211)');
    expect(given(7, [['A question.', 6]])).toContain(': not in brief (from #211)');
    expect(given(7, [], { 212: 6 })).toContain(': late (from #211)');
    expect(given(5, [], { 212: 6 })).toContain(': not in brief (from #211)');
    // With both, the earlier one counts, whichever it is.
    expect(given(7, [[STATUS, 6]], { 212: 8 })).toContain(': late (from #211)');
    expect(given(7, [[STATUS, 8]], { 212: 6 })).toContain(': late (from #211)');
  });

  // A duty that only the pull request's text holds has no time of its own: it is late when its ticket is finished.
  it('marks a duty with no comment late when its ticket is closed', () => {
    const body = `Closes #211\n## #211\n${GIVE}`;
    expect(check({ body, closed: { 212: 6 } }).out).toContain(': late (from pull request 88)');
    expect(check({ body }).out).toContain(': not in brief');
    // The same line in the giver's comment gives the time.
    expect(check({ body, comments: { 211: [[GIVE, 5]] }, closed: { 212: 6 } }).out).toContain(': not in brief');
  });

  // A late duty that a brief or the fix-lines file holds is carried, and a bounced one only by the fix-lines file.
  it('takes a late duty that is carried, and a bounced one in the fix-lines file', () => {
    expect(check({ body: `Closes #211\n## #211\n${GIVE}`, closed: { 212: 6 } }, { 'b.md': 'Row: #212\n`wardWay` takes the way of the group.' }).code).toBe(0);
    const fix = join(briefsFolder({ 'fix-lines.md': '#211: pass `wardWay` once both branches meet\n#212: `wardWay` takes the way of the group\n' }), 'fix-lines.md');
    expect(check({ body: 'Closes #211\nCloses #212', comments: { 211: [GIVE], 212: [GIVE_BACK] } }, {}, ['--fix-lines', fix]).code).toBe(0);
  });

  // A settled line ends a duty only with its ticket, its first words and a reason, in the pull request's text. The line
  // the run prints, with the reason filled in, is enough, and it is not listed as a line that can't be read.
  it('takes a settled line with a reason, and no other', () => {
    const world = (line) => ({ body: `Closes #211\n## #211\n### Hand-offs\n${GIVE}\n${line}`, closed: { 212: 6 } });
    const printed = /- \[settled #212\] .*/.exec(check(world('')).out)[0];
    expect(check(world(printed.replace(/<.*>/, 'done in 1a2b3c4'))).code).toBe(0);
    for (const line of [printed.replace(/<.*>/, ''), printed.replace('#212', '#213').replace(/<.*>/, 'done in 1a2b3c4'), '- [settled #212] another duty: done in 1a2b3c4'])
      expect(check(world(line)).out, line).toContain(': late');
    expect(check({ body: `Closes #211\n## #211\n${GIVE}`, comments: { 211: [printed.replace(/<.*>/, 'done')] }, closed: { 212: 6 } }).out).toContain(': late');
  });

  // The printed line as it stands, or a long duty repeated whole with no reason, settles nothing; the same with a reason
  // does.
  it('takes neither the printed placeholder nor the rest of a long duty as a reason', () => {
    const long = '[hand-off #212] Draw the lamp row of the ward under the title: the warden needs it before the first turn of the bog lurker';
    const world = (line) => ({ body: `Closes #211\n## #211\n${long}\n${line}`, closed: { 212: 6 } });
    const printed = /- \[settled #212\] .*/.exec(check(world('')).out)[0];
    const whole = long.replace('hand-off', 'settled');
    for (const line of [printed, whole]) expect(check(world(line)).out, line).toContain(': late');
    for (const line of [printed.replace(/<.*>/, 'done in 1a2b3c4'), `${whole}: done in 1a2b3c4`]) expect(check(world(line)).code, line).toBe(0);
  });

  // Two duties for one ticket that start with the same words each need their own line, and the printed lines differ.
  it('settles one duty with one line when two start alike', () => {
    const start = '[hand-off #212] Draw the lamp row of the ward under its title and above the bog map, ';
    const body = `Closes #211\n## #211\n${start}in light\n${start}in dark`;
    const printed = check({ body, closed: { 212: 6 } }).out.match(/- \[settled #212\] .*/g).map((line) => line.replace(/<.*>/, 'done in 1a2b3c4'));
    expect(new Set(printed).size).toBe(2);
    expect(check({ body: `${body}\n${printed[0]}`, closed: { 212: 6 } }).out).toContain('in dark: late');
    expect(check({ body: `${body}\n${printed.join('\n')}`, closed: { 212: 6 } }).code).toBe(0);
  });

  // GitHub failing while a ticket's closing time is read is "not checked" too, never a crash.
  it('exits 2 when a closing time cannot be read', () => {
    const world = reader({ body: `Closes #211\n## #211\n${GIVE}` });
    const closedAt = () => {
      throw new Error('HTTP 502');
    };
    expect(run(['88', '--briefs', briefsFolder({})], { reader: { ...world, closedAt }, log: () => {} })).toBe(2);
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
