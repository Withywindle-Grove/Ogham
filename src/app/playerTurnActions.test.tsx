// @vitest-environment jsdom
// The players' Player Actions (DT2 of docs/specs/dungeon-turn.md; #947, the screen half; frames 82-3 and 82-13 C of
// december/82, approved 2026-12-10; sb-1, sb-2). Invented campaign, people, places and actions (hard rule 2), on the
// stand-in database. What it checks, in plain words:
//   * the "What do you do?" button glows until the character is ready; then it reads "Search, ready" and stops glowing;
//     a closed turn (Next turn) lights it again;
//   * the sheet: "What do you do?" under "Wenna, turn 14", the setting's actions, then the place's, then Talk and plan
//     and Something else, the line asking the player to describe their aim, and Ready;
//   * Ready sets the line through turnAction.set and the button says it, with no toast (page 92 part 2, 92-7); a new
//     choice replaces the old one;
//   * Ready with nothing chosen, or Something else with no words, explains why in the pop-up from Ready (92-8) and
//     writes nothing;
//   * "The party this turn": the other characters of the group, each line or "Choosing…", never a chance;
//   * a character in another group acts for its own group;
//   * the turn tile carries the button, and the weather tile shows today's weather icon (else the built cloud).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { weatherFact } from '../modules/expedition/sceneTop.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { PlayersSceneFacts } from './PlayersScenePage.tsx';
import { PlayersTopTiles } from './PlayersSceneTiles.tsx';
import { PlayerTurnActions, turnPartyOf, TURN_SHEET_WORDS } from './PlayerTurnActions.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const action = (id: string, name: string, chance: PlayerAction['chance'] = null): PlayerAction => ({ id, name, group: 'Other', text: '', blocks: null, source: null, chance });
const SETTING = [action('search', 'Search', { die: 'd6', on: [1] }), action('listen', 'Listen')];
const PLACE = [action('ring-bell', 'Ring the drowned bell')];

let world: FakeWorld;
let campaign: string;
let samId: string;
let wenna: string;
let tamsin: string;
let orrin: string;
let pell: string;
const db = () => world.db as unknown as Db;
const sam = (): CurrentUser => ({ id: samId, roles: { [campaign]: 'player' } }) as CurrentUser;

beforeEach(() => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  samId = world.addPerson('sam@lantern.example', 'Sam');
  const ada = world.addPerson('ada@lantern.example', 'Ada');
  campaign = world.addCampaign('The Gull Tower', gm);
  wenna = world.addCharacter(campaign, 'Wenna', { ownerId: samId });
  pell = world.addCharacter(campaign, 'Pell', { ownerId: samId });
  tamsin = world.addCharacter(campaign, 'Tamsin', { ownerId: ada });
  orrin = world.addCharacter(campaign, 'Orrin', { ownerId: ada });
  world.addMember(campaign, samId, 'player', wenna);
  world.addMember(campaign, ada, 'player', tamsin);
  world.tables.expeditions.push({ id: 'trip', campaign_id: campaign, session_id: null, mode: 'delve', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: gm, undone: false, version: 1 });
  for (const [group, place] of [[1, 'gate-hall'], [2, 'cellar']] as const)
    world.tables.group_places.push({ id: `visit-${group}`, campaign_id: campaign, expedition_id: 'trip', group_number: group, place_id: place, shown: true, moved_on: false, undone: false, created_at: '2026-12-11T12:00:00Z' });
  world.tables.party_group_members.push({ id: 'member-pell', actor_id: pell, campaign_id: campaign, group_number: 2, version: 1 });
  world.signInAs(samId);
});
afterEach(cleanup);

const marchers = () => [
  { id: wenna, name: 'Wenna', ownerUserId: samId },
  { id: tamsin, name: 'Tamsin', ownerUserId: 'ada' },
  { id: orrin, name: 'Orrin', ownerUserId: 'ada' },
  { id: pell, name: 'Pell', ownerUserId: samId },
];
const PLACES: Record<string, string> = { 'gate-hall': '1. Gate hall', cellar: 'The cellar' };

