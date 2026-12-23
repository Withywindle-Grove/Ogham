// Tests for scripts/diff-base.mjs, the one diff base of check:quick, gallery:changed and layout:affected (menu put-away
// retro, change 9). Purposes, as sentences:
// - A ticket or fix branch cut from an integration branch compares with it, whatever its name (`mpa1-bar`,
//   `mpa-words`, `fix-1182-review`), and even after the integration branch moved on.
// - HEAD's own pushed copy, even behind HEAD, and a ticket already merged into the integration branch are never the
//   base.
// - A branch cut from another ticket branch compares with that branch: the newest fork point wins.
// - A ticket cut with `git checkout -b <ticket> origin/<spec>` takes that upstream first, whatever its name.
// - A `<spec-name>-<suffix>` branch finds `<spec-name>` by name, so it still does after merging its newest tip or an
//   open sibling.
// - The integration branch itself, a branch cut from main (even one named `menu-put-away-2`), and main compare with
//   origin/main; a branch named after HEAD (`menu-put-away-9-open`) is never its base.
// - Of two branches at the same fork, the integration branch wins over a sibling ticket: still at the fork, else the
//   one with more merges past it.
// - Shapes the graph cannot tell apart are pinned, so a change to them is seen: a ticket with another name that
//   merged its integration branch's newest tip, or an open sibling, compares with origin/main; a ticket with a pushed
//   branch cut from it, then a commit of its own, a detached HEAD ahead of its pushed copy, and a ticket pushed with
//   -u under another name, compare with that branch (docs/testing.md, The quick check, "One
//   diff base").
// - A branch named like a ticket of a loop in the GitHub check trial finds that loop's branch after it joined other
//   tickets, which reads as an integration branch otherwise; its upstream, its name and the graph come first; a loop's
//   branch it shares no work with is not its base.
// The repositories are throwaway ones in the temp folder; git runs with every GIT_* variable stripped.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { byName, diffBase, newest } from './diff-base.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

describe('newest', () => {
  it('takes the most shared work, then a branch still at the fork, then the most merges, then the fewest past the fork, then the name', () => {
    const c = (name, shared, past, merges = 0) => ({ name, shared, past, merges });
    expect(newest([])).toBeUndefined();
    expect(newest([c('origin/a', 2, 0), c('origin/b', 3, 9)]).name).toBe('origin/b');
    expect(newest([c('origin/a', 3, 1), c('origin/b', 3, 0)]).name).toBe('origin/b');
    expect(newest([c('origin/a', 3, 1), c('origin/b', 3, 6, 2)]).name).toBe('origin/b');
    expect(newest([c('origin/a', 3, 4), c('origin/b', 3, 1)]).name).toBe('origin/b');
    expect(newest([c('origin/b', 3, 1), c('origin/a', 3, 1)]).name).toBe('origin/a');
  });
});

describe('byName', () => {
  it('takes the longest origin/<prefix> of the name, cut at a hyphen, among the candidates', () => {
    const names = new Set(['origin/bog-loop', 'origin/bog-loop-664-lantern']);
    expect(byName('bog-loop-review-fixes', names)).toBe('origin/bog-loop');
    expect(byName('bog-loop-664-lantern-two', names)).toBe('origin/bog-loop-664-lantern');
    expect(byName('bog-loop', names)).toBeUndefined();
    expect(byName('reed-gate', names)).toBeUndefined();
  });
});

