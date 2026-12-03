// Tests for the Claude Code hook that stops a typed database push (scripts/guard-db-push.mjs).
import { describe, expect, it } from 'vitest';
import { decide, MESSAGE } from './guard-db-push.mjs';

const typed = (command) => decide({ tool_name: 'Bash', tool_input: { command } });

describe('the database push guard', () => {
  it.each([
    'supabase db push',
    'npx supabase db push',
    'npx supabase db push --linked',
    'npx.cmd supabase db push --include-all --linked',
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

  it.each([
    'npm run db:push:test',
    'npm run db:push:test -- --yes',
    'npm run db:dry-run',
    'npx supabase db advisors --linked',
    'git push origin supabase-db',
    'grep -rn "supabase db push" docs',
    "rg 'npm run db:push' docs",
    'grep -n db:push package.json',
    'git commit -m "Claude never types npx supabase db push; npm run db:push is Francis\'s"',
    'npm test # not npx supabase db push',
  ])('lets %s through', (command) => {
    expect(typed(command)).toBeNull();
  });

  it('lets a call without a command through', () => {
    expect(decide({})).toBeNull();
    expect(decide({ tool_input: { file_path: 'a' } })).toBeNull();
  });
});
