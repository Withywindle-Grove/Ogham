// @vitest-environment jsdom
// Attack and damage bonuses on the Player tab (#2598; frames situation-attack, -weapon, -sling and -page, approved
// 2026-12-30), as a player reads them from the pack's own field. Invented names and numbers. The layout is
// tests/layout/situationBonuses.spec.ts's.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { createFakeDb } from '../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN, type P1Head } from '../testing/layoutP1Character.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { settingFills } from './fromSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

beforeEach(() => {
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

async function open(head: P1Head) {
  const world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack: JSON.parse(fixture) as Record<string, Record<string, unknown>[]>, head });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await waitFor(() => expect(rowOf('Eel knife')).toBeDefined());
  return user;
}
const rowOf = (name: string) => [...document.querySelectorAll<HTMLElement>('.player-page .hand-row__open')].find((e) => e.textContent?.includes(name));
const atTimes = (dialog: HTMLElement) => [...dialog.querySelectorAll('.at-times__row')].map((r) => [...r.querySelectorAll('.at-times__words, .at-times__then p')].map((p) => p.textContent));

/** Opens a tile's pop-up, its rows as read: what always holds, then each situation with who gives it and what holds then. */
async function popUp(user: Awaited<ReturnType<typeof open>>, tile: RegExp, name: string) {
  await user.click(screen.getByRole('button', { name: tile }));
  const dialog = await screen.findByRole('dialog', { name });
  const read = (row: Element, ...parts: string[]) => parts.map((part) => row.querySelector(part)!.textContent);
  return {
    dialog,
    counted: [...dialog.querySelectorAll('.breakdown-sheet__row')].map((r) => read(r, '.breakdown-sheet__row-words', '.breakdown-sheet__row-number')),
    atTimes: [...dialog.querySelectorAll('.at-times__row')].map((r) => [r.querySelector('.at-times__words')!.firstChild!.textContent, r.querySelector('.at-times__from')!.textContent, ...[...r.querySelectorAll('.at-times__then p')].map((p) => p.textContent)]),
  };
}

describe('score, loyalty and save bonuses in the pop-ups (#2600; frame situation-score, approved 2026-12-30)', () => {
  // Purpose: a score's pop-up says the score then and what its table gives then; loyalty that always holds is counted;
  // the tile stays as it is.
  it("a score's pop-up has the score then, and counts the class's loyalty", async () => {
    const user = await open('situations');
    const charm = screen.getByRole('button', { name: /^Charm 11/ });
    expect(charm.textContent).not.toMatch(/13|traders/);
    const { counted, atTimes: then } = await popUp(user, /^Charm 11/, 'Charm');
    expect(counted).toEqual([
      ['Reaction', 'no change'],
      ['Hirelings', '+3'],
      ['Loyalty: 7 from Charm, −1 from Lantern Warden', '6'],
    ]);
    expect(then).toEqual([
      ['With marsh traders', '+2 from Bog folk, 16 at most', 'Charm 13', 'Reaction +1', 'Hirelings +4', 'Loyalty 7'],
      ['With herons', '+1 from Bog folk', 'Reaction +1'],
    ]);
  });

  // Purpose: a column read a step higher shows the better chance and who gives it (#2591).
  it("a score's pop-up shows the better chance and its source", async () => {
    const user = await open('situations');
    const { counted, atTimes: then } = await popUp(user, /^Grit 13/, 'Grit');
    expect(counted).toEqual([
      ['Hp', '+1'],
      ['Open doors: 3-in-6 from Grit, one step higher from Bog folk', '4-in-6'],
    ]);
    expect(then).toEqual([]);
  });

  // Purpose: the filled figure, which an activity's chance and the printed sheet read, is the same better chance; a step
  // in a situation alone leaves it.
  it('the filled figure takes the better chance, and only one that always holds', () => {
    const rules = { id: 'fen-rules', abilityModifiers: { GRT: [{ range: '2-9', openDoors: '1-in-8' }, { range: '10-20', openDoors: '3-in-8' }] } };
    const filled = (bonus: Record<string, unknown>) => {
      const setting = settingOfEntries([entryOf('rulesSet', rules), entryOf('hook', { id: 'fill-scores', kind: 'fill', when: 'abilityScoreChanged', from: 'abilityModifiers' }),entryOf('race', { id: 'bog-folk', name: 'Bog folk', bonuses: [{ columnSteps: { GRT: { openDoors: 1 } }, ...bonus }] })]);
      return settingFills(setting, { level: 1, scores: { GRT: 5 }, classRef: null, raceRef: 'bog-folk' }, []).filled['abilityModifiers.GRT'];
    };
    expect(filled({})).toEqual({ openDoors: '3-in-8' });
    expect(filled({ when: 'with a crowbar' })).toEqual({ openDoors: '1-in-8' });
  });

  // Purpose: a situation reads in its own words, and the save has one roll line: the other roll stands beside its die.
  it("a save's pop-up says each roll at times once, a situation in its own words", async () => {
    const user = await open('situations');
    const { dialog, counted, atTimes: then } = await popUp(user, /^Fever 13/, 'Fever');
    expect(counted).toEqual([['Lantern Warden at level 3', '13']]);
    expect(then).toEqual([
      ['While the lantern ward burns', '+2 from Bog folk', '11 or higher'],
      ['Vs venom', '+4 from Bog folk', '9 or higher'],
    ]);
    expect([...dialog.querySelectorAll('.roll-row')].map((r) => r.textContent)).toEqual(['Roll d20: 13 or higher succeeds.']);
  });
});

