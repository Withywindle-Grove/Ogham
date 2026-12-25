// @vitest-environment jsdom
// The patron's icon (MGT12 #2134) and the player's patron pop-up (loop 9b, MP-5 #993; spec magic-tab-memorise-and-pray, Solution: The
// patron's standing, stories 29 to 31 and 62; page 84, frames 84-N1 and 84-N1b, approved 2026-12-10). Rendered on the
// stand-in database with the real commands, as the Magic tab opens it. Invented names only (hard rule 2): the Fen
// Rules, Brother Aldo a Lantern Warden (divine) serving the Lantern Saint; the month Thawmonth. Purposes, each a plain
// sentence:
//   1. The icon reads "Patron, favoured" or "Patron, in disfavour" to a screen reader, and draws the calf or the ogre
//      mask; a circle keeps one shape, and its spoken name still says which.
//   2. In favour, the Serves tile shows the calf beside the patron's name, and its pop-up (84-N1b) says only
//      "Patron deity", "Served by Brother Aldo", "Standing favoured" and the links Full entry and Rules: Deity
//      disfavour: no penalty, no Why, no To atone, no "Set by your GM.".
//   3. In disfavour, the tile shows the ogre mask, and the pop-up (84-N1) says since when, the penalty in words,
//      Why and To atone with the GM's words, and "Set by your GM.", with no middle dot anywhere.
//   4. Why and To atone show only where the GM wrote them.
//   5. Full entry › opens the patron's whole entry; Rules: Deity disfavour › opens Magic rules at that section.
//   6. The tile's icon follows the pop-up's fresher read of the standing.
//   7. Pray's disfavour Notice is led by the ogre mask, read "Patron, in disfavour".
//   8. The pop-up's words: facts, penalty and the GM's words from a standing, with or without a date.
//   9. In a setting with a god, a demon and a circle, the Magic tab's icon, the pop-up, the whole entry and Pray each say
//      the words of the caster's own patron (MGT12 #2134; mgt-67).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { NO_STANDING } from '../modules/characters/patronStanding.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { patronWordsOf } from '../modules/library/magicTabFields.ts';
import { PatronIcon } from '../ui/PatronIcon.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { patronSheetWords } from './PatronSheet.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

/** The app's own words, as a pack with no `patronKinds` reads. */
const WORDS = patronWordsOf(null, null);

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

/** A setting's three kinds of patron: a god with the app's own words, a demon, and a circle with its own icon. */
const KINDS = [
  { id: 'god', name: 'God', disfavour: { label: 'Deity disfavour' } },
  { id: 'demon', name: 'Demon', word: 'demon', disfavour: { label: 'Demon’s wrath' } },
  { id: 'circle', name: 'Circle', tile: 'Circle', word: 'circle', disfavour: { label: 'Disfavour' }, icons: { favoured: 'dolmen', disfavoured: 'dolmen' }, symbolItemId: 'reed-token' },
];
const DAY = 86400;
const DISPLEASED = { favoured: false, since: 3 * DAY, rolls: 1, spells_a_day: [{ level: 2, count: 0 }], why: 'Left the shrine burning.', atone: 'Rekindle the shrine lamp.' };

/**
 * Brother Aldo, a level 1 Lantern Warden of the Fen Rules serving the Lantern Saint; the setting's calendar starts on 1
 * Thawmonth. `standing`: his row in patron_standings, if any (none: favoured). `kind`: the setting names three kinds of
 * patron, and the Lantern Saint is of this one (null: the setting names none).
 */
