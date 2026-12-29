// Tests for scripts/pr-text-check.mjs: each ticket a spec's pull request closes has its "## #<n>" section (retro of
// Magic 9b, finding 6). The texts and titles here are invented, and `gh` is always a stand-in: no network.
import { describe, expect, it } from 'vitest';
import { closedIssues, missingSections, run, ticketSections } from './pr-text-check.mjs';

/** A spec pull request's text: the parent #500, tickets #501 and #502 closed, and only #501's section. */
const TEXT = [
  'Spec: `docs/specs/lantern-ward.md` (parent #500).',
  '',
  '## Open flags',
  '',
  '- #501: none',
  '',
  'Closes #500',
  'Closes #501',
  'Closes #502',
  '',
  '## #501',
  '',
  '## LW-1 #501: the lantern ward reader',
  '',
  'Built the reader.',
].join('\n');

/**
 * A stand-in for `gh`: answers the pull request's body, each issue's title from `titles`, its comments from `comments` and
 * its closing time from `closed` (open with none); records each call.
 */
function fakeGh(body, titles = {}, { comments = {}, closed = [] } = {}) {
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    const of = /issues\/(\d+)\/comments\?/.exec(args[1])?.[1];
    if (of) return JSON.stringify((comments[of] ?? []).map((text) => ({ body: text, created_at: '2026-12-29T05:00:00Z' })));
    const n = /issues\/(\d+)$/.exec(args[1])?.[1];
    if (args.includes('.closed_at // ""')) return closed.includes(Number(n)) ? '2026-12-29T06:00:00Z\n' : '\n';
    if (args.includes('.body // ""')) return body;
    if (n && args.includes('.title')) {
      if (!(n in titles)) throw new Error(`HTTP 404: Not Found (issue ${n})`);
      return `${titles[n]}\n`;
    }
    throw new Error(`unexpected call: ${args.join(' ')}`);
  };
  return { gh, calls };
}

