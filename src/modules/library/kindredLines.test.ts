// Which kindred abilities a rule gives (spec kindred-abilities-line, seam 1: the app's rules without a screen; ticket
// #780). Invented packs only (hard rule 2): Fen Rules' rules "Open lineages", "Hill blood", "Old pacts" and "The
// drowned compact"; kindreds Fenfolk, Hillfolk, Marsh-kin; abilities Bog sight, Reed step, Lantern eye, Stone sense.
import { describe, expect, it } from 'vitest';
import { abilityWords, kindredAbilityLines, kindredChanges, kindredChangeWords, kindredLineWords, kindredPopUpTitle, kindredsAllowedAt, kindredsOf, joinNames, LINE_CUT, setupKindredReading, type KindredInput, type RuleInput } from './kindredLines.ts';
import { raceInPlay } from './raceOptions.ts';

const ability = (name: string) => ({ name, effect: `${name}: the pack's words.` });
const kindred = (id: string, name: string, data: Record<string, unknown> = {}): KindredInput => ({ id, name, data: { id, name, ...data } });
const onOff = [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }];
const rule = (id: string, current: string | null, choices: RuleInput['choices'] = onOff, keys: string[] = [id]): RuleInput => ({ choices, keys, current });
const words = (kindreds: KindredInput[], choices: Record<string, string>, r: RuleInput) => kindredAbilityLines(kindreds, choices, r).map((line) => kindredLineWords(line, r).text);

const fenfolk = kindred('fenfolk', 'Fenfolk', {
  abilities: [ability('Webbed feet')],
  optionalAbilities: { whenOption: 'open-lineages=on', abilities: [ability('Bog sight'), ability('Reed step')] },
});
const hillfolk = kindred('hillfolk', 'Hillfolk', { byOption: { 'hill-blood=on': { abilities: [ability('Stone sense')] } } });
const pacts = [{ id: 'closed', name: 'Closed' }, { id: 'some', name: 'Some' }, { id: 'open', name: 'Open' }];
const marshKin = kindred('marsh-kin', 'Marsh-kin', { byOption: { 'old-pacts=open': { abilities: [ability('Reed step'), ability('Lantern eye')] } } });

