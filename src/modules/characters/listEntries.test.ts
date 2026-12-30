import { describe, expect, it } from 'vitest';
import type { FieldDefinition } from './fields.ts';
import { classEntry, fieldEntries, raceEntry, type EntryContext, type ListedEntry } from './listEntries.ts';

// Invented content only (hard rule 2).
const all: ListedEntry[] = [
  { kind: 'race', packEntryId: 'stone-kin', name: 'Stone kin', packId: 'fen', data: { blurb: 'Slow and sure.', source: 'p. 6', classMaxLevels: { 'lantern-warden': 8 } } },
  { kind: 'class', packEntryId: 'lantern-warden', name: 'Lantern Warden', packId: 'fen', data: { blurb: 'Keeps the lights.', source: 'p. 10', hitDie: 'd8' } },
  { kind: 'item', packEntryId: 'eel-knife', name: 'Eel knife', packId: 'fen', data: {} },
  {
    kind: 'traitList',
    packEntryId: 'fen-omens',
    name: 'Birth omens',
    packId: 'fen',
    data: { die: 'd4', source: 'Fen rules p. 16', entries: [{ id: 'heron-at-dawn', name: 'Heron at dawn', min: 1, max: 2, blurb: 'Patient; waits out any ambush.', notes: 'Once a day, wait out a surprise.', items: [{ itemId: 'eel-knife', qty: 1 }] }] },
  },
  {
    kind: 'rulesSet',
    packEntryId: 'fen-rules',
    name: 'Fen rules',
    packId: 'fen',
    data: {},
  },
];
const rulesSets = [
  {
    languages: { common: ['fen-common'], list: [{ id: 'fen-common', name: 'Fen common', blurb: 'What everyone in the fens speaks.', source: 'Fen rules p. 9' }, { id: 'old-lantern', name: 'Old lantern', blurb: 'The wardens’ chant.', note: 'Only wardens learn it.' }] },
    alignmentNotes: { general: 'Which way your character leans when the lights go out.', Lantern: 'Keeps the lights lit for everyone.' },
  },
];
const ctx: EntryContext = { all, rulesSets, packName: (id) => (id === 'fen' ? 'Fen rules' : ''), scores: {}, label: (k) => k, raceRef: 'stone-kin', classRef: 'lantern-warden' };
const field = (key: string, extra: Partial<FieldDefinition> = {}): FieldDefinition => ({ id: key, campaignId: 'c', key, label: key, type: 'text', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: null, ...extra });

