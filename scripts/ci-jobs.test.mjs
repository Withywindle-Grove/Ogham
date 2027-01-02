// Tests for scripts/ci-jobs.mjs: what each job of the GitHub check does on a run (the picture check waits for the
// "ready" label; adding a label doesn't redo checks that already passed for the same commit).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFER_BY_DAY, inputFromEnv, planJobs } from './ci-jobs.mjs';
import { NOT_RUN_WORDS, SKIPPED_WORDS } from './review-covers.mjs';

const script = fileURLToPath(new URL('./ci-jobs.mjs', import.meta.url));
const workflow = readFileSync(fileURLToPath(new URL('../.github/workflows/check.yml', import.meta.url)), 'utf8')
  // A Windows checkout has CRLF line endings; CI's has LF. Read both the same.
  .replace(/\r\n/g, '\n');

const screenChange = { kind: 'code', screens: true, database: true };
const DEFERRED_NOTE = 'Deferred to the night run (cq-3): the local check covers this by day.';
const DEFERRED_LAYOUT_NOTE = 'Deferred to the night run (cq-3): the pictures and browser checks run at 07:00 UTC.';

// The day plan with the cq-3 switch off, which is the default since rvw-6. The label tests below use it explicitly,
// so the ready label's wait and reuse stay tested whatever the switch is set to.
const switchedOff = (input) => planJobs({ ...input, defer: false });

