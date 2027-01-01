// The characters module's lines (HP, magic, pins, forms, AC, approving and editing, sheet changes, fields), moved from
// src/core/events.test.ts with their cases (LW9, #1524) and read through the module's registration. Unchanged in
// what they check. Invented names only (hard rule 2).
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
    ['user-jo', 'Jo'],
  ]),
  characters: new Map([
    ['actor-wren', 'Wren'],
    ['actor-ash', 'Ash'],
  ]),
  companies: new Map([['company-reed', 'The Reed Cutters']]),
  fields: new Map([['field-might', 'Might']]),
  packs: new Map([['link-river', 'River Rules']]),
  items: new Map([['line-lantern', 'Hooded lantern'], ['line-sack', 'Sack']]),
  places: new Map([['place-stash', 'Party stash']]),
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

describe('character lines in plain words', () => {
  it('HP changes say the new value and the old one, and "You" for the person reading', () => {
    expect(say(event('character.setHp', { actorUserId: 'user-sam', before: { hp_current: 11 }, after: { hp_current: 9 } }))).toBe(
      "You set Wren’s HP to 9 (was 11).",
    );
    expect(say(event('character.setHp', { before: { hp_current: null }, after: { hp_current: 13 } }))).toBe(
      "Priya set Wren’s HP to 13 (was full).",
    );
  });

  // Purpose (pp-32): HP and temporary HP changed in one write read as one line; a blow the bonus took whole names only the
  // bonus (the log keeps only what changed); a grant names the amount, its source and what it replaced. A blow the bonus
  // took ends with the split, as the toast's second line says it (pp-33, page 66 R7; a comma, never a middle dot).
  it('temporary hit points: the HP write with what is left, points added by hand, and a grant', () => {
    // Added by hand (#2380): the amount, and never the source the database keeps for it.
    expect(say(event('character.setHp', { before: { hp_current: 8, bonus_hp: null, bonus_hp_source: null }, after: { hp_current: 9, bonus_hp: 2, bonus_hp_source: { name: 'by hand' } } }))).toBe(
      'Priya set Wren’s HP to 9 (was 8) and temporary HP to 2 (was 0).',
    );
    expect(say(event('character.setHp', { before: { hp_current: 8, bonus_hp: 3 }, after: { hp_current: 6, bonus_hp: null } }))).toBe(
      'Priya set Wren’s HP to 6 (was 8) and temporary HP to 0 (was 3): 3 from temporary HP, 2 from HP.',
    );
    expect(say(event('character.setHp', { before: { bonus_hp: 4 }, after: { bonus_hp: 2 } }))).toBe('Priya set Wren’s temporary HP to 2 (was 4): 2 from temporary HP, 0 from HP.');
    // A write that raises them is no blow: no split.
    expect(say(event('character.setHp', { before: { bonus_hp: 2 }, after: { bonus_hp: 4 } }))).toBe('Priya set Wren’s temporary HP to 4 (was 2).');
    expect(say(event('character.grantBonusHp', { before: { bonus_hp: null, bonus_hp_source: null, bonus_hp_until_rest: false }, after: { bonus_hp: 4, bonus_hp_source: { id: 'reed-luck', name: 'Reed luck' }, bonus_hp_until_rest: true } }))).toBe(
      'Priya gave Wren 4 temporary HP from Reed luck.',
    );
    expect(say(event('character.grantBonusHp', { before: { bonus_hp: 1 }, after: { bonus_hp: 5 } }))).toBe('Priya gave Wren 5 temporary HP (was 1).');
    // Added to what another source gave (#2380): what this one gave, then the sum.
    const parts = [{ id: 'reed-luck', name: 'Reed luck', amount: 4 }, { name: 'by hand', amount: 3 }];
    expect(say(event('character.grantBonusHp', { before: { bonus_hp: 3, bonus_hp_source: { name: 'by hand' } }, after: { bonus_hp: 7, bonus_hp_source: { id: 'reed-luck', name: 'Reed luck', parts } } }))).toBe(
      'Priya gave Wren 4 temporary HP from Reed luck, 7 in all (was 3).',
    );
  });

  // Purpose (eq-8): a form switch names the form, and the gear the switch took off in the same change (the request's
  // inventory events), by name when the log kept it, else by count; clearing the switch reads "the first form".
  it('a form switch names the form and what came off with it', () => {
    const play = { targetTable: 'character_play', requestId: 'req-form' };
    expect(say(event('character.setForm', { ...play, before: { form_id: null }, after: { form_id: 'dusk-phase', form_name: 'Dusk phase' } }))).toBe('Priya switched Wren to Dusk phase.');
    expect(
      say(
        event('character.setForm', { ...play, seq: 1, before: { form_id: null }, after: { form_id: 'dusk-phase', form_name: 'Dusk phase' } }),
        event('character.setForm', { ...play, seq: 2, targetTable: 'inventory_lines', targetId: 'line-1', before: { equipped: true, name: 'Iron coat' }, after: { equipped: false, name: 'Iron coat' } }),
        event('character.setForm', { ...play, seq: 3, targetTable: 'inventory_lines', targetId: 'line-2', before: { equipped: true, name: 'Reed shield' }, after: { equipped: false, name: 'Reed shield' } }),
      ),
    ).toBe('Priya switched Wren to Dusk phase (Iron coat and Reed shield came off and are carried).');
    expect(
      say(
        event('character.setForm', { ...play, seq: 1, before: { form_id: null }, after: { form_id: 'dusk-phase', form_name: 'Dusk phase' } }),
        event('character.setForm', { ...play, seq: 2, targetTable: 'inventory_lines', targetId: 'line-1', before: { equipped: true }, after: { equipped: false } }),
      ),
    ).toBe('Priya switched Wren to Dusk phase (1 item came off and is carried).');
    expect(say(event('character.setForm', { ...play, before: { form_id: 'dusk-phase', form_name: 'Dusk phase' }, after: { form_id: null, form_name: null } }))).toBe('Priya switched Wren to the first form.');
  });

  // Purpose (#1990): the gear comes off before the form is saved, so the request's first event is an item's: the line
  // still names the character and the form. A switch that stopped before its form was saved says only what came off.
  it('a form switch whose gear came off first reads the same, and one that stopped says what came off', () => {
    const coat = event('character.setForm', { requestId: 'req-first', targetTable: 'inventory_lines', targetId: 'line-1', before: { equipped: true, name: 'Iron coat' }, after: { equipped: false, name: 'Iron coat' } });
    const form = event('character.setForm', { requestId: 'req-first', targetTable: 'character_play', before: { form_id: null }, after: { form_id: 'dusk-phase', form_name: 'Dusk phase' } });
    expect(say(coat, form)).toBe('Priya switched Wren to Dusk phase (Iron coat came off and is carried).');
    expect(say(coat)).toBe('Priya took off Iron coat.');
  });

  it('an AC set by hand says the number, and clearing it says what it was (ruled 2026-10-29)', () => {
    const play = { targetTable: 'character_play' };
    expect(say(event('character.setAc', { ...play, before: { ac_override: null }, after: { ac_override: -2 } }))).toBe("Priya set Wren’s AC to −2 by hand.");
    expect(say(event('character.setAc', { ...play, before: { ac_override: 14 }, after: { ac_override: null } }))).toBe("Priya cleared Wren’s AC set by hand (was 14).");
    expect(say(event('character.setAc', { ...play, before: null, after: { ac_override: 0 } }))).toBe("Priya set Wren’s AC to 0 by hand.");
  });

  // Purpose (#2386): a cast is named by the way it was cast, whether the way was chosen at the cast (the line's mark) or
  // memorised (the key's "~"); a pack with no reversed name gives "<name>, reversed"; a reader without the spell's name
  // reads its level alone, with no word of the way; a line without the mark reads as before.
  it('magic: a cast the reversed way is named by the reversed name, and its give-back too', () => {
    const play = { targetTable: 'character_play' };
    const known: LogNames = { ...names, spells: new Map([['lantern-glow', 'Lantern glow'], ['fog-ring', 'Fog ring']]), reversedSpells: new Map([['lantern-glow', 'Lantern gloom']]) };
    const line = (key: string, reason: string | null, back = false) =>
      event(back ? 'character.uncastSpell' : 'character.castSpell', { ...play, reason, before: { spells_cast: back ? { [key]: 1 } : {} }, after: { spells_cast: back ? {} : { [key]: 1 } } });
    const read = (with_: LogNames, ...args: Parameters<typeof line>) => describeEntry(groupEntries([line(...args)])[0]!, with_, registry);
    expect(read(known, '1:lantern-glow', 'way:reversed')).toBe('Priya cast Lantern gloom for Wren.');
    expect(read(known, '~1:lantern-glow', null)).toBe('Priya cast Lantern gloom for Wren.');
    expect(read(known, '~1:lantern-glow', null, true)).toBe('Priya took back a cast of Lantern gloom for Wren.');
    expect(read(known, '1:fog-ring', 'way:reversed')).toBe('Priya cast Fog ring, reversed, for Wren.');
    expect(read(known, '1:lantern-glow', null)).toBe('Priya cast Lantern glow for Wren.');
    expect(read(names, '1:lantern-glow', 'way:reversed')).toBe('Priya cast a level 1 spell for Wren.');
    expect(read(names, '~1:lantern-glow', null)).toBe('Priya cast a level 1 spell for Wren.');
    // A GM's ruling may carry any words as its reason: only the mark itself says the way.
    expect(read(known, '1:lantern-glow', 'Cast in reverse, by the old way')).toBe('Priya cast Lantern glow for Wren.');
  });

  // Purpose: the magic state's log lines (dec-8 piece A) say what was chosen for the next rest, which spell was cast or
  // given back (by name when the reader's screen knows it, by level when not), and that the GM changed the spells.
  it("magic: choosing for the next rest, Same as yesterday, a cast, its Undo and the GM's change each say what happened", () => {
    const play = { targetTable: 'character_play' };
    const withSpells: LogNames = { ...names, spells: new Map([['mire-lamp', 'Mire lamp']]) };
    const sayS = (...events: LogEvent[]) => describeEntry(groupEntries(events)[0]!, withSpells, registry);
    expect(say(event('character.chooseSpells', { ...play, before: { chosen: null }, after: { chosen: [{ spell: 'a', level: 1 }, { spell: 'b', level: 1 }] } }))).toBe(
      "Priya chose 2 spells for Wren’s next rest.",
    );
    expect(say(event('character.chooseSpells', { ...play, before: { chosen: [] }, after: { chosen: null } }))).toBe("Priya cleared Wren’s spells chosen for the next rest.");
    // The log says which it was (fsr-10): a choice made while the first spells are open became ready, and says so;
    // on a new row too; a clear that made the row is still a clear.
    expect(say(event('character.chooseSpells', { ...play, before: { prepared: [] }, after: { prepared: [{ spell: 'a', level: 1 }, { spell: 'b', level: 1 }] } }))).toBe(
      'Priya chose 2 spells for Wren, ready at once.',
    );
    expect(say(event('character.chooseSpells', { ...play, before: null, after: { prepared: [{ spell: 'a', level: 1 }], chosen: null } }))).toBe('Priya chose 1 spell for Wren, ready at once.');
    expect(say(event('character.chooseSpells', { ...play, before: null, after: { prepared: [], chosen: null } }))).toBe("Priya cleared Wren’s spells chosen for the next rest.");
    // Taking out the last ready spell while they are open empties the list: the line says so, never "chose 0 spells".
    expect(say(event('character.chooseSpells', { ...play, before: { prepared: [{ spell: 'a', level: 1 }] }, after: { prepared: [] } }))).toBe(
      'Priya left Wren with no spells ready.',
    );
    expect(say(event('character.sameAsYesterday', { ...play, before: { chosen: null }, after: { chosen: [] } }))).toBe("Priya chose the same spells as yesterday for Wren’s next rest.");
    expect(sayS(event('character.castSpell', { ...play, before: { spells_cast: {} }, after: { spells_cast: { '1:mire-lamp': 1 } } }))).toBe('Priya cast Mire lamp for Wren.');
    expect(say(event('character.castSpell', { ...play, before: { spells_cast: { '2:fog-ring': 1 } }, after: { spells_cast: { '2:fog-ring': 2 } } }))).toBe('Priya cast a level 2 spell for Wren.');
    expect(sayS(event('character.uncastSpell', { ...play, before: { spells_cast: { '1:mire-lamp': 1 } }, after: { spells_cast: {} } }))).toBe('Priya took back a cast of Mire lamp for Wren.');
    // A cast that puts its status on people (#1002) names them, each once: the ring on the caster, and a status it
    // ended on someone, name nobody.
    const status = (id: string, before: Record<string, unknown> | null, after: Record<string, unknown>) => event('character.castSpell', { targetTable: 'character_statuses', targetId: id, requestId: 'req-ward', before, after });
    const warded = [
      event('character.castSpell', { ...play, requestId: 'req-ward', before: { spells_cast: {} }, after: { spells_cast: { '1:mire-lamp': 1 } } }),
      status('ring', null, { actor_id: 'actor-wren', name: 'Mire lamp', concentration_id: 'ring' }),
      status('old', { ended_at: null }, { ended_at: 60, end_reason: 'removed' }),
      status('new', null, { actor_id: 'actor-wren', name: 'Warded', concentration_id: 'ring' }),
    ];
    expect(sayS(...warded.slice(0, 3))).toBe('Priya cast Mire lamp for Wren.');
    expect(sayS(...warded)).toBe('Priya cast Mire lamp for Wren, on Wren.');
    // One started again logs only its new time: its wearer comes from its row.
    const withRow: LogNames = { ...withSpells, statuses: new Map([['again', { who: 'Ash', name: 'Warded' }]]) };
    expect(describeEntry(groupEntries([...warded, status('again', { started_at: 0 }, { started_at: 60 })])[0]!, withRow, registry)).toBe('Priya cast Mire lamp for Wren, on Wren and Ash.');
    // A cast that lights the caster's light (MG6) changes the light in the same request: the line still names the
    // spell and the caster, from the play row, not the light.
    const lit = (type: string, castBefore: Record<string, number>, castAfter: Record<string, number>) => [
      event(type, { ...play, requestId: 'req-light', before: { spells_cast: castBefore }, after: { spells_cast: castAfter } }),
      event(type, { targetTable: 'character_lights', targetId: 'light-wren', requestId: 'req-light', before: { name: 'Rushlight', line_id: 'line-1' }, after: { name: 'Spark of the Fen', line_id: null } }),
    ];
    expect(sayS(...lit('character.castSpell', {}, { '1:mire-lamp': 1 }))).toBe('Priya cast Mire lamp for Wren.');
    expect(sayS(...lit('character.uncastSpell', { '1:mire-lamp': 1 }, {}))).toBe('Priya took back a cast of Mire lamp for Wren.');
    expect(sayS(event('character.pin', { ...play, before: { pins: [] }, after: { pins: [{ kind: 'spell', key: 'mire-lamp' }] } }))).toBe('Priya pinned Mire lamp to At hand for Wren.');
    // An ability or a trait is pinned to the Player tab's list, not At hand (euf-2, euf-3), and its key is its name.
    expect(say(event('character.pin', { ...play, before: { pins: [] }, after: { pins: [{ kind: 'trait', key: 'Night eyes' }] } }))).toBe('Priya pinned Night eyes for Wren.');
    expect(say(event('character.pin', { ...play, before: { pins: [{ kind: 'trait', key: 'Night eyes' }] }, after: { pins: [] } }))).toBe('Priya unpinned Night eyes for Wren.');
    // A move in the player's order (euf-4; its own command, the detailed log) names the pin that was moved, and which
    // way, the review's finding 1 on #23: never a neighbour it passed.
    const three = [{ kind: 'trait', key: 'Night eyes' }, { kind: 'trait', key: 'Fen sight' }, { kind: 'trait', key: 'Horn charge' }];
    expect(say(event('character.movePin', { ...play, before: { pins: three }, after: { pins: [three[2], three[0], three[1]] } }))).toBe("Priya moved Horn charge up in Wren’s pins.");
    expect(say(event('character.movePin', { ...play, before: { pins: three }, after: { pins: [three[1], three[2], three[0]] } }))).toBe("Priya moved Night eyes down in Wren’s pins.");
    // Moved by one place it and its neighbour swap, and the lists can't say which was moved: both are named.
    expect(say(event('character.movePin', { ...play, before: { pins: three }, after: { pins: [three[0], three[2], three[1]] } }))).toBe("Priya swapped Horn charge and Fen sight in Wren’s pins.");
    expect(say(event('character.setSpells', { ...play, before: { prepared: [] }, after: { prepared: [{ spell: 'a', level: 1 }] } }))).toBe("Priya changed Wren’s spells.");
  });

  it('a name ending in s takes just an apostrophe', () => {
    const wardens = { ...names, characters: new Map([['actor-wren', 'Wren of the Wardens']]) };
    const line = groupEntries([event('character.setHp', { before: { hp_current: 2 }, after: { hp_current: 1 } })])[0]!;
    expect(describeEntry(line, wardens, registry)).toBe("Priya set Wren of the Wardens’ HP to 1 (was 2).");
  });

  it('approving, sending back and editing a character', () => {
    expect(say(event('character.review', { before: { approval: 'pending' }, after: { approval: 'approved' } }))).toBe('Priya approved Wren.');
    // Purpose (final drafts D): an approval that allowed exceptions says which, in its log line.
    expect(say(event('character.review', { before: { approval: 'pending' }, after: { approval: 'approved', review_note: 'Allowed: Croak and Starting coin 190' } }))).toBe('Priya approved Wren, allowing Croak and Starting coin 190.');
    expect(say(event('character.review', { before: { approval: 'pending' }, after: { approval: 'rejected', review_note: 'More backstory' } }))).toBe(
      'Priya sent Wren back.',
    );
    expect(say(event('character.edit', { actorUserId: 'user-jo', targetId: 'actor-ash', before: { notes: '', level: 2 }, after: { notes: 'Hi', level: 3 } }))).toBe(
      "Jo edited Ash’s level and notes.",
    );
  });

  // M5b step 0c: an alignment change is its own row (the character's line still), the spell book, and Ask the GM to allow it.
  it('words an alignment change and a spell book set', () => {
    expect(say(event('character.edit', { actorUserId: 'user-jo', targetTable: 'character_alignments', targetId: 'actor-ash', before: { alignment: 'Reed' }, after: { alignment: 'Mire' } }))).toBe(
      "Jo edited Ash’s alignment.",
    );
    expect(say(event('creation.spellBook.set', { actorUserId: 'user-jo', targetId: 'actor-ash', before: { spell_book: [] }, after: { spell_book: ['glimmer'] } }))).toBe("Jo set Ash’s spell book.");
  });

  // Purpose (#996): a book marked destroyed or found says so, a spell put in a second book names no character it can't
  // read, and an Undo on a book says what went back, never "something".
  it("words a change of a spell book, and its Undo, by what the line holds", () => {
    const book = (type: string, before: Record<string, unknown> | null, after: Record<string, unknown>) => say(event(type, { actorUserId: 'user-jo', targetTable: 'spell_books', targetId: 'book-1', before, after }));
    expect(book('spellBook.mark', { state: null }, { state: 'destroyed' })).toBe('Jo marked a spell book destroyed.');
    expect(book('spellBook.mark', { state: 'lost' }, { state: null })).toBe('Jo marked a spell book found.');
    expect(book('spellBook.putSpell', { spells: [] }, { spells: ['glimmer'] })).toBe('Jo put a spell in a spell book.');
    expect(say(event('spellBook.takeSpell', { actorUserId: 'user-jo', targetId: 'actor-ash', before: { spell_book: ['glimmer'] }, after: { spell_book: [] } }))).toBe('Jo took a spell out of Ash’s spell book.');
    expect(book('event.undo', { state: 'lost' }, { state: null })).toBe('Jo undid a change to a spell book.');
    expect(book('event.undo', { undone: false }, { undone: true })).toBe('Jo undid adding a spell book.');
  });

  // Purpose (#2140): a copy says what its reader's lines show: the spell copied or failed, and the thing used up; a
  // reader without the kept failure's line reads the used thing alone, and no spell is named.
  it('words a copied spell, a failed one and the failure’s Undo by the lines their reader has', () => {
    const line = (table: string, targetId: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, type = 'spellBook.copy') => event(type, { requestId: 'request-copy', actorUserId: 'user-jo', targetTable: table, targetId, before, after });
    const list = line('actors', 'actor-ash', { spell_book: [] }, { spell_book: ['glimmer'] });
    const failure = line('spell_failures', 'failure-1', null, { spell: 'glimmer', again_at_level: null });
    const oneFewer = line('inventory_lines', 'line-1', { name: 'Reed scroll', qty: 2 }, { qty: 1 });
    const lastOne = line('inventory_lines', 'line-1', { name: 'Reed scroll', qty: 1 }, null);
    expect(say(list)).toBe('Jo copied a spell into Ash’s spell book.');
    expect(say(list, lastOne)).toBe('Jo copied a spell into Ash’s spell book, and used up Reed scroll.');
    expect(say(line('spell_books', 'book-2', { spells: [] }, { spells: ['glimmer'] }))).toBe('Jo copied a spell into a spell book.');
    expect(say(failure, oneFewer)).toBe('Jo failed to copy a spell, and used up Reed scroll.');
    expect(say(lastOne)).toBe('Jo used up Reed scroll.');
    expect(say(line('spell_failures', 'failure-1', { undone: false }, { undone: true }, 'event.undo'))).toBe('Jo undid a failed copy of a spell.');
  });

  // G-208: a change to the expertise points names them in the log, not a bare "edited".
  it('words an expertise change', () => {
    expect(say(event('character.edit', { actorUserId: 'user-jo', targetId: 'actor-ash', before: { expertise: {} }, after: { expertise: { 'work-locks': 1 } } }))).toBe("Jo edited Ash’s expertise.");
  });

  // From core's "uses the name kept in a deleted or renamed thing's record" (the party's rename stays in core).
  it("uses the name kept in a deleted character's record", () => {
    expect(say(event('character.delete', { targetId: 'actor-gone', before: { name: 'Old Tobin' }, after: null }))).toBe('Priya deleted Old Tobin for good.');
  });

  // From core's "companies, fields and the campaign" (the campaign's lines stay in core).
  it('a character put in a party and taken out, and a field hidden', () => {
    expect(say(event('character.assignCompany', { before: { company_id: null }, after: { company_id: 'company-reed' } }))).toBe(
      'Priya put Wren in The Reed Cutters.',
    );
    expect(say(event('character.assignCompany', { before: { company_id: 'company-reed' }, after: { company_id: null } }))).toBe(
      'Priya took Wren out of The Reed Cutters.',
    );
    expect(say(event('field.update', { targetTable: 'field_definitions', targetId: 'field-might', before: { hidden: false }, after: { hidden: true } }))).toBe(
      'Priya hid the field Might.',
    );
  });

  it('everything one action did reads as one line, led by its main change', () => {
    // Approving a first character also makes it the player's active one.
    const request = 'request-approve';
    const lines = groupEntries([
      event('character.review', { requestId: request, before: { approval: 'pending' }, after: { approval: 'approved' } }),
      event('character.review', { requestId: request, targetTable: 'members', targetId: 'member-1', before: { active_actor_id: null }, after: { active_actor_id: 'actor-wren' } }),
    ]);
    expect(lines).toHaveLength(1);
    expect(describeEntry(lines[0]!, names, registry)).toBe('Priya approved Wren.');
  });
});

