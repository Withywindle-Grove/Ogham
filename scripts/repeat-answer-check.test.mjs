// Tests for scripts/repeat-answer-check.mjs (#2487). Purposes, as sentences:
// - Every function in supabase/migrations/ whose repeat gives back an earlier answer has its check, or is named with
//   the reason: this is the check a new function of this kind fails.
// - A repeat with no check in its branch is a problem, also when the function asks further down, and a check in an
//   `if` inside the branch counts.
// - Whose character it is does not count as a check by itself; the membership does. (The check reads names only: a
//   branch that names the GM's check too passes, so the review reads the rest.)
// - A repeat asked of a row (repeated_request) needs the check before it.
// - A function without its owner's rights, a trigger and a function that looks for no request are left alone.
// - Only the newest version of a function counts, and a name in the list that is not needed any more is a problem.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readMigrations } from './check-function-lineage.mjs';
import { problemOf, repeatProblems } from './repeat-answer-check.mjs';

const ASK = "if not private.is_gm(row_now.campaign_id) then raise exception 'No.' using errcode = '42501'; end if;";
const lamp = ({ branch = '', first = ASK, rights = 'security definer', gives = 'public.lamps' } = {}) =>
  `create function public.light_lamp(campaign uuid) returns ${gives} language plpgsql ${rights} set search_path = '' as $$
declare
  made uuid := private.made_by_request('lamps');
  row_now public.lamps;
begin
  if made is not null then
    select * into row_now from public.lamps l where l.id = made;
    ${branch}
    return row_now;
  end if;
  ${first}
  return row_now;
end;
$$;`;
const one = (sql, name = '20270101000000_lamps.sql') => ({ name, sql });

describe('the functions the migrations make (#2487)', () => {
  it('each asks who calls before it gives an earlier answer back, or is named with the reason', () => {
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations');
    expect(repeatProblems(readMigrations(dir))).toEqual([]);
  });
});

describe('what it reads as a check', () => {
  it('refuses a repeat with no check in its branch, although the function asks further down', () => {
    expect(repeatProblems([one(lamp())], {})).toEqual([expect.stringContaining('public.light_lamp (20270101000000_lamps.sql) gives back the row')]);
    expect(problemOf(lamp().replace('private.made_by_request', 'private.request_targets').replace('made is not null', 'cardinality(made) > 0'))).toContain('no check');
  });

  it('passes a repeat with the check in its branch, its own or a function that asks', () => {
    expect(repeatProblems([one(lamp({ branch: ASK }))], {})).toEqual([]);
    expect(problemOf(lamp({ branch: 'return private.camp_entry_again(made);' }))).toBeNull();
  });

  it('needs a refusal that asks who calls, in the branch or before it', () => {
    const same = "if row_now.campaign_id is distinct from campaign then raise exception 'No.' using errcode = '42501'; end if;";
    expect(problemOf(lamp({ branch: same }))).toContain('no check');
    expect(problemOf(lamp({ branch: same }).replace('begin\n', `begin\n  ${ASK}\n`))).toBeNull();
  });

  it('does not take whose character it is, alone, for a check; the membership is one', () => {
    const owner = (who) => `if not (${who}private.plays_character(row_now.actor_id)) then raise exception 'No.' using errcode = '42501'; end if;`;
    expect(problemOf(lamp({ branch: owner('') }))).toContain('no check');
    expect(problemOf(lamp({ branch: owner('private.is_member(row_now.campaign_id) and ') }))).toBeNull();
  });

  it('does not take a check written in a comment', () => {
    expect(repeatProblems([one(lamp({ branch: `-- ${ASK}` }))], {})).toHaveLength(1);
  });

  it('does not take a declared row of the members as the question who calls', () => {
    const gone = "if row_now.id is null then raise exception 'No.' using errcode = '42501'; end if;";
    expect(problemOf(lamp({ branch: gone }).replace('row_now public.lamps;', 'row_now public.lamps;\n  mine public.members;'))).toContain('no check');
  });

  it('reads an `if` in a quoted string as a word, so the branch still ends where it ends', () => {
    expect(problemOf(lamp({ branch: "raise notice 'Ask if the lamp is lit.';" }))).toContain('no check');
  });

  it('reads the owner’s rights after the body too', () => {
    const after = lamp({ rights: '' }).replace(/\$\$;$/, '$$$$ security definer;');
    expect(after).toMatch(/end;\n\$\$ security definer;$/);
    expect(repeatProblems([one(after)], {})).toHaveLength(1);
  });

  it('asks for the check before a repeat asked of a row', () => {
    const body = (before) => lamp().replace(/if made is not null[\s\S]*end if;\n {2}return/, `${before} if private.repeated_request('lamps', row_now.id) then return row_now; end if; return`).replace("made uuid := private.made_by_request('lamps');", '');
    expect(problemOf(body(ASK))).toBeNull();
    expect(problemOf(body(''))).toContain('before it asks who calls');
  });

  it('refuses a lookup in a shape it cannot read', () => {
    expect(problemOf(lamp().replace('made is not null', 'made is distinct from null'))).toContain('cannot read');
  });

  it('leaves alone a function without its owner’s rights, a trigger and one that looks for no request', () => {
    expect(problemOf(lamp({ rights: 'security invoker' }))).toBeNull();
    expect(problemOf(lamp({ gives: 'trigger' }))).toBeNull();
    expect(problemOf(lamp().replace("private.made_by_request('lamps')", 'null'))).toBeNull();
  });
});

describe('versions and the list', () => {
  it('reads the newest version only', () => {
    const later = one(lamp({ branch: ASK }).replace('create function', 'create or replace function'), '20270102000000_lamps_again.sql');
    expect(repeatProblems([later, one(lamp())], {})).toEqual([]);
    expect(repeatProblems([one(lamp({ branch: ASK })), { ...later, sql: lamp() }], {})).toHaveLength(1);
  });

  it('passes a function the list names, and refuses a name the list does not need', () => {
    expect(repeatProblems([one(lamp())], { 'public.light_lamp': 'why' })).toEqual([]);
    expect(repeatProblems([one(lamp({ branch: ASK }))], { 'public.light_lamp': 'why' })).toEqual([expect.stringContaining('asks by itself now')]);
    expect(repeatProblems([], { 'public.light_lamp': 'why' })).toEqual([expect.stringContaining('no migration makes')]);
  });
});