function draw(only: 'wenna' | 'both' = 'wenna') {
  const { party, actors } = turnPartyOf(marchers(), new Map([[pell, 2]]), samId, campaign);
  return render(
    <ToastHost>
      <PlayerTurnActions
        db={db()}
        user={sam()}
        campaignId={campaign}
        storeUser={null}
        actors={only === 'wenna' ? actors.filter((a) => a.id === wenna) : actors}
        party={party}
        setting={SETTING}
        placeActivities={PLACE}
        step="turn 14"
        placeName={(id) => PLACES[id] ?? null}
      />
    </ToastHost>,
  );
}

/** A live line set by another player, as the database keeps it. */
function lineOf(actor: string, actionId: string, actionName: string, group = 1, place = 'gate-hall') {
  world.tables.turn_actions.push({ id: `line-${actor}`, campaign_id: campaign, actor_id: actor, group_number: group, clock_seconds: 0, place_id: place, action_id: actionId, action_name: actionName, words: null, closed: null, undone: false, version: 1, created_by: samId, created_at: '2026-12-11T12:00:00Z' });
}

const live = () => world.tables.turn_actions.filter((t) => t.closed === null && !t.undone);

describe('the "What do you do?" button (sb-1; 82-13 C)', () => {
  // Purpose: the button reminds the player until they choose, then says what they chose.
  it('glows until the character is ready, then reads "<action>, ready"', async () => {
    const view = draw();
    const button = await screen.findByRole('button', { name: 'What do you do?' });
    await waitFor(() => expect(button.className).toContain('turn-actions__button--glow'));
    view.unmount();
    lineOf(wenna, 'search', 'Search');
    draw();
    const ready = await screen.findByRole('button', { name: 'Search, ready' });
    expect(ready.className).not.toContain('turn-actions__button--glow');
  });

  // Purpose: Next turn closes every line, so each player's button lights again.
  it('glows again once the turn has closed', async () => {
    lineOf(wenna, 'search', 'Search');
    world.tables.turn_actions[0]!.closed = 'turn';
    draw();
    const button = await screen.findByRole('button', { name: 'What do you do?' });
    await waitFor(() => expect(button.className).toContain('turn-actions__button--glow'));
  });
});