// cq-3 (ruled 2026-11-13; docs/design/rulings/process-ci-by-day-2026-11-13.md): database only by day, one full run
// each night; the switch is off since rvw-6, so these tests pass defer: true to keep the deferred plan covered.
describe('by day, database only; the night run does everything (cq-3)', () => {
  // By day the full checks run (rvw-6).
  it('ships with the switch off', () => {
    expect(DEFER_BY_DAY).toBe(false);
  });

  // A push to a pull request defers check and layout and runs database, with or without the ready label.
  it('defers check and layout on a pull request push and runs database', () => {
    for (const labels of [[], ['ready']]) {
      expect(planJobs({ event: 'pull_request', action: 'synchronize', labels, ...screenChange, defer: true }), labels.join()).toEqual({
        check: 'deferred',
        database: 'run',
        layout: 'deferred',
      });
    }
  });

  // The ready label stops mattering for layout while deferral is on: no wait, and adding it changes nothing.
  it('never makes layout wait for the ready label, and adding a label still reuses a passed database', () => {
    expect(
      planJobs({ event: 'pull_request', action: 'labeled', labels: ['ready'], ...screenChange, passed: ['check', 'database'], defer: true }),
    ).toEqual({ check: 'deferred', database: 'reuse', layout: 'deferred' });
  });

  // Main's run after a merge gives the same answer: database runs, check and layout wait for the night.
  it("defers check and layout on main's push and runs database", () => {
    expect(planJobs({ event: 'push', ...screenChange, defer: true })).toEqual({ check: 'deferred', database: 'run', layout: 'deferred' });
  });

  // What doesn't change: a docs-only change keeps its fast path (the docs check runs), and a change with no screen
  // file or no database reach still skips those, exactly as before.
  it('leaves the docs-only fast path and the skips unchanged', () => {
    for (const event of ['pull_request', 'push']) {
      expect(planJobs({ event, action: 'synchronize', kind: 'docs', screens: true, database: true, defer: true }), event).toEqual({
        check: 'run',
        database: 'skip',
        layout: 'skip',
      });
    }
    expect(planJobs({ event: 'push', kind: 'code', screens: false, database: false, defer: true })).toEqual({
      check: 'deferred',
      database: 'skip',
      layout: 'skip',
    });
  });

  // The night run (schedule) is like a run by hand: no pull request, no action, no labels, everything changed, so
  // everything runs, and an earlier pass is never trusted.
  it('runs everything on the night run', () => {
    expect(planJobs({ event: 'schedule', ...screenChange, passed: ['check', 'database', 'layout'] })).toEqual({
      check: 'run',
      database: 'run',
      layout: 'run',
    });
    for (const LABELS of ['null', '[]']) {
      const env = { EVENT: 'schedule', ACTION: '', LABELS, KIND: 'code', SCREENS: 'true', DATABASE: 'true' };
      expect(planJobs(inputFromEnv(env)), LABELS).toEqual({ check: 'run', database: 'run', layout: 'run' });
    }
  });

  // The full run by hand (2026-11-09) is untouched by the switch: it still runs everything.
  it('still runs everything on a run by hand', () => {
    expect(planJobs({ event: 'workflow_dispatch', ...screenChange })).toEqual({ check: 'run', database: 'run', layout: 'run' });
  });

  // #1419: a builder's run by hand on its ticket branch, for the database result, leaves the pictures out; layout's
  // plan says so, never "skip" (green), so a ready label added later on the same commit can't reuse it as passed.
  it('leaves the pictures out of a run by hand with pictures=skip, and marks layout unchecked, not skipped', () => {
    expect(planJobs({ event: 'workflow_dispatch', ...screenChange, pictures: 'skip' })).toEqual({ check: 'run', database: 'run', layout: 'unchecked' });
    expect(planJobs({ event: 'workflow_dispatch', ...screenChange, pictures: 'run' })).toEqual({ check: 'run', database: 'run', layout: 'run' });
    // Only a run by hand reads it: the night run and a pull request ignore it.
    expect(planJobs({ event: 'schedule', ...screenChange, pictures: 'skip' }).layout).toBe('run');
    expect(switchedOff({ event: 'pull_request', action: 'labeled', labels: ['ready'], ...screenChange, pictures: 'skip' }).layout).toBe('run');
    expect(inputFromEnv({ PICTURES: 'skip' }).pictures).toBe('skip');
  });

  // #1419: the layout job ends red on "unchecked", and the plan step passes the input on.
  it('fails layout on an unchecked plan, and passes the pictures input to the plan', () => {
    const layout = workflow.slice(workflow.indexOf('\n  layout:\n'), workflow.indexOf('\n  triage:\n'));
    expect(layout).toMatch(/\n {12}unchecked\)\n {14}echo "::error::Pictures not checked: this run was started by hand with pictures=skip\.[^\n]*\n[^\n]*\n {14}exit 1 ;;\n/);
    expect(workflow).toMatch(/\n {6}pictures:\n {8}description: [^\n]+\n {8}type: choice\n {8}options: \[run, skip\]\n {8}default: run\n/);
    expect(workflow).toContain('          PICTURES: ${{ inputs.pictures }}\n');
  });

  // Purpose: check_only (#1899) runs the full check alone, on a run by hand only, and says the rest was left out, not passed.
  it('leaves the database tests and the pictures out of a run by hand with check_only', () => {
    const leftOut = { check: 'run', database: 'left-out', layout: 'left-out' };
    expect(planJobs({ event: 'workflow_dispatch', ...screenChange, checkOnly: true })).toEqual(leftOut);
    expect(planJobs({ event: 'workflow_dispatch', ...screenChange, checkOnly: true, pictures: 'run' })).toEqual(leftOut);
    // Left out wins over skip, which reads as passed.
    expect(planJobs({ event: 'workflow_dispatch', kind: 'docs', screens: false, database: false, checkOnly: true })).toEqual(leftOut);
    for (const event of ['schedule', 'push', 'pull_request']) expect(planJobs({ event, ...screenChange, checkOnly: true }).database, event).toBe('run');
    expect(inputFromEnv({ CHECK_ONLY: 'true' }).checkOnly).toBe(true);
    for (const value of [undefined, '', 'false']) expect(inputFromEnv({ CHECK_ONLY: value }).checkOnly).toBe(false);
  });

  // Purpose: after a check_only run no job named "database" is on the commit, and layout is red, so neither is reused as passed.
  it('gives the left-out database job another name and fails layout, on a check_only run', () => {
    const database = workflow.slice(workflow.indexOf('\n  database:\n'), workflow.indexOf('\n  layout-shard:\n'));
    expect(database).toContain("\n    name: ${{ inputs.check_only && 'database (left out)' || 'database' }}\n");
    expect(database).toMatch(/if \[ "\$PLAN" = "left-out" \]; then\n[^\n]*\n {12}exit 0\n/);
    const layout = workflow.slice(workflow.indexOf('\n  layout:\n'), workflow.indexOf('\n  triage:\n'));
    expect(layout).toMatch(/\n {12}left-out\)\n {14}echo "::error::Pictures not checked: [^\n]*\n[^\n]*\n {14}exit 1 ;;\n/);
    expect(workflow).toMatch(/\n {6}check_only:\n {8}description: [^\n]+\n {8}type: boolean\n {8}default: false\n/);
    expect(workflow).toContain('          CHECK_ONLY: ${{ inputs.check_only }}\n');
  });

  // An empty or odd kind isn't deferred: unexpected values stay on the safe side and run the work.
  it("doesn't defer when the kind of change is unknown", () => {
    expect(planJobs({ event: 'pull_request', action: 'synchronize', labels: [] }).check).toBe('run');
  });

  // With the switch off, today's behaviour returns: check runs and layout waits for the ready label; on main the
  // pictures wait for the night run (2026-11-19).
  it("brings back today's behaviour, the label wait included, when the switch is off", () => {
    expect(switchedOff({ event: 'pull_request', action: 'synchronize', labels: [], ...screenChange })).toEqual({
      check: 'run',
      database: 'run',
      layout: 'wait',
    });
    expect(switchedOff({ event: 'push', ...screenChange })).toEqual({ check: 'run', database: 'run', layout: 'night' });
  });

  // The workflow starts the night run at 07:00 UTC and reads it as "everything changed", like a run by hand.
  it('has the night run at 0 7 * * *, read as everything changed', () => {
    expect(workflow).toMatch(/\n {2}schedule:\n {4}- cron: '0 7 \* \* \*'\n/);
    expect(workflow).toContain('elif [ "$GITHUB_EVENT_NAME" = "schedule" ]; then\n            files=""');
  });

  // The night run never deploys and is never triaged; its own concurrency group keeps a run on the same commit
  // (main's push run, or a run by hand) from pushing it out of the line.
  it('never deploys or triages the night run, and gives it a group of its own', () => {
    const deploy = workflow.slice(workflow.indexOf('  deploy-production:'));
    expect(deploy).toMatch(/always\(\) && github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
    expect(workflow).toMatch(/failure\(\) && github\.event_name == 'pull_request'/);
    expect(workflow).toContain(
      "group: check-${{ github.event.pull_request.number || (github.event_name == 'push' && 'main') || github.sha }}${{ github.event_name == 'schedule' && '-night' || '' }}",
    );
  });

  // A deferred check or layout reports success with the note, does none of the work, and runs in a group of its own.
  it('prints the note on the deferred paths and does no work there', () => {
    const job = (name, next) => workflow.slice(workflow.indexOf(`\n  ${name}:\n`), workflow.indexOf(`\n  ${next}:\n`));
    const check = job('check', 'database-shard');
    expect(check).toContain(`deferred) echo "${DEFERRED_NOTE}"`);
    // Every working step runs only on "run"; none is left keyed on "not reuse", which would run a deferred check.
    expect(check).not.toContain("env.PLAN != 'reuse'");
    expect([...check.matchAll(/- if: (.+)$/gm)].map((m) => m[1]).every((c) => c.startsWith("env.PLAN == 'run'"))).toBe(true);
    expect(check).toContain("group: ${{ format('light-{0}-{1}', github.run_id, github.run_attempt) }}");
    expect(job('layout', 'triage')).toContain(`deferred) echo "${DEFERRED_LAYOUT_NOTE}"`);
    // The shards run only on "run", so a deferred layout starts none.
    expect(workflow).toMatch(/\n {2}layout-shard:\n {4}needs: \[pick, changes\]\n {4}if: needs\.changes\.outputs\.layout_plan == 'run'/);
  });

  // Since check's work runs only on "run", an unknown or empty plan must turn check red, not green with no work.
  it('fails check on an unknown plan', () => {
    const check = workflow.slice(workflow.indexOf('\n  check:\n'), workflow.indexOf('\n  database-shard:\n'));
    expect(check).toMatch(
      /\n {12}\*\)\n {14}echo "::error::Unknown check plan '\$PLAN' from the changes job\."\n {14}exit 1 ;;\n {10}esac\n/,
    );
  });

  // The command line prints the plan for $GITHUB_OUTPUT, so the jobs above see it: check and database run by day
  // since rvw-6, and main's pictures wait for the night run (2026-11-19).
  it('prints the day plan as key=value lines', () => {
    const out = execFileSync(process.execPath, [script], {
      encoding: 'utf8',
      env: { ...process.env, EVENT: 'push', ACTION: '', LABELS: 'null', KIND: 'code', SCREENS: 'true', DATABASE: 'true', PASSED: '' },
    });
    expect(out.trim().split(/\r?\n/)).toEqual(
      DEFER_BY_DAY
        ? ['check_plan=deferred', 'database_plan=run', 'layout_plan=deferred']
        : ['check_plan=run', 'database_plan=run', 'layout_plan=night'],
    );
  });
});

