// The magic chapter, as data (magicChapter.ts; loop 9a, spec magic-tab-read-and-cast, The readers, the magic chapter;
// mt-9, 84-G1). Invented packs only (hard rule 2): the Saltmere setting, the Fen zine, a homebrew.
import { describe, expect, it } from 'vitest';
import { chapterSection, magicChapter } from './magicChapter.ts';

const SETTING = { packId: 'saltmere', name: 'Saltmere Fen', shortName: 'Saltmere', kind: 'setting' as const };
const ZINE = { packId: 'fen-zine', name: 'The Fen zine', shortName: 'Zine', kind: 'homebrew' as const };
const OTHER = { packId: 'reed-notes', name: 'Reed notes', shortName: 'Reed', kind: 'homebrew' as const };

const rules = (packId: string, magic: unknown, extra: Record<string, unknown> = {}) => ({ packId, kind: 'rulesSet', data: { magic, ...extra } });
const blocks = (...list: unknown[]) => ({ text: { blocks: list } });

const SETTING_RULES = rules(
  'saltmere',
  blocks({ h: 'Memorising spells' }, { lead: 'Rest and time', text: 'A caster memorises after a night of sleep.' }, { h: 'Casting spells' }, { p: 'A caster speaks and gestures.' }, { h: 'Turning the restless' }, { p: 'A warden raises the lantern.' }),
);

