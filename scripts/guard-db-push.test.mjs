// Tests for the Claude Code hook that stops a database push (scripts/guard-db-push.mjs). The push to main goes through
// only in manual mode (Claude Code's `default` permission mode, where Francis approves each command), typed on its own as
// `npm run db:push:main` with its files, after a full backup of main in the last 30 minutes (Francis, 4 Dec 2026; #1617).
import { describe, expect, it } from 'vitest';
import { CLOUD, decide, freshBackup, HIDDEN, MESSAGE, NO_BACKUP, NOT_ALONE, wrongMode } from './guard-db-push.mjs';

const NOW = new Date('2026-12-04T01:30:00Z');
/** The two files `npm run db:backup` writes for one backup, named by its UTC start time. */
const backupAt = (stamp) => [`main-${stamp}-structure.sql`, `main-${stamp}-data.sql`];
const FRESH = backupAt('20261204-0110');

const run = (command, permission_mode, files = FRESH) =>
  decide({ tool_name: 'Bash', tool_input: { command }, permission_mode, cwd: '/repo' }, { listBackups: () => files, now: NOW, cloud: false });
const typed = (command) => decide({ tool_name: 'Bash', tool_input: { command } }, { listBackups: () => FRESH, now: NOW, cloud: false });
const inCloud = (command, permission_mode = 'auto') =>
  decide({ tool_name: 'Bash', tool_input: { command }, permission_mode }, { listBackups: () => FRESH, now: NOW, cloud: true });