describe('a push to a pull request (opened, synchronize, reopened), with the cq-3 switch off', () => {
  // Without the ready label, a change that can affect pictures makes layout wait (fail fast) instead of running.
  it('makes layout wait when pictures could change and the ready label is missing', () => {
    expect(switchedOff({ event: 'pull_request', action: 'synchronize', labels: [], ...screenChange })).toEqual({
      check: 'run',
      database: 'run',
      layout: 'wait',
    });
  });

  // With the ready label already on, every push after it is checked in full, pictures included.
  it('runs layout on a push while the ready label is on', () => {
    expect(switchedOff({ event: 'pull_request', action: 'synchronize', labels: ['ready'], ...screenChange }).layout).toBe('run');
  });

  // Changes that can't affect pictures (docs-only, or code without screen files) still pass layout without the label.
  it('skips layout without the label when no screen file changed', () => {
    expect(switchedOff({ event: 'pull_request', action: 'opened', kind: 'docs', screens: true, database: true })).toEqual({
      check: 'run',
      database: 'skip',
      layout: 'skip',
    });
    expect(switchedOff({ event: 'pull_request', action: 'opened', kind: 'code', screens: false, database: true }).layout).toBe('skip');
  });

  // A push never reuses an earlier result, even if the API listed passes (only adding a label can).
  it('never reuses earlier passes on a push', () => {
    const plan = switchedOff({
      event: 'pull_request',
      action: 'synchronize',
      labels: ['ready'],
      ...screenChange,
      passed: ['check', 'database', 'layout'],
    });
    expect(plan).toEqual({ check: 'run', database: 'run', layout: 'run' });
  });
});

describe('adding a label, with the cq-3 switch off', () => {
  // Adding ready after check and database passed for this commit runs only layout.
  it('reuses check and database and runs layout when ready is added', () => {
    expect(
      switchedOff({ event: 'pull_request', action: 'labeled', labels: ['ready'], ...screenChange, passed: ['check', 'database'] }),
    ).toEqual({ check: 'reuse', database: 'reuse', layout: 'run' });
  });

  // If the earlier run never finished (cancelled) or failed, adding the label does the work again rather than trust it.
  it('runs check and database again when they have not passed for this commit', () => {
    expect(switchedOff({ event: 'pull_request', action: 'labeled', labels: ['ready'], ...screenChange, passed: [] })).toEqual({
      check: 'run',
      database: 'run',
      layout: 'run',
    });
  });

  // Another label (say preview) added after layout passed doesn't redo the pictures.
  it('reuses a passed layout when another label is added', () => {
    expect(
      switchedOff({
        event: 'pull_request',
        action: 'labeled',
        labels: ['ready', 'preview'],
        ...screenChange,
        passed: ['check', 'database', 'layout'],
      }),
    ).toEqual({ check: 'reuse', database: 'reuse', layout: 'reuse' });
  });

  // Another label added before ready leaves layout waiting: it must not turn the picture check green.
  it('keeps layout waiting when a label other than ready is added', () => {
    expect(
      switchedOff({ event: 'pull_request', action: 'labeled', labels: ['preview'], ...screenChange, passed: ['check', 'database'] })
        .layout,
    ).toBe('wait');
  });
});

// Francis, 2026-11-19: "a nightly picture check sounds best can you implement that?" A merge to main runs check and
// database; its pictures are checked by the night run (07:00 UTC) instead of after each merge.
describe('a push to main, with the cq-3 switch off', () => {
  // A merge that could change a screen runs check and database, and leaves layout to the night run (plan "night"),
  // whatever labels or earlier passes are passed in.
  it('runs check and database and leaves the pictures to the night run when screens changed', () => {
    for (const labels of [[], ['ready']]) {
      expect(switchedOff({ event: 'push', labels, ...screenChange, passed: ['check', 'layout'] }), labels.join()).toEqual({
        check: 'run',
        database: 'run',
        layout: 'night',
      });
    }
  });

  // A merge that changes no screen file still skips layout, as before.
  it('skips layout when no screen file changed', () => {
    expect(switchedOff({ event: 'push', kind: 'code', screens: false, database: false }).layout).toBe('skip');
  });

  // The night run and a run by hand on main still run the full picture check: only the push waits.
  it('still runs the pictures on the night run and on a run by hand', () => {
    for (const event of ['schedule', 'workflow_dispatch']) {
      expect(switchedOff({ event, ...screenChange }).layout, event).toBe('run');
    }
  });

  // A pull request is unchanged: without the ready label layout waits; with it layout runs.
  it('leaves the pull request rule as it was', () => {
    expect(switchedOff({ event: 'pull_request', action: 'synchronize', labels: [], ...screenChange }).layout).toBe('wait');
    expect(switchedOff({ event: 'pull_request', action: 'synchronize', labels: ['ready'], ...screenChange }).layout).toBe('run');
  });

  // The workflow reads "night" as success with a note, starts no layout shard on it, and keeps failing an unknown plan.
  it('turns layout green with a note on "night" and starts no shard', () => {
    const layout = workflow.slice(workflow.indexOf('\n  layout:\n'), workflow.indexOf('\n  triage:\n'));
    const night = layout.match(/\n {12}night\) ([^\n]*)\n/);
    expect(night?.[1]).toBe(
      `echo "Main's pictures are checked by the night run (07:00 UTC), not after each merge." | tee -a "$GITHUB_STEP_SUMMARY" ;;`,
    );
    expect(layout).toContain(`echo "::error::Unknown layout plan '$PLAN' from the changes job."`);
    expect(workflow).toMatch(/\n {2}layout-shard:\n {4}needs: \[pick, changes\]\n {4}if: needs\.changes\.outputs\.layout_plan == 'run'\n/);
  });

  // Going live no longer waits for layout on a merge: deploy needs check and database only, so a layout job that
  // is skipped, still running or red can't hold it back or turn it off.
  it('deploys on check and database alone, never waiting for layout', () => {
    const deploy = workflow.slice(workflow.indexOf('\n  deploy-production:\n'));
    expect(deploy).toMatch(/\n {4}needs: \[pick, check, database\]\n/);
    expect(deploy).not.toContain('needs.layout');
    expect(deploy).toMatch(/needs\.check\.result == 'success' && needs\.database\.result == 'success'\n/);
  });
});

describe('a run started by hand (the full regression run)', () => {
  // Francis can re-check the whole app at any time (ruled 2026-11-09): every job does its work, with no label, and
  // an earlier pass for the same commit is never trusted.
  it('runs check, database and layout, and never reuses an earlier pass', () => {
    expect(planJobs({ event: 'workflow_dispatch', ...screenChange, passed: ['check', 'database', 'layout'] })).toEqual({
      check: 'run',
      database: 'run',
      layout: 'run',
    });
  });

  // What the workflow passes on such a run: no action, and no pull request, so its labels come out as null or as an
  // empty list. Either way the answer is the same.
  it('reads the values a run started by hand passes', () => {
    for (const LABELS of ['null', '[]']) {
      const env = { EVENT: 'workflow_dispatch', ACTION: '', LABELS, KIND: 'code', SCREENS: 'true', DATABASE: 'true' };
      expect(planJobs(inputFromEnv(env)), LABELS).toEqual({ check: 'run', database: 'run', layout: 'run' });
    }
  });
});

