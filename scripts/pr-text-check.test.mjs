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

/** A stand-in for `gh`: answers the pull request's body, and each issue's title from `titles`; records each call. */
function fakeGh(body, titles = {}) {
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    const n = /issues\/(\d+)$/.exec(args[1])?.[1];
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
  // A closed ticket with no section is listed, the parent named apart is not, and a ticket with one is not.
  it('lists a closed ticket with no section, leaving the parent out', () => {
    expect(missingSections(TEXT, [500])).toEqual([502]);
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

  // When GitHub cannot be read (the body or a title), nothing is judged: exit 2, saying why.
  it('exits 2 when GitHub cannot be read', () => {
    const failing = () => {
      throw new Error('HTTP 502');
    };
    expect(runWith(['600'], failing).code).toBe(2);
    const { gh } = fakeGh(TEXT, {});
    const { code, err } = runWith(['600'], gh);
    expect(code).toBe(2);
    expect(err).toContain('could not be read');
  });

  // A wrong call prints the usage and exits 2, reading nothing.
  it('exits 2 on a wrong call', () => {
    const { gh, calls } = fakeGh(TEXT);
    expect(runWith([], gh).code).toBe(2);
    expect(runWith(['six'], gh).code).toBe(2);
    expect(calls).toEqual([]);
  });
});