describe('the database commands of a cloud thread', () => {
  // Purpose: everything that could reach the TEST or MAIN database, or sign in to Supabase, is blocked in a cloud thread.
  it.each([
    'npm run db:push:test',
    'npm run db:push:test -- --yes',
    'npm run db:push',
    'npm run db:backup',
    'npm run db:dry-run',
    'npm run db:types',
    'npm run seed:test',
    'npm run bench:run',
    'npm run perf:feel -- --local',
    'npx supabase login',
    'npx supabase link --project-ref abc',
    'npx --yes supabase@latest db query --linked x',
    'supabase db advisors --linked',
    'supabase db advisors --remote',
    'npm exec supabase -- link',
    'node node_modules/supabase/dist/supabase.js link',
    'node scripts/db-push-test.mjs --yes',
    'node scripts/daily-backup.mjs run',
    'cd Ogham && npx supabase link',
    'SUPABASE_ACCESS_TOKEN=x npx supabase projects list',
    "bash -c 'npx supabase link'",
    'if true; then npx supabase login; fi',
    'psql postgres://x',
    'timeout 60 pg_dump postgres://x',
    'npm run perf:count',
    'node scripts/perf-run.mjs',
    'node scripts/sandbox-copy.mjs --main',
    'scripts/check-slot.sh npm run db:push:test -- --yes',
    'bash scripts/check-slot.sh npm run seed:test',
    'pnpm supabase link',
    'yarn supabase login',
    'bunx supabase link',
  ])('blocks %s', (command) => {
    expect(inCloud(command)).toBe(CLOUD);
  });

  // Purpose: manual mode and a fresh backup open the push to main on the PC only.
  it('blocks the push to main in manual mode too', () => {
    expect(inCloud('npm run db:push:main -- 20261212100000_bog_lurker.sql', 'default')).toBe(CLOUD);
  });

  // Purpose: the throwaway database, its tests, and commands that only name Supabase go through.
  it.each([
    'npm run db:local -- start --slot 1',
    'npm run db:local -- reset --slot 1',
    'npm run test:db -- supabase/tests/bog.test.ts',
    'npm run migrations:pending',
    'scripts/check-slot.sh npm run test:db',
    'scripts/check-slot.sh git commit -m "supabase notes"',
    'ls supabase',
    'git add supabase/config.toml',
    'cat scripts/db-backup.mjs',
    'npx vitest run scripts/db-push-test-lib.test.mjs',
    'node scripts/check-names.mjs supabase',
    'grep -rn "npx supabase link" docs',
    'git commit -m "say when npm run db:backup runs"',
  ])('lets %s through', (command) => {
    expect(inCloud(command)).toBeNull();
  });

  // Purpose: a command whose program comes from a file, or from anywhere else its words do not show, is blocked (#2444).
  it.each([
    '$(cat /tmp/tool) -c "select 1"',
    '"$(cat /tmp/tool)" -c "select 1"',
    '$(< /tmp/tool) -c "select 1"',
    '`cat /tmp/tool` -c "select 1"',
    'TOOL=$(cat /tmp/tool); $TOOL -c "select 1"',
    'TOOL=$(cat /tmp/tool)\n"${TOOL}" -c "select 1"',
    'TOOL=(npx $(cat /tmp/tool)); "${TOOL[@]}" link',
    'read -r TOOL < /tmp/tool && $TOOL -c "select 1"',
    'while read -r line; do $line; done < /tmp/commands',
    '$TOOL -c "select 1"',
    '/usr/bin/$TOOL -c "select 1"',
    'cd Ogham && timeout 60 $(cat /tmp/tool) link',
    'scripts/check-slot.sh $(cat /tmp/tool) link',
    'bash scripts/check-slot.sh "$TOOL" link',
    'npx $(cat /tmp/tool) link',
    'npm run $(cat /tmp/script)',
    'npm run "$SCRIPT" -- --yes',
    'npm exec -- $(cat /tmp/tool) link',
    'if [[ -n $A && $B == c ]]; then $TOOL link; fi',
    'echo "$($TOOL link)"',
    'f() { $TOOL link; }',
    'bash -c "$(cat /tmp/commands)"',
    "bash -c '$(cat /tmp/tool) link'",
    'eval "$(cat /tmp/commands)"',
    'cat /tmp/commands | bash',
    'cat /tmp/commands | (bash)',
    'bash < /tmp/commands',
    'bash -s < /tmp/commands',
    'bash <(cat /tmp/commands)',
    'source <(cat /tmp/commands)',
    "bash <<'EOF'\n$(cat /tmp/tool) link\nEOF",
    'cat /tmp/tools | xargs -I{} {} link',
    'cat /tmp/tools | xargs -I {} {} link',
    'cat /tmp/commands |\n  bash',
    'cat /tmp/commands | # run them\n bash',
    'cat /tmp/commands | bash -euo pipefail',
    'bash -o errexit < /tmp/commands',
    'cat /tmp/commands | bash /dev/stdin',
    "bash -ce '$(cat /tmp/tool) link'",
    "bash -c -e '$(cat /tmp/tool) link'",
    'S=lint; S=$(cat /tmp/script); npm run $S',
    'for s in lint $(cat /tmp/scripts); do npm run $s; done',
    'SUDO=; $SUDO $(cat /tmp/tool) link',
    'sudo -u someone $TOOL link',
    '${TOOL:-$(cat /tmp/tool)} link',
    'function f { $TOOL link; }; f',
  ])('blocks %s, whose program it cannot read', (command) => {
    expect(inCloud(command)).toBe(HIDDEN);
  });

  // Purpose: the message names the two database commands a cloud thread may use.
  it('says which database commands are allowed', () => {
    expect(HIDDEN).toContain('npm run db:local');
    expect(HIDDEN).toContain('npm run test:db');
  });

  // Purpose: a variable the command itself sets is read, so a database command behind one is seen as what it is (#2444).
  it.each([
    'TOOL=psql; $TOOL -c "select 1"',
    'BIN=/usr/bin; TOOL="$BIN/psql"; "$TOOL" -c "select 1"',
    'CMD="npx supabase link"; $CMD',
    'S=db:push:test; npm run $S -- --yes',
    'for s in lint db:backup; do npm run $s; done',
    'F=scripts/db-backup.mjs; node $F',
    'SUDO=; $SUDO pg_dump postgres://x',
    'ARGS="run db:backup"; npm $ARGS',
    '$OTHER link; TOOL=psql; $TOOL -c "select 1"', // Both rules fit: the one that names the database command wins.
  ])('blocks %s, a database command behind a variable', (command) => {
    expect(inCloud(command)).toBe(CLOUD);
  });

  // Purpose: the two allowed database commands pass in every usual form, a variable among their arguments included.
  it.each([
    'npm run db:local -- start --slot 1',
    'npm run db:local -- stop --slot "$SLOT"',
    'for s in 1 2; do npm run db:local -- status --slot $s; done',
    'cd /home/user/Ogham && npm run db:local -- reset --slot 1 2>&1 | tail -5',
    'npm run test:db',
    'npm run test:db -- $(git diff --name-only origin/main -- supabase/tests)',
    'F=supabase/tests/bog.test.ts; npm run test:db -- "$F" > "$LOG" 2>&1',
    'scripts/check-slot.sh npm run test:db',
  ])('still lets %s through', (command) => {
    expect(inCloud(command)).toBeNull();
  });

  // Purpose: ordinary work with variables, command output and files keeps going: the program is in the words (#2444).
  it.each([
    'B=$(git rev-parse HEAD); echo "$B"',
    'for f in a.md b.md; do wc -l "$f"; done',
    'for s in lint typecheck; do npm run $s; done',
    'N=node; $N scripts/check-names.mjs notes',
    '"$HOME/.claude/ogham-guard.sh" context-warn.mjs',
    '$(npm root)/.bin/vitest run scripts',
    'npm --prefix "$DIR" run lint',
    'npm test -- run "$FILE"',
    'timeout $LIMIT npm test',
    'command -v "$TOOL"',
    'A=1 && [[ -n $A && $B == c ]] && echo yes',
    'if (( $N > 1 )); then echo $(( $N + 1 )); fi',
    'case "$X" in "$A") echo a ;; $B) echo b ;; esac',
    'LIST=($A $B); echo "${LIST[@]}"',
    'npm test > "$LOG" 2>&1',
    'npm test &> $LOG',
    'echo done >&$FD',
    'scripts/run.sh "$SHA" start',
    'bash scripts/run.sh "$SHA" start < /dev/null',
    'cat list.txt | xargs grep -l "$WORD"',
    'find . -name "*.md" | xargs -I {} grep -l TODO {}',
    'git diff --name-only | xargs -n 1 -P 4 wc -l',
    'E=env; N=node; $E $N x.mjs',
    'set -euo pipefail\nnpm test |\n  tail -5',
    "awk '{print $1}' notes.txt | sort | uniq",
    'cat a.json | node -e "console.log($X)"',
    "cat > notes.md <<'EOF'\n$TOOL is a variable; don't run it\n`npm test` | bash\nEOF\nnpm test",
    'git commit -m "$(cat <<\'EOF\'\nThe guard (it\'s strict\n$TOOL link\nEOF\n)"',
    "bash <<'EOF'\nnpm test\nEOF",
    'echo hi # $TOOL link',
  ])('lets %s through, whose program it can read', (command) => {
    expect(inCloud(command)).toBeNull();
  });

  // Purpose: a command that runs itself again and again gets an answer, and the answer is no (#2444).
  it('blocks a command nested without end, in good time', () => {
    const started = Date.now();
    expect(inCloud('X=\'eval $X ; $X\'; eval "$X"')).toBe(HIDDEN);
    expect(Date.now() - started).toBeLessThan(5000);
  });

  // Purpose: a text nested too deep to read is refused; a crash of the hook would let it through (review of #2444).
  it('blocks a text nested too deep to read', () => {
    expect(inCloud(`echo ${'$('.repeat(20000)}true${')'.repeat(20000)}`)).toBe(HIDDEN);
  });

  // Purpose: a long list of plain commands is not taken for a nested one (review of #2444).
  it('lets a long script of plain commands through', () => {
    expect(inCloud(Array.from({ length: 2000 }, (_, n) => `echo ${n}`).join('\n'))).toBeNull();
  });

  // Purpose: the rule is the cloud thread's; on Francis's PC the guard stays as it was (#2444).
  it('does not judge a hidden program outside a cloud thread', () => {
    expect(run('$(cat /tmp/tool) link', 'auto')).toBeNull();
  });
});

