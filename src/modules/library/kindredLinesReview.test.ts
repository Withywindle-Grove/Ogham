// The kindred abilities line after the review of #793 (spec kindred-abilities-line, seam 1; Francis's three rulings of
// 2026-12-08 and the review's nits). Invented packs only (hard rule 2): rules "Open lineages", "Night rules", "Hill
// blood"; kindreds Fenfolk, Hillfolk, Ashborn; abilities Webbed feet, Night eye, Bog sight, Stone sense.
import { describe, expect, it } from 'vitest';
import { abilityWords, kindredAbilityLines, kindredChanges, kindredChangeWords, kindredLineWords, kindredsAllowedAt, kindredsOf, setupKindredReading, type KindredInput, type RuleInput } from './kindredLines.ts';

describe('the review of #793: what a rule gives', () => {
  // Purpose: a kindred's own ability behind its own `option` is a third way a rule gives (Francis 2026-12-08): the
  // row of the rule its option names says it, and "Change <rule>?" says it is lost; a plain own ability is never given.
  it.fails('an own ability behind its own option counts as given', () => {
    const onOff = [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }];
    const rule = (current: string): RuleInput => ({ choices: onOff, keys: ['open-lineages'], current });
    const fenfolk: KindredInput = { id: 'fenfolk', name: 'Fenfolk', data: { name: 'Fenfolk', abilities: [{ name: 'Webbed feet' }, { name: 'Night eye', option: 'open-lineages=on' }] } };
    const text = (current: string) => kindredAbilityLines([fenfolk], { 'open-lineages': current }, rule(current)).map((l) => kindredLineWords(l, rule(current)).text);
    expect(text('on')).toEqual(['Also gives Fenfolk: Night eye.']);
    expect(text('off')).toEqual(['Turning it on also gives Fenfolk: Night eye.']);
    expect(kindredChangeWords(kindredChanges([fenfolk], { 'open-lineages': 'on' }, { 'open-lineages': 'off' }))).toEqual(['Fenfolk characters lose Night eye.']);
  });

  // Purpose: an ability a rule gives that carries its own `option` not in force is not in play (plf-11), so the line
  // does not name it; the rule its own option names gives it instead (review finding 1).
  it.fails('a given ability whose own option is off is not on the line', () => {
    const onOff = [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }];
    const fenfolk: KindredInput = { id: 'fenfolk', name: 'Fenfolk', data: { name: 'Fenfolk', optionalAbilities: { whenOption: 'open-lineages=on', abilities: [{ name: 'Bog sight', option: 'night-rules=on' }] } } };
    const choices = { 'open-lineages': 'on', 'night-rules': 'off' };
    const lineages: RuleInput = { choices: onOff, keys: ['open-lineages'], current: 'on' };
    const night: RuleInput = { choices: onOff, keys: ['night-rules'], current: 'off' };
    expect(kindredAbilityLines([fenfolk], choices, lineages)).toEqual([]);
    expect(kindredAbilityLines([fenfolk], choices, night).map((l) => kindredLineWords(l, night).text)).toEqual(['Turning it on also gives Fenfolk: Bog sight.']);
  });
});

describe('the review of #793: kindreds in alphabetical order', () => {
  // Purpose: on Rules for this campaign the kindreds come in alphabetical order by name, not the setting's (row id)
  // order, and the stack decides between two of one name (Francis 2026-12-08, as creation's Kindred step, cs-38).
  it.fails('Rules for this campaign: kindreds alphabetical, the stack between two of one name', () => {
    const inPlay = [
      { kind: 'race', packId: 'zine', packEntryId: 'hillfolk', name: 'Hillfolk' },
      { kind: 'race', packId: 'fen', packEntryId: 'fenfolk-low', name: 'Fenfolk' },
      { kind: 'race', packId: 'zine', packEntryId: 'fenfolk-high', name: 'Fenfolk' },
      { kind: 'race', packId: 'fen', packEntryId: 'ashborn', name: 'Ashborn' },
    ];
    const raw = inPlay.map((e) => ({ kind: e.kind, packId: e.packId, packEntryId: e.packEntryId, data: { name: e.name } }));
    // Through a cast: this test was committed failing before `kindredsOf` took the stack order (bq-6).
    const inOrder = kindredsOf as (shown: typeof inPlay, asWritten: typeof raw, packOrder: readonly string[]) => KindredInput[];
    expect(inOrder(inPlay, raw, ['zine', 'fen']).map((k) => k.id)).toEqual(['ashborn', 'fenfolk-high', 'fenfolk-low', 'hillfolk']);
  });

  // Purpose: on set-up step 3 the allowed kindreds come alphabetically too, so the line names them in that order.
  it.fails('set-up step 3: kindreds alphabetical on the line', () => {
    const race = (id: string, name: string, data: Record<string, unknown>) => ({ kind: 'race', packEntryId: id, name, data: { id, name, ...data } });
    const gives = (name: string) => ({ byOption: { 'open-lineages=on': { abilities: [{ name }] } } });
    const pack = {
      packId: 'row-fen',
      kind: 'setting' as const,
      optionChoices: {},
      entries: [
        { kind: 'option', packEntryId: 'open-lineages', name: 'Open lineages', data: { id: 'open-lineages', name: 'Open lineages', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] } },
        race('hillfolk', 'Hillfolk', gives('Stone sense')),
        race('fenfolk', 'Fenfolk', gives('Bog sight')),
      ],
    };
    expect(kindredsAllowedAt([pack]).map((k) => k.name)).toEqual(['Fenfolk', 'Hillfolk']);
    const rule = { id: 'open-lineages', name: 'Open lineages', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] };
    expect(setupKindredReading([pack]).lines('row-fen', rule, 'off').map((l) => l.words.text)).toEqual(['Turning it on also gives Fenfolk: Bog sight; Hillfolk: Stone sense.']);
  });
});

describe('the review of #793: small faults', () => {
  // Purpose: a rule whose id is also a name every object inherits ("constructor") still gets its bare key and its
  // line on set-up step 3 (review finding 3).
  it.fails('set-up step 3: a rule named like an inherited key still has its line', () => {
    const pack = {
      packId: 'row-fen',
      kind: 'setting' as const,
      optionChoices: {},
      entries: [
        { kind: 'option', packEntryId: 'constructor', name: 'Builders', data: { id: 'constructor', name: 'Builders', default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] } },
        { kind: 'race', packEntryId: 'fenfolk', name: 'Fenfolk', data: { id: 'fenfolk', name: 'Fenfolk', byOption: { 'constructor=on': { abilities: [{ name: 'Bog sight' }] } } } },
      ],
    };
    const rule = { id: 'constructor', name: 'Builders', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] };
    expect(setupKindredReading([pack]).lines('row-fen', rule, 'off').map((l) => l.words.text)).toEqual(['Turning it on also gives Fenfolk: Bog sight.']);
  });

  // Purpose: the pop-up reads an ability's words as creation does: its note, else its blurb, else its summary.
  it.fails('an ability’s words fall back to its summary', () => {
    expect(abilityWords({ name: 'Stone sense', summary: 'Hears the stone.' })).toBe('Hears the stone.');
  });
});
