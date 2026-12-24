// @vitest-environment jsdom
// The players' page in a turn (scene-build SB14, SB18; #1693): what a character does is said aloud (pts-1), so the time
// tile asks nothing; the weather tile shows today's weather icon (82-13 C). The old "What do you do?" (DT2, #947) left
// with the old Scene. Invented weather (hard rule 2). What it checks, in plain words:
//   * the time tile names the way of exploring and its count, with no button for the turn in it;
//   * the weather tile shows the weather's icon, else the built cloud, and the icon only once the weather is in.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { weatherFact } from '../modules/expedition/sceneTop.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { PlayersSceneFacts } from './PlayersScenePage.tsx';
import { PlayersTopTiles } from './PlayersSceneTiles.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
afterEach(cleanup);

describe("the players' turn and weather tiles (82-13 C)", () => {
  const facts = (icon?: 'clear') => [weatherFact({ kind: 'in', result: 'Drizzle', line: null, ...(icon ? { icon } : {}) })!];
  const view = (icon?: 'clear') => ({ time: { label: 'Dungeon', figure: 'Turn 14' }, facts: facts(icon), onOpen: () => undefined, claim: () => undefined });

  // Purpose (pts-1; SB14, reading 9): the time tile says the turn and asks the player nothing.
  it('the time tile says the turn, with no button in it', () => {
    render(<PlayersSceneFacts view={view()} />);
    const tile = within(document.querySelector<HTMLElement>('.players-facts__time')!);
    expect(tile.getByText('Dungeon')).toBeTruthy();
    expect(tile.getByText('Turn 14')).toBeTruthy();
    expect(tile.queryByRole('button')).toBeNull();
  });

  // Purpose: the weather tile shows today's weather icon before its name, else the built cloud.
  it('the weather tile shows the weather icon, else the cloud', () => {
    const world = createFakeDb();
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Gull Tower', world.addPerson('priya@lantern.example', 'Priya'));
    world.addMember(campaign, sam, 'player');
    world.signInAs(sam);
    const user = { id: sam, roles: { [campaign]: 'player' } } as CurrentUser;
    const top = (icon?: 'clear') => <PlayersTopTiles db={world.db as unknown as Db} user={user} campaignId={campaign} people={[]} caller={null} callerRow={null} gm={false} view={view(icon)} notesOf="own" onChanged={() => undefined} />;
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