describe('the database push guard', () => {
  // Purpose: every spelling of a push is still caught when the call carries no permission mode (as before this change).
  it.each([
    'supabase db push',
    'npx supabase db push',
    'npx supabase db push --linked',
    'npx supabase db push --remote',
    'npx.cmd supabase db push --include-all --linked',
    'npx.cmd supabase db push --include-all --remote',
    'npx supabase --yes db push --remote',
    'npx supabase db push --db-url postgres://x',
    'npx supabase db push --project-ref abc',
    'npx --yes supabase@latest db push --linked',
    'npm exec supabase -- db push',
    'node_modules/.bin/supabase db push',
    '& "C:\\tools\\supabase.exe" db push',
    'node node_modules/supabase/dist/supabase.js db push',
    'SUPABASE_ACCESS_TOKEN=x npx supabase db push',
    "$env:SUPABASE_ACCESS_TOKEN = 'x'; npx supabase db push",
    'echo y | npx supabase db push --linked',
    'cd folder && npx supabase db push',
    'npx supabase db \\\n  push --linked',
    'powershell -Command "npx supabase db push"',
    "bash -c 'cd x && npm run db:push'",
    'npm run db:push',
    'npm.cmd run db:push -- --include-all',
    'npm run-script db:push',
  ])('blocks %s', (command) => {
    expect(typed(command)).toBe(MESSAGE);
  });

  // Purpose: commands that only name a push, the test project's push and the dry run still go through in any mode.
  it.each([
    'npm run db:push:test',
    'npm run db:push:test -- --yes',
    'npm run db:dry-run',
    'npx supabase db advisors --linked',
    'npx supabase db advisors --remote',
    'git push origin supabase-db',
    'grep -rn "supabase db push" docs',
    "rg 'npm run db:push' docs",
    'grep -n db:push package.json',
    'git commit -m "Claude never types npx supabase db push; npm run db:push is Francis\'s"',
    'npm test # not npx supabase db push',
  ])('lets %s through', (command) => {
    expect(typed(command)).toBeNull();
    expect(run(command, 'auto')).toBeNull();
    expect(run(command, 'default', [])).toBeNull();
  });

  // Purpose: a tool call with no command is not the guard's business.
  it('lets a call without a command through', () => {
    expect(decide({})).toBeNull();
    expect(decide({ tool_input: { file_path: 'a' } })).toBeNull();
  });
});