/** Runs the command with a stand-in `gh`, collecting what it prints. */
function runWith(argv, gh) {
  const out = [];
  const err = [];
  const code = run(argv, { gh, log: (line) => out.push(line), error: (line) => err.push(line) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

describe('the closed issues of a pull request text', () => {
  // Every closing word GitHub reads (close, fix, resolve, in any form or case, with or without a colon) is read, each
  // number once, in order; a fenced code block and a "#n" with no closing word are not.
  it('reads each closing line once and skips fenced blocks and plain mentions', () => {
    const text = ['Closes #7', 'fixes #8, resolved: #9', 'CLOSED #7', 'See #10.', '```', 'Closes #11', '```', 'Reclosed #12'].join('\n');
    expect(closedIssues(text)).toEqual([7, 8, 9]);
  });
});

describe('the ticket sections of a pull request text', () => {
  // A "## #<n>" heading, as `pr-text:post --append "#<n>"` writes it, is a section; "## LW-1 #501: …" and "### #9" are not.
  it('reads only the appended "## #<n>" headings', () => {
    expect([...ticketSections(`${TEXT}\n### #9\n## #503 late`)].sort()).toEqual([501, 503]);
  });
});

describe('the missing ticket sections', () => {
  // A closed issue with no section is listed, the parent among them (the command leaves it out by its title), and a
  // ticket with one is not.
  it('lists each closed issue with no section', () => {
    expect(missingSections(TEXT)).toEqual([500, 502]);
  });
});

describe('pr-text:check', () => {
  // The finding: a ticket closed with no section fails, naming it; the parent (its title starts "Spec:") is not named.
  it('exits 1 naming each closed ticket with no section', () => {
    const { gh } = fakeGh(TEXT, { 500: 'Spec: lantern-ward', 502: 'LW-2: the ward pop-up' });
    const { code, err } = runWith(['600'], gh);
    expect(code).toBe(1);
    expect(err).toContain('#502 (LW-2: the ward pop-up)');
    expect(err).not.toContain('#500');
  });

  // A text whose every closed ticket has its section passes, and only the parent's title is read.
  it('exits 0 when every closed ticket has its section', () => {
    const { gh, calls } = fakeGh(`${TEXT}\n\n## #502\n\nBuilt the pop-up.`, { 500: 'Spec: lantern-ward' });
    const { code, out } = runWith(['600'], gh);
    expect(code).toBe(0);
    expect(out).toContain('#501, #502');
    expect(calls.filter((args) => args.includes('.title')).map((args) => args[1])).toEqual(['repos/{owner}/{repo}/issues/500']);
  });

  // Two missing sections that are not "Spec:" issues are both named: the parent is known by its title, not its place.
  it('names every missing non-parent ticket', () => {
    const text = TEXT.replace('## #501\n', '## Status\n');
    const { gh } = fakeGh(text, { 500: 'Spec: lantern-ward', 501: 'LW-1: the reader', 502: 'LW-2: the ward pop-up' });
    const { code, err } = runWith(['600'], gh);
    expect(code).toBe(1);
    expect(err).toContain('#501 (LW-1: the reader)');
    expect(err).toContain('#502 (LW-2: the ward pop-up)');
  });

  // A text that closes nothing fails: a spec's pull request closes its tickets and its parent.
  it('exits 1 when the text closes nothing', () => {
    const { gh } = fakeGh('Spec: lantern-ward.\n\n## #501\n');
    const { code, err } = runWith(['600'], gh);
    expect(code).toBe(1);
    expect(err).toContain('no "Closes #<n>" line');
  });

  // A text that closes only the parent passes: the check knows a ticket by its closing line, so this case is stated on
  // purpose (a ticket with neither a closing line nor a section is not seen).
  it('exits 0 when the text closes only the parent', () => {
    const { gh } = fakeGh('Spec: lantern-ward.\n\nCloses #500\n', { 500: 'Spec: lantern-ward' });
    const { code, out } = runWith(['600'], gh);
    expect(code).toBe(0);
    expect(out).toContain('none besides the parent');
  });

  // A duty that two tickets hand to each other, and one for a ticket that is closed, end the check red, each named with
  // the line that settles it; a duty for a ticket that is still open does not, because this run reads no brief (#2231).
  it('exits 1 on a bounced and a late duty, and not on one for an open ticket', () => {
    const text = `${TEXT}\n[hand-off #510] Keep the lamp row\n\n## #502\n\nBuilt the pop-up.`;
    const comments = { 501: ['[hand-off #502] `wardWay` takes the group'], 502: ['[hand-off #501] pass `wardWay` along'] };
    const both = runWith(['600'], fakeGh(text, { 500: 'Spec: lantern-ward' }, { comments, closed: [510] }).gh);
    expect(both.code).toBe(1);
    expect(both.err).toContain('[hand-off #502] `wardWay` takes the group: bounced (from #501)');
    expect(both.err).toContain('[hand-off #501] pass `wardWay` along: bounced (from #502)');
    expect(both.err).toContain('[hand-off #510] Keep the lamp row: late');
    expect(both.err).toContain('- [settled #510] keep the lamp row: <where');
    expect(runWith(['600'], fakeGh(text, { 500: 'Spec: lantern-ward' }).gh).code).toBe(0);
  });

  // A settled line in the text ends a late duty.
  it('exits 0 when a late duty is settled', () => {
    const text = `${TEXT}\n[hand-off #510] Keep the lamp row\n- [settled #510] keep the lamp row: done in #502\n\n## #502\n\nBuilt.`;
    expect(runWith(['600'], fakeGh(text, { 500: 'Spec: lantern-ward' }, { closed: [510] }).gh).code).toBe(0);
  });

  // A ticket number that GitHub does not hold (a 404) is a finding, not "not checked": a duty for it is late, and the
  // comments of a closed one are taken as none.
  it('reads a ticket that GitHub does not hold as one that nobody will do', () => {
    const text = `${TEXT}\n[hand-off #5100] Keep the lamp row\n\n## #502\n\nBuilt.`;
    const { gh } = fakeGh(text, { 500: 'Spec: lantern-ward' });
    const gone = (args) => {
      if (/issues\/(?:5100$|501\/comments)/.test(args[1])) throw new Error('HTTP 404: Not Found');
      return gh(args);
    };
    const { code, err } = runWith(['600'], gone);
    expect(code).toBe(1);
    expect(err).toContain('[hand-off #5100] Keep the lamp row: late');
  });

  // When the comments cannot be read, a missing section still ends red, and a text with none is "not checked".
  it('exits 2 when only the comments cannot be read', () => {
    const cut = (gh) => (args) => {
      if (args[1].includes('/comments')) throw new Error('HTTP 502');
      return gh(args);
    };
    expect(runWith(['600'], cut(fakeGh(TEXT, { 500: 'Spec: lantern-ward', 502: 'LW-2' }).gh)).code).toBe(1);
    expect(runWith(['600'], cut(fakeGh(`${TEXT}\n\n## #502\n`, { 500: 'Spec: lantern-ward' }).gh)).code).toBe(2);
  });

  // When GitHub cannot be reached (the body, or a title with a failure other than a 404), nothing is judged: exit 2,
  // saying why.
  it('exits 2 when GitHub cannot be read', () => {
    const failing = () => {
      throw new Error('HTTP 502');
    };
    expect(runWith(['600'], failing).code).toBe(2);
    const titleFails = (args) => {
      if (args.includes('.body // ""')) return TEXT;
      throw new Error('HTTP 502: Bad Gateway');
    };
    const { code, err } = runWith(['600'], titleFails);
    expect(code).toBe(2);
    expect(err).toContain('could not be read');
  });

  // A closed number GitHub does not hold (a 404, a mistyped number) is a finding, not "not checked": with one such
  // number and one ticket with no section, both are named and the exit is 1, where stopping at the first unread title
  // would give 2.
  it('names a closed number GitHub does not hold, with the other missing ticket, and exits 1', () => {
    const { gh } = fakeGh(TEXT.replace('Closes #500', 'Closes #5000'), { 502: 'LW-2: the ward pop-up' });
    const { code, err } = runWith(['600'], gh);
    expect(code).toBe(1);
    expect(err).toContain('#5000 (GitHub holds no such issue)');
    expect(err).toContain('#502 (LW-2: the ward pop-up)');
  });

  // A wrong call prints the usage and exits 2, reading nothing.
  it('exits 2 on a wrong call', () => {
    const { gh, calls } = fakeGh(TEXT);
    expect(runWith([], gh).code).toBe(2);
    expect(runWith(['six'], gh).code).toBe(2);
    expect(calls).toEqual([]);
  });
});
