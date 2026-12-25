// @vitest-environment jsdom
// Pray (specs/magic-tab.md, MGT8, #2138; page 104, frame 104-C2, approved 2026-12-23; in disfavour, page 84's 84-D2).
// Rendered on the stand-in database with the real commands, as the Magic tab opens it. What it shares with Memorise is
// tested in memoriseSheet.test.tsx. Invented names only (hard rule 2): the Fen Rules, Brother Aldo a Lantern Warden
// (divine) serving the Lantern Saint; Glimmer, Unmake fear (reversible, chosen at the cast), Heron hush (level 2); the
// month Thawmonth. Purposes, each a plain sentence:
//   1. Pray opens Memorise's pop-up with the class's list: a tile a level, the spells by name, a reversible spell saying
//      "⇄ reversible, chosen at the cast" with no ways to pick; no title and no button that saves.
//   2. Each tap saves the choice with no toast, and turning the tab's Same as today switch off opens Pray.
//   3. The rule book opens Magic rules at Divine magic.
//   4. In disfavour the pop-up opens with the standing: "The Lantern Saint is displeased.", when and why the GM set it,
//      and the penalty in words (−1 to attack, words only: B1); a reduced level counts its new number; a withheld level
//      says so in its tile's spoken name, and its spells' grey plus says by whom; the rule book is at Deity disfavour.
//   5. In disfavour, a tap saves nothing at a withheld level.
//   5b. A choice over a level's new count (chosen before the GM reduced it) stays as it stands while another level is
//      chosen; the rest keeps the level's first chosen (review of PR 1320, fix line 3).
//   6. Favoured again, nothing of the disfavour shows.
//   7. The Notice with only some parts written; a patron with no "The" in its name, and no patron.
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
import { displeasedWords, patronInSentence } from './PrayScreen.tsx';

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

/** Displeased on day 4 (4 Thawmonth): −1 to attack, level 1 cut to 1 a day, level 2 withheld, for burning the shrine. */
const DISPLEASED = { favoured: false, since: 3 * DAY, rolls: 1, spells_a_day: [{ level: 2, count: 0 }, { level: 1, count: 1 }], why: 'Left the shrine burning.', atone: 'Rebuild it.' };