describe('the push to main in manual mode', () => {
  // Purpose (#1617): the bare script skips the overlap check, the dry-run match and the report, so it is blocked even in
  // manual mode after a fresh backup, and the message names only the one command to type.
  it.each(['npm run db:push', 'npm.cmd run db:push', 'npm run db:push -- --include-all'])(
    'blocks the bare %s in default mode after a fresh backup',
    (command) => {
      expect(run(command, 'default')).toBe(NOT_ALONE);
    },
  );
  it('names db:push:main, and no bare form, in its message', () => {
    expect(NOT_ALONE).toContain('`npm run db:push:main -- <migration file> ...');
    expect(NOT_ALONE).not.toMatch(/npm run db:push(?!:main)/);
  });

  // Purpose: no other mode can push to main, even with a fresh backup, and the message names the mode.
  it.each(['auto', 'acceptEdits', 'bypassPermissions', 'plan', 'dontAsk', 'someNewMode'])('blocks it in %s mode', (mode) => {
    expect(run('npm run db:push', mode)).toBe(wrongMode(mode));
    expect(wrongMode(mode)).toContain(`"${mode}"`);
  });

  // Purpose: a call whose permission mode is missing or not a word is treated as not manual, so it is blocked.
  it.each([undefined, null, '', 7])('blocks it when the mode is %s', (mode) => {
    expect(run('npm run db:push', mode)).toBe(MESSAGE);
  });

  // Purpose: in manual mode a push without a backup from the last 30 minutes is blocked, and says to back up first.
  it.each([
    ['no backup at all', []],
    ['a stale backup', backupAt('20261204-0059')],
    ['half a backup (structure only)', [`main-20261204-0110-structure.sql`]],
    ['half a backup (data only)', [`main-20261204-0110-data.sql`]],
  ])('blocks it with %s', (_label, files) => {
    expect(run('npm run db:push:main -- 20261204010000_bog_lurker.sql', 'default', files)).toBe(NO_BACKUP);
    expect(NO_BACKUP).toContain('npm run db:backup');
  });

  // Purpose: in manual mode only db:push:main, typed on its own, may push: never the raw CLI or a push inside a longer line.
  it.each([
    'npx supabase db push --linked',
    'npx supabase db push --remote',
    'npx --yes supabase db push',
    'npx supabase db push --db-url postgres://x',
    'npm run db:push -- --db-url postgres://x',
    'npm run db:backup && npm run db:push',
    'cd x && npm run db:push',
    'SUPABASE_PROJECT_ID=x npm run db:push',
    "bash -c 'npm run db:push'",
    'npm run-script db:push',
    'npm exec supabase -- db push',
  ])('blocks %s', (command) => {
    expect(run(command, 'default')).toBe(NOT_ALONE);
  });
});