describe('every pack-list value opens its entry (ct3-11, 2026-11-03)', () => {
  it('a tapped moon sign (a trait list value) opens its entry: what it is, what it does, source and page', () => {
    // Purpose: the omen on the sheet opens the same entry the creation step shows, with the list's source.
    const omen = field('omen', { type: 'list', from: 'fen-omens' });
    const [entry] = fieldEntries(ctx, omen, 'heron-at-dawn', [omen]);
    expect(entry).toMatchObject({ name: 'Heron at dawn', meta: 'Fen rules, Fen rules p. 16', lead: 'Patient; waits out any ambush.' });
    expect(entry!.headings).toEqual([
      { label: 'From', text: 'Birth omens' },
      { label: 'Roll', text: '1–2 on d4' },
      { label: 'Rules', text: 'Once a day, wait out a surprise.' },
      { label: 'Starts with', text: 'Eel knife, added to your pack when picked' },
    ]);
    // Saved by its name, it opens the same entry.
    expect(fieldEntries(ctx, omen, 'Heron at dawn', [omen])[0]?.name).toBe('Heron at dawn');
  });

  it('a picked trait with powers opens on the sheet with no "In short" and no Powers list', () => {
    // Purpose: on the Player tab, the full sheet and the review the trait's entry gives its rules, not its blurb again
    // (cef-4), and not its powers, since each power is its own Abilities row there (G-213; #706).
    const powers: ListedEntry = {
      kind: 'traitList',
      packEntryId: 'fen-bloodlines',
      name: 'Bloodline',
      packId: 'fen',
      data: { entries: [{ id: 'frost', name: 'Frost-touched', blurb: 'Pale skin, cold breath.', notes: 'Your breath can freeze.', abilities: [{ name: 'Frost breath', uses: { count: 1, per: 'day' } }] }] },
    };
    const blood = field('bloodline', { type: 'list', from: 'fen-bloodlines' });
    const [entry] = fieldEntries({ ...ctx, all: [...all, powers] }, blood, 'frost', [blood]);
    expect(entry!.lead).toBe('Pale skin, cold breath.');
    expect(entry!.headings).toEqual([
      { label: 'From', text: 'Bloodline' },
      { label: 'Rules', text: 'Your breath can freeze.' },
    ]);
  });

  it('each language the list has opens its own entry; a language of the GM’s own has none', () => {
    // Purpose: languages are tapped one by one; a typed one stays words.
    const entries = fieldEntries(ctx, field('languages'), 'Fen common, Old lantern, Marsh whistle', []);
    expect(entries.map((e) => [e.name, e.meta, e.lead])).toEqual([
      ['Fen common', 'Fen rules p. 9', 'What everyone in the fens speaks.'],
      ['Old lantern', '', 'The wardens’ chant.'],
    ]);
    expect(entries[1]!.headings).toEqual([{ label: 'Note', text: 'Only wardens learn it.' }]);
  });

  it('an alignment opens its line and the setting’s note; one the setting doesn’t list has none', () => {
    // Purpose: the alignment on the sheet explains itself in the pack's words.
    const leaning = field('alignment', { type: 'list', choices: ['Lantern', 'Reed'] });
    expect(fieldEntries(ctx, leaning, 'Lantern', [])).toEqual([{ key: 'alignment:Lantern', name: 'Lantern', meta: '', lead: 'Keeps the lights lit for everyone.', headings: [{ label: 'About', text: 'Which way your character leans when the lights go out.' }] }]);
    expect(fieldEntries(ctx, leaning, 'Mire', [])).toEqual([]);
  });

  it('the kindred and the calling open their entries, by id or by name', () => {
    // Purpose: race and class on the sheet open the creation step's entry, with source and page.
    expect(raceEntry(ctx, 'stone-kin')).toMatchObject({ name: 'Stone kin', meta: 'Fen rules, p. 6', lead: 'Slow and sure.' });
    expect(classEntry(ctx, 'lantern-warden')).toMatchObject({ name: 'Lantern Warden', meta: 'Fen rules, p. 10', lead: 'Keeps the lights.' });
    expect(classEntry(ctx, 'lantern-warden')!.headings).toContainEqual({ label: 'Hit die', text: 'd8' });
    expect(fieldEntries(ctx, field('race'), 'Stone kin', [])[0]?.key).toBe('race:stone-kin');
    expect(raceEntry(ctx, 'mud-giant')).toBeNull();
  });

  it('the kindred’s own entry carries the Counts line for the bonuses on the kindred itself (#627 ⚑2, ruled A)', () => {
    // Purpose: bonuses that sit on the kindred, not on any of its traits, are said on the kindred's own entry, for a
    // character (with a level); with none, or opened in creation (no level), there is no Counts line.
    const bonused: EntryContext = {
      ...ctx,
      level: 3,
      all: ctx.all.map((e) => (e.kind === 'race' ? { ...e, data: { ...e.data, acBonus: { value: 1, when: 'in the dark' }, xpBonus: 10, retainerLoyaltyBonus: 1 } } : e)),
    };
    const counts = raceEntry(bonused, 'stone-kin')!.headings.filter((h) => h.label === 'Counts');
    expect(counts).toEqual([{ label: 'Counts', text: expect.stringMatching(/^\+1 to armour class, in the dark only.*\+10% to experience \(in your Experience bonus\)\. \+1 to your retainers’ loyalty\.$/) }]);
    expect(raceEntry({ ...ctx, level: 3 }, 'stone-kin')!.headings.some((h) => h.label === 'Counts')).toBe(false);
    expect(raceEntry({ ...bonused, level: undefined }, 'stone-kin')!.headings.some((h) => h.label === 'Counts')).toBe(false);
  });

  it('a Counts line names a save’s tile by the word the tile shows (its short word), the save found by key or id (#718)', () => {
    // Purpose: "tap your … tile to see it" names the tile by the save's short word, as the tile itself is labelled, not by the
    // save's whole name, which a one-word tile doesn't show; the save itself keeps its whole name. A save the rules set
    // lists by `id` is found the same way.
    const saved: EntryContext = {
      ...ctx,
      level: 3,
      rulesSets: [...rulesSets, { saveCategories: [{ key: 'doom', name: 'Doom ray or rot', short: 'Doom' }, { id: 'mire', name: 'Mire and murk' }] }],
      all: ctx.all.map((e) => (e.kind === 'race' ? { ...e, data: { ...e.data, saveBonus: [{ bonus: 2, vs: 'rot', saves: ['doom'] }, { bonus: 1, vs: 'leeches', saves: ['mire'] }] } } : e)),
    };
    expect(raceEntry(saved, 'stone-kin')!.headings.filter((h) => h.label === 'Counts')).toEqual([
      { label: 'Counts', text: '+2 to your Doom ray or rot save, vs rot only (tap your Doom tile to see it). +1 to your Mire and murk save, vs leeches only (tap your Mire tile to see it).' },
    ]);
  });

  it('the kindred and the calling carry their description, so the sheet and the review show it too', () => {
    // Purpose: wherever the class or kindred entry opens, its book paragraphs come with it (ruled 2026-11-07).
    const described: EntryContext = {
      ...ctx,
      all: ctx.all.map((e) => (e.kind === 'class' ? { ...e, data: { ...e.data, description: 'Walks the causeways.\nPaid in oil.' } } : e)),
    };
    expect(classEntry(described, 'lantern-warden')!.description).toEqual(['Walks the causeways.', 'Paid in oil.']);
    expect(raceEntry(described, 'stone-kin')!.description).toEqual([]);
  });

  it('a value that is not from a list has no entry', () => {
    // Purpose: a motto or an empty field is never made tappable.
    expect(fieldEntries(ctx, field('motto'), 'Light first', [])).toEqual([]);
    expect(fieldEntries(ctx, field('omen', { type: 'list', from: 'fen-omens' }), '', [])).toEqual([]);
  });
});