describe('sheet changes in plain words (plan m5b-sheet-revised B)', () => {
  // The row a request makes: the figure, its words, before and after (an insert logs the whole row).
  const asked = { actor_id: 'actor-wren', requester_id: 'user-sam', field: 'MUS', label: 'Muscle', from_value: 16, to_value: 17, status: 'waiting', reason: '' };
  const change = (type: string, before: Record<string, unknown> | null, after: Record<string, unknown> | null, extra: Partial<LogEvent> = {}) =>
    event(type, { targetTable: 'sheet_changes', targetId: 'change-1', actorUserId: 'user-sam', before, after, ...extra });

  // Purpose: asking reads as the player asking the GM, with both figures.
  it('sheet.requestChange says who asked the GM for what, from and to', () => {
    expect(say(change('sheet.requestChange', null, asked))).toBe("You asked the GM to change Wren’s Muscle from 16 to 17.");
    expect(say(change('sheet.requestChange', null, { ...asked, field: 'hpMax', label: 'Max HP', from_value: 6, to_value: 8 }, { actorUserId: 'user-jo' }))).toBe("Jo asked the GM to change Wren’s Max HP from 6 to 8.");
  });

  // Purpose: a new ask for a figure that already waits takes the old one back in the same request; the line is the ask.
  it('a repeat ask reads as the new ask, not the figure it withdrew', () => {
    const request = 'request-again';
    const withdrawn = change('sheet.requestChange', { status: 'waiting' }, { status: 'withdrawn' }, { requestId: request });
    const again = change('sheet.requestChange', null, { ...asked, to_value: 18 }, { targetId: 'change-2', requestId: request });
    expect(say(withdrawn, again)).toBe("You asked the GM to change Wren’s Muscle from 16 to 18.");
  });

  // Purpose: taking back, approving and refusing each read as the act, with the figure and (for a refusal) the reason.
  it('take back, approve and refuse name the figure; a refusal keeps the reason', () => {
    expect(say(change('sheet.takeBackChange', { status: 'waiting' }, { ...asked, status: 'withdrawn' }))).toBe("You took back the change to Wren’s Muscle.");
    expect(say(change('sheet.approveChange', { status: 'waiting' }, { ...asked, status: 'approved' }, { actorUserId: 'user-priya' }))).toBe("Priya approved Wren’s Muscle 17.");
    expect(say(change('sheet.refuseChange', { status: 'waiting' }, { ...asked, status: 'refused', reason: 'Not yet, you have not levelled.' }, { actorUserId: 'user-priya' }))).toBe(
      "Priya refused Wren’s Muscle 17: “Not yet, you have not levelled.”.",
    );
    expect(say(change('sheet.refuseChange', { status: 'waiting' }, { ...asked, status: 'refused' }, { actorUserId: 'user-priya' }))).toBe("Priya refused Wren’s Muscle 17.");
  });

  // Purpose: the database logs only the columns an update changes, so an answer's event carries the status and no
  // label or figures; the line still names them, from the sheet changes the log loads (names.sheetChanges).
  it('an answer logged as the database logs it (changed columns only) still names the figure', () => {
    const answered = change('sheet.approveChange', { status: 'waiting' }, { status: 'approved' }, { actorUserId: 'user-priya' });
    const withChanges: LogNames = { ...names, sheetChanges: new Map([['change-1', { actorId: 'actor-wren', label: 'Muscle', to: 17 }]]) };
    expect(describeEntry(groupEntries([answered])[0]!, withChanges, registry)).toBe("Priya approved Wren’s Muscle 17.");
  });
});