describe('the one-command push (npm run db:push:main)', () => {
  // Purpose: db:push:main runs the push from node, where this hook can't see it, so the hook judges the typed command:
  // it goes through only in manual mode, after a fresh backup, naming migration files (dungeon turn retro, finding 4).
  it.each([
    'npm run db:push:main -- 20261212100000_bog_lurker.sql',
    'npm run db:push:main -- 20261212100000_bog_lurker.sql 20261212110000_lantern_warden.sql --include-all',
    'npm.cmd run db:push:main -- supabase/migrations/20261212100000_bog_lurker.sql',
    'npm run db:push:main -- 20261212100000_bog_lurker.sql --include-all --accept-overlap=20261212100000_bog_lurker.sql:20261212110000_lantern_warden.sql',
  ])('lets %s through in default mode after a fresh backup', (command) => {
    expect(run(command, 'default')).toBeNull();
  });

  // Purpose: an accepted overlap pair is the one other option; a malformed one, or a pair alone, is not the push alone.
  it.each([
    'npm run db:push:main -- 20261212100000_bog_lurker.sql --accept-overlap=anything',
    'npm run db:push:main -- --accept-overlap=20261212100000_bog_lurker.sql:20261212110000_lantern_warden.sql',
  ])('blocks %s in default mode', (command) => {
    expect(run(command, 'default')).toBe(NOT_ALONE);
  });
  // Purpose: with an accepted pair the push stays held to manual mode.
  it('blocks the push with an accepted pair in auto mode', () => {
    expect(run('npm run db:push:main -- 20261212100000_bog_lurker.sql --accept-overlap=20261212100000_bog_lurker.sql:20261212110000_lantern_warden.sql', 'auto')).toBe(wrongMode('auto'));
  });

  // Purpose: in any other mode, or with no mode, it is blocked like the push itself.
  it.each(['auto', 'acceptEdits', 'bypassPermissions'])('blocks it in %s mode', (mode) => {
    expect(run('npm run db:push:main -- 20261212100000_bog_lurker.sql', mode)).toBe(wrongMode(mode));
  });
  // Purpose: the script run straight with node is a push too (review of #1220): blocked in every mode, and in manual
  // mode it must be typed as the npm script.
  it.each(['auto', 'acceptEdits', 'bypassPermissions'])('blocks node scripts/db-push-main.mjs in %s mode', (mode) => {
    expect(run('node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql', mode)).toBe(wrongMode(mode));
  });
  it('blocks node scripts/db-push-main.mjs with no mode and in manual mode', () => {
    expect(typed('node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql')).toBe(MESSAGE);
    expect(run('node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql', 'default')).toBe(NOT_ALONE);
    expect(run('node ./scripts/db-push-main.mjs', 'default')).toBe(NOT_ALONE);
  });

  // Purpose: a setting or a wrapper in front of node does not hide the run (second review of #1220).
  it.each([
    'SUPABASE_ACCESS_TOKEN=x node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'env node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'time node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'nohup node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'timeout 60 node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'npx tsx scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'node --check scripts/db-push-main.mjs',
    'sudo -E node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'command node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'exec node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'env -i node scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
    'npx --yes tsx scripts/db-push-main.mjs 20261212100000_bog_lurker.sql',
  ])('blocks %s in auto mode', (command) => {
    expect(run(command, 'auto')).toBe(wrongMode('auto'));
  });

  // Purpose: a command that only reads, tests or lints the script is no push, in any mode.
  it.each([
    'npx eslint scripts/db-push-main.mjs',
    'cat scripts/db-push-main.mjs',
    'npx vitest run scripts/db-push-main.test.mjs',
    'git add scripts/db-push-main.mjs',
    'grep -n node scripts/db-push-main.mjs',
    'timeout 60 npx vitest run scripts/db-push-main.test.mjs',
  ])(
    'lets %s through in auto mode',
    (command) => {
      expect(run(command, 'auto')).toBeNull();
    },
  );

  it('blocks it with no mode, and with no fresh backup', () => {
    expect(typed('npm run db:push:main -- 20261212100000_bog_lurker.sql')).toBe(MESSAGE);
    expect(run('npm run db:push:main -- 20261212100000_bog_lurker.sql', 'default', [])).toBe(NO_BACKUP);
  });

  // Purpose: in manual mode it is typed on its own, with migration files and --include-all only.
  it.each([
    'npm run db:push:main',
    'npm run db:push:main -- --include-all',
    'npm run db:push:main -- 20261212100000_bog_lurker.sql --db-url postgres://x',
    'npm run db:push:main -- notes.txt',
    'cd x && npm run db:push:main -- 20261212100000_bog_lurker.sql',
  ])('blocks %s', (command) => {
    expect(run(command, 'default')).toBe(NOT_ALONE);
  });
});