describe('the command line the workflow calls', () => {
  // Odd or missing values fall on the safe side: the work runs (and layout waits on a pull request).
  it('treats empty values as "run everything"', () => {
    expect(planJobs(inputFromEnv({ EVENT: 'pull_request', ACTION: 'labeled' }))).toEqual({
      check: 'run',
      database: 'run',
      layout: 'wait',
    });
  });

  // The workflow passes the labels as a JSON list (toJSON); one per line works too.
  it('reads the labels as a JSON list or one per line', () => {
    expect(inputFromEnv({ LABELS: '["preview","ready"]' }).labels).toEqual(['preview', 'ready']);
    expect(inputFromEnv({ LABELS: '[]' }).labels).toEqual([]);
    expect(inputFromEnv({ LABELS: 'preview\nready\n' }).labels).toEqual(['preview', 'ready']);
  });

  // The passes come one per line, Windows or Unix endings alike (the command line's own test below can't show the
  // reuse while the cq-3 switch defers check).
  it('reads the passes one per line', () => {
    expect(inputFromEnv({ PASSED: 'check\r\ndatabase shard 1/3\n' }).passed).toEqual(['check', 'database shard 1/3']);
  });

  // It prints one key=value line per job, the shape $GITHUB_OUTPUT takes, reading the passes one per line.
  it('prints the plan as key=value lines', () => {
    const out = execFileSync(process.execPath, [script], {
      encoding: 'utf8',
      env: {
        ...process.env,
        EVENT: 'pull_request',
        ACTION: 'labeled',
        LABELS: '["preview","ready"]',
        KIND: 'code',
        SCREENS: 'true',
        DATABASE: 'false',
        PASSED: 'check\r\ndatabase shard 1/3\n',
      },
    });
    // While the cq-3 switch is on, check and layout come out deferred; switched off, the passes are reused as before.
    expect(out.trim().split(/\r?\n/)).toEqual(
      DEFER_BY_DAY
        ? ['check_plan=deferred', 'database_plan=skip', 'layout_plan=deferred']
        : ['check_plan=reuse', 'database_plan=skip', 'layout_plan=run'],
    );
  });
});