async function aldo(standing: Record<string, unknown> | null = null, kind: string | null = null) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    ...(kind ? { patronKinds: KINDS } : {}),
    magic: { text: { blocks: [{ h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }, { h: 'Deity disfavour' }, { p: 'A displeased patron withholds.' }] } },
  });
  entry('calendar', 'fen-calendar', 'Fen calendar', { months: [{ name: 'Thawmonth', days: 30 }, { name: 'Reedmonth', days: 30 }], defaultStart: { month: 1, day: 1 } });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [2, 1] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', duration: 'Instant', notes: 'A small green light.' });
  entry('spell', 'heron-hush', 'Heron hush', { range: 'Touch', notes: 'The marsh falls still.' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer'] }, { level: 2, spells: ['heron-hush'] }] });
  entry('patron', 'lantern-saint', 'The Lantern Saint', { blurb: 'Keeper of the marsh lights.', strictures: 'Never let a lit flame die by your neglect.', ...(kind ? { kind, holySymbol: 'Worn at the belt.' } : {}) });
  entry('item', 'reed-token', 'Reed token', {});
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
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [{ spell: 'glimmer', level: 1 }], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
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

const serves = () => within(screen.getByRole('group', { name: 'Magic today' })).getByRole('button', { name: /^Serves/ });

async function openPopUp(user: ReturnType<typeof userEvent.setup>) {
  await user.click(serves());
  return await screen.findByRole('dialog', { name: 'The Lantern Saint' });
}

describe('the patron’s icon (MGT12 #2134; 104-A2, A4, A6, A7)', () => {
  it('1. reads "Patron, favoured" or "Patron, in disfavour", the calf or the mask; a circle’s one shape is told in words', () => {
    const circle = { tile: 'Circle', icons: { favoured: 'dolmen', disfavoured: 'dolmen' } } as const;
    render(
      <>
        <PatronIcon favoured words={WORDS} />
        <PatronIcon favoured={false} words={WORDS} size="large" />
        <PatronIcon favoured words={circle} />
        <PatronIcon favoured={false} words={circle} />
      </>,
    );
    const drawn = (name: string) => screen.getByRole('img', { name }).querySelector('svg')!;
    expect(drawn('Patron, favoured').innerHTML).not.toBe(drawn('Patron, in disfavour').innerHTML);
    expect(drawn('Patron, in disfavour').getAttribute('width')).toBe('40');
    expect(drawn('Circle, favoured').innerHTML).toBe(drawn('Circle, in disfavour').innerHTML);
    expect(screen.getByRole('img', { name: 'Circle, in disfavour' }).className).toContain('patron-icon--disfavoured');
  });
});

describe('the Serves tile and the player’s pop-up (MP-5; 84-N1, 84-N1b)', () => {
  it('2. in favour: the calf, and the pop-up says only the first line and the links', async () => {
    const user = await aldo();
    expect(await within(serves()).findByRole('img', { name: 'Patron, favoured' })).toBeTruthy();
    const popUp = await openPopUp(user);
    const card = within(popUp);
    expect(within(card.getByRole('heading', { name: /The Lantern Saint/ })).getByRole('img', { name: 'Patron, favoured' })).toBeTruthy();
    expect(popUp.querySelector('.patron-sheet__facts')!.textContent).toBe('Patron deityServed by Brother AldoStanding favoured');
    expect(card.queryByText('Penalty')).toBeNull();
    expect(card.queryByRole('heading', { name: 'Why' })).toBeNull();
    expect(card.queryByRole('heading', { name: 'To atone' })).toBeNull();
    expect(card.queryByText('Set by your GM.')).toBeNull();
    expect(card.getByRole('button', { name: 'Full entry ›' })).toBeTruthy();
    expect(card.getByRole('button', { name: 'Rules: Deity disfavour ›' })).toBeTruthy();
  });

  it('3. in disfavour: the ogre mask; since when, the penalty, Why, To atone and "Set by your GM.", no middle dot', async () => {
    const user = await aldo(DISPLEASED);
    expect(await within(serves()).findByRole('img', { name: 'Patron, in disfavour' })).toBeTruthy();
    const popUp = await openPopUp(user);
    const card = within(popUp);
    expect(within(card.getByRole('heading', { name: /The Lantern Saint/ })).getByRole('img', { name: 'Patron, in disfavour' })).toBeTruthy();
    expect(popUp.querySelector('.patron-sheet__facts')!.textContent).toBe('Patron deityServed by Brother AldoStanding disfavoured since 4 Thawmonth');
    expect(card.getByText('Penalty').parentElement!.textContent).toBe('Penalty −1 to rolls, level 2 spells withheld');
    expect(card.getByRole('heading', { name: 'Why' })).toBeTruthy();
    expect(card.getByText('Left the shrine burning.')).toBeTruthy();
    expect(card.getByRole('heading', { name: 'To atone' })).toBeTruthy();
    expect(card.getByText('Rekindle the shrine lamp.')).toBeTruthy();
    expect(card.getByText('Set by your GM.')).toBeTruthy();
    expect(popUp.textContent).not.toContain(' · ');
  });

  it('4. Why and To atone show only where the GM wrote them', async () => {
    const user = await aldo({ ...DISPLEASED, why: null, atone: null });
    const card = within(await openPopUp(user));
    expect(card.getByText('Penalty')).toBeTruthy();
    expect(card.queryByRole('heading', { name: 'Why' })).toBeNull();
    expect(card.queryByRole('heading', { name: 'To atone' })).toBeNull();
  });

  it('5. Full entry › opens the whole entry; Rules: Deity disfavour › opens Magic rules at that section', async () => {
    const user = await aldo(DISPLEASED);
    await user.click(within(await openPopUp(user)).getByRole('button', { name: 'Full entry ›' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Full entry ›' })).toBeNull());
    expect(within(await screen.findByRole('dialog', { name: 'The Lantern Saint' })).getByText('Never let a lit flame die by your neglect.')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'The Lantern Saint' })).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'The Lantern Saint' })).toBeNull());

    await user.click(within(await openPopUp(user)).getByRole('button', { name: 'Rules: Deity disfavour ›' }));
    const rules = await screen.findByRole('dialog', { name: 'Magic rules' });
    expect(within(rules).getByText('A displeased patron withholds.')).toBeTruthy();
    expect(within(rules).queryByText('A caster speaks the words aloud.')).toBeNull();
  });

  it('6. the tile’s icon follows the pop-up’s fresher read', async () => {
    const user = await aldo({ favoured: true });
    expect(await within(serves()).findByRole('img', { name: 'Patron, favoured' })).toBeTruthy();
    // The GM marks him disfavoured meanwhile; the pop-up reads it as it opens, and the tile follows.
    Object.assign(world.tables.patron_standings[0]!, { favoured: false, since: 0 });
    const popUp = await openPopUp(user);
    expect(within(popUp).getByRole('img', { name: 'Patron, in disfavour' })).toBeTruthy();
    expect(within(serves()).getByRole('img', { name: 'Patron, in disfavour' })).toBeTruthy();
  });

  it('7. Pray’s disfavour Notice is led by the ogre mask', async () => {
    const user = await aldo(DISPLEASED);
    await user.click(within(screen.getByRole('group', { name: 'Magic today' })).getByRole('button', { name: 'Pray' }));
    const sheet = await screen.findByRole('dialog', { name: 'Pray' });
    const notice = within(sheet).getByRole('note');
    expect(within(notice).getByRole('img', { name: 'Patron, in disfavour' })).toBeTruthy();
    expect(notice.textContent).toContain('The Lantern Saint is displeased.');
  });
});

