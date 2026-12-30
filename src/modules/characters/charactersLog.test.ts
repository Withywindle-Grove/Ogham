// The characters module's log lines (LW9, #1524; spec log-words-rest, "LW6 to LW11"): one check for each sentence of
// the character, sheet, field and creation cases that no test read before the move, written as each read at the
// ticket's base (core's describeEntry), so the move is proved word for word. Read through the module's registration,
// as the app reads them. Invented names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../core/commands.ts';
import { describeEntry, groupEntries, type LogEvent, type LogNames } from '../../core/events.ts';
import { registerCharacters } from './index.ts';

const registry = createRegistry();
registerCharacters(registry);

const names: LogNames = {
  me: 'user-sam',
  people: new Map([
    ['user-sam', 'Sam'],
    ['user-priya', 'Priya'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map(),
  fields: new Map([['field-might', 'Might']]),
  packs: new Map(),
  items: new Map(),
  places: new Map(),
  spells: new Map([['mire-lamp', 'Mire lamp']]),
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
    targetTable: 'actors',
    targetId: 'actor-wren',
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
const play = { targetTable: 'character_play' };

describe('the character lines no test read before LW9', () => {
  // Purpose: a write that changed neither HP nor bonus HP (an empty change) still names HP.
  it('an HP line with neither figure names HP', () => {
    expect(say(event('character.setHp', { before: {}, after: {} }))).toBe('Priya set Wren’s HP.');
  });

  // Purpose: one spell prepared reads "1 spell", never "1 spells".
  it('one spell prepared', () => {
    expect(say(event('character.prepare', { ...play, after: { prepared: [{ spell: 'a', level: 1 }] } }))).toBe('Priya prepared 1 spell for Wren.');
  });

  // Purpose: a cast whose count changed under no level and spell reads "a spell".
  it('a cast with no spell to name', () => {
    expect(say(event('character.castSpell', { ...play, before: { spells_cast: {} }, after: { spells_cast: { odd: 1 } } }))).toBe('Priya cast a spell for Wren.');
  });

  // Purpose: a spell unpinned reads as taken from At hand; a spell the reader's screen doesn't know and a trait with no
  // name read "a spell" and "a trait".
  it('a spell unpinned from At hand, and pins with no name to read', () => {
    expect(say(event('character.pin', { ...play, before: { pins: [{ kind: 'spell', key: 'mire-lamp' }] }, after: { pins: [] } }))).toBe('Priya unpinned Mire lamp from Wren’s At hand.');
    expect(say(event('character.pin', { ...play, before: { pins: [] }, after: { pins: [{ kind: 'spell', key: 'fog-ring' }] } }))).toBe('Priya pinned a spell to At hand for Wren.');
    expect(say(event('character.pin', { ...play, before: { pins: [] }, after: { pins: [{ kind: 'trait', key: '' }] } }))).toBe('Priya pinned a trait for Wren.');
  });

  // Purpose (#1824): a skill, a detail and a section of Reference read by what they are, never by their code or id; a
  // swap names both pins only when both have a name.
  it('pins of the kinds that have no name in the log', () => {
    const [skill, detail, rule] = [{ kind: 'skill', key: 'reed-climbing' }, { kind: 'detail', key: 'languages' }, { kind: 'reference', key: 'pack-fen:rm-years' }];
    const pinned = (pin: unknown) => say(event('character.pin', { ...play, before: { pins: [] }, after: { pins: [pin] } }));
    expect([pinned(skill), pinned(detail), pinned(rule)]).toEqual(['Priya pinned a skill for Wren.', 'Priya pinned a detail for Wren.', 'Priya pinned a rule for Wren.']);
    expect(say(event('character.pin', { ...play, before: { pins: [rule] }, after: { pins: [] } }))).toBe('Priya unpinned a rule for Wren.');
    const moved = (before: unknown[], after: unknown[]) => say(event('character.movePin', { ...play, before: { pins: before }, after: { pins: after } }));
    expect(moved([detail, rule, skill], [skill, detail, rule])).toBe('Priya moved a skill up in Wren’s pins.');
    expect(moved([detail, skill], [skill, detail])).toBe('Priya changed the order of Wren’s pins.');
    const [lamp, eyes] = [{ kind: 'spell', key: 'mire-lamp' }, { kind: 'trait', key: 'Night eyes' }];
    expect(moved([lamp, eyes], [eyes, lamp])).toBe('Priya swapped Night eyes and Mire lamp in Wren’s pins.');
  });

  // Purpose: a change to the pins' order that is neither one far move nor a swap names no pin.
  it('pins reordered in more than one place', () => {
    const four = [{ kind: 'trait', key: 'Night eyes' }, { kind: 'trait', key: 'Fen sight' }, { kind: 'trait', key: 'Horn charge' }, { kind: 'trait', key: 'Reed step' }];
    expect(say(event('character.movePin', { ...play, before: { pins: four }, after: { pins: [four[1], four[0], four[3], four[2]] } }))).toBe('Priya changed the order of Wren’s pins.');
  });

  // Purpose: an AC set by hand cleared when none was set says no "was".
  it('an AC cleared with none set', () => {
    expect(say(event('character.setAc', { ...play, before: { ac_override: null }, after: { ac_override: null } }))).toBe('Priya cleared Wren’s AC set by hand.');
  });

  // Purpose: a use given back reads as given back; with no count changed it reads "an ability".
  it('a use of an ability given back', () => {
    expect(say(event('character.useAbility', { ...play, before: { uses_spent: { 'Fen sense': 1 } }, after: { uses_spent: { 'Fen sense': 0 } } }))).toBe('Priya gave back a use of Wren’s Fen sense.');
    expect(say(event('character.useAbility', { ...play, before: { uses_spent: {} }, after: { uses_spent: {} } }))).toBe('Priya gave back a use of Wren’s an ability.');
  });

  // Purpose: a turning's line reads the same whether the app rolled it (before #2133: the roll was only in the toast,
  // never in the Log) or the player rolled at the table, and a turning with no limit counts on past any number.
  it('a turning of the undead, an old line and a new one', () => {
    expect(say(event('character.useAbility', { ...play, before: { uses_spent: {} }, after: { uses_spent: { 'Send back the restless': 1 } } }))).toBe('Priya used Wren’s Send back the restless.');
    expect(say(event('character.useAbility', { ...play, before: { uses_spent: { 'Send back the restless': 41 } }, after: { uses_spent: { 'Send back the restless': 42 } } }))).toBe('Priya used Wren’s Send back the restless.');
  });

  // Purpose: a character sent and approved at once (no review) reads as made and joined.
  it('a character sent that joined the party at once', () => {
    expect(say(event('character.send', { before: { approval: 'draft' }, after: { approval: 'approved' } }))).toBe('Priya made Wren, who joined the party.');
  });

  // Purpose: a redo that moved neither race nor class reads as a change of scores.
  it('a redo of the scores', () => {
    expect(say(event('creation.redo', { before: { scores: { a: 9 } }, after: { scores: { a: 12 } } }))).toBe('Priya changed Wren’s scores.');
  });

  // Purpose: a finds-seen line for a character the reader's names don't carry reads "A character".
  it('finds seen by a character not known', () => {
    expect(say(event('character.seenFinds', { targetTable: 'finds_seen', targetId: 'seen-1', after: { actor_id: 'actor-gone' } }))).toBe('A character saw the new finds.');
  });

  // Purpose: an ask with no figure before it reads "from nothing".
  it('a sheet change asked from no figure', () => {
    expect(say(event('sheet.requestChange', { targetTable: 'sheet_changes', targetId: 'change-1', after: { actor_id: 'actor-wren', label: 'Muscle', to_value: 12, status: 'waiting' } }))).toBe(
      'Priya asked the GM to change Wren’s Muscle from nothing to 12.',
    );
  });

  // Purpose: a field shown again, a field changed otherwise, and one field from a sheet layout.
  it('fields shown, changed, and one from a layout', () => {
    const field = { targetTable: 'field_definitions', targetId: 'field-might' };
    expect(say(event('field.update', { ...field, before: { hidden: true }, after: { hidden: false } }))).toBe('Priya showed the field Might.');
    expect(say(event('field.update', { ...field, before: { label: 'Might' }, after: { label: 'Brawn' } }))).toBe('Priya changed the field Brawn.');
    expect(say(event('field.useLayout', { ...field, targetId: 'field-oath', after: { label: 'Oath' } }))).toBe('Priya added a field from a sheet layout.');
  });

  // Purpose: a layout whose only news is that HP is asked adds no field, and the log doesn't say "0 fields" (#2572).
  it('a layout that only asks for hit points', () => {
    const asks = { targetTable: 'campaigns', targetId: 'camp', before: { settings: {} }, after: { settings: { hpRequired: true } } };
    expect(say(event('field.useLayout', asks))).toBe('Priya set character creation to ask for hit points.');
  });
});