describe('the workflow uses the plan', () => {
  // Adding a label starts a run, and the layout job carries the message that tells people what to do.
  it('runs on labeled and fails layout with the ready message while waiting', () => {
    expect(workflow).toMatch(/types: \[opened, synchronize, reopened, labeled\]/);
    expect(workflow).toContain('Pictures not checked yet: add the ready label when this pull request is finished.');
    expect(workflow).toContain('node scripts/ci-jobs.mjs');
  });

  // Retro of the creation entry format loop, finding 3: a labelled run that starts after the head moved on cancels
  // itself in a job of its own, before any shard starts; only that job may cancel, so only it holds actions: write.
  it('cancels a labelled run whose commit is no longer the head', () => {
    const stale = /\n {2}stale-label:\n[\s\S]*?\n {2}# Works out what/.exec(workflow)?.[0] ?? '';
    expect(stale).toContain("if: github.event_name == 'pull_request' && github.event.action == 'labeled'");
    expect(stale).toContain('[ "$now" != "$HEAD" ]');
    expect(stale).toContain('actions/runs/$GITHUB_RUN_ID/cancel');
    expect(stale).toContain('actions: write');
    expect(workflow.split('actions: write').length - 1).toBe(1);
  });

  // Docs-only pull requests never take the ready label: their "docs" answer still comes from scripts/docs-only.mjs,
  // and that answer makes layout skip (green) rather than wait.
  it('decides docs-only with scripts/docs-only.mjs, so docs-only changes merge without the label', () => {
    expect(workflow).toContain('node scripts/docs-only.mjs');
    expect(planJobs({ event: 'pull_request', action: 'synchronize', labels: [], kind: 'docs', screens: true }).layout).toBe('skip');
  });

  // The three required jobs run even if the changes job fails or the run is cancelled, so neither can show up as a
  // skipped (green) check. Nor does a cancelled run start a triage.
  it('keeps the required jobs from being skipped when the changes job fails or the run is cancelled', () => {
    expect(workflow).toMatch(/\n {2}check:\n {4}needs: \[pick, changes, check-part\]\n {4}if: \$\{\{ always\(\) \}\}/);
    expect(workflow).toMatch(/\n {2}database:\n {4}needs: \[pick, changes, database-shard\]\n {4}if: \$\{\{ always\(\) \}\}/);
    expect(workflow).toMatch(/\n {2}layout:\n {4}needs: \[pick, changes, layout-shard\]\n {4}if: \$\{\{ always\(\) \}\}/);
    expect(workflow).toContain("github.actor != 'dependabot[bot]' && !cancelled()\n");
  });

  // Purpose: the four parts of check are the whole of `npm run check`: its static step, and every shard of the tests.
  it('splits check into its static step and every test shard', () => {
    const parts = workflow.slice(workflow.indexOf('\n  check-part:\n'), workflow.indexOf('\n  check:\n'));
    expect(parts).toContain("if: needs.changes.outputs.check_plan == 'run' && needs.changes.outputs.kind == 'code'");
    expect([...parts.matchAll(/ run: (npm (?:run|test).+)$/gm)].map((m) => m[1])).toEqual([
      'npm run check:static',
      ...[1, 2, 3].map((n) => `npm test -- --shard=${n}/3 && node scripts/slow-tests.mjs`),
    ]);
    expect(parts).toContain('part: [static, tests 1/3, tests 2/3, tests 3/3]');
  });

  // Purpose: the required check is green only when every part passed, a docs-only change has no parts, or the plan says
  // no work is needed; everything else is red. The step's own script runs here (bash: not on Windows).
  it.skipIf(process.platform === 'win32')('turns check red unless every part passed', () => {
    const check = workflow.slice(workflow.indexOf('\n  check:\n'), workflow.indexOf('\n  database-shard:\n'));
    const step = check.match(/- name: Follow the plan\n[\s\S]*? run: \|\n((?: {10}.*\n)+)/)[1].replace(/^ {10}/gm, '');
    const summary = join(mkdtempSync(join(tmpdir(), 'check-sum-')), 'summary.md');
    const green = (CHANGES, PLAN, KIND, PARTS) =>
      spawnSync('bash', ['-e', '-c', step], { env: { ...process.env, CHANGES, PLAN, KIND, PARTS, GITHUB_STEP_SUMMARY: summary } }).status === 0;
    expect(green('success', 'run', 'code', 'success')).toBe(true);
    for (const parts of ['failure', 'cancelled', 'skipped', '']) expect(green('success', 'run', 'code', parts), parts).toBe(false);
    expect(green('success', 'run', '', 'skipped')).toBe(false);
    expect(green('success', 'run', 'docs', 'skipped')).toBe(true);
    expect(green('success', 'reuse', 'code', 'skipped')).toBe(true);
    expect(green('success', 'deferred', 'code', 'skipped')).toBe(true);
    expect(green('success', '', 'code', 'success')).toBe(false);
    expect(green('failure', 'run', 'code', 'success')).toBe(false);
  });

  // The picture check runs in twelve shards (three from 2026-11-05, six from 2026-11-21, twelve since 2026-12-04); the job
  // named exactly "layout" stays the required check and passes only when the plan says skip or reuse, or all twelve
  // shards passed.
  it('runs layout in twelve shards and sums them up in the required layout job', () => {
    expect(workflow).toMatch(/\n {2}layout-shard:\n {4}needs: \[pick, changes\]\n {4}if: needs\.changes\.outputs\.layout_plan == 'run'/);
    expect(workflow).toContain('name: layout shard ${{ matrix.shard }}/12');
    expect(workflow).toContain('shard: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]');
    // Shared out by measured time (#2341): the part's list on a line of its own, so a failure there stops the step, and
    // Playwright's own look at all twelve parts on the last shard. A change of the sharing itself runs the pictures.
    expect(workflow).toContain(
      '      - run: |\n          part=$(node scripts/layout-parts.mjs --part ${{ matrix.shard }})\n          case "$part" in --test-list*=*) ;; *) echo "::error::No list of tests for this shard."; exit 1 ;; esac\n          npm run test:layout -- --update-snapshots=missing "$part"\n',
    );
    expect(workflow).toContain('        if: matrix.shard == 12\n        run: node scripts/layout-parts.mjs --check\n');
    expect(workflow).toContain("grep -qE '^(src/|tests/layout/|scripts/layout-part|");
    expect(workflow).toContain('All twelve layout shards passed.');
    // The database tests run in four parts (three until 2026-12-30, when one part passed its 30 minutes).
    expect(workflow).toContain('npm run test:db -- --shard=${{ matrix.shard }}/4');
    expect(workflow).toContain('SHARDS: ${{ needs.layout-shard.result }}');
    expect(workflow).toContain("A layout shard didn't pass");
  });

  // Purpose: check and each layout shard run at once, each in a concurrency group of its own (one per run, attempt and
  // shard), never cancelled, exactly as on GitHub's machines since cq-1b (Francis, 2026-11-18). The PC's shared
  // one-at-a-time queue (cq-1, cq-1a) went with the PC runners (2026-12-02), so no job shares a group across runs.
  it('runs check and each layout shard at once, in a group of its own', () => {
    const job = (name, next) => workflow.slice(workflow.indexOf(`\n  ${name}:\n`), workflow.indexOf(`\n  ${next}:\n`));
    expect(job('layout-shard', 'layout')).toContain(
      "\n    concurrency:\n      group: ${{ format('light-{0}-{1}-shard-{2}', github.run_id, github.run_attempt, matrix.shard) }}\n      cancel-in-progress: false\n      queue: max\n",
    );
    expect(job('check', 'database-shard')).toContain(
      "\n    concurrency:\n      group: ${{ format('light-{0}-{1}', github.run_id, github.run_attempt) }}\n      cancel-in-progress: false\n      queue: max\n",
    );
    expect(job('database-shard', 'database')).not.toContain('concurrency:');
    expect(workflow).not.toContain('heavy-one-at-a-time');
  });

  // upload-artifact refuses a name used twice in one run, so each shard's pictures have their own name; the
  // screenshots are kept on green runs too, for Design's review after merge.
  it("keeps each shard's pictures and screenshots under its own name, on every run", () => {
    expect(workflow).toContain('name: gallery-baselines-${{ matrix.shard }}');
    expect(workflow).toContain('name: layout-screens-${{ matrix.shard }}');
    expect(workflow).toMatch(/- name: Keep the screenshots\n {8}if: always\(\)\n/);
    expect(workflow).not.toContain('Keep the screenshots when a check fails');
  });

  // The driver fetches each shard's small index of picture names first, then only the shards it needs (retro of the
  // magic loop, change 5); the index never turns a run red.
  it('keeps an index of the pictures each shard drew, under its own name, on every run', () => {
    expect(workflow).toMatch(/- name: List the pictures drawn\n {8}if: always\(\)\n/);
    expect(workflow).toContain("find test-results -name '*.png' | sed 's|^test-results/||' | sort; fi > layout-screens-index.txt");
    expect(workflow).toMatch(
      /- name: Keep the pictures index\n {8}if: always\(\)\n {8}continue-on-error: true\n {8}uses: actions\/upload-artifact@[^\n]+\n {8}with:\n {10}name: layout-screens-index-\$\{\{ matrix\.shard \}\}\n {10}path: \|\n {12}layout-screens-index\.txt\n {12}layout-figures\.json\n/,
    );
  });

  // One test got slower for ten days and only the time limit was raised (#2866): each part writes its figures, and the
  // layout job adds them up. Only the night run can go red for them, so a pull request is never held by a slow machine.
  it('adds up the twelve parts’ figures after the plan, and only the night run can be red for them', () => {
    // Through a second name, so a part whose script failed leaves no empty file.
    expect(workflow).toContain('--part ${{ matrix.shard }} > figures.tmp && mv figures.tmp layout-figures.json');
    const job = workflow.slice(workflow.indexOf('\n  layout:\n'), workflow.indexOf('\n  triage:\n'));
    const steps = job.slice(job.indexOf('- name: Follow the plan')).split(/\n {6}- /).slice(1);
    expect(steps).toHaveLength(3);
    for (const step of steps) {
      expect(step).toContain("if: \"!cancelled() && needs.changes.outputs.layout_plan == 'run'\"");
      expect(step).toContain('timeout-minutes: 1\n'); // a hang ends as a step, never as the job's own time limit
    }
    // Figures that can't be fetched turn no run red, the night run included.
    expect(steps[0]).toContain('continue-on-error: true\n');
    expect(steps[1]).toContain('continue-on-error: true\n');
    expect(steps[2]).toContain("continue-on-error: ${{ github.event_name != 'schedule' }}");
    expect(steps[2]).toContain("steps.growth_script.outcome == 'success' && steps.growth_figures.outcome == 'success'");
    expect(job).toContain("--sum layout-figures ${{ github.event_name == 'schedule' && '--night' || '' }}");
    expect(job).toContain('set -o pipefail');
  });

  // A full artifact store (2026-11-09) must not turn a run red; the run says so instead, so nobody approves missing pictures.
  it('keeps the pictures without failing the run, and says when they were not kept', () => {
    expect(workflow).toMatch(/- name: Keep the gallery pictures\n {8}if: always\(\)\n {8}id: keep_gallery\n(.*\n)? {8}continue-on-error: true\n/);
    expect(workflow).toMatch(/- name: Keep the screenshots\n {8}if: always\(\)\n {8}id: keep_screens\n(.*\n)? {8}continue-on-error: true\n/);
    expect(workflow).toContain("steps.keep_gallery.outcome == 'failure' || steps.keep_screens.outcome == 'failure'");
    expect(workflow).toContain('Pictures not uploaded: storage quota');
  });

  // A merge with no database change skips the database shards; the deploy must still run when everything it
  // needs passed (2026-11-09: #574 merged green and never went live).
  // Since 2026-11-19 layout is no longer one of them (main's pictures wait for the night run).
  it('deploys a green merge even when the database shards were skipped', () => {
    const deploy = workflow.slice(workflow.indexOf('  deploy-production:'));
    expect(deploy).toMatch(/if: >-\n\s+always\(\) && github\.event_name == 'push'/);
    for (const job of ['check', 'database']) expect(deploy).toContain(`needs.${job}.result == 'success'`);
  });

  // The production deploy checks that its commit is still main's head, before the build and again just before
  // deploying, and skips otherwise (2026-11-19: runs finish out of order, and an older merge's run put its older
  // version live after a newer one's).
  it("deploys only while its commit is still main's head, checked before the build and again just before deploying", () => {
    const deploy = workflow.slice(workflow.indexOf('  deploy-production:'));
    const steps = deploy.split('\n      - ').slice(1);
    const at = (text) => steps.findIndex((step) => step.includes(text));
    const idOf = (step) => step.match(/\n {8}id: (\S+)\n/)?.[1];
    // A head check reads main's newest commit from GitHub with the job's own token and compares it with this run's.
    const isHeadCheck = (step) =>
      step.includes('GH_TOKEN: ${{ github.token }}') &&
      step.includes('gh api "repos/$GITHUB_REPOSITORY/git/ref/heads/$GITHUB_REF_NAME"') &&
      step.includes('[ "$head" = "$GITHUB_SHA" ]') &&
      step.includes('echo "current=true" >> "$GITHUB_OUTPUT"') &&
      step.includes(`echo "Not deployed: main has moved on to $head; that commit's own run deploys it." >> "$GITHUB_STEP_SUMMARY"`);
    const checks = steps.flatMap((step, i) => (isHeadCheck(step) ? [i] : []));
    expect(checks).toHaveLength(2);
    const [beforeBuild, beforeDeploy] = checks;
    // The first comes before anything is fetched or built; the second right before the deploy, after the build.
    expect(beforeBuild).toBe(0);
    expect(beforeDeploy).toBeGreaterThan(at('npm run build'));
    expect(beforeDeploy).toBe(at('vercel@62.5.0 deploy --prebuilt --prod') - 1);
    // Every later step runs only while the commit is still the head; a skip is a success, not a failure.
    const first = idOf(steps[beforeBuild]);
    const second = idOf(steps[beforeDeploy]);
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    for (const step of steps.slice(1, beforeDeploy + 1)) expect(step).toContain(`if: steps.${first}.outputs.current == 'true'`);
    expect(steps[beforeDeploy + 1]).toContain(`if: steps.${second}.outputs.current == 'true'`);
    for (const step of checks.map((i) => steps[i])) expect(step).not.toMatch(/Not deployed[^\n]*\n[^\n]*exit 1/);
  });

  // On main only the newest commit's run goes on: main's push runs share one group that drops the older ones still
  // queued or running, and the newest run lists every file changed since the last main commit whose run went green
  // (an empty list, which runs everything, when that can't be found), so nothing a dropped run would have checked is
  // skipped (2026-11-19, Francis: "Yes, add it").
  it('on main, runs only the newest commit and checks everything changed since the last green main run', () => {
    // One group for every push to main, cancelling; pull requests, the night run and runs by hand keep theirs.
    expect(workflow).toContain(
      "group: check-${{ github.event.pull_request.number || (github.event_name == 'push' && 'main') || github.sha }}${{ github.event_name == 'schedule' && '-night' || '' }}",
    );
    expect(workflow).toContain(
      "cancel-in-progress: ${{ github.event_name == 'push' || (github.event_name == 'pull_request' && github.event.action != 'labeled') }}",
    );
    const changes = workflow.slice(workflow.indexOf('\n  changes:\n'), workflow.indexOf('\n  check:\n'));
    // Reading main's earlier runs needs actions: read.
    expect(changes).toMatch(/\n {4}permissions:\n {6}contents: read\n {6}checks: read\n {6}actions: read\n/);
    // On a push, the base is the newest green push run of this workflow on main, fetched, and the list runs from it.
    const push = changes.slice(changes.indexOf('elif [ "$GITHUB_EVENT_NAME" = "push" ]; then'));
    expect(push.length).toBeLessThan(changes.length);
    expect(push).toContain(
      'gh api "repos/$GITHUB_REPOSITORY/actions/workflows/check.yml/runs?branch=main&event=push&status=success&per_page=1"',
    );
    expect(push).toContain('git fetch --no-tags --depth=1 origin "$base"');
    expect(push).toContain('files=$(git diff --name-only --no-renames "$base" HEAD)');
    expect(push).toContain('since="$base"');
    // When no green run is found, or the fetch or the list fails, the list stays empty: everything runs.
    expect(push).toMatch(/else\n\s+files=""\n\s+echo "No green main run found: everything runs\."/);
    // The package.json scripts-only test compares with the same base.
    expect(changes).toContain('node scripts/package-scripts-only.mjs "$since"');
    // A pull request still lists only what its merge brings in.
    expect(changes).toContain('since=HEAD^1');
    expect(changes).toContain('files=$(git diff --name-only --no-renames HEAD^1 HEAD)');
    // The step's gh call has the job's token.
    expect(changes).toMatch(/- id: what\n {8}env:\n {10}GH_TOKEN: \$\{\{ github\.token \}\}\n/);
  });

  // The full regression run (2026-11-09): the workflow can be started by hand, and such a run lists no changed
  // files before anything is decided, which the lines after it read as "everything changed".
  it('can be started by hand, and then treats everything as changed', () => {
    expect(workflow).toMatch(/\n {2}workflow_dispatch:\n/);
    const byHand = workflow.indexOf('if [ "$GITHUB_EVENT_NAME" = "workflow_dispatch" ]; then\n            files=""');
    expect(byHand).toBeGreaterThan(-1);
    expect(byHand).toBeLessThan(workflow.indexOf('node scripts/docs-only.mjs'));
    // An empty list counts as a screen change and a database change only because both conditions start with the
    // empty-list guard: without it, layout would be skipped on a run started by hand and still report green.
    expect(workflow).toContain(`if [ -z "$files" ] || echo "$screen_files" | grep -qE '^(src/`);
    expect(workflow).toContain(`if [ -z "$files" ] || echo "$files" | grep -qvE '^(docs/`);
  });

  // A run started by hand never goes live and asks for no triage: each of those jobs names the one event it runs on.
  it('never deploys or triages a run started by hand', () => {
    const deploy = workflow.slice(workflow.indexOf('  deploy-production:'));
    expect(deploy).toMatch(/always\(\) && github\.event_name == 'push'/);
    expect(deploy).not.toContain('workflow_dispatch');
    expect(workflow).toMatch(/failure\(\) && github\.event_name == 'pull_request'/);
  });

  // The layout shards run in Playwright's ready-made image (2026-11-06): its version must be exactly the installed
  // @playwright/test, or the browser it carries isn't the one the tests look for; and it's the Ubuntu 24.04 (noble)
  // build, like ubuntu-latest, and nothing is installed through apt any more.
  it("runs the layout shards in the Playwright image of exactly the locked version, with no apt install", () => {
    const lock = JSON.parse(readFileSync(fileURLToPath(new URL('../package-lock.json', import.meta.url)), 'utf8'));
    const version = lock.packages['node_modules/@playwright/test'].version;
    const images = [...workflow.matchAll(/image: mcr\.microsoft\.com\/playwright:v([^\s-]+)-(\w+)/g)];
    expect(images.map(([, v, base]) => `${v}-${base}`)).toEqual([`${version}-noble`]);
    expect(workflow).not.toContain('install-deps');
    // Only the layout shards must do without an install; the request counter's step in database shard 1 installs
    // Chromium itself (ticket #722), so look at the layout shards' part of the file.
    const layoutShards = workflow.slice(workflow.indexOf('\n  layout-shard:'), workflow.indexOf('\n  layout:'));
    expect(layoutShards.length).toBeGreaterThan(1000);
    expect(layoutShards).not.toContain('playwright install');
  });

  // The WebKit run by hand (22 Dec 2026), which took over the PC's WebKit runs.
  describe('the WebKit run by hand', () => {
    const webkit = readFileSync(fileURLToPath(new URL('../.github/workflows/webkit.yml', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

    // Purpose: a Playwright update that changes check.yml's image but not this one would leave the run with no browser.
    it('runs in the same Playwright image as the layout shards', () => {
      const image = (text) => /image: (mcr\.microsoft\.com\/playwright:\S+)/.exec(text)?.[1];
      expect(image(webkit)).toBeTruthy();
      expect(image(webkit)).toBe(image(workflow));
    });

    // Purpose: it starts by hand only, and takes at most six machines at once, so it never holds up a pull request's checks.
    it('starts by hand only, on six machines at once', () => {
      expect(/\non:\n((?: .*\n)+)/.exec(webkit)?.[1].match(/^ {2}\w+/gm)).toEqual(['  workflow_dispatch']);
      expect(webkit).toContain('      max-parallel: 6\n');
    });

    // Purpose: recording makes a run slower, so it is asked for; then the record is kept also when the second try passes.
    it('records a test\'s first failure only when asked, and then keeps it on a green run too', () => {
      expect(webkit).toMatch(/\n {6}record:\n {8}description: [^\n]+\n {8}type: boolean\n {8}default: false\n/);
      expect(webkit).toContain("TRACE: ${{ inputs.record && 'retain-on-first-failure' || 'off' }}");
      expect(webkit).toContain('--trace "$TRACE"');
      expect(webkit.match(/if: failure\(\) \|\| \(success\(\) && inputs\.record\)/g)).toHaveLength(2);
    });

    // Purpose: the ready label reuses a green check named "layout"; this run leaves out the approved pictures, so it
    // must never carry that name.
    it('has no job named as a required check', () => {
      const names = [...webkit.matchAll(/^ {2}([\w-]+):$/gm), ...webkit.matchAll(/^ {4}name: (.+)$/gm)].map((m) => m[1]);
      expect(names).toEqual(expect.arrayContaining(['pick', 'webkit']));
      for (const required of ['check', 'database', 'layout']) expect(names).not.toContain(required);
      expect(names.filter((name) => name.startsWith('layout shard'))).toEqual([]); // tip:green reads those too
    });

    // Purpose: two whole-suite runs at once would take twelve machines, so the second waits; a run of named specs doesn't.
    it('lets one whole-suite run go at a time and drops none that waits', () => {
      expect(webkit).toContain(
        "\nconcurrency:\n  group: ${{ inputs.specs && format('webkit-{0}', github.run_id) || 'webkit-whole-suite' }}\n  cancel-in-progress: false\n  queue: max\n",
      );
    });

    // Purpose: the whole suite is split into every one of its twelve shards; a missing one would leave specs untested
    // behind a green run.
    it('names all twelve shards of the whole suite', () => {
      const shards = JSON.parse(/else shards='(\[[^']+\])'/.exec(webkit)?.[1] ?? '[]');
      expect(shards).toEqual(Array.from({ length: 12 }, (_, i) => `${i + 1}/12`));
    });
  });

  // The request counter's gate (ticket #722, Francis 6 Dec): it runs in database shard 1 only, after that shard's
  // database tests, and shards 2 to 4 skip a pull request that changes only screen files.
  it('runs the request counter in database shard 1 only, after its database tests', () => {
    const shard = workflow.slice(workflow.indexOf('\n  database-shard:'), workflow.indexOf('\n  database:'));
    const tests = shard.indexOf('npm run test:db -- --shard=');
    const install = shard.indexOf('playwright install --with-deps chromium');
    const count = shard.indexOf('npm run perf:count');
    expect(tests).toBeGreaterThan(0);
    expect(install).toBeGreaterThan(tests);
    expect(count).toBeGreaterThan(install);
    expect(shard.match(/npm run perf:count/g)).toHaveLength(1);
    expect(shard.match(/if: matrix\.shard == 1/g)).toHaveLength(2);
    expect(shard).toContain("\n    if: needs.changes.outputs.database_plan == 'run'\n");
    expect(shard).toContain("shard: ${{ fromJSON(needs.changes.outputs.database_all == 'false' && '[1]' || '[1, 2, 3, 4]') }}");
  });
});

// Every job in every workflow runs on GitHub's machines: the PC's self-hosted runners were retired for good on
// 2026-12-02 (docs/09-decisions-log.md), so no switch (CI_RUNNER, DB_RUNNER) can send a job there any more. Each
// workflow's pick job runs on ubuntu-latest and every other job reads pick's answer, except the database shards, which
// name ubuntu-latest themselves (cq-4), as before.
describe('which machine runs the jobs', () => {
  const GITHUB = 'ubuntu-latest';
  const SWITCH = '${{ fromJSON(needs.pick.outputs.runs_on) }}';
  const read = (name) =>
    readFileSync(fileURLToPath(new URL(`../.github/workflows/${name}.yml`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
  const jobOf = (text, name) => text.slice(text.indexOf(`\n  ${name}:\n`)).split(/\n {2}[a-z][\w-]*:\n/)[1];

  // Purpose: every runs-on in every workflow is GitHub's ubuntu-latest, named directly only by pick and the database
  // shards and read from pick's answer everywhere else, so no job can land on the PC.
  it("runs every job on GitHub's machines, through pick's answer except pick and the database shards", () => {
    // Every workflow in the folder, so a new one with a self-hosted runner fails here without anyone adding it to a list.
    const names = readdirSync(fileURLToPath(new URL('../.github/workflows/', import.meta.url)))
      .filter((file) => file.endsWith('.yml'))
      .map((file) => file.replace(/\.yml$/, ''));
    expect(names).toEqual(expect.arrayContaining(['check', 'preview', 'review', 'changelog-draft']));
    for (const name of names) {
      const runsOn = [...read(name).matchAll(/^\s+runs-on: (.+)$/gm)].map((m) => m[1]);
      expect(runsOn.length, name).toBeGreaterThan(0);
      for (const value of runsOn) expect([GITHUB, SWITCH], `${name}: ${value}`).toContain(value);
      expect(runsOn.filter((v) => v === GITHUB).length, name).toBe(name === 'check' ? 2 : 1);
      expect(jobOf(read(name), 'pick'), name).toContain(`runs-on: ${GITHUB}\n`);
    }
    expect(jobOf(read('check'), 'database-shard')).toContain(`runs-on: ${GITHUB}\n`);
  });

  // Purpose: check and the layout shards read pick's one answer like every other job.
  it("runs check and the layout shards on pick's answer", () => {
    const check = read('check');
    expect(jobOf(check, 'check')).toContain(`runs-on: ${SWITCH}\n`);
    expect(jobOf(check, 'layout-shard')).toContain(`runs-on: ${SWITCH}\n`);
  });

  it('stops a Supabase a crashed run left behind before starting one', () => {
    expect(workflow.indexOf('npx supabase stop --no-backup || true')).toBeGreaterThan(-1);
    expect(workflow.indexOf('npx supabase stop --no-backup || true')).toBeLessThan(workflow.indexOf('npx supabase start'));
  });

  // Purpose: the CI review starts only when a person adds the "review" label, and no other label cancels it.
  // (Another label also starts the workflow, and its run skips. In the review's own group it cancelled the review:
  // 16 of the last 40 review runs, found 2026-11-10. A run that will skip gets a group of its own.)
  it("doesn't let a label other than review cancel a running review", () => {
    const review = read('review');
    expect(review).toContain(
      "group: review-${{ github.event.pull_request.number }}-${{ github.event.label.name == 'review' && 'run' || 'skip' }}",
    );
    expect(review).toMatch(/\n {2}cancel-in-progress: true\n/);
    // The jobs run on the same one label, so the group and the jobs can't drift apart.
    expect(review.match(/github\.event\.label\.name == '(?!review')/g)?.length).toBe(1); // the old skip step
  });
});

// The automatic review (review.yml) may fail without turning its run red, so a review that didn't happen has to say
// so on the pull request itself (2026-11-10: the credit ran out and four days of reviews failed unseen).
describe('the automatic review says when it did not run', () => {
  const review = readFileSync(fileURLToPath(new URL('../.github/workflows/review.yml', import.meta.url)), 'utf8')
    // A Windows checkout has CRLF line endings; CI's has LF. Read both the same.
    .replace(/\r\n/g, '\n');

  // Every way of ending with no review hands its reason on, as the review job's "problem" output.
  it('hands the reason on when there is no review', () => {
    expect(review).toContain('problem: ${{ steps.text.outputs.problem }}');
    expect(review).toContain(`{ echo 'problem<<GRIMOIRE_PROBLEM_EOF'; echo "$1"; echo 'GRIMOIRE_PROBLEM_EOF'; } >> "$GITHUB_OUTPUT"`);
    for (const reason of [
      'No execution file: Claude did not start.',
      'Claude stopped with an error before reviewing: $why',
      'Claude returned no review text.',
    ]) {
      expect(review, reason).toContain(`stop "${reason}"`);
    }
    // No path ends the step without a reason: the old bare exits are gone.
    expect(review).not.toMatch(/echo "::error::[^"]*"; exit 1/);
  });

  // The comment job runs when there is a review or a reason, even though the review job failed, and says which.
  it("comments that the review didn't run, and why", () => {
    // It runs whenever the status job does, so a timeout with no reason still says "didn't run" (#1183 review).
    expect(review).toMatch(/\n {2}comment:\n {4}needs: \[pick, review\]\n(?: {4}#.*\n)* {4}if: \$\{\{ !cancelled\(\) && needs\.pick\.result == 'success' \}\}\n/);
    expect(review).toContain('PROBLEM="${PROBLEM:-the review job ended with no review ($REVIEW_JOB).}"');
    expect(review).toContain('PROBLEM: ${{ needs.review.outputs.problem }}');
    expect(review).toContain(`echo "**Automatic review didn't run.** $PROBLEM"`);
    // A real review is still posted as before, under the same marker, so one comment is updated either way.
    expect(review).toContain('{ echo "**$HEADER**"; echo; echo "$RESULT"; } > review.md');
    expect(review).toContain('grimoire-review review.md');
  });

  // Francis's spend ruling (12 Dec 2026, #1183): on "ready", a Spec pull request whose local review covers its head
  // skips the paid review, and the comment and status say "skipped", never "didn't run" (that would turn local-review red).
  it('skips the paid review at ready on a Spec pull request the local review covers', () => {
    expect(review).toContain(
      "if: github.event.action == 'labeled' && github.event.label.name == 'ready' && startsWith(github.event.pull_request.title, 'Spec:')",
    );
    expect(review).toContain('node scripts/review-covers.mjs --skip-paid "$PR_NUMBER"');
    expect(review).toContain('if [ "${PIPESTATUS[0]}" = 0 ]; then echo "skipped=${SHA:0:8}" >> "$GITHUB_OUTPUT"; fi');
    // The model pick, the paid step and the reading of its result all stand down when it was skipped.
    expect(review.match(/if: (always\(\) && )?steps\.skip\.outputs\.skipped == ''/g)).toHaveLength(3);
    // review-covers reads the comment by its opening words, so the workflow and the script must use the same ones.
    expect(review).toContain(`echo "**${NOT_RUN_WORDS}** $PROBLEM"`);
    expect(review).toContain(`{ echo "**${SKIPPED_WORDS}** The local review covers`);
    expect(review).toContain('why="Skipped: the local review covers $SKIPPED."');
    expect(review).toContain('{ echo "**Automatic review skipped.** The local review covers $SKIPPED');
    // The turn limit is not raised to buy a review: the skip is the ruling.
    expect(review).toContain('--max-turns 40');
  });
});
