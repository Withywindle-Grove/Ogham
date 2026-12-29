// The words of a creation step (stepWords.ts; #2492; 07, "The words of a creation step"). Invented content only.
import { describe, expect, it } from 'vitest';
import { ADJUST_PANEL, LEANING_PANEL, METHOD_PANEL } from '../../testing/stepWordsPack.ts';
import type { CampaignSetting } from './settingInPlay.ts';
import { markedWords, packSaying, stepPage, stepRules, stepWords, type StepSection } from './stepWords.ts';

type ChosenEntry = CampaignSetting['all'][number];
const rules = (gmReference: unknown[], packId = 'fen') => ({ id: `${packId}-rules`, packId, kind: 'rulesSet', packEntryId: 'rules', name: 'Rules', data: { id: 'rules', gmReference } }) as unknown as ChosenEntry;
const top = (data: Record<string, unknown>, packId = 'fen') => ({ id: `${packId}-${String(data.id)}`, packId, kind: 'gmReferencePanel', packEntryId: String(data.id), name: String(data.title), data }) as unknown as ChosenEntry;
const setting = (all: ChosenEntry[], on: string[] = []) => ({ all, choices: Object.fromEntries(on.map((id) => [id, 'on'])) });
const names = (sections: readonly StepSection[]) => sections.map((s) => s.title);
const METHODS = ['kindred-first', 'calling-only'];
const page = (on: string[] = []) => stepPage(stepWords(setting([rules([METHOD_PANEL])], on), 'method'), METHODS)!;