describe('diffBase in a throwaway repository', () => {
  let root;
  let work;
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Lantern Warden',
    GIT_AUTHOR_EMAIL: 'warden@example.invalid',
    GIT_COMMITTER_NAME: 'Lantern Warden',
    GIT_COMMITTER_EMAIL: 'warden@example.invalid',
  });
  const git = (...args) => execFileSync('git', args, { cwd: work, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  let count = 0;
  const commit = () => {
    count += 1;
    writeFileSync(join(work, `file-${count}.txt`), `${count}\n`);
    git('add', '.');
    git('commit', '-q', '-m', `commit ${count}`);
  };
  const branch = (name, from) => git('checkout', '-q', '-b', name, from);
  const push = (name) => git('push', '-q', 'origin', name);
  const merge = (into, name) => {
    git('checkout', '-q', into);
    git('merge', '-q', '--no-ff', '-m', `Merge ${name}`, name);
  };
  const baseOf = (name) => {
    git('checkout', '-q', name);
    return diffBase({ cwd: work });
  };

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'diff-base-'));
    work = root;
    git('init', '-q', '--bare', 'origin.git');
    git('init', '-q', '-b', 'main', 'work');
    work = join(root, 'work');
    git('remote', 'add', 'origin', join(root, 'origin.git'));
    commit();
    push('main');
    // The integration branch, with one ticket merged into it.
    branch('menu-put-away', 'main');
    commit();
    push('menu-put-away');
    branch('mpa0-done', 'menu-put-away');
    commit();
    push('mpa0-done');
    merge('menu-put-away', 'mpa0-done');
    push('menu-put-away');
    // Tickets cut from its tip; mpa-words pushed, then one more commit of its own.
    for (const name of ['mpa1-bar', 'mpa-words', 'fix-1182-review', 'mpa3-catch', 'mpa4-late', 'mpa5-dep', 'menu-put-away-664-lantern', 'mpa8-tip']) {
      branch(name, 'menu-put-away');
      commit();
    }
    for (const name of ['mpa1-bar', 'mpa-words', 'mpa8-tip']) push(name);
    git('checkout', '-q', 'mpa-words');
    commit();
    // A fix cut from mpa8-tip and pushed; then mpa8-tip moves on.
    branch('fix-tip-gap', 'mpa8-tip');
    commit();
    push('fix-tip-gap');
    git('checkout', '-q', 'mpa8-tip');
    commit();
    // The integration branch moves on: another ticket merged, and a commit of its own.
    branch('mpa2-player', 'menu-put-away');
    commit();
    push('mpa2-player');
    merge('menu-put-away', 'mpa2-player');
    commit();
    push('menu-put-away');
    // Two tickets catch up by merging the integration branch, as pushed.
    git('fetch', '-q', 'origin');
    for (const name of ['mpa3-catch', 'menu-put-away-664-lantern']) {
      git('checkout', '-q', name);
      git('merge', '-q', '--no-ff', '-m', 'Catch up', 'origin/menu-put-away');
    }
    // A branch named after the integration branch, cut from its tip and pushed; then the integration branch gets a
    // commit of its own, with no merge since.
    branch('menu-put-away-9-open', 'menu-put-away');
    commit();
    push('menu-put-away-9-open');
    git('checkout', '-q', 'menu-put-away');
    commit();
    push('menu-put-away');
    // A ticket catches up with the integration branch's newest tip.
    git('fetch', '-q', 'origin');
    git('checkout', '-q', 'mpa4-late');
    git('merge', '-q', '--no-ff', '-m', 'Catch up', 'origin/menu-put-away');
    // A ticket merges an open sibling it needs.
    git('checkout', '-q', 'mpa5-dep');
    git('merge', '-q', '--no-ff', '-m', 'Take mpa1-bar', 'origin/mpa1-bar');
    // A fix of a ticket, cut from that ticket's branch; a branch cut from main.
    branch('fix-bar-gap', 'mpa1-bar');
    commit();
    branch('reed-gate', 'main');
    commit();
    push('reed-gate');
    // A spec branch whose name starts with another spec's name, cut from main (review of #710, finding 10).
    branch('menu-put-away-2', 'main');
    commit();
    // main moves on too.
    git('checkout', '-q', 'main');
    commit();
    push('main');
    git('fetch', '-q', 'origin');
    // Two tickets cut the usual git way: their upstream is the integration branch until a `push -u`.
    for (const name of ['mpa9-track', 'menu-put-away-670-track']) {
      git('checkout', '-q', '-b', name, 'origin/menu-put-away');
      commit();
    }
    // A `<spec>-…` ticket cut from a ticket, the usual git way: the upstream comes before the name.
    git('checkout', '-q', '-b', 'menu-put-away-673-track', 'origin/mpa1-bar');
    commit();
    // Two `<spec>-…` tickets: one merges the integration branch's newest tip, one an open sibling.
    branch('menu-put-away-671-late', 'mpa1-bar~1');
    commit();
    git('merge', '-q', '--no-ff', '-m', 'Catch up', 'origin/menu-put-away');
    branch('menu-put-away-672-dep', 'mpa1-bar~1');
    commit();
    git('merge', '-q', '--no-ff', '-m', 'Take mpa1-bar', 'origin/mpa1-bar');
  }, 120_000);

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('finds the integration branch from mpa1-bar, mpa-words and fix-1182-review', () => {
    expect(baseOf('mpa1-bar')).toBe('origin/menu-put-away');
    expect(baseOf('mpa-words')).toBe('origin/menu-put-away');
    expect(baseOf('fix-1182-review')).toBe('origin/menu-put-away');
  }, 30_000);

  it('takes the ticket a fix was cut from: the newest fork point', () => {
    expect(baseOf('fix-bar-gap')).toBe('origin/mpa1-bar');
  }, 30_000);

  it('takes the upstream a ticket was cut with, whatever its name', () => {
    expect(baseOf('mpa9-track')).toBe('origin/menu-put-away');
    expect(baseOf('menu-put-away-670-track')).toBe('origin/menu-put-away');
    // Before the name rule, which would say origin/menu-put-away.
    expect(baseOf('menu-put-away-673-track')).toBe('origin/mpa1-bar');
  }, 30_000);

  it('finds <spec-name> by name after a ticket merged its newest tip or an open sibling', () => {
    expect(baseOf('menu-put-away-671-late')).toBe('origin/menu-put-away');
    expect(baseOf('menu-put-away-672-dep')).toBe('origin/menu-put-away');
  }, 30_000);

  it('finds the integration branch by the graph after a ticket merged it, once it moved on', () => {
    expect(baseOf('menu-put-away-664-lantern')).toBe('origin/menu-put-away');
    expect(baseOf('mpa3-catch')).toBe('origin/menu-put-away');
  }, 30_000);

  it('gives the integration branch, a branch cut from main, and main origin/main', () => {
    expect(baseOf('menu-put-away')).toBe('origin/main');
    expect(baseOf('reed-gate')).toBe('origin/main');
    expect(baseOf('menu-put-away-2')).toBe('origin/main');
    expect(baseOf('main')).toBe('origin/main');
  }, 30_000);

  it('gives a detached HEAD at a pushed ticket the same base', () => {
    git('checkout', '-q', '--detach', 'mpa1-bar');
    expect(diffBase({ cwd: work })).toBe('origin/menu-put-away');
  }, 30_000);

  it("finds the loop's branch from a branch named like its ticket that joined others", () => {
    const loops = { 'menu-put-away': /^mist-\d+(-|$)/ };
    branch('mist-7-group', 'mpa0-done');
    git('merge', '-q', '--no-ff', '-m', 'Join mpa1-bar', 'origin/mpa1-bar');
    git('merge', '-q', '--no-ff', '-m', 'Join mpa-words', 'origin/mpa-words');
    expect(diffBase({ cwd: work, loops: {} })).toBe('origin/main');
    expect(diffBase({ cwd: work, loops })).toBe('origin/menu-put-away');
    // The name rule and the upstream come first: the same branch with a candidate for each, one at a time.
    git('update-ref', 'refs/remotes/origin/mist-7', 'origin/mpa1-bar');
    expect(diffBase({ cwd: work, loops })).toBe('origin/mist-7');
    git('branch', '-q', '--set-upstream-to', 'origin/mpa-words');
    expect(diffBase({ cwd: work, loops })).toBe('origin/mpa-words');
    git('update-ref', '-d', 'refs/remotes/origin/mist-7');
    // The graph comes first too: a ticket cut from an open ticket compares with that ticket.
    branch('mist-9-chain', 'mpa1-bar');
    commit();
    expect(diffBase({ cwd: work, loops })).toBe('origin/mpa1-bar');
    // Named like the loop's ticket, but cut from main.
    branch('mist-8-lone', 'main');
    commit();
    expect(diffBase({ cwd: work, loops })).toBe('origin/main');
  }, 30_000);

  it('pins the shapes the graph cannot tell apart', () => {
    // A ticket with another name that merged its integration branch's newest tip reads as an integration branch that
    // merged a ticket: origin/main, until the integration branch moves on.
    expect(baseOf('mpa4-late')).toBe('origin/main');
    // A ticket with another name that merged an open sibling reads as an integration branch: origin/main.
    expect(baseOf('mpa5-dep')).toBe('origin/main');
    // A ticket with a pushed fix cut from it, then a commit of its own, reads as cut from the fix. An integration
    // branch with an open ticket not named after it, a commit since and no merge, is the same shape.
    expect(baseOf('mpa8-tip')).toBe('origin/fix-tip-gap');
    // A detached HEAD ahead of its pushed copy reads as cut from that copy.
    git('checkout', '-q', '--detach', 'mpa-words');
    expect(diffBase({ cwd: work })).toBe('origin/mpa-words');
    // A ticket pushed with -u under another name, then a commit, takes that copy: only its unpushed work is checked.
    // Made last: the pushed copy is a candidate for every branch cut from the same tip.
    git('checkout', '-q', '-b', 'mpa11-own', 'origin/menu-put-away');
    commit();
    git('push', '-q', '-u', 'origin', 'mpa11-own:mpa11-copy');
    commit();
    expect(baseOf('mpa11-own')).toBe('origin/mpa11-copy');
  }, 30_000);

  it('gives origin/main outside a git repository', () => {
    const outside = mkdtempSync(join(tmpdir(), 'diff-base-none-'));
    try {
      expect(diffBase({ cwd: outside })).toBe('origin/main');
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});