describe('the backup freshness check', () => {
  // Purpose: a backup counts only when both its files are there and it started at most 30 minutes ago.
  it('finds the newest full backup in the last 30 minutes', () => {
    expect(freshBackup(backupAt('20261204-0100'), NOW)).toBe('20261204-0100');
    expect(freshBackup(backupAt('20261204-0059'), NOW)).toBeNull();
    expect(freshBackup([...backupAt('20261204-0105'), ...backupAt('20261204-0120')], NOW)).toBe('20261204-0120');
    expect(freshBackup(['main-20261204-0120-structure.sql', ...backupAt('20261203-2300')], NOW)).toBeNull();
  });

  // Purpose: a backup stamped across midnight is read as a real date, not as digits.
  it('reads a stamp from the day before', () => {
    expect(freshBackup(backupAt('20261203-2345'), new Date('2026-12-04T00:10:00Z'))).toBe('20261203-2345');
  });

  // Purpose: a file stamped in the future (a wrong clock, or a name typed by hand) is not a backup.
  it('ignores a stamp more than a minute ahead of now', () => {
    expect(freshBackup(backupAt('20261204-0140'), NOW)).toBeNull();
  });

  // Purpose: other files in the folder, and names that only look like a backup, are not counted.
  it('ignores files that are not a backup', () => {
    expect(freshBackup(['notes.txt', 'test-20261204-0120-structure.sql', 'main-20261204-0120-data.sql.bak'], NOW)).toBeNull();
    expect(freshBackup(backupAt('20261399-0120'), NOW)).toBeNull();
  });
});