describe('the reader: which kindred abilities a rule gives', () => {
  // Purpose: a switch that is on and gives a kindred's optional abilities (behind `whenOption`) says "Also gives";
  // turned off, the same rule says "Turning it on also gives". The kindred's own ability is never on the line.
  it('reads a switch on and off, optionalAbilities behind whenOption', () => {
    expect(words([fenfolk], { 'open-lineages': 'on' }, rule('open-lineages', 'on'))).toEqual(['Also gives Fenfolk: Bog sight and Reed step.']);
    expect(words([fenfolk], { 'open-lineages': 'off' }, rule('open-lineages', 'off'))).toEqual(['Turning it on also gives Fenfolk: Bog sight and Reed step.']);
  });

  // Purpose: the abilities of a kindred's `byOption` for a choice count as given, the other way a pack writes it (ka-2).
  it('reads a byOption’s abilities', () => {
    expect(words([hillfolk], {}, rule('hill-blood', 'off'))).toEqual(['Turning it on also gives Hillfolk: Stone sense.']);
  });

  // Purpose: a rule of three choices whose giving choice is not current names the choice: "Choosing Open also gives".
  it('names the giving choice of a rule of three', () => {
    expect(words([marshKin], { 'old-pacts': 'some' }, rule('old-pacts', 'some', pacts))).toEqual(['Choosing Open also gives Marsh-kin: Reed step and Lantern eye.']);
    expect(words([marshKin], { 'old-pacts': 'open' }, rule('old-pacts', 'open', pacts))).toEqual(['Also gives Marsh-kin: Reed step and Lantern eye.']);
  });

  // Purpose: a key naming two choices counts for each (of-12); the two choices give the same, so they make one line,
  // "Choosing Some or Open also gives", or the current choice's "Also gives" when it is among them.
  it('a key naming two choices: one line for both', () => {
    const k = kindred('marsh-kin', 'Marsh-kin', { byOption: { 'old-pacts=some,old-pacts=open': { abilities: [ability('Lantern eye')] } } });
    expect(words([k], { 'old-pacts': 'closed' }, rule('old-pacts', 'closed', pacts))).toEqual(['Choosing Some or Open also gives Marsh-kin: Lantern eye.']);
    const lines = kindredAbilityLines([k], { 'old-pacts': 'open' }, rule('old-pacts', 'open', pacts));
    expect(lines.map((l) => [l.choices, l.opening])).toEqual([[['some', 'open'], 'current']]);
    expect(kindredLineWords(lines[0]!, rule('old-pacts', 'open', pacts)).text).toBe('Also gives Marsh-kin: Lantern eye.');
  });

  // Purpose: two choices that give different abilities get a line each, the current choice's first, then the rule's order.
  it('two choices giving different abilities: two lines, the current first', () => {
    const k = kindred('marsh-kin', 'Marsh-kin', { byOption: { 'old-pacts=some': { abilities: [ability('Lantern eye')] }, 'old-pacts=open': { abilities: [ability('Reed step')] } } });
    expect(words([k], { 'old-pacts': 'open' }, rule('old-pacts', 'open', pacts))).toEqual(['Also gives Marsh-kin: Reed step.', 'Choosing Some also gives Marsh-kin: Lantern eye.']);
    expect(words([k], { 'old-pacts': 'closed' }, rule('old-pacts', 'closed', pacts))).toEqual(['Choosing Some also gives Marsh-kin: Lantern eye.', 'Choosing Open also gives Marsh-kin: Reed step.']);
  });

  // Purpose: a key with no choice reads the rule's `on` choice.
  it('a key with no choice reads the on choice', () => {
    const k = kindred('fenfolk', 'Fenfolk', { optionalAbilities: { whenOption: 'open-lineages', abilities: [ability('Bog sight')] } });
    expect(words([k], { 'open-lineages': 'on' }, rule('open-lineages', 'on'))).toEqual(['Also gives Fenfolk: Bog sight.']);
  });

  // Purpose: an ability the kindred already has by its own `abilities` is never given, even when a choice adds it again.
  it('an ability the kindred already has is not given', () => {
    const k = kindred('fenfolk', 'Fenfolk', { abilities: [ability('Bog sight')], byOption: { 'open-lineages=on': { abilities: [ability('Bog sight')] } } });
    expect(words([k], { 'open-lineages': 'on' }, rule('open-lineages', 'on'))).toEqual([]);
  });

  // Purpose: a rule that only lifts class or level limits or changes scores gives no ability, so it has no line (ka-2).
  it('limits and score changes only: no line', () => {
    const k = kindred('fenfolk', 'Fenfolk', {
      classMaxLevels: { 'lantern-warden': 6 },
      byOption: { 'open-lineages=on': { classMaxLevels: {}, npcOnlyClasses: [], abilityModifiers: { strength: 1 } } },
      optionalAbilities: { whenOption: 'open-lineages=on', abilityModifiers: { wisdom: 1 } },
    });
    expect(kindredAbilityLines([k], { 'open-lineages': 'on' }, rule('open-lineages', 'on'))).toEqual([]);
  });

  // Purpose: a rule decided by a clash callout has no current choice of its own, so each giving choice reads
  // "Choosing <choice> also gives", a switch's on choice included.
  it('a rule decided above reads "Choosing … also gives"', () => {
    expect(words([fenfolk], { 'open-lineages': 'on' }, rule('open-lineages', null))).toEqual(['Choosing On also gives Fenfolk: Bog sight and Reed step.']);
    expect(words([marshKin], { 'old-pacts': 'open' }, rule('old-pacts', null, pacts))).toEqual(['Choosing Open also gives Marsh-kin: Reed step and Lantern eye.']);
  });

  // Purpose: several kindreds on one line: each name, a colon, its abilities ("A, B and C"), separated by "; ",
  // kindreds in the order given (the pack's).
  it('several kindreds: colon after each, semicolon between', () => {
    const k = kindred('hillfolk', 'Hillfolk', { byOption: { 'open-lineages=on': { abilities: [ability('Stone sense'), ability('Reed step'), ability('Lantern eye')] } } });
    expect(words([fenfolk, k], { 'open-lineages': 'on' }, rule('open-lineages', 'on'))).toEqual(['Also gives Fenfolk: Bog sight and Reed step; Hillfolk: Stone sense, Reed step and Lantern eye.']);
    expect(joinNames(['A'])).toBe('A');
    expect(joinNames(['A', 'B', 'C'], 'or')).toBe('A, B or C');
  });

  // Purpose: page 73's row 4 is cut after its fifth name (130 characters; the sixth would make 144), names joined by
  // ", ", ending ", and 4 more ›" with no full stop; N counts the abilities not named.
  it('the 140-character cut: page 73’s row 4', () => {
    const longName = 'Children of the Drowned Lantern Marshes and Their Kin';
    const gift = (names: string[]) => ({ byOption: { 'drowned-compact=on': { abilities: names.map(ability) } } });
    const kindreds = [
      kindred('children', longName, gift(['Bog sight', 'Reed step', 'Lantern eye'])),
      kindred('fenfolk', 'Fenfolk', gift(['Mire walk', 'Eel grip', 'Still breath', 'Fog voice', 'Peat craft', 'Heron wait'])),
    ];
    const r = rule('drowned-compact', 'on');
    const [line] = kindredAbilityLines(kindreds, { 'drowned-compact': 'on' }, r);
    const cut = kindredLineWords(line!, r);
    expect(cut.text).toBe(`Also gives ${longName}: Bog sight, Reed step, Lantern eye; Fenfolk: Mire walk, Eel grip, and 4 more ›`);
    expect(cut.more).toBe(4);
    expect(cut.kindreds).toEqual([{ name: longName, abilities: 'Bog sight, Reed step, Lantern eye' }, { name: 'Fenfolk', abilities: 'Mire walk, Eel grip' }]);
    // The words before the link, its comma included: 130; with "Still breath" they would be 144.
    const before = `${cut.opening} ${cut.kindreds.map((k) => `${k.name}: ${k.abilities}`).join('; ')},`;
    expect(before.length).toBe(130);
    expect(`${before.slice(0, -1)}, Still breath,`.length).toBe(144);
    expect(LINE_CUT).toBe(140);
  });

  // Purpose: a cut line always names at least one ability, and never says "and 0 more".
  it('a cut names at least one and leaves at least one for the link', () => {
    const huge = 'A'.repeat(150);
    const r = rule('drowned-compact', 'on');
    const k = kindred('huge', huge, { byOption: { 'drowned-compact=on': { abilities: [ability('Bog sight'), ability('Reed step')] } } });
    expect(kindredLineWords(kindredAbilityLines([k], { 'drowned-compact': 'on' }, r)[0]!, r).text).toBe(`Also gives ${huge}: Bog sight, and 1 more ›`);
    const one = kindred('huge', huge, { byOption: { 'drowned-compact=on': { abilities: [ability('Bog sight')] } } });
    expect(kindredLineWords(kindredAbilityLines([one], { 'drowned-compact': 'on' }, r)[0]!, r).more).toBe(0);
  });

  // Purpose: the pop-up's title is "<rule> also gives" for the current choice's line, and takes the line's opening
  // otherwise (B1, ruled at sitting B).
  it('the pop-up’s title follows the line', () => {
    expect(kindredPopUpTitle('The drowned compact', 'Also gives')).toBe('The drowned compact also gives');
    expect(kindredPopUpTitle('Old pacts', 'Choosing Open also gives')).toBe('Old pacts: choosing Open also gives');
    expect(kindredPopUpTitle('Hill blood', 'Turning it on also gives')).toBe('Hill blood: turning it on also gives');
  });

  // Purpose: the pop-up shows each ability with the pack's words, so a line keeps each ability's fields.
  it('keeps each ability’s fields for the pop-up', () => {
    const [line] = kindredAbilityLines([hillfolk], {}, rule('hill-blood', 'off'));
    expect(line!.gifts).toEqual([{ id: 'hillfolk', name: 'Hillfolk', abilities: [{ name: 'Stone sense', data: ability('Stone sense') }] }]);
  });

  // Purpose: the other rules stay at the campaign's choices: an ability behind a follow-up rule is given by the main
  // rule only while the follow-up is on.
  it('the other rules stay at the campaign’s choices', () => {
    const k = kindred('fenfolk', 'Fenfolk', { byOption: { 'open-lineages=on': { optionalAbilities: { whenOption: 'kin-gifts=on', abilities: [ability('Bog sight')] } } } });
    expect(words([k], { 'open-lineages': 'off', 'kin-gifts': 'on' }, rule('open-lineages', 'off'))).toEqual(['Turning it on also gives Fenfolk: Bog sight.']);
    expect(words([k], { 'open-lineages': 'off', 'kin-gifts': 'off' }, rule('open-lineages', 'off'))).toEqual([]);
  });

  // Purpose: the reader reads; raceInPlay's own results for the same kindreds and choices do not change.
  it('raceInPlay’s results do not change', () => {
    const before = JSON.stringify([fenfolk, hillfolk, marshKin].map((k) => raceInPlay(k.data, { 'open-lineages': 'on', 'hill-blood': 'off', 'old-pacts': 'some' })));
    kindredAbilityLines([fenfolk, hillfolk, marshKin], { 'open-lineages': 'on', 'hill-blood': 'off', 'old-pacts': 'some' }, rule('old-pacts', 'some', pacts));
    expect(JSON.stringify([fenfolk, hillfolk, marshKin].map((k) => raceInPlay(k.data, { 'open-lineages': 'on', 'hill-blood': 'off', 'old-pacts': 'some' })))).toBe(before);
    expect((raceInPlay(fenfolk.data, { 'open-lineages': 'on' }).abilities as { name: string }[]).map((a) => a.name)).toEqual(['Webbed feet', 'Bog sight', 'Reed step']);
  });
});

