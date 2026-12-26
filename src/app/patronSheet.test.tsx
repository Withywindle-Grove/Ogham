// @vitest-environment jsdom
// The patron's icon (MGT12 #2134) and the patron's page with its standing (specs/magic-tab.md, MGT12, #2136; page 104,
// frames 104-F1 to F5 and F8, approved 2026-12-23), as a player opens it. Rendered on the
// stand-in database with the real commands, as the Magic tab opens it. Invented names only (hard rule 2): the Fen
// Rules, Brother Aldo a Lantern Warden (divine) serving the Lantern Saint; the month Thawmonth. Purposes, each a plain
// sentence:
//   1. The icon reads "Patron, favoured" or "Patron, in disfavour" to a screen reader, and draws the calf or the ogre
//      mask; a circle keeps one shape, and its spoken name still says which.
//   2. In favour, the Patron tile says "Patron, favoured"; its page says "Favoured", which opens the rule on disfavour
//      alone: no Why, no Penalty, no To atone.
//   3. In disfavour, the Patron and Pray tiles both say so, the page says "Disfavoured", and it opens Why, Penalty and
//      To atone with the GM's words, then the rule, in that order.
//   4. Why, Penalty and To atone show only where the GM set them.
//   5. The page reads the pack's printed entry word for word, no link mark shown raw; for a player a thing it names
//      opens, a spell opens its pop-up with no Cast, and the rule opens the standing, which holds it (#2143). A spell no
//      pack in use has, and a rule marked for the GM alone, are plain words.
//   6. The tile follows the page's fresher read of the standing.
//   7. Pray's disfavour Notice is led by the ogre mask, read "Patron, in disfavour".
//   8. A patron with no words is a small card with its name and its standing; the standing still opens.
//   9. In a setting with a god, a demon and a circle, the Magic tab's icon, the patron's page and Pray each say
//      the words of the caster's own patron (MGT12 #2134; mgt-67).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { patronWordsOf } from '../modules/library/magicTabFields.ts';
import { PatronIcon } from '../ui/PatronIcon.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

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
 * patron, and the Lantern Saint is of this one (null: the setting names none). `printed`: the Saint's own data in place of
 * the usual blurb and strictures, with a kind that names a reference panel as the rule on disfavour.
 */
async function aldo(standing: Record<string, unknown> | null = null, kind: string | null = null, printed: Record<string, unknown> | null = null) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    ...(kind ? { patronKinds: KINDS } : {}),
    ...(printed
      ? {
          patronKinds: [{ id: 'saint', name: 'Saint', disfavour: { label: 'A saint’s silence', ruleId: 'silence' } }],
          gmReference: [
            { id: 'silence', title: 'A saint’s silence', entries: [{ heading: '', text: 'The lamp goes out, and does not light again.', source: 'p. 71' }] },
            { id: 'abbots-truth', title: 'What the abbot hides', gmOnly: true, entries: [{ heading: '', text: 'He lit no lamp.' }] },
          ],
        }
      : {}),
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
  entry('patron', 'lantern-saint', 'The Lantern Saint', printed ? { kind: 'saint', ...printed } : { blurb: 'Keeper of the marsh lights.', strictures: 'Never let a lit flame die by your neglect.', ...(kind ? { kind, holySymbol: 'Worn at the belt.' } : {}) });
  entry('item', 'reed-token', 'Reed token', { notes: 'Plaited at midsummer.' });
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

const tiles = () => within(screen.getByRole('group', { name: 'Magic today' }));

async function openPage(user: ReturnType<typeof userEvent.setup>) {
  await user.click(tiles().getByRole('button', { name: /^(Patron|Circle)/ }));
  return await screen.findByRole('dialog', { name: 'The Lantern Saint' });
}