describe('the patron’s own words (MGT12 #2134; mgt-67)', () => {
  it.each([
    { kind: 'god', icon: 'Patron, in disfavour', facts: 'Patron deityServed by', rules: 'Rules: Deity disfavour ›', symbol: 'Holy symbol' },
    { kind: 'demon', icon: 'Patron, in disfavour', facts: 'Patron demonServed by', rules: 'Rules: Demon’s wrath ›', symbol: 'Holy symbol' },
    // Its kind and its heading are one word, so the first fact is left out.
    { kind: 'circle', icon: 'Circle, in disfavour', facts: 'Served by', rules: 'Rules: Disfavour ›', symbol: 'Reed token' },
  ])('9. a caster who serves a $kind reads its words on the tab, in the pop-up, the entry and Pray', async ({ kind, icon, facts, rules, symbol }) => {
    const user = await aldo(DISPLEASED, kind);
    expect(await within(serves()).findByRole('img', { name: icon })).toBeTruthy();
    const popUp = await openPopUp(user);
    expect(popUp.querySelector('.patron-sheet__facts')!.textContent!.startsWith(facts)).toBe(true);
    expect(within(popUp).getByRole('button', { name: rules })).toBeTruthy();
    await user.click(within(popUp).getByRole('button', { name: 'Full entry ›' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Full entry ›' })).toBeNull());
    const entry = await screen.findByRole('dialog', { name: 'The Lantern Saint' });
    expect(within(entry).getByText(symbol)).toBeTruthy();
    await user.click(within(entry).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(within(screen.getByRole('group', { name: 'Magic today' })).getByRole('button', { name: 'Pray' }));
    const pray = within(await screen.findByRole('dialog', { name: 'Pray' }));
    expect(within(pray.getByRole('note')).getByRole('img', { name: icon })).toBeTruthy();
    expect(pray.getByRole('button', { name: rules })).toBeTruthy();
  });
});

describe('the pop-up’s words (MP-5; 84-N1)', () => {
  it('8. facts, penalty and the GM’s words from a standing, with or without a date', () => {
    expect(patronSheetWords('Brother Aldo', NO_STANDING, null, WORDS)).toEqual({
      favoured: true,
      facts: [
        { label: 'Patron', words: 'deity' },
        { label: 'Served by', words: 'Brother Aldo' },
        { label: 'Standing', words: 'favoured' },
      ],
      penalty: null,
      why: null,
      atone: null,
    });
    const cross = { ...NO_STANDING, favoured: false, since: 0, rolls: 2, spellsADay: [{ level: 2, count: 0 }, { level: 1, count: 1 }], other: 'No holy water.', why: 'Broke a vow.', atone: null };
    const words = patronSheetWords('Wren', cross, 'Day 1', WORDS);
    expect(words.facts[2]).toEqual({ label: 'Standing', words: 'disfavoured since Day 1' });
    expect(words.penalty).toBe('−2 to rolls, level 1: 1 a day, level 2 spells withheld, No holy water.');
    expect(words.why).toBe('Broke a vow.');
    expect(words.atone).toBeNull();
    // No date known: "disfavoured" alone. Kept words stay unseen in favour (mt-34).
    expect(patronSheetWords('Wren', cross, null, WORDS).facts[2]!.words).toBe('disfavoured');
    expect(patronSheetWords('Wren', { ...cross, favoured: true }, null, WORDS).why).toBeNull();
  });
});