describe('only allowed kindreds (ka-4)', () => {
  // Purpose: on set-up step 3, a kindred its pick list leaves out is not on the line, so a rule that gives only to it
  // has no line; allowed again, the line comes back.
  it('set-up step 3: a kindred off its pick list is left out, and back when allowed', () => {
    const groups = [{ id: 'kin-list', name: 'Kindreds', mode: 'pickMany' as const, of: 'races' as const }];
    const entry = { kind: 'race', packEntryId: 'hillfolk', name: 'Hillfolk', data: { ...hillfolk.data, group: 'kin-list' } };
    const allowed = (choices: Record<string, string>) => kindredsAllowedAt([{ kind: 'setting', optionChoices: choices, groups, entries: [entry] }]);
    expect(allowed({ '$pick:hillfolk': 'off' })).toEqual([]);
    expect(words(allowed({ '$pick:hillfolk': 'off' }), {}, rule('hill-blood', 'off'))).toEqual([]);
    expect(words(allowed({}), {}, rule('hill-blood', 'off'))).toEqual(['Turning it on also gives Hillfolk: Stone sense.']);
  });

  // Purpose: set-up step 3 keeps one copy per kindred: the first pack's (the top of the stack, as the caller passes them).
  it('set-up step 3: one copy per kindred, the first pack’s', () => {
    const top = { kind: 'race', packEntryId: 'hillfolk', name: 'Hillfolk', data: { name: 'Hillfolk' } };
    const below = { kind: 'race', packEntryId: 'hillfolk', name: 'Hillfolk', data: hillfolk.data };
    expect(kindredsAllowedAt([{ kind: 'homebrew', optionChoices: {}, entries: [top] }, { kind: 'setting', optionChoices: {}, entries: [below] }])).toEqual([{ id: 'hillfolk', name: 'Hillfolk', data: { name: 'Hillfolk' } }]);
  });

  // Purpose: on Rules for this campaign, the kindreds are those in play in the setting, each read from its raw entry
  // (the pack's fields, not the setting's, which already carry the current choice); one switched off is left out.
  it('Rules for this campaign: the kindreds in play, as the pack wrote them', () => {
    const inPlay = [
      { kind: 'race', packId: 'fen', packEntryId: 'fenfolk', name: 'Fenfolk' },
      { kind: 'class', packId: 'fen', packEntryId: 'lantern-warden', name: 'Lantern Warden' },
    ];
    const raw = [
      { kind: 'race', packId: 'other', packEntryId: 'fenfolk', data: { name: 'Fenfolk' } },
      { kind: 'race', packId: 'fen', packEntryId: 'fenfolk', data: fenfolk.data },
      { kind: 'race', packId: 'fen', packEntryId: 'hillfolk', data: hillfolk.data },
    ];
    expect(kindredsOf(inPlay, raw)).toEqual([{ id: 'fenfolk', name: 'Fenfolk', data: fenfolk.data }]);
  });
});