/** The standing's pop-up, from its button on the patron's page. */
async function openStanding(user: ReturnType<typeof userEvent.setup>, word: 'Favoured' | 'Disfavoured') {
  await user.click(await within(await openPage(user)).findByRole('button', { name: word }));
  return await screen.findByRole('dialog', { name: word });
}
const headings = (popUp: HTMLElement) => within(popUp).getAllByRole('heading').map((h) => h.textContent);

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

describe('the Patron tile and the patron’s page (#2136, #2141; 104-A2, A4, F1 to F5, F8)', () => {
  it('2. in favour: the tile says so, "Favoured" on the page, and the rule alone behind it', async () => {
    const user = await aldo();
    expect(await tiles().findByRole('button', { name: 'Patron, favoured' })).toBeTruthy();
    expect(tiles().getByRole('button', { name: 'Pray' })).toBeTruthy();
    const popUp = await openStanding(user, 'Favoured');
    // The setting names no rule for this kind: the magic chapter's own section on disfavour, and no other.
    expect(headings(popUp)).toEqual(['Favoured', 'Deity disfavour']);
    expect(within(popUp).getByText('A displeased patron withholds.')).toBeTruthy();
    expect(within(popUp).queryByText('A caster speaks the words aloud.')).toBeNull();
  });

  it('3. in disfavour: the Patron and Pray tiles say so, "Disfavoured" on the page, and Why, Penalty and To atone over the rule', async () => {
    const user = await aldo(DISPLEASED);
    expect(await tiles().findByRole('button', { name: 'Patron, in disfavour' })).toBeTruthy();
    expect(tiles().getByRole('button', { name: 'Pray, in disfavour' })).toBeTruthy();
    const popUp = await openStanding(user, 'Disfavoured');
    expect(headings(popUp)).toEqual(['Disfavoured', 'Why', 'Penalty', 'To atone', 'Deity disfavour']);
    const card = within(popUp);
    expect(card.getByText('Left the shrine burning.')).toBeTruthy();
    expect(card.getByText('−1 to attack. Level 2 spells are withheld.')).toBeTruthy();
    expect(card.getByText('Rekindle the shrine lamp.')).toBeTruthy();
    expect(popUp.textContent).not.toContain(' · ');
  });

  it('4. Why, Penalty and To atone show only where the GM set them', async () => {
    const user = await aldo({ ...DISPLEASED, why: null, atone: null });
    expect(headings(await openStanding(user, 'Disfavoured'))).toEqual(['Disfavoured', 'Penalty', 'Deity disfavour']);
    cleanup();
    world = createFakeDb();
    const again = await aldo({ ...DISPLEASED, rolls: null, spells_a_day: [], atone: null });
    expect(headings(await openStanding(again, 'Disfavoured'))).toEqual(['Disfavoured', 'Why', 'Deity disfavour']);
  });

  it('5. the page is the printed entry word for word: for a player a thing, a spell and the rule open, and what he may not read is plain words', async () => {
    const user = await aldo(DISPLEASED, null, {
      title: 'Warden of the last light',
      cult: 'The hidden bell-ringers',
      spread: {
        blocks: [
          { p: 'A lamp stands where no hand set it.' },
          { h: 'Followers' },
          { lead: 'Token:', text: 'A [[item:reed-token|plaited token]].' },
          { lead: 'Strictures:', text: 'A flame left to die brings [[rule:silence|the silence]].' },
          { lead: '[[spell:glimmer|Glimmer]]:', text: 'at the first circle, not [[spell:lost-word|a lost word]] or [[rule:abbots-truth|a truth]].' },
          { source: 'p. 22' },
        ],
      },
    });
    const page = await openPage(user);
    await within(page).findByRole('link', { name: 'plaited token' });
    expect(page.textContent).toContain(
      'Warden of the last lightA lamp stands where no hand set it.FollowersToken: A plaited token.Strictures: A flame left to die brings the silence.Glimmer: at the first circle, not a lost word or a truth.From your setting’s rules: Fen Rules, p. 22.',
    );
    expect(page.textContent).not.toContain('bell-ringers');
    expect(within(page).getAllByRole('link').map((l) => l.textContent)).toEqual(['plaited token', 'the silence', 'Glimmer']);

    await user.click(within(page).getByRole('link', { name: 'plaited token' }));
    const token = await screen.findByRole('dialog', { name: 'Reed token' });
    await user.click(within(token).getByRole('button', { name: 'Close' }));
    await user.click(within(page).getByRole('link', { name: 'Glimmer' }));
    const spell = await screen.findByRole('dialog', { name: 'Glimmer' });
    expect(spell.textContent).toContain('A small green light.');
    expect(within(spell).queryByRole('button', { name: /^Cast/ })).toBeNull();
    await user.click(within(spell).getByRole('button', { name: 'Close' }));
    await user.click(within(page).getByRole('link', { name: 'the silence' }));
    const popUp = await screen.findByRole('dialog', { name: 'Disfavoured' });
    expect(headings(popUp).at(-1)).toBe('A saint’s silence');
    expect(popUp.textContent).toContain('The lamp goes out, and does not light again.From your setting’s rules: Fen Rules, p. 71.');
  });

  it('8. a patron with no words is its name and its standing alone, and the standing opens', async () => {
    const user = await aldo(null, null, {});
    const popUp = await openStanding(user, 'Favoured');
    expect(headings(popUp)).toEqual(['Favoured', 'A saint’s silence']);
    const card = screen.getByRole('dialog', { name: 'The Lantern Saint' });
    expect(within(card).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close', 'Favoured']);
    expect(card.textContent).toBe('The Lantern Saint✕Favoured');
  });

  it('6. the tile follows the page’s fresher read', async () => {
    const user = await aldo({ favoured: true });
    expect(await tiles().findByRole('button', { name: 'Patron, favoured' })).toBeTruthy();
    // The GM marks him disfavoured meanwhile; the page reads it as it opens, and the tile follows.
    Object.assign(world.tables.patron_standings[0]!, { favoured: false, since: 0 });
    expect(await within(await openPage(user)).findByRole('button', { name: 'Disfavoured' })).toBeTruthy();
    expect(tiles().getByRole('button', { name: 'Patron, in disfavour' })).toBeTruthy();
  });

  it('7. Pray’s disfavour Notice is led by the ogre mask', async () => {
    const user = await aldo(DISPLEASED);
    await user.click(await tiles().findByRole('button', { name: 'Pray, in disfavour' }));
    const sheet = await screen.findByRole('dialog', { name: 'Pray' });
    const notice = within(sheet).getByRole('note');
    expect(within(notice).getByRole('img', { name: 'Patron, in disfavour' })).toBeTruthy();
    expect(notice.textContent).toContain('The Lantern Saint is displeased.');
  });
});

describe('the patron’s own words (MGT12 #2134; mgt-67)', () => {
  it.each([
    { kind: 'god', icon: 'Patron, in disfavour', rules: 'Deity disfavour rules', symbol: 'Holy symbol' },
    { kind: 'demon', icon: 'Patron, in disfavour', rules: 'Demon’s wrath rules', symbol: 'Holy symbol' },
    { kind: 'circle', icon: 'Circle, in disfavour', rules: 'Disfavour rules', symbol: 'Reed token' },
  ])('9. a caster who serves a $kind reads its words on the tab, the patron’s page and Pray', async ({ kind, icon, rules, symbol }) => {
    const user = await aldo(DISPLEASED, kind);
    expect(await tiles().findByRole('button', { name: icon })).toBeTruthy();
    const entry = await openPage(user);
    expect(within(entry).getByText(symbol)).toBeTruthy();
    await user.click(within(entry).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(tiles().getByRole('button', { name: 'Pray, in disfavour' }));
    const pray = within(await screen.findByRole('dialog', { name: 'Pray' }));
    expect(within(pray.getByRole('note')).getByRole('img', { name: icon })).toBeTruthy();
    expect(pray.getByRole('button', { name: rules })).toBeTruthy();
  });
});
