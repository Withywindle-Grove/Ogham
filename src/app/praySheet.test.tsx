// @vitest-environment jsdom
// Pray (loop 9b, MP-4 #992; spec magic-tab-memorise-and-pray, Solution: Pray and Disfavour in Pray, stories 23 to 40;
// page 84, frames 84-D1 and 84-D2, approved 2026-12-10, redrawn and approved 2026-12-17). Rendered on the stand-in
// database with the real commands, as the Magic tab opens it. Invented names only (hard rule 2): the Fen Rules, Brother
// Aldo a Lantern Warden (divine) serving the Lantern Saint; Glimmer, Unmake fear (reversible, chosen at the cast),
// Heron hush (level 2); the month Thawmonth. Purposes, each a plain sentence:
//   1. Pray opens a sheet named Pray: its rule behind the head's ⓘ, each level of the whole list "Level 1, 2 a day", a
//      stepper a spell, a reversible spell saying "⇄ reversible, chosen at the cast" with no ways to pick, and the foot
//      "Rules: Divine magic ›" with Same as today and Pray as one group, Pray the accent.
//   2. Pray saves the choice with a toast and Undo, and turning the tab's Same as today switch off opens Pray.
//   3. "Rules: Divine magic ›" opens Magic rules at that section.
//   4. In disfavour the sheet opens with the standing: "The Lantern Saint is displeased.", when and why the GM set it,
//      and the penalty in words (−1 to rolls, words only: B1); a reduced level counts its new number; a withheld level
//      reads "Level 2, withheld", its spells greyed with ⓘ alone ("withheld by the Lantern Saint" behind ⓘ and in the
//      row's spoken name), no stepper;
//      no rule ⓘ in the head; the foot "Rules: Deity disfavour ›" and Pray alone (84-D2 as drawn).
//   5. In disfavour, Pray saves nothing at a withheld level.
//   5b. A choice over a level's new count (chosen before the GM reduced it) is saved by Pray as it stands; the rest keeps
//      the level's first chosen (review of PR 1320, fix line 3).
//   6. The words: the rule from the class's recovery and the whole list; the Notice with only some parts written; a
//      patron with no "The" in its name, and no patron.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { afterRest } from '../modules/characters/magicState.ts';
import { NO_STANDING } from '../modules/characters/patronStanding.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { displeasedWords, patronInSentence, prayRule } from './PrayScreen.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Spell = { spell: string; level: number };
const DAY = 86400;

/**
 * Brother Aldo, a level 1 Lantern Warden of the Fen Rules (2 a day at level 1, 1 at level 2), choosing from the whole
 * Fen list and serving the Lantern Saint; the setting's calendar starts on 1 Thawmonth. `standing`: his row in
 * patron_standings, if any; `prepared` and `chosen`: the play row's.
 */
