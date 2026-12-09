// Tests for the pack checker's notes on the encounter loop's fields (scripts/pack-encounter-sequence.mjs; spec
// encounter-loop, EN1; docs/pack-checker.md). Every name, table and number here is invented.
import { describe, expect, it } from 'vitest';
import { formatNotes } from './pack-format.mjs';
import { encounterSequenceNotes } from './pack-encounter-sequence.mjs';

/** An invented pack that writes every new field the way 07 says. */
const fen = () => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen', name: 'Fen rules', kind: 'setting' },
  rulesSets: [
    {
      id: 'fen-rules',
      name: 'Fen rules',
      abilityModifiers: { WIT: [{ range: '3-8', parley: -1 }, { range: '9+', parley: 1 }] },
      encounterSequence: [
        { id: 'fen-surprise', kind: 'surprise', name: 'Caught unawares', text: 'Each side rolls a die.' },
        { id: 'fen-distance', kind: 'distance', name: 'How far off', text: 'The mist hides them.' },
        { id: 'fen-initiative', kind: 'initiative', name: 'Who moves first', text: 'Both roll.' },
        { id: 'fen-actions', kind: 'actions', name: 'What they do', text: 'Roll for their mood.', tableId: 'fen-moods', modifier: { column: 'parley' } },
      ],
      exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], distanceUnit: 'feet', distanceRoll: '1d8 * 10' }] },
    },
  ],
  tables: [{ id: 'fen-moods', name: 'Moods in the fen', die: '2d6', description: 'How a meeting starts.', uses: ['encounters.reaction'], rows: [{ min: 2, max: 7, result: 'Wary', meaning: 'Keeps away' }, { min: 8, max: 12, result: 'Friendly', meaning: 'Talks' }] }],
  statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', shortName: 'Lurkers', hp: '3d8' }],
});

const rules = (pack) => pack.rulesSets[0];

