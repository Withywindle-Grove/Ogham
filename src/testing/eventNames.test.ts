// The event-name rule of supabase/tests/commands.test.ts ("the app and the database agree"), checked in `npm run check`
// with no database (#1419, after #959 went red only on CI). Purpose, as a sentence: every command a permission case
// lets through and that changes something is logged under its own name, or is on the unlogged list.
//
// The database names a line after the command only when the command is in public.logged_commands, which
// supabase/tests/m3-health.test.ts keeps equal to the commands whose log level isn't 'none'; anything else is named
// after its table ("assets.insert"). The fake database names every tagged write after its tag, so running the cases on
// it would not show this: the rule is read from the registry instead. Left to the database test on CI: a logged command
// whose tables write no line ("no event was written"), a database function that sets another name
// (grimoire.event_type), a GM-only command a player runs, and log_change's own carve-out for library.delete.
import { describe, expect, it } from 'vitest';
import { createAppRegistry } from '../app/commandRegistry.ts';
import type { LogLevel } from '../core/eventTags.ts';
import { permissionCases, UNLOGGED_COMMANDS, type PermissionCase } from './permissionCases.ts';

type CaseShape = Pick<PermissionCase, 'commandName' | 'allowed' | 'changesNothing'>;

/** What the database test would trip on, one line per command, in words. */
function eventNameFaults(logLevel: (name: string) => LogLevel | 'none' | undefined, cases: readonly CaseShape[], unlogged: ReadonlySet<string>): string[] {
  const faults = new Set<string>();
  for (const c of cases) {
    if (!c.allowed || c.changesNothing || unlogged.has(c.commandName)) continue;
    const level = logLevel(c.commandName);
    if (level === undefined) faults.add(`${c.commandName} has a case but isn't a registered command.`);
    else if (level === 'none')
      faults.add(
        `${c.commandName} logs nothing, so the database names its lines after their tables; give it a log level and its public.logged_commands row, or add it to UNLOGGED_COMMANDS with the reason.`,
      );
  }
  for (const name of unlogged) if (logLevel(name) === undefined) faults.add(`${name} is on UNLOGGED_COMMANDS but isn't a registered command.`);
  return [...faults];
}

describe('the event-name rule, on invented commands', () => {
  const levels: Record<string, LogLevel | 'none'> = { 'chest.open': 'simple', 'chest.peek': 'none' };
  const logLevel = (name: string) => levels[name];

  it('finds a command that logs nothing and is not on the unlogged list', () => {
    const cases = [{ commandName: 'chest.peek', allowed: true }];
    expect(eventNameFaults(logLevel, cases, new Set())).toEqual([
      'chest.peek logs nothing, so the database names its lines after their tables; give it a log level and its public.logged_commands row, or add it to UNLOGGED_COMMANDS with the reason.',
    ]);
  });

  it('passes the same command once it is on the unlogged list, and a logged one as it is', () => {
    const cases = [
      { commandName: 'chest.peek', allowed: true },
      { commandName: 'chest.open', allowed: true },
    ];
    expect(eventNameFaults(logLevel, cases, new Set(['chest.peek']))).toEqual([]);
  });

  it('skips a refused case and one that changes nothing, as the database test does', () => {
    const cases = [
      { commandName: 'chest.peek', allowed: false },
      { commandName: 'chest.peek', allowed: true, changesNothing: true },
    ];
    expect(eventNameFaults(logLevel, cases, new Set())).toEqual([]);
  });

  it('finds a stale entry on the unlogged list and a case whose command is not registered', () => {
    const cases = [{ commandName: 'chest.smash', allowed: true }];
    expect(eventNameFaults(logLevel, cases, new Set(['chest.lock']))).toEqual([
      "chest.smash has a case but isn't a registered command.",
      "chest.lock is on UNLOGGED_COMMANDS but isn't a registered command.",
    ]);
  });
});

describe("the app's commands", () => {
  it('every allowed case that changes something is logged under its own name, or its command is on the unlogged list', () => {
    const registry = createAppRegistry();
    expect(eventNameFaults((name) => registry.logLevel(name), permissionCases, UNLOGGED_COMMANDS)).toEqual([]);
  });
});