describe('the "Change <rule>?" pop-up: gained and lost (ka-8)', () => {
  // Purpose: per kindred, the abilities gained and lost by the whole change, gains first, names joined as on the row,
  // never cut; a kindred with neither says nothing.
  it('gains and losses for a change, and their words', () => {
    const on = kindredChanges([fenfolk, hillfolk], { 'open-lineages': 'off' }, { 'open-lineages': 'on' });
    expect(on).toEqual([{ id: 'fenfolk', name: 'Fenfolk', gained: ['Bog sight', 'Reed step'], lost: [] }]);
    expect(kindredChangeWords(on)).toEqual(['Fenfolk characters gain Bog sight and Reed step.']);
    expect(kindredChangeWords(kindredChanges([fenfolk], { 'open-lineages': 'on' }, { 'open-lineages': 'off' }))).toEqual(['Fenfolk characters lose Bog sight and Reed step.']);
    expect(kindredChanges([hillfolk], { 'open-lineages': 'on' }, { 'open-lineages': 'off' })).toEqual([]);
  });

  // Purpose: a plan that moves an add-on with the rule counts both: turning a rule off that hides its add-on loses the
  // add-on's ability too, and a kindred can gain one and lose another in the same change.
  it('a plan that moves an add-on', () => {
    const k = kindred('marsh-kin', 'Marsh-kin', {
      byOption: { 'old-pacts=open': { abilities: [ability('Reed step')] }, 'old-pacts=closed': { abilities: [ability('Stone sense')] } },
      optionalAbilities: { whenOption: 'pact-gifts=on', abilities: [ability('Lantern eye')] },
    });
    const changes = kindredChanges([k], { 'old-pacts': 'open', 'pact-gifts': 'on' }, { 'old-pacts': 'closed', 'pact-gifts': 'off' });
    expect(kindredChangeWords(changes)).toEqual(['Marsh-kin characters gain Stone sense.', 'Marsh-kin characters lose Reed step and Lantern eye.']);
  });
});