describe('attack and damage bonuses on the Player tab (#2598)', () => {
  // Purpose: the rows and the tile count what always holds (the dart's +1), and say nothing of a situation.
  it('the rows and the Attack tile count only what always holds', async () => {
    await open('situations');
    expect(rowOf('Eel dart')!.textContent).toContain('d20 +3 to hit, d4 damage');
    expect(rowOf('Eel knife')!.textContent).toContain('d20 +3 to hit, d4 damage');
    expect(screen.getByRole('button', { name: /^Attack \+1/ }).textContent).toContain('Melee +2, Missile +2');
    expect(document.querySelector('.player-page')!.textContent).not.toMatch(/bog lurkers|bright light/i);
  });

  // Purpose: the Attack pop-up works the figure out in rows, then says each situation with its bonus.
  it('the Attack pop-up says each situation with its bonus', async () => {
    const user = await open('situations');
    await user.click(screen.getByRole('button', { name: /^Attack \+1/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Attack' });
    expect([...dialog.querySelectorAll('.breakdown-sheet__row')].map((r) => r.textContent)).toEqual([
      'Lantern Warden at level 3+1',
      'Melee: +2 from Muscle+3',
      'Missile: +1 from Nimbleness, +1 from Bog folk+3',
    ]);
    expect(atTimes(dialog)).toEqual([
      ['From behind, on a foe who has not seen you, with an eel knifefrom Lantern Warden', '+3 to hit', 'double damage'],
      ['Against bog lurkersfrom Lantern Warden', '+1 to hit', '+1 damage'],
      ['In bright lightfrom Bog folk', '−1 to hit'],
    ]);
  });

  // Purpose: a weapon's page gives the finished roll, so nobody adds at the table; "double damage" stays in words.
  it('a weapon’s page says the finished rolls, for its own situations alone', async () => {
    const user = await open('situations');
    await user.click(rowOf('Eel knife')!);
    const knife = await screen.findByRole('dialog', { name: 'Eel knife' });
    expect(atTimes(knife)).toEqual([
      ['From behind, on a foe who has not seen you+3 to hit, double damage, from Lantern Warden', 'd20 +6', 'd4, doubled'],
      ['Against bog lurkers+1 to hit, +1 damage, from Lantern Warden', 'd20 +4', 'd4 +1'],
      ['In bright light−1 to hit, from Bog folk', 'd20 +2'],
    ]);
    await user.click(within(knife).getByRole('button', { name: 'Close' }));
    await user.click(rowOf('Eel dart')!);
    const dart = await screen.findByRole('dialog', { name: 'Eel dart' });
    expect([...dart.querySelectorAll('.breakdown__row')].map((r) => r.textContent)).toContain('Bog folk, missile weapons+1');
    expect(atTimes(dart).map((r) => r[0])).toEqual(['Against bog lurkers+1 to hit, +1 damage, from Lantern Warden', 'In bright light−1 to hit, from Bog folk']);
  });

  // Purpose: two givers in one situation are one row, each named with the number that is the better one, so a player
  // never has to choose between two rows with the same words.
  it('says a situation once where the kindred and the class both name it', async () => {
    const user = await open('situationsmessy');
    await user.click(rowOf('Eel knife')!);
    const lurkers = (dialog: HTMLElement) => atTimes(dialog).filter((r) => r[0]!.startsWith('Against bog lurkers'));
    const knife = await screen.findByRole('dialog', { name: 'Eel knife' });
    expect(lurkers(knife)).toEqual([['Against bog lurkers+2 to hit, from Bog folk; +1 damage, from Lantern Warden', 'd20 +5', 'd4 +1']]);
    await user.click(within(knife).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: /^Attack \+1/ }));
    const attack = await screen.findByRole('dialog', { name: 'Attack' });
    expect(lurkers(attack)).toEqual([['Against bog lurkersfrom Lantern Warden and Bog folk', '+2 to hit', '+1 damage']]);
  });

  // Purpose (#2601, frame situation-page): an attack of the body is the last row, with its rolls and no button, for it is
  // never wielded; its page is a weapon's: the rolls' parts, the same situations, and the words of the ability that gives it.
  it('an attack of the body has a row with no button, and a weapon’s page', async () => {
    const user = await open('situations');
    const row = rowOf('Stone fists')!.closest<HTMLElement>('.hand-row')!;
    expect(row.textContent).toContain('d20 +3 to hit, d4 damage');
    expect(within(row).getAllByRole('button')).toHaveLength(1);
    expect([...document.querySelectorAll('.player-page .hand-row')].at(-1)).toBe(row);
    await user.click(rowOf('Stone fists')!);
    const dialog = await screen.findByRole('dialog', { name: 'Stone fists' });
    expect([...dialog.querySelectorAll('.breakdown__row')].map((r) => r.textContent)).toContain('Muscle 15+2');
    expect(atTimes(dialog).map((r) => r[0])).toEqual(['Against bog lurkers+1 to hit, +1 damage, from Lantern Warden', 'In bright light−1 to hit, from Bog folk']);
    expect(dialog.textContent).toContain('Your hands are hard as river stone.');
    expect(within(dialog).queryByRole('button', { name: /Wield|Put away|Give|Drop/ })).toBeNull();
  });

  // Purpose (#2601): a bonus for an attack of the body alone is on its page, on no other weapon's, and the Attack pop-up
  // says it with the attack's name, though no item of the setting has it.
  it('a bonus for an attack of the body alone is said by its name', async () => {
    const BREATH = 'Breath of the deep and drowned causeway stones';
    const user = await open('situationsmessy');
    const underground = async (row: string) => {
      await user.click(rowOf(row)!);
      const dialog = await screen.findByRole('dialog', { name: row });
      const said = atTimes(dialog).filter((r) => r[0]!.startsWith('Underground'));
      await user.click(within(dialog).getByRole('button', { name: 'Close' }));
      return said;
    };
    expect(await underground(BREATH)).toEqual([['Underground+2 to hit, from Lantern Warden', 'd20 +4']]);
    expect(await underground('Eel dart')).toEqual([]);
    await user.click(screen.getByRole('button', { name: /^Attack \+1/ }));
    const attack = await screen.findByRole('dialog', { name: 'Attack' });
    expect(atTimes(attack)).toContainEqual(['Underground, with breath of the deep and drowned causeway stonesfrom Lantern Warden', '+2 to hit']);
  });

  // Purpose: a character with no such bonus reads the pop-ups without the label over nothing.
  it('without a bonus for a situation there is no label', async () => {
    const user = await open('four');
    await user.click(rowOf('Eel knife')!);
    expect(within(await screen.findByRole('dialog', { name: 'Eel knife' })).queryByText('Only at times')).toBeNull();
  });
});