async function aldo({
  standing = null,
  prepared = [{ spell: 'glimmer', level: 1 }, { spell: 'glimmer', level: 1 }, { spell: 'heron-hush', level: 2 }],
  chosen = null,
}: { standing?: Record<string, unknown> | null; prepared?: Spell[]; chosen?: Spell[] | null } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    saveCategories: [{ key: 'S', name: 'Save vs spells', short: 'Spells' }],
    magic: {
      text: {
        blocks: [{ h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }, { h: 'Divine magic' }, { p: 'A warden prays at dusk.' }, { h: 'Deity disfavour' }, { p: 'A displeased patron withholds.' }],
      },
    },
  });
  entry('calendar', 'fen-calendar', 'Fen calendar', { months: [{ name: 'Thawmonth', days: 30 }, { name: 'Reedmonth', days: 30 }], defaultStart: { month: 1, day: 1 } });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, saves: { S: 13 }, spellSlots: [2, 1] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', duration: 'Instant', notes: 'A small green light.' });
  entry('spell', 'unmake-fear', 'Unmake fear', { range: '60 ft', notes: 'Courage returns.', reversible: true, reversedName: 'Make fear' });
  entry('spell', 'heron-hush', 'Heron hush', { range: 'Touch', notes: 'The marsh falls still.' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer', 'unmake-fear'] }, { level: 2, spells: ['heron-hush'] }] });
  entry('patron', 'lantern-saint', 'The Lantern Saint', { blurb: 'Keeper of the marsh lights.' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Brother Aldo', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }],
    creation: { patron: { id: 'lantern-saint', name: 'The Lantern Saint' } },
  });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared, chosen, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
  if (standing) world.tables.patron_standings.push({ actor_id: actor, campaign_id: campaign, favoured: true, since: null, rolls: null, spells_a_day: [], other: null, why: null, atone: null, ...standing });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

const play = () => world.tables.character_play[0]!;
const rest = () => screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-rest') as HTMLElement;

async function openPray(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(rest()).getByRole('button', { name: 'Pray' }));
  return within(await screen.findByRole('dialog', { name: 'Pray' }));
}

/** Displeased on day 4 (4 Thawmonth): −1 to rolls, level 1 cut to 1 a day, level 2 withheld, for burning the shrine. */
const DISPLEASED = { favoured: false, since: 3 * DAY, rolls: 1, spells_a_day: [{ level: 2, count: 0 }, { level: 1, count: 1 }], why: 'Left the shrine burning.', atone: 'Rebuild it.' };

describe('Pray (MP-4; 84-D1)', () => {
  it('1. opens a sheet named Pray: the rule behind ⓘ, the whole list by level, "chosen at the cast", and the foot group', async () => {
    const user = await aldo();
    const sheet = await openPray(user);
    expect(sheet.getByRole('button', { name: 'Ready after your next rest, then prayer. Any spell of your list, up to your level’s count.' })).toBeTruthy();
    const one = within(sheet.getByRole('region', { name: 'Level 1, 2 a day' }));
    // The steppers start from what the next rest brings (today's two Glimmers), the chosen first.
    expect(one.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Glimmer', 'Unmake fear']);
    expect(within(one.getByRole('group', { name: 'Glimmer' })).getByText('2')).toBeTruthy();
    // A reversible spell chosen at the cast: said under its name with no range words (84-D1; review of PR 1320,
    // finding 6), and no ways to pick here.
    expect(one.getByText('⇄ reversible, chosen at the cast')).toBeTruthy();
    expect(sheet.queryByRole('group', { name: 'Memorise Unmake fear as' })).toBeNull();
    expect(sheet.getByRole('region', { name: 'Level 2, 1 a day' })).toBeTruthy();
    expect(sheet.queryByRole('note')).toBeNull();
    const foot = sheet.getByRole('button', { name: 'Pray' }).closest('.button-group')!;
    expect([...foot.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Same as today', 'Pray']);
    expect(sheet.getByRole('button', { name: 'Pray' }).className).toContain('button-primary');
    expect(sheet.getByRole('button', { name: 'Rules: Divine magic ›' })).toBeTruthy();
  });

  it('2. Pray saves the choice with a toast and Undo; turning Same as today off opens Pray', async () => {
    const user = await aldo();
    await user.click(within(rest()).getByRole('switch', { name: 'Same as today' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Pray' }));
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(sheet.getByRole('button', { name: 'More Unmake fear' }));
    expect(play().chosen).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Pray' }));
    await waitFor(() =>
      expect(play().chosen).toEqual([
        { spell: 'glimmer', level: 1 },
        { spell: 'heron-hush', level: 2 },
        { spell: 'unmake-fear', level: 1 },
      ]),
    );
    expect(screen.queryByRole('dialog', { name: 'Pray' })).toBeNull();
    expect(await screen.findByText('Chosen for your next rest')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(play().chosen).toBeNull());
  });

  it('3. "Rules: Divine magic ›" opens Magic rules at that section', async () => {
    const user = await aldo();
    const sheet = await openPray(user);
    await user.click(sheet.getByRole('button', { name: 'Rules: Divine magic ›' }));
    const rules = await screen.findByRole('dialog', { name: 'Magic rules' });
    expect(within(rules).getByText('A warden prays at dusk.')).toBeTruthy();
    expect(within(rules).queryByText('A caster speaks the words aloud.')).toBeNull();
  });
});

describe('Disfavour in Pray (MP-4; 84-D2)', () => {
  it('4. opens with the standing: the Notice, a reduced and a withheld level, no rule ⓘ, Deity disfavour and Pray alone', async () => {
    const user = await aldo({ standing: DISPLEASED, prepared: [{ spell: 'glimmer', level: 1 }, { spell: 'heron-hush', level: 2 }] });
    const sheet = await openPray(user);
    const notice = sheet.getByRole('note');
    expect(notice.textContent).toBe(
      ' The Lantern Saint is displeased. Your GM set this on 4 Thawmonth: “Left the shrine burning.” You take −1 to rolls, level 1 gives 1 a day and level 2 spells are withheld until you atone.',
    );
    // No rule ⓘ in the head (84-D2 as drawn): the Notice stands in its place.
    expect(sheet.queryByRole('button', { name: /^Ready after your next rest/ })).toBeNull();
    // The reduced level counts its new number.
    const one = within(sheet.getByRole('region', { name: 'Level 1, 1 a day' }));
    expect(within(one.getByRole('group', { name: 'Glimmer' })).getByText('1')).toBeTruthy();
    // The withheld level (84-D2 redrawn): greyed rows with no stepper, the name and ⓘ alone; by whom is behind ⓘ and in
    // the row's spoken name, not a line on the row (review of PR 1320, finding 2).
    const two = sheet.getByRole('region', { name: 'Level 2, withheld' });
    expect(within(two).queryByRole('group')).toBeNull();
    expect(within(two).queryByText('withheld by the Lantern Saint')).toBeNull();
    expect(within(two).getByRole('button', { name: 'Heron hush, withheld by the Lantern Saint' })).toBeTruthy();
    expect(two.querySelector('.rest-row--withheld')).not.toBeNull();
    // The ⓘ's name is its words (`InfoWords`); its pop-up is titled for the spell.
    await user.click(within(two).getByRole('button', { name: 'Withheld by the Lantern Saint until you atone.' }));
    const why = within(await screen.findByRole('dialog', { name: 'Heron hush is withheld' }));
    expect(why.getByText('Withheld by the Lantern Saint until you atone.')).toBeTruthy();
    await user.click(why.getByRole('button', { name: 'Close' }));
    // The foot: the disfavour rules and Pray alone.
    expect(sheet.getByRole('button', { name: 'Rules: Deity disfavour ›' })).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Same as today' })).toBeNull();
    expect(sheet.getByRole('button', { name: 'Pray' })).toBeTruthy();
    // + on the reduced level, already full, answers with a pop-up.
    await user.click(sheet.getByRole('button', { name: 'More Unmake fear' }));
    expect(await screen.findByText('Level 1 is full')).toBeTruthy();
  });

  it('5. Pray saves nothing at a withheld level', async () => {
    const user = await aldo({ standing: DISPLEASED, prepared: [{ spell: 'glimmer', level: 1 }, { spell: 'heron-hush', level: 2 }] });
    const sheet = await openPray(user);
    await user.click(sheet.getByRole('button', { name: 'Pray' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'glimmer', level: 1 }]));
  });

  it('5b. a choice over a level’s new count, made before the GM reduced it: Pray saves it as it stands, and the rest keeps the first chosen', async () => {
    const over = [{ spell: 'glimmer', level: 1 }, { spell: 'unmake-fear', level: 1 }];
    const user = await aldo({ standing: { favoured: false, since: 3 * DAY, spells_a_day: [{ level: 1, count: 1 }] }, chosen: over });
    const sheet = await openPray(user);
    await user.click(sheet.getByRole('button', { name: 'Pray' }));
    await waitFor(() => expect(play().chosen).toEqual(over));
    // The rest cuts the reduced level to its first entries in order (MP-2's reader).
    expect(afterRest({ prepared: [], chosen: over }, { cut: [{ level: 1, count: 1 }] }).prepared).toEqual([{ spell: 'glimmer', level: 1 }]);
  });

  it('6. favoured again: the sheet opens as 84-D1, the GM’s words kept but unseen', async () => {
    const user = await aldo({ standing: { ...DISPLEASED, favoured: true } });
    const sheet = await openPray(user);
    expect(sheet.queryByRole('note')).toBeNull();
    expect(sheet.getByRole('region', { name: 'Level 2, 1 a day' })).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Same as today' })).toBeTruthy();
  });
});

describe('Pray’s words', () => {
  it('7. the rule, the Notice with some parts written, and the patron in a sentence', () => {
    expect(prayRule({ recover: 'prayer' }, true)).toBe('Ready after your next rest, then prayer. Any spell of your list, up to your level’s count.');
    expect(prayRule({ recover: null }, false)).toBe('Ready after your next rest.');
    expect(prayRule({ recover: 'prayer' }, true, true)).toBe('Until your first cast or rest, what you choose is ready at once.');
    const only = (s: Partial<typeof NO_STANDING>) => ({ ...NO_STANDING, favoured: false, ...s });
    // Only the date and a withheld level (84-D2 without the GM's why).
    expect(displeasedWords('The Lantern Saint', only({ spellsADay: [{ level: 2, count: 0 }] }), '4 Thawmonth', 'patron')).toEqual({
      lead: 'The Lantern Saint is displeased.',
      body: 'Your GM set this on 4 Thawmonth. Level 2 spells are withheld until you atone.',
    });
    // Only −X to rolls and the GM's other words; no date known.
    expect(displeasedWords('Old Mother Mire', only({ rolls: 2, other: 'No light after dark.' }), null, 'patron')).toEqual({
      lead: 'Old Mother Mire is displeased.',
      body: 'Your GM set this. You take −2 to rolls until you atone. No light after dark.',
    });
    expect(displeasedWords(null, only({}), null, 'patron').lead).toBe('Your patron is displeased.');
    expect(displeasedWords(null, only({}), null, 'circle').lead).toBe('Your circle is displeased.');
    expect(patronInSentence('The Lantern Saint', 'patron')).toBe('the Lantern Saint');
    expect(patronInSentence('  ', 'patron')).toBe('your patron');
  });
});