const tiles = (sheet: Awaited<ReturnType<typeof openPray>>) => within(sheet.getByRole('group', { name: 'Spell levels' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'));

describe('Pray (MGT8 #2138; 104-C2)', () => {
  it('1. opens with the search, the rule book, a tile a level and the class’s spells by name, one "chosen at the cast"', async () => {
    const user = await aldo();
    const sheet = await openPray(user);
    expect(sheet.queryByRole('heading')).toBeNull();
    expect(sheet.getByRole('button', { name: 'Divine magic rules' })).toBeTruthy();
    expect(tiles(sheet)).toEqual(['Level 1, 2 of 2 chosen', 'Level 2, 1 of 1 chosen']);
    const one = within(sheet.getByRole('list', { name: 'Level 1' }));
    // The counters start from what the next rest brings (today's two Glimmers).
    expect(one.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual(['Glimmer', 'Unmake fear']);
    expect(within(one.getByRole('group', { name: 'Glimmer' })).getByText('2')).toBeTruthy();
    // A reversible spell chosen at the cast: said under its name with no range words (84-D1; review of PR 1320,
    // finding 6), and no ways to pick here.
    expect(one.getByText('⇄ reversible, chosen at the cast')).toBeTruthy();
    expect(sheet.queryByRole('group', { name: 'Memorise Unmake fear as' })).toBeNull();
    expect(sheet.queryByRole('note')).toBeNull();
    expect(sheet.queryByRole('button', { name: /^(Pray|Same as today)$/ })).toBeNull();
  });

  it('2. each tap saves the choice, with no toast; turning Same as today off opens Pray', async () => {
    const user = await aldo();
    await user.click(within(rest()).getByRole('switch', { name: 'Same as today' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Pray' }));
    await user.click(sheet.getByRole('button', { name: 'Less Glimmer' }));
    await user.click(sheet.getByRole('button', { name: 'More Unmake fear' }));
    await waitFor(() =>
      expect(play().chosen).toEqual([
        { spell: 'glimmer', level: 1 },
        { spell: 'heron-hush', level: 2 },
        { spell: 'unmake-fear', level: 1 },
      ]),
    );
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('3. the rule book opens Magic rules at Divine magic', async () => {
    const user = await aldo();
    const sheet = await openPray(user);
    await user.click(sheet.getByRole('button', { name: 'Divine magic rules' }));
    const rules = await screen.findByRole('dialog', { name: 'Magic rules' });
    expect(within(rules).getByText('A warden prays at dusk.')).toBeTruthy();
    expect(within(rules).queryByText('A caster speaks the words aloud.')).toBeNull();
  });
});

describe('Disfavour in Pray (MP-4; 84-D2)', () => {
  it('4. opens with the standing: the Notice, a reduced and a withheld level, and the rule book at Deity disfavour', async () => {
    const user = await aldo({ standing: DISPLEASED, prepared: [{ spell: 'glimmer', level: 1 }, { spell: 'heron-hush', level: 2 }] });
    const sheet = await openPray(user);
    const notice = sheet.getByRole('note');
    expect(notice.textContent).toBe(
      ' The Lantern Saint is displeased. Your GM set this on 4 Thawmonth: “Left the shrine burning.” You take −1 to attack, level 1 gives 1 a day and level 2 spells are withheld until you atone.',
    );
    expect(sheet.getByRole('button', { name: 'Deity disfavour rules' })).toBeTruthy();
    // The reduced level counts its new number; the withheld one says so in its spoken name, with no embers.
    expect(tiles(sheet)).toEqual(['Level 1, 1 of 1 chosen', 'Level 2, withheld']);
    expect(within(sheet.getByRole('group', { name: 'Glimmer' })).getByText('1')).toBeTruthy();
    // + on the reduced level, already full, answers with a pop-up.
    await user.click(sheet.getByRole('button', { name: 'More Unmake fear' }));
    expect(await screen.findByText('Level 1 is full')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Level 1 is full' })).getByRole('button', { name: 'Close' }));
    const two = sheet.getByRole('button', { name: 'Level 2, withheld' });
    expect(two.querySelector('.embers')).toBeNull();
    await user.click(two);
    // A withheld spell counts nothing, and its grey plus says by whom.
    expect(sheet.queryByRole('button', { name: 'Less Heron hush' })).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'More Heron hush' }));
    const why = within(await screen.findByRole('dialog', { name: 'Heron hush is withheld' }));
    expect(why.getByText('Withheld by the Lantern Saint until you atone.')).toBeTruthy();
  });

  it('5. a tap saves nothing at a withheld level', async () => {
    const user = await aldo({ standing: DISPLEASED, prepared: [{ spell: 'unmake-fear', level: 1 }, { spell: 'heron-hush', level: 2 }] });
    const sheet = await openPray(user);
    await user.click(sheet.getByRole('button', { name: 'Less Unmake fear' }));
    await user.click(sheet.getByRole('button', { name: 'More Glimmer' }));
    await waitFor(() => expect(play().chosen).toEqual([{ spell: 'glimmer', level: 1 }]));
  });

  it('5b. a choice over a level’s new count, made before the GM reduced it, stays as it stands until a tap takes one out; the rest keeps the first chosen', async () => {
    const over = [{ spell: 'glimmer', level: 1 }, { spell: 'unmake-fear', level: 1 }];
    const user = await aldo({ standing: { favoured: false, since: 3 * DAY, spells_a_day: [{ level: 1, count: 1 }] }, chosen: over });
    const sheet = await openPray(user);
    expect(tiles(sheet)[0]).toBe('Level 1, 2 of 1 chosen');
    await user.click(sheet.getByRole('button', { name: 'Level 2, 0 of 1 chosen' }));
    await user.click(sheet.getByRole('button', { name: 'More Heron hush' }));
    await waitFor(() => expect(play().chosen).toEqual([...over, { spell: 'heron-hush', level: 2 }]));
    // The rest cuts the reduced level to its first entries in order (MP-2's reader).
    expect(afterRest({ prepared: [], chosen: over }, { cut: [{ level: 1, count: 1 }] }).prepared).toEqual([{ spell: 'glimmer', level: 1 }]);
  });

  it('6. favoured again: no Notice and no level withheld, the GM’s words kept but unseen', async () => {
    const user = await aldo({ standing: { ...DISPLEASED, favoured: true } });
    const sheet = await openPray(user);
    expect(sheet.queryByRole('note')).toBeNull();
    expect(tiles(sheet)).toEqual(['Level 1, 2 of 2 chosen', 'Level 2, 1 of 1 chosen']);
    expect(sheet.getByRole('button', { name: 'Divine magic rules' })).toBeTruthy();
  });
});

describe('Pray’s words', () => {
  it('7. the Notice with some parts written, and the patron in a sentence', () => {
    const only = (s: Partial<typeof NO_STANDING>) => ({ ...NO_STANDING, favoured: false, ...s });
    // Only the date and a withheld level (84-D2 without the GM's why).
    expect(displeasedWords('The Lantern Saint', only({ spellsADay: [{ level: 2, count: 0 }] }), '4 Thawmonth', 'patron')).toEqual({
      lead: 'The Lantern Saint is displeased.',
      body: 'Your GM set this on 4 Thawmonth. Level 2 spells are withheld until you atone.',
    });
    // Only −X to attack and the GM's other words; no date known.
    expect(displeasedWords('Old Mother Mire', only({ rolls: 2, other: 'No light after dark.' }), null, 'patron')).toEqual({
      lead: 'Old Mother Mire is displeased.',
      body: 'Your GM set this. You take −2 to attack until you atone. No light after dark.',
    });
    expect(displeasedWords(null, only({}), null, 'patron').lead).toBe('Your patron is displeased.');
    expect(displeasedWords(null, only({}), null, 'circle').lead).toBe('Your circle is displeased.');
    expect(patronInSentence('The Lantern Saint', 'patron')).toBe('the Lantern Saint');
    expect(patronInSentence('  ', 'patron')).toBe('your patron');
  });
});