describe('the rows’ reading (ticket #781)', () => {
  // Purpose: the pop-up shows an ability's note, plain or in blocks, else its blurb, else nothing (C5: the name alone).
  it('an ability’s words', () => {
    expect(abilityWords({ name: 'Bog sight', note: ' Sees through mist. ' })).toBe('Sees through mist.');
    expect(abilityWords({ name: 'Bog sight', note: { blocks: [{ p: 'Sees through mist.' }] } })).toBe('Sees through mist.');
    expect(abilityWords({ name: 'Reed step', blurb: 'Moves through reeds.' })).toBe('Moves through reeds.');
    expect(abilityWords({ name: 'Lantern eye' })).toBe('');
  });

  // Purpose: set-up step 3 reads its draft choices as an attached campaign would: a rule with no choice made at its
  // default, under its bare id and its pack's keys, so a second pack's cross-pack key counts on it (cl-1); a kindred the
  // pack's gate keeps out gives no line (ka-4).
  it('set-up step 3: the draft choices, the pack keys and the allowed kindreds', () => {
    const opt = (id: string) => ({ kind: 'option', packEntryId: id, name: 'Open lineages', data: { id, name: 'Open lineages', default: 'off', choices: onOff } });
    const race = (id: string, name: string, data: Record<string, unknown>) => ({ kind: 'race', packEntryId: id, name, data: { id, name, ...data } });
    const fen = { packId: 'row-fen', kind: 'setting' as const, metaId: 'fen-rules', refId: 'fen-rules', optionChoices: {}, entries: [opt('open-lineages'), race('fenfolk', 'Fenfolk', fenfolk.data)] };
    const zine = { packId: 'row-zine', kind: 'homebrew' as const, metaId: 'reed-zine', optionChoices: {}, entries: [race('hillfolk', 'Hillfolk', { byOption: { 'fen-rules:open-lineages=on': { abilities: [ability('Stone sense')] } } })] };
    const rule = { id: 'open-lineages', name: 'Open lineages', choices: onOff };
    const text = (packs: (typeof fen | typeof zine)[], current: string) => setupKindredReading(packs).lines('row-fen', rule, current).map((l) => l.words.text);
    // Kindreds in alphabetical order (Francis 2026-12-08, the review of #793).
    expect(text([zine, fen], 'off')).toEqual(['Turning it on also gives Fenfolk: Bog sight and Reed step; Hillfolk: Stone sense.']);
    expect(setupKindredReading([zine, fen]).lines('row-fen', rule, 'on')[0]!.title).toBe('Open lineages also gives');
    // A kindred the gate keeps out (a pick list it is off) is left out.
    const groups = [{ id: 'kin-list', name: 'Kindreds', mode: 'pickMany' as const, of: 'races' as const }];
    const listed = zine.entries.map((e) => ({ ...e, data: { ...e.data, group: 'kin-list' } }));
    const gated = { ...zine, groups, entries: listed, optionChoices: { '$pick:hillfolk': 'off' } };
    expect(text([gated, fen], 'off')).toEqual(['Turning it on also gives Fenfolk: Bog sight and Reed step.']);
  });
});
