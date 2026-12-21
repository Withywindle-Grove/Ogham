// The library module's log lines (LW10, #1525; spec log-words-rest, "LW6 to LW11"): one check for each sentence of
// the setting rules, homebrew and call cases that no test read before the move, written as each read at the ticket's
// base (core's describeEntry), so the move is proved word for word. Read through the module's registration, as the
// app reads them. Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerLibrary } from './index.ts';

const registry = createRegistry();
registerLibrary(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
  ]),
  characters: new Map(),
  companies: new Map(),
  fields: new Map(),
  packs: new Map([
    ['link-river', 'River Rules'],
    ['link-reed', 'Reed Zine'],
  ]),
  items: new Map(),
  places: new Map(),
};

let seq = 0;
function event(type: string, extra: Partial<LogEvent> = {}): LogEvent {
  seq += 1;
  return {
    id: `event-${seq}`,
    seq,
    type,
    level: 'simple',
    actorUserId: 'user-priya',
    targetTable: 'campaign_packs',
    targetId: 'link-river',
    before: null,
    after: null,
    fiat: false,
    reason: null,
    revertsEventId: null,
    requestId: `request-${seq}`,
    createdAt: '2026-10-20T18:30:00Z',
    ...extra,
  };
}
const say = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, names, registry);

describe('setting rules updated', () => {
  // Purpose: an Update that names no version says the pack and the counts alone.
  it('with no versions, names the pack and the counts', () => {
    expect(say(event('library.update', { after: { pack_name: 'River Rules', added: [], changed: [], removed: [] } }))).toBe(
      'Setting rules updated: River Rules (0 changed, 0 removed).',
    );
  });

  // Purpose: a version not known reads "?", and entries added are counted first.
  it('a missing version reads “?”, and the entries added are counted', () => {
    expect(say(event('library.update', { after: { pack_name: 'River Rules', to_version: '2', added: ['Bog lurker', 'Reed boat'], changed: [], removed: ['Old ford'] } }))).toBe(
      'Setting rules updated: River Rules ? → 2 (2 added, 0 changed, 1 removed).',
    );
  });

  // Purpose: an Update the GM reads in two parts (the players' and the GM's own) counts the entries of both.
  it('counts the entries of every part of the Update this person reads', () => {
    expect(
      say(
        event('library.update', { after: { pack_name: 'River Rules', from_version: '1', to_version: '2', added: [], changed: ['Reed boat'], removed: [] }, requestId: 'req-u' }),
        event('library.update', { level: 'verbose', after: { changed: ['Bog lurker · lair', 'Old ford'], removed: ['Sunken bell'] }, requestId: 'req-u' }),
      ),
    ).toBe('Setting rules updated: River Rules 1 → 2 (3 changed, 1 removed).');
  });
});

describe('optional rules changed', () => {
  // Purpose: one pack's choices and a new load method read as one line naming both.
  it('one pack and the load method', () => {
    expect(
      say(
        event('rules.setOptions', { before: { pack_name: 'River Rules', option_choices: {} }, after: { pack_name: 'River Rules', option_choices: { a: 'b' } }, requestId: 'req-1' }),
        event('rules.setOptions', { targetTable: 'campaigns', targetId: 'campaign-1', before: { settings: { encumbrance: { mode: 'none' } } }, after: { settings: { encumbrance: { mode: 'slot' } } }, requestId: 'req-1' }),
      ),
    ).toBe('Priya changed the optional rules of River Rules; the load method is now Slots.');
  });

  // Purpose: three packs are named "a, b and c", a link with no name of its own reads the names' map, and a settings
  // write that leaves the load method as it was says nothing of it.
  it('three packs, one named from the names, and the load method unchanged', () => {
    expect(
      say(
        event('rules.setOptions', { before: { option_choices: {} }, after: { option_choices: { a: 'b' } }, requestId: 'req-2' }),
        event('rules.setOptions', { targetId: 'link-reed', before: { pack_name: 'Reed Zine', option_choices: {} }, after: { pack_name: 'Reed Zine', option_choices: { c: 'd' } }, requestId: 'req-2' }),
        event('rules.setOptions', { targetId: 'link-fen', before: { pack_name: 'Fenland Ways', option_choices: {} }, after: { pack_name: 'Fenland Ways', option_choices: { e: 'f' } }, requestId: 'req-2' }),
        event('rules.setOptions', { targetTable: 'campaigns', targetId: 'campaign-1', before: { settings: { encumbrance: { mode: 'slot' } } }, after: { settings: { encumbrance: { mode: 'slot' } } }, requestId: 'req-2' }),
      ),
    ).toBe('Priya changed the optional rules of River Rules, Reed Zine and Fenland Ways.');
  });
});

describe('an entry preferred', () => {
  // Purpose: a change of the GM's exceptions that neither adds nor removes one names "an entry".
  it('with no exception added or removed, names “an entry”', () => {
    expect(say(event('rules.prefer', { before: { overrides: { 'class:warden': 'Lantern Warden' } }, after: { overrides: { 'class:warden': 'Lantern Warden' } } }))).toBe(
      'Priya let the order of the setting rules decide an entry again.',
    );
  });
});