describe('the sheet (82-3)', () => {
  // Purpose: the sheet holds what the frame draws, in its order. #1133 C-33 (Francis, 2026-12-19): the how-to line is
  // off the sheet's face, behind an ⓘ beside its title, and the ⓘ opens it.
  it('reads "What do you do?" under "Wenna, turn 14" with the actions in order, the line behind an ⓘ, and Ready', async () => {
    draw();
    await userEvent.click(await screen.findByRole('button', { name: 'What do you do?' }));
    const sheet = await screen.findByRole('dialog', { name: /What do you do\?/ });
    expect(within(sheet).getByText('Wenna, turn 14')).toBeTruthy();
    const actions = within(within(sheet).getByRole('group', { name: 'Actions' })).getAllByRole('button').map((b) => b.textContent);
    expect(actions).toEqual(['Search', 'Listen', 'Ring the drowned bell', 'Talk and plan', 'Something else']);
    expect(within(sheet).queryByText(TURN_SHEET_WORDS.line)).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'Ready' }).className).toContain('button-primary');
    await userEvent.click(within(sheet).getByRole('button', { name: TURN_SHEET_WORDS.line }));
    const info = await screen.findByRole('dialog', { name: TURN_SHEET_WORDS.title });
    expect(within(info).getByText(TURN_SHEET_WORDS.line)).toBeTruthy();
  });

  // Purpose: Ready sends the choice and the button says it, with no toast (page 92 part 2, 92-7); its Undo is the
  // log's (turnAction.set's row case in src/testing/answeredRows/dungeonTurn.ts checks the log's Undo).
  it('Ready sets the line and the button reads "Search, ready", with no toast', async () => {
    draw();
    await userEvent.click(await screen.findByRole('button', { name: 'What do you do?' }));
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ready' }));
    expect(await screen.findByRole('button', { name: 'Search, ready' })).toBeTruthy();
    expect(live()).toMatchObject([{ actor_id: wenna, action_id: 'search', action_name: 'Search', group_number: 1 }]);
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByText('Ready: Search')).toBeNull();
  });

  // Purpose: a new idea replaces the first until Next turn; the sheet opens on the current choice.
  it('a new choice replaces the old one', async () => {
    lineOf(wenna, 'search', 'Search');
    draw();
    await userEvent.click(await screen.findByRole('button', { name: 'Search, ready' }));
    expect(screen.getByRole('button', { name: 'Search' }).getAttribute('aria-pressed')).toBe('true');
    await userEvent.click(screen.getByRole('button', { name: 'Ring the drowned bell' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ready' }));
    expect(await screen.findByRole('button', { name: 'Ring the drowned bell, ready' })).toBeTruthy();
    expect(live()).toMatchObject([{ action_id: 'ring-bell', action_name: 'Ring the drowned bell' }]);
  });

  // Purpose: Ready never goes dead: tapped too soon it says why in the pop-up from Ready (92-8) and writes nothing.
  it('Ready with nothing chosen, or Something else with no words, explains why in the pop-up from Ready', async () => {
    draw();
    await userEvent.click(await screen.findByRole('button', { name: 'What do you do?' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ready' }));
    expect((await screen.findByRole('status')).textContent).toContain(TURN_SHEET_WORDS.pickFirst);
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Something else' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ready' }));
    expect((await screen.findByRole('status')).textContent).toContain(TURN_SHEET_WORDS.wordsFirst);
    expect(world.tables.turn_actions).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await userEvent.type(screen.getByLabelText('What they do'), 'Pry a stone loose');
    await userEvent.click(screen.getByRole('button', { name: 'Ready' }));
    await waitFor(() => expect(live()).toMatchObject([{ action_id: 'other', action_name: 'Something else', words: 'Pry a stone loose' }]));
  });

  // Purpose: players coordinate from every line of their group, and never see a chance (sb-2).
  it('"The party this turn" lists the group\'s other characters, with no chance', async () => {
    lineOf(tamsin, 'listen', 'Listen');
    lineOf(pell, 'search', 'Search', 2, 'cellar');
    draw();
    await userEvent.click(await screen.findByRole('button', { name: 'What do you do?' }));
    const party = await screen.findByRole('region', { name: 'The party this turn' });
    const rows = within(party).getAllByRole('listitem').map((li) => li.textContent);
    expect(rows).toEqual(['TamsinListen, 1. Gate hall', 'OrrinChoosing…']);
    expect(party.textContent).not.toMatch(/d6|roll/i);
  });
});

describe('a split party (story 19)', () => {
  // Purpose: a character in another group chooses for its own group's turn.
  it('a character in group 2 acts for group 2, beside its group', async () => {
    lineOf(wenna, 'listen', 'Listen');
    draw('both');
    await userEvent.click(await screen.findByRole('button', { name: 'Pell: What do you do?' }));
    const sheet = await screen.findByRole('dialog', { name: /What do you do\?/ });
    expect(within(sheet).getByText('Pell, turn 14')).toBeTruthy();
    expect(within(sheet).queryByRole('region', { name: 'The party this turn' })).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Search' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Ready' }));
    await waitFor(() => expect(live().find((l) => l.actor_id === pell)).toMatchObject({ group_number: 2, place_id: 'cellar' }));
  });

  // Purpose: who acts is read from the marching order and the groups; the player's own characters are the ones they play.
  it('turnPartyOf: every character with its group; the player plays their own', () => {
    const { party, actors } = turnPartyOf(marchers(), new Map([[pell, 2]]), samId, campaign);
    expect(party.map((p) => [p.name, p.group])).toEqual([
      ['Wenna', 1],
      ['Tamsin', 1],
      ['Orrin', 1],
      ['Pell', 2],
    ]);
    expect(actors.map((a) => [a.name, a.group, a.ref.ownerUserId])).toEqual([
      ['Wenna', 1, samId],
      ['Pell', 2, samId],
    ]);
  });
});

