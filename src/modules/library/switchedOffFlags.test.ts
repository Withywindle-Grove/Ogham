// The GM's flag on a character using a switched-off piece, its logic and words (docs/specs/supplement-switches.md,
// "The GM's flag", C4, ticket #329; mockup december/56, frame 56-4, approved 2026-11-30). Invented names only.
// What it checks:
//   * the pieces off in a campaign that characters use: a kindred of a pick list not allowed, a toolkit article not
//     allowed that someone holds something from; never an allowed one, a rules part, or a piece no one uses;
//   * which of them one character uses;
//   * the words: the line, the title, the button, "Switched off on 2 December, in New kindreds. Wren keeps it on their
//     sheet." (no list: no ", in …"; no logged switch-off: that sentence left out), and who else uses it, "too".
import { describe, expect, it } from 'vitest';
import type { UsesCharacter } from './entryUses.ts';
import {
  dayMonth,
  flagLineWords,
  flagsOf,
  flagTitleWords,
  flagWords,
  offPiecesInUse,
  offSinceWords,
  othersWords,
  turnBackOnWords,
  type FlagLink,
} from './switchedOffFlags.ts';
import { listOf, pickKey, withRequiredGroups } from './campaignAllowed.ts';

const character = (id: string, name: string, more: Partial<UsesCharacter> = {}): UsesCharacter => ({
  id,
  campaignId: 'c1',
  name,
  classes: [],
  raceRef: null,
  spellBook: [],
  play: null,
  creation: {},
  fields: {},
  items: [],
  ...more,
});