describe('a class or kindred with a spread opens as its pages (FX2-11a, fx2-18, fx2-27)', () => {
  const spread = { blocks: [{ lead: 'Prime score', text: 'Grit' }, { p: 'Wardens keep the light.' }, { source: 'pp. 18 to 19' }] };
  const afterLevel = [{ level: 8, text: 'A warden may raise a lantern-house.' }];
  const withSpread = (kind: string, data: Record<string, unknown>) => all.map((e) => (e.kind === kind ? { ...e, data: { ...e.data, ...data } } : e));

  // Purpose: a class whose pack gives a spread carries its pages, ending with the after-level text under "After
  // reaching level 8" (B24), and its source line reads the pack's pages, "Fen rules, pp. 18 to 19" (B25).
  it('carries the spread, the after-level text last, and the pages as the source', () => {
    const entry = classEntry({ ...ctx, all: withSpread('class', { spread, afterLevel }) }, 'lantern-warden')!;
    expect(entry.spread?.blocks.map((b) => b.kind)).toEqual(['lead', 'p', 'h', 'p']);
    expect(entry.spread?.blocks[2]).toEqual({ kind: 'h', text: 'After reaching level 8' });
    expect(entry.spread?.source).toBe('Fen rules, pp. 18 to 19');
    expect(entry.spread?.packId).toBe('fen');
  });

  // Purpose: a kindred takes the same pages; with no source in its spread the line is the entry's own source.
  it('gives a kindred its spread too', () => {
    const entry = raceEntry({ ...ctx, all: withSpread('race', { spread: { blocks: [{ p: 'They live on stilts.' }] } }) }, 'stone-kin')!;
    expect(entry.spread?.blocks).toEqual([{ kind: 'p', text: 'They live on stilts.' }]);
    expect(entry.spread?.source).toBe('Fen rules, p. 6');
  });

  // Purpose: with no spread the entry is today's pop-up, unchanged (B2), and its after-level text is not shown (B5).
  it('keeps today’s entry with no spread, and shows no after-level text', () => {
    const today = classEntry(ctx, 'lantern-warden');
    const entry = classEntry({ ...ctx, all: withSpread('class', { afterLevel }) }, 'lantern-warden')!;
    expect(entry.spread).toBeUndefined();
    expect(entry).toEqual(today);
    expect(JSON.stringify(entry)).not.toContain('lantern-house');
  });
});