describe('the magic chapter (84-G1)', () => {
  // Purpose: the setting's chapter comes first whatever the stack's order, its headings as sections in the pack's
  // order, then each other pack's under its own name, lowest in the stack first.
  it('sections in the pack’s order, the setting first, then the other packs by name', () => {
    // The stack is given top first, as every campaign reader takes it.
    const chapter = magicChapter([OTHER, ZINE, SETTING], [rules('fen-zine', blocks({ h: 'Casting options' }, { p: 'Cast from a scroll.' })), rules('reed-notes', blocks({ h: 'Mixing magic' }, { p: 'Two kinds at once.' })), SETTING_RULES]);
    expect(chapter.map((pack) => [pack.name, pack.setting])).toEqual([
      ['Saltmere Fen', true],
      ['The Fen zine', false],
      ['Reed notes', false],
    ]);
    expect(chapter[0]!.sections.map((s) => s.title)).toEqual(['Memorising spells', 'Casting spells', 'Turning the restless']);
    expect(chapter[0]!.sections[0]!.blocks).toEqual([{ kind: 'lead', lead: 'Rest and time', text: 'A caster memorises after a night of sleep.' }]);
    expect(chapter[1]!.sections.map((s) => s.title)).toEqual(['Casting options']);
  });

  // Purpose: words before the first heading are a section with no title of their own, not lost; a chapter written
  // as plain words is one such section.
  it('words before the first heading, and plain words, are an untitled section', () => {
    const [pack] = magicChapter([SETTING], [rules('saltmere', blocks({ p: 'Magic is rare in the fen.' }, { h: 'Casting spells' }, { p: 'Speak and gesture.' }))]);
    expect(pack!.sections.map((s) => s.title)).toEqual([null, 'Casting spells']);
    const [plain] = magicChapter([SETTING], [rules('saltmere', { text: 'Magic is rare in the fen.' })]);
    expect(plain!.sections).toEqual([{ id: 'saltmere:0', title: null, blocks: [{ kind: 'p', text: 'Magic is rare in the fen.' }], source: null }]);
  });

  // Purpose: a magic section written as rule text itself (no `text` key) reads the same way.
  it('a magic section that is rule text itself', () => {
    const [pack] = magicChapter([SETTING], [rules('saltmere', { blocks: [{ h: 'Casting spells' }, { p: 'Speak.' }] })]);
    expect(pack!.sections.map((s) => s.title)).toEqual(['Casting spells']);
  });

  // Purpose: a pack with no magic rules, or with nothing readable in them, is left out; none at all is an empty list.
  it('packs without magic rules are left out', () => {
    expect(magicChapter([ZINE, SETTING], [rules('fen-zine', { recover: 'prayer' }), { packId: 'saltmere', kind: 'class', data: { magic: blocks({ p: 'Not a rules set.' }) } }])).toEqual([]);
    expect(magicChapter([], [])).toEqual([]);
  });

  // Purpose: a rules set an option switches off gives no magic rules (#1971).
  it('a rules set an option switches off is left out', () => {
    const off = { ...rules('fen-zine', blocks({ h: 'Casting options' }, { p: 'Scrolls.' })), optionOff: 'scrolls=on' };
    expect(magicChapter([ZINE, SETTING], [SETTING_RULES, off]).map((pack) => pack.name)).toEqual(['Saltmere Fen']);
  });

  // Purpose: two rules sets in one pack give one chapter, in their order.
  it('a pack’s rules sets in their order', () => {
    const [pack] = magicChapter([SETTING], [rules('saltmere', blocks({ h: 'Spells' }, { p: 'One.' })), rules('saltmere', blocks({ h: 'Research' }, { p: 'Two.' }))]);
    expect(pack!.sections.map((s) => s.title)).toEqual(['Spells', 'Research']);
  });

  // Purpose: every section's id is unique, so the sheet can open at it.
  it('ids are unique across packs', () => {
    const chapter = magicChapter([ZINE, SETTING], [SETTING_RULES, rules('fen-zine', blocks({ h: 'Casting options' }, { p: 'Scrolls.' }))]);
    const ids = chapter.flatMap((pack) => pack.sections.map((s) => s.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  // Purpose: the chapter's page goes under each of its sections as the setting's source line, the pack's book title
  // read from its sources map; a section that ends with its own source block keeps that one alone.
  it('the source line', () => {
    const [pack] = magicChapter(
      [{ ...SETTING, sourceTitles: { '': 'Saltmere Fen' } }],
      [rules('saltmere', { source: 'p. 6', text: { blocks: [{ h: 'Spells' }, { p: 'One.' }, { h: 'Research' }, { p: 'Two.' }, { source: 'Saltmere Fen, p. 9' }] } })],
    );
    expect(pack!.sections.map((s) => s.source)).toEqual(['From your setting: Saltmere Fen, p. 6', null]);
    expect(pack!.sections[1]!.blocks.at(-1)).toEqual({ kind: 'source', text: 'Saltmere Fen, p. 9' });
  });

  // Purpose: a tile opens the chapter at its section: Casting at the first heading about casting, Turn the undead at
  // the one about turning, the setting's before another pack's; none gives null (the sheet opens at its start).
  it('a tile’s section', () => {
    const chapter = magicChapter([ZINE, SETTING], [rules('fen-zine', blocks({ h: 'Casting options' }, { p: 'Scrolls.' })), SETTING_RULES]);
    expect(chapterSection(chapter, 'casting')).toBe('saltmere:1');
    expect(chapterSection(chapter, 'turning')).toBe('saltmere:2');
    expect(chapterSection(magicChapter([ZINE], [rules('fen-zine', blocks({ h: 'Casting options' }, { p: 'Scrolls.' }))]), 'casting')).toBe('fen-zine:0');
    expect(chapterSection(magicChapter([SETTING], [rules('saltmere', blocks({ h: 'Return of the spell' }, { p: 'x' }))]), 'turning')).toBeNull();
    expect(chapterSection([], 'casting')).toBeNull();
  });

  // Purpose (MP-3; 84-C1, 84-C2): Memorise's rules link opens the chapter at the first heading about memorising, and
  // with no book at hand at the one about lost books; a heading that names neither gives null.
  it('Memorise’s sections: memorising, and lost books', () => {
    const chapter = magicChapter([SETTING], [rules('saltmere', blocks({ h: 'Casting spells' }, { p: 'x' }, { h: 'Memorizing at dawn' }, { p: 'y' }, { h: 'Lost spell books' }, { p: 'z' }))]);
    expect(chapterSection(chapter, 'memorising')).toBe('saltmere:1');
    expect(chapterSection(chapter, 'lostBooks')).toBe('saltmere:2');
    expect(chapterSection(magicChapter([SETTING], [SETTING_RULES]), 'memorising')).toBe('saltmere:0');
    expect(chapterSection(magicChapter([SETTING], [SETTING_RULES]), 'lostBooks')).toBeNull();
  });

  // Purpose (MP-4; 84-D1, 84-D2): Pray's rules link opens the chapter at the first heading about divine magic or prayer,
  // and in disfavour at the one about disfavour (either spelling, or a displeased patron); a heading that names neither
  // gives null.
  it('Pray’s sections: divine magic, and disfavour', () => {
    const chapter = magicChapter([SETTING], [rules('saltmere', blocks({ h: 'Casting spells' }, { p: 'x' }, { h: 'Praying for spells' }, { p: 'y' }, { h: 'Deity disfavor' }, { p: 'z' }))]);
    expect(chapterSection(chapter, 'divine')).toBe('saltmere:1');
    expect(chapterSection(chapter, 'disfavour')).toBe('saltmere:2');
    expect(chapterSection(magicChapter([SETTING], [rules('saltmere', blocks({ h: 'Divine magic' }, { p: 'y' }, { h: 'When a patron is displeased' }, { p: 'z' }))]), 'disfavour')).toBe('saltmere:1');
    expect(chapterSection(magicChapter([SETTING], [SETTING_RULES]), 'disfavour')).toBeNull();
  });
});