const ZINE: FlagLink = {
  id: 'link-zine',
  packId: 'pack-zine',
  kind: 'homebrew',
  optionChoices: { '$pick:heron-folk': 'on', '$pick:ash-kin': 'off', '$part:boats': 'on' },
  parts: [
    { id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' },
    { id: 'herbs', name: 'Fen herbs and remedies', kind: 'toolkit', group: 'toolkit-group' },
    { id: 'boats', name: 'Reed boats', kind: 'toolkit' },
  ],
  groups: [
    { id: 'toolkit-group', name: 'Mire toolkit' },
    { id: 'new-kindreds', name: 'New kindreds', mode: 'pickMany', of: 'races' },
  ],
};

const entries = [
  ...['Ash-kin', 'Heron-folk', 'Moss-kin'].map((name) => ({ packId: 'pack-zine', kind: 'race', packEntryId: name.toLowerCase(), data: { id: name.toLowerCase(), name, part: 'reed-1', group: 'new-kindreds' } })),
  { packId: 'pack-zine', kind: 'item', packEntryId: 'mire-moss', data: { id: 'mire-moss', name: 'Mire moss', part: 'herbs' } },
  { packId: 'pack-zine', kind: 'item', packEntryId: 'reed-punt', data: { id: 'reed-punt', name: 'Reed punt', part: 'boats' } },
];

const world = {
  campaigns: [{ id: 'c1', name: '', fieldDefinitions: [], packs: [], places: [] }],
  characters: [
    character('wren', 'Wren', { raceRef: 'ash-kin', items: [{ sourcePackId: 'pack-zine', sourceEntryId: 'mire-moss' }] }),
    character('pell', 'Pell', { raceRef: 'ash-kin', items: [{ sourcePackId: 'pack-zine', sourceEntryId: 'reed-punt' }] }),
    character('brannoch', 'Brannoch', { raceRef: 'heron-folk' }),
  ],
};

describe('the switched-off pieces in use', () => {
  // Purpose: Ash-kin (off) is used by Wren and Pell, the herbs' article (never allowed) by Wren; Heron-folk and the boats
  // are allowed, Moss-kin no one uses, and the rules part is never a switch: none of those is flagged.
  it('finds each off piece someone uses, and who', () => {
    const pieces = offPiecesInUse([ZINE], entries, world);
    expect(pieces.map((p) => [p.name, p.key, p.users.map((u) => u.name)])).toEqual([
      ['Ash-kin', '$pick:ash-kin', ['Wren', 'Pell']],
      ['Fen herbs and remedies', '$part:herbs', ['Wren']],
    ]);
    expect(pieces[0]).toMatchObject({ linkId: 'link-zine', packId: 'pack-zine', memberId: 'ash-kin' });
    expect(pieces[1]!.part?.id).toBe('herbs');
  });

  // Purpose: one character's flags are the pieces that character uses: Wren two, Pell one, Brannoch none.
  it('gives one character its own', () => {
    const pieces = offPiecesInUse([ZINE], entries, world);
    expect(flagsOf(pieces, 'wren').map((p) => p.name)).toEqual(['Ash-kin', 'Fen herbs and remedies']);
    expect(flagsOf(pieces, 'pell').map((p) => p.name)).toEqual(['Ash-kin']);
    expect(flagsOf(pieces, 'brannoch')).toEqual([]);
  });

  // Purpose: a pack with no parts and no groups has no switches, so nothing in it is ever flagged.
  it('flags nothing in a pack without switches', () => {
    expect(offPiecesInUse([{ id: 'link-fen', packId: 'pack-zine', kind: 'setting', optionChoices: {} }], entries, world)).toEqual([]);
  });
});

describe('the words (56-4)', () => {
  // Purpose: the line, the pop-up's title and its button are page 56's words.
  it('says the line, the title and the button', () => {
    expect(flagLineWords('Ash-kin')).toBe('Uses Ash-kin, off in this campaign');
    expect(flagTitleWords('Ash-kin')).toBe('Ash-kin is off in this campaign');
    expect(turnBackOnWords('Ash-kin')).toBe('Turn Ash-kin back on');
  });

  // Purpose: when and where, then that the character keeps it; no list, no ", in …"; no logged switch-off, no date.
  it('says when and where it was switched off', () => {
    expect(offSinceWords('2026-12-02T12:00:00Z', 'New kindreds', 'Wren')).toBe('Switched off on 2 December, in New kindreds. Wren keeps it on their sheet.');
    expect(offSinceWords('2026-12-02T12:00:00Z', null, 'Wren')).toBe('Switched off on 2 December. Wren keeps it on their sheet.');
    expect(offSinceWords(null, 'New kindreds', 'Wren')).toBe('Wren keeps it on their sheet.');
    expect(dayMonth('not a date')).toBe('');
  });

  // Purpose: who else uses it, with "too": one, two, then two named and "N more"; no one else, nothing.
  it('says who else uses it', () => {
    expect(othersWords(['Pell'])).toBe('Pell uses it too.');
    expect(othersWords(['Pell', 'Ada'])).toBe('Pell and Ada use it too.');
    expect(othersWords(['Pell', 'Ada', 'Jo', 'Sam', 'Ola'])).toBe('Pell, Ada and 3 more use it too.');
    expect(othersWords([])).toBe('');
  });

  // Purpose: the pop-up's words for Wren read the date from the logged switch-off and the list from the pack; for a
  // part, its group's name; with the log unread, no date.
  it('reads the date and the list for one character', () => {
    const pieces = offPiecesInUse([ZINE], entries, world);
    const off = {
      type: 'rules.setOptions',
      seq: 7,
      targetTable: 'campaign_packs',
      targetId: 'link-zine',
      before: { option_choices: { '$pick:ash-kin': 'on' } },
      after: { option_choices: { '$pick:ash-kin': 'off' } },
      createdAt: '2026-12-02T12:00:00Z',
    };
    expect(flagWords(pieces[0]!, 'wren', ZINE, entries, [off])).toEqual({
      line: 'Uses Ash-kin, off in this campaign',
      title: 'Ash-kin is off in this campaign',
      since: 'Switched off on 2 December, in New kindreds. Wren keeps it on their sheet.',
      others: 'Pell uses it too.',
      button: 'Turn Ash-kin back on',
    });
    expect(flagWords(pieces[0]!, 'pell', ZINE, entries, null)).toMatchObject({ since: 'Pell keeps it on their sheet.', others: 'Wren uses it too.' });
    expect(flagWords(pieces[1]!, 'wren', ZINE, entries, [off])).toMatchObject({ since: 'Wren keeps it on their sheet.', others: '' });
  });
});

describe('a member in a required pack’s group (cl-2)', () => {
  // Purpose: a supplement's kindred joining the setting's "New kindreds", not allowed on its own link, is flagged for
  // the character who uses it, and its pop-up names the setting's list.
  it('is flagged, and named in the setting’s list', () => {
    const fen = { id: 'link-fen', packId: 'pack-fen', metaId: 'fen-rules', kind: 'setting' as const, optionChoices: {}, groups: [{ id: 'new-kindreds', name: 'New kindreds', mode: 'pickMany' as const, of: 'races' as const }] };
    const reed = { id: 'link-reed', packId: 'pack-reed', kind: 'setting' as const, optionChoices: {}, requires: ['fen-rules'] };
    const links: FlagLink[] = withRequiredGroups<FlagLink & { metaId?: string }>([fen, reed]);
    const ownEntries = [{ packId: 'pack-reed', kind: 'race', packEntryId: 'ash-kin', data: { id: 'ash-kin', name: 'Ash-kin', group: 'new-kindreds' } }];
    const pieces = offPiecesInUse(links, ownEntries, { ...world, characters: [character('wren', 'Wren', { raceRef: 'ash-kin' })] });
    expect(pieces.map((p) => [p.name, p.linkId])).toEqual([['Ash-kin', 'link-reed']]);
    expect(flagWords(pieces[0]!, 'wren', links[1]!, ownEntries, []).since).toBe('Wren keeps it on their sheet.');
    expect(listOf(pickKey('ash-kin'), links[1]!, ownEntries)).toBe('New kindreds');
  });
});
