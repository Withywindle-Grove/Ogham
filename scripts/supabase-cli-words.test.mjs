// The Supabase CLI's old words (#547). CLI 4 removes `--linked` and the two `enable_signup` lines below; CLI 3.4.0 warns.
// Purposes:
//   1. No npm script and no file in scripts/ still starts the CLI with `--linked`, so CLI 4 breaks no push, dump or dry run.
//   2. Each command that reaches MAIN names it with a bare `--remote`, and an option or nothing follows that word: CLI
//      3.4.0 reads a plain word after `--remote` as a branch or a project, so it would leave the linked project.
//   3. supabase/config.toml turns the email and phone providers on and off with `enabled`; the sign-up line of [auth]
//      itself is not an old word and stays.
//   4. The deny list in .claude/settings.json refuses a typed push in both spellings, also after another option.
// The guard's own test (guard-db-push.test.mjs) has both spellings too. No test here starts the CLI.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRY_RUN_COMMAND, dryRunCommand } from './db-dry-run-lib.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const npmScripts = JSON.parse(read('package.json')).scripts;
const backup = read('scripts/db-backup.mjs');
const push = read('scripts/db-push-main.mjs');

/** The lines of one table of a TOML text, its comments left out. */
function table(toml, name) {
  const lines = toml.split('\n');
  const start = lines.indexOf(`[${name}]`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('['));
  return (end < 0 ? rest : rest.slice(0, end)).filter((line) => /^\w/.test(line));
}

describe('the Supabase CLI’s words', () => {
  it('starts no command with --linked', () => {
    const old = Object.entries(npmScripts).filter(([, command]) => command.includes('--linked')).map(([name]) => name);
    const files = readdirSync(new URL('.', import.meta.url)).filter((name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'));
    expect(files).toContain('db-backup.mjs');
    // A comment may still name the old word, to say what it was.
    const code = (name) => read(`scripts/${name}`).split('\n').filter((line) => !/^\s*(?:\/\/|\/?\*)/.test(line));
    expect([...old, ...files.filter((name) => code(name).some((line) => line.includes('--linked')))]).toEqual([]);
  });

  it('names the linked project with a bare --remote, an option or nothing after it', () => {
    const dump = /execSync\(`(npx supabase db dump [^`]*)`/.exec(backup)?.[1];
    const commands = {
      'db:push': npmScripts['db:push'],
      'db:types': npmScripts['db:types'],
      'db:dry-run': DRY_RUN_COMMAND,
      'db:dry-run --include-all': dryRunCommand(['--include-all']),
      'db:backup': dump,
    };
    for (const [name, command] of Object.entries(commands)) expect(command, name).toMatch(/^(?:npx )?supabase .* --remote(?: --|$)/);
    expect(push).toContain("['npx', 'supabase', 'db', 'advisors', '--remote', '--output-format', 'json']");
    expect(push).toContain("['npx', 'supabase', 'migration', 'list', '--remote']");
  });

  it('sets the email and phone providers with enabled, and keeps the sign-up line of [auth]', () => {
    const toml = read('supabase/config.toml');
    expect(table(toml, 'auth.email')).toContain('enabled = true');
    expect(table(toml, 'auth.sms')).toContain('enabled = false');
    expect([...table(toml, 'auth.email'), ...table(toml, 'auth.sms')].filter((line) => line.startsWith('enable_signup'))).toEqual([]);
    expect(table(toml, 'auth')).toContain('enable_signup = true');
  });
});

describe('the deny list', () => {
  const { deny } = JSON.parse(read('.claude/settings.json')).permissions;
  /** True when a deny line of that tool matches the command: `*` stands for any text, as Claude Code reads it. */
  const denied = (tool, command) =>
    deny
      .filter((line) => line.startsWith(`${tool}(`) && line.endsWith(')'))
      .map((line) => line.slice(tool.length + 1, -1).split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*'))
      .some((pattern) => new RegExp(`^${pattern}$`, 's').test(command));

  it.each(['--linked', '--remote'])('refuses a typed push with %s', (word) => {
    for (const tool of ['Bash', 'PowerShell']) {
      for (const cli of ['supabase', 'npx supabase', 'npx.cmd supabase']) {
        expect(denied(tool, `${cli} db push ${word}`), `${tool}: ${cli}`).toBe(true);
        expect(denied(tool, `${cli} db push --include-all ${word}`), `${tool}: ${cli}, after an option`).toBe(true);
      }
    }
    expect(denied('Bash', `npx supabase db advisors ${word}`)).toBe(false);
  });
});