describe('the words of a creation step', () => {
  // Purpose: the first free block is the step's title and line, each method has its own blocks in the pack's order, the
  // other free blocks are the rules; an entry with no mark is on no step.
  it('gives the first free words, each choice its own, and the rest as rules', () => {
    const own = page();
    expect(own.intro?.title).toBe('Two Ways to Begin');
    expect(names(own.of('kindred-first'))).toEqual(['Kindred, then calling', 'Kindred and Calling Apart']);
    expect(names(own.of('calling-only'))).toEqual(['Calling as kindred', 'Where They Were Born']);
    expect(names(own.rules)).toEqual(['Which Way to Take', 'For and Against']);
    expect(own.of('point-buy')).toEqual([]);
    expect(stepWords(setting([rules([METHOD_PANEL])]), 'scores')).toEqual([]);
  });

  // Purpose: an optional rule's text shows only while the rule is on, and with two named, only while both are.
  it('shows the text of an optional rule only while every rule it names is on', () => {
    expect(names(page(['fen-two-bands']).of('kindred-first'))).toContain('Two Callings at Once');
    expect(names(page(['fen-two-bands']).rules)).not.toContain('Rules a Table May Add');
    expect(names(page(['fen-omens']).rules)).not.toContain('Rules a Table May Add');
    expect(names(page(['fen-two-bands', 'fen-omens']).rules)).toContain('Rules a Table May Add');
    const odd = (optionalRule: unknown) => markedWords({ heading: 'Odd', text: 'x', step: 'method', optionalRule }, 'method', {}, { key: 'k', packId: 'fen', title: '' });
    for (const rule of [[], '', 3, null, 'no-such-rule']) expect(odd(rule)).toEqual([]);
  });

  // Purpose: no words come from a panel that is the GM's alone, however its mark is written; one that lists only other
  // fields is open.
  it('reads no panel of the GM alone', () => {
    const marked = { id: 'secret', title: 'Secret', entries: [{ heading: 'Hidden', text: 'x', step: 'method', choice: 'calling-only' }] };
    for (const gmOnly of [true, 'yes', 1, ['entries']]) expect(stepWords(setting([top({ ...marked, gmOnly })]), 'method')).toEqual([]);
    expect(stepWords(setting([rules([{ ...marked, gmOnly: true }])]), 'method')).toEqual([]);
    expect(names(stepWords(setting([top({ ...marked, gmOnly: ['provenance'] })]), 'method'))).toEqual(['Hidden']);
  });

  // Purpose: one pack's page, never two mixed: the pack that has the choices, else the first that names one of them; a
  // page that names no method is no page.
  it('keeps to one pack', () => {
    const entry = (heading: string, choice?: string) => ({ heading, text: 'x', step: 'method', ...(choice ? { choice } : {}) });
    const two = stepWords(setting([top({ id: 'a', title: 'A', entries: [entry('Reed free'), entry('Reed way', 'calling-only')] }, 'reed'), rules([METHOD_PANEL])]), 'method');
    expect(stepPage(two, METHODS, 'fen')?.intro?.title).toBe('Two Ways to Begin');
    expect(stepPage(two, METHODS)?.intro?.title).toBe('Reed free');
    expect(stepPage(two, METHODS, 'fen')?.rules.every((r) => r.packId === 'fen')).toBe(true);
    expect(stepPage(stepWords(setting([top({ id: 'a', title: 'A', entries: [entry('Free')] })]), 'method'), METHODS)).toBeNull();
    expect(stepPage([], METHODS)).toBeNull();
  });

  // Purpose (#2500): the alignments' words are found by the alignment's name, however its capitals stand, on a whole
  // entry and on a lead block; the free words are the opening and the rules.
  it("gives each alignment its own words by its name", () => {
    const who = stepPage(stepWords(setting([rules([LEANING_PANEL])]), 'who'), ['Lantern', 'Reed', 'Mire'])!;
    expect(who.intro?.title).toBe('Leaning');
    expect(['Lantern', 'Reed', 'Mire'].map((name) => names(who.of(name)))).toEqual([['Lanternwise'], ['Reedwise'], ['Mire']]);
    expect(names(who.rules)).toEqual(['Telling Your Leaning', 'Living by Your Leaning']);
    expect(who.of('Tide')).toEqual([]);
  });

  // Purpose (#2500): a step with no choices shows one pack's rules: the pack whose rule is in force, else the top one's.
  it('keeps the rules of a step with no choices to one pack', () => {
    const two = stepWords(setting([rules([ADJUST_PANEL]), rules([{ ...ADJUST_PANEL, entries: [{ heading: 'Reed trade', text: 'x', step: 'adjust' }] }], 'reed')]), 'adjust');
    expect(names(stepRules(two, 'fen'))).toEqual(['Trade One Score for Another']);
    expect(names(stepRules(two))).toEqual(['Reed trade']);
    expect(names(stepRules(two, 'mud'))).toEqual([]);
    expect(stepRules([])).toEqual([]);
    const set = (packId: string, own: Record<string, unknown>, optionOff = false) => ({ packId, rules: own, optionOff });
    const stack = { rulesSetsByPack: [set('fen', { abilityAdjustment: {} }), set('reed', {}), set('mud', { abilityAdjustment: {} }, true)] } as unknown as CampaignSetting;
    expect(packSaying(stack, 'abilityAdjustment')).toBe('fen');
    expect(packSaying(stack, 'alignmentNotes')).toBeUndefined();
  });

  // Purpose: the mark may stand on one lead block inside a longer text (a class's ability): that paragraph alone is
  // read, whole, under its lead; a mark on the piece gives the whole piece; a mark on any other block gives nothing.
  it('reads one marked lead of a longer text', () => {
    const lead = { lead: 'Prayer.', text: 'A chaplain prays [[mark:i|at dawn]].', step: 'spells' };
    const ability = { name: 'Rites', note: { blocks: [{ p: 'Bells first.' }, lead, { p: 'Low.', step: 'spells' }] } };
    const at = { key: 'k', packId: 'fen', title: 'Marsh Chaplain' };
    const [found, ...rest] = markedWords(ability, 'spells', {}, at);
    expect(rest).toEqual([]);
    expect(found!.title).toBe('Prayer');
    expect(JSON.stringify(found!.entries)).toContain('[[mark:i|at dawn]]');
    expect(JSON.stringify(found!.entries)).not.toContain('Bells first');
    const whole = markedWords({ ...ability, step: 'spells' }, 'spells', {}, at);
    expect(names(whole)).toEqual(['Rites']);
    expect(JSON.stringify(whole)).toContain('Bells first');
    expect(markedWords({ note: { blocks: [{ ...lead, optionalRule: 'fen-omens' }] } }, 'spells', {}, at)).toEqual([]);
  });
});