describe('the encounter loop fields in pack:check', () => {
  // Purpose: a pack that writes every new field the way 07 says earns no note, and the format notes don't call the fields unread.
  it('says nothing about a pack that writes them right', () => {
    expect(encounterSequenceNotes(fen())).toEqual([]);
    expect(formatNotes(fen()).filter((n) => /encounterSequence|distanceUnit|distanceRoll|shortName|fen-moods|bog-lurker/.test(n))).toEqual([]);
  });

  // Purpose: a pack with none of the fields earns none of these notes.
  it('says nothing about a pack without the fields', () => {
    expect(encounterSequenceNotes({ rulesSets: [{ id: 'bare', exploration: { modes: [{ id: 'm', step: { value: 1, unit: 'turn' } }] } }], statBlocks: [{ id: 'b', name: 'Bog lurker' }], tables: [{ id: 't', uses: ['encounters.reaction'], rows: [{ min: 1, max: 6, result: 'Wary' }] }] })).toEqual([]);
  });

  // Purpose: free-form surprise or encounter sections with no sequence are noted, as the sheets would show plain headings.
  it('notes the free-form sections with no encounterSequence', () => {
    expect(encounterSequenceNotes({ rulesSets: [{ id: 'r', surprise: 'Roll a die.', encounter: 'Then talk.' }] })).toEqual([
      'rulesSets: "r" has the free-form surprise and encounter sections and no encounterSequence; the encounter sheets show plain headings and no rule words.',
    ]);
  });

  // Purpose: a step whose kind the app doesn't know is named.
  it('names an unknown kind', () => {
    const pack = fen();
    rules(pack).encounterSequence.push({ id: 'fen-signs', kind: 'signs', text: 'Tracks first.' });
    expect(encounterSequenceNotes(pack)).toEqual(['rulesSets: "fen-rules", encounter step "fen-signs": kind "signs" isn\'t one of surprise, distance, initiative, actions; it shows as words with one Next.']);
  });

  // Purpose: an actions step whose tableId names no table is noted.
  it('notes an actions tableId that names no table', () => {
    const pack = fen();
    rules(pack).encounterSequence[3].tableId = 'fen-gone';
    expect(encounterSequenceNotes(pack)).toEqual(['rulesSets: "fen-rules", encounter step "fen-actions": tableId "fen-gone" names no table in this pack (fine if another attached pack has it).']);
  });

  // Purpose: a modifier column the rules set's abilityModifiers rows don't carry is noted (SB-6).
  it('notes a modifier column the abilityModifiers rows lack', () => {
    const pack = fen();
    rules(pack).encounterSequence[3].modifier = { column: 'charm' };
    expect(encounterSequenceNotes(pack)).toEqual(['rulesSets: "fen-rules", encounter step "fen-actions": modifier column "charm" isn\'t a column of this rules set\'s abilityModifiers rows; no Modifier lines would show.']);
  });

  // Purpose: a reaction row with next is noted: on the sheet it is a button that opens nothing.
  it('notes a reaction row with next', () => {
    const pack = fen();
    pack.tables[0].rows[1].next = { default: 'fen-friends' };
    expect(encounterSequenceNotes(pack)).toEqual(['tables: "fen-moods", reaction row Friendly: has next; on the encounter\'s reaction sheet it is a button like the others and opens nothing.']);
  });

  // Purpose: a distanceRoll the app can't read is noted.
  it('notes a distanceRoll the app cannot read', () => {
    const pack = fen();
    rules(pack).exploration.modes[0].distanceRoll = '2d6+4';
    expect(encounterSequenceNotes(pack)).toEqual([
      'rulesSets: "fen-rules", mode "creep": distanceRoll "2d6+4" can\'t be read; write "<n>d<sides>" or "<n>d<sides> * <multiplier>" ("1d8 * 10"). The distance would open empty.',
    ]);
  });

  // Purpose: a surprised distance roll the app can't read is noted (es-1), and a readable one beside a distanceRoll earns nothing.
  it('notes a distanceRollSurprised the app cannot read', () => {
    const pack = fen();
    rules(pack).exploration.modes[0].distanceRollSurprised = '1d4 * 10';
    expect(encounterSequenceNotes(pack)).toEqual([]);
    rules(pack).exploration.modes[0].distanceRollSurprised = 'close by';
    expect(encounterSequenceNotes(pack)).toEqual([
      'rulesSets: "fen-rules", mode "creep": distanceRollSurprised "close by" can\'t be read; write "<n>d<sides>" or "<n>d<sides> * <multiplier>" ("1d4 * 10"). The distance would open from distanceRoll when someone is surprised.',
    ]);
  });

  // Purpose: a surprised distance roll on a mode with no distanceRoll is noted (es-1): without someone surprised the distance opens empty.
  it('notes a distanceRollSurprised on a mode with no distanceRoll', () => {
    const pack = fen();
    delete rules(pack).exploration.modes[0].distanceRoll;
    rules(pack).exploration.modes[0].distanceRollSurprised = '1d4 * 10';
    expect(encounterSequenceNotes(pack)).toEqual([
      'rulesSets: "fen-rules", mode "creep": distanceRollSurprised has no distanceRoll beside it; when nobody is surprised the distance would open empty.',
    ]);
    expect(formatNotes(pack).filter((n) => /distanceRollSurprised/.test(n) && !/no distanceRoll beside it/.test(n))).toEqual([]);
  });

  // Purpose: a distanceUnit or a shortName that isn't a short word is noted.
  it('notes a distanceUnit or shortName that is not a short word', () => {
    const pack = fen();
    rules(pack).exploration.modes[0].distanceUnit = 'feet, or yards outdoors';
    pack.statBlocks[0].shortName = 'The lurkers of the bog';
    pack.npcs = [{ id: 'oswy', name: 'Oswy the reed-cutter', shortName: 7 }];
    expect(encounterSequenceNotes(pack)).toEqual([
      'rulesSets: "fen-rules", mode "creep": distanceUnit should be a short word ("feet", "yards", "paces").',
      'statBlocks: "bog-lurker": shortName should be a short word ("Lurkers"); the app shows it as written.',
      'npcs: "oswy": shortName should be a short word ("Lurkers"); the app shows it as written.',
    ]);
  });
});