describe('a hireling in the marching order (review of #973, Important 1)', () => {
  // Purpose: a hireling never chooses an action (the database keeps a line for a character only), so a player who
  // employs one gets a button for each of their characters and none for the hireling, and nobody sees the hireling
  // listed as "Choosing…".
  it('gets no button and is not listed in the party this turn', async () => {
    const order = [
      { id: wenna, name: 'Wenna', kind: 'pc', ownerUserId: samId },
      { id: 'brannoc', name: 'Brannoc the porter', kind: 'hireling', ownerUserId: samId },
      { id: tamsin, name: 'Tamsin', kind: 'pc', ownerUserId: 'ada' },
      { id: pell, name: 'Pell', kind: 'pc', ownerUserId: samId },
    ];
    const { party, actors } = turnPartyOf(order, new Map(), samId, campaign);
    expect(party.map((p) => p.name)).toEqual(['Wenna', 'Tamsin', 'Pell']);
    expect(actors.map((a) => a.name)).toEqual(['Wenna', 'Pell']);
    render(
      <ToastHost>
        <PlayerTurnActions db={db()} user={sam()} campaignId={campaign} storeUser={null} actors={actors} party={party} setting={SETTING} placeActivities={PLACE} step="turn 14" placeName={(id) => PLACES[id] ?? null} />
      </ToastHost>,
    );
    await screen.findByRole('button', { name: 'Pell: What do you do?' });
    expect(screen.queryByRole('button', { name: /Brannoc/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Wenna: What do you do?' }));
    const others = await screen.findByRole('region', { name: 'The party this turn' });
    expect(within(others).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['TamsinChoosing…', 'PellChoosing…']);
  });
});

describe("the players' turn and weather tiles (82-13 C)", () => {
  const facts = (icon?: 'clear') => [weatherFact({ kind: 'in', result: 'Drizzle', line: null, ...(icon ? { icon } : {}) })!];
  const view = (icon?: 'clear') => ({ time: { label: 'Dungeon', figure: 'Turn 14' }, facts: facts(icon), onOpen: () => undefined, claim: () => undefined });

  // Purpose: the button stands in the turn tile, under the turn.
  it('the turn tile carries what the Scene gives it', () => {
    render(<PlayersSceneFacts view={view()} turn={<button type="button">What do you do?</button>} />);
    const tile = document.querySelector('.players-facts__time')!;
    expect(within(tile as HTMLElement).getByRole('button', { name: 'What do you do?' })).toBeTruthy();
  });

  // Purpose: the weather tile shows today's weather icon before its name, else the built cloud.
  it('the weather tile shows the weather icon, else the cloud', () => {
    const top = (icon?: 'clear') => <PlayersTopTiles db={db()} user={sam()} campaignId={campaign} people={[]} caller={null} callerRow={null} gm={false} view={view(icon)} notesOf="own" onChanged={() => undefined} />;
    const iconOf = () => screen.getByRole('button', { name: 'Weather: Drizzle.' }).querySelector('.raised-tile__icon')!;
    const { unmount } = render(top('clear'));
    expect(iconOf().querySelector('circle')).not.toBeNull();
    unmount();
    render(top());
    expect(iconOf().querySelector('circle')).toBeNull();
    expect(iconOf().querySelector('path')).not.toBeNull();
  });

  // Purpose: the icon comes only once today's weather is in; while it is to roll, the cloud.
  it('weatherFact: the icon once the weather is in', () => {
    expect(weatherFact({ kind: 'in', result: 'Gale', icon: 'wind' })?.icon).toBe('wind');
    expect(weatherFact({ kind: 'in', result: 'Murk', icon: null })?.icon).toBeUndefined();
    expect(weatherFact({ kind: 'due', table: 'Fen weather' })?.icon).toBeUndefined();
  });
});
