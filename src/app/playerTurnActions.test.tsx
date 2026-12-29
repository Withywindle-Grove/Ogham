// @vitest-environment jsdom
// The players' page in a turn (scene-build SB14, SB18; #1693): the weather tile shows today's weather icon (82-13 C). The
// old "What do you do?" (DT2, #947) left with the old Scene, and the time tile with #2178. Invented weather (hard rule
// 2). What it checks, in plain words:
//   * the weather tile shows the weather's icon, else the cloud, and the icon only once the weather is in.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { weatherFact } from '../modules/expedition/sceneTop.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { PlayersTopTiles } from './PlayersSceneTiles.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});
afterEach(cleanup);

describe("the players' weather tile (82-13 C)", () => {
  const facts = (icon?: 'clear') => [weatherFact({ kind: 'in', result: 'Drizzle', line: null, ...(icon ? { icon } : {}) })!];
  const view = (icon?: 'clear') => ({ facts: facts(icon), onOpen: () => undefined, claim: () => undefined });

  // Purpose: the weather tile shows today's weather icon before its name, in the colour of its weather, else the cloud in
  // the cloud's own.
  it('the weather tile shows the weather icon, else the cloud, each in its own colour', () => {
    const world = createFakeDb();
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Gull Tower', world.addPerson('priya@lantern.example', 'Priya'));
    world.addMember(campaign, sam, 'player');
    world.signInAs(sam);
    const user = { id: sam, roles: { [campaign]: 'player' } } as CurrentUser;
    const top = (icon?: 'clear') => <PlayersTopTiles db={world.db as unknown as Db} user={user} campaignId={campaign} people={[]} caller={null} callerRow={null} gm={false} view={view(icon)} notesOf="own" onChanged={() => undefined} />;
    const iconOf = () => screen.getByRole('button', { name: 'Weather: Drizzle.' }).querySelector('.raised-tile__icon')!;
    const { unmount } = render(top('clear'));
    expect(iconOf().querySelector('svg.weather-symbol--clear path')?.getAttribute('d')).toBe(ICON_SET.sun.d);
    unmount();
    render(top());
    expect(iconOf().querySelector('svg.weather-symbol--cloudy path')?.getAttribute('d')).toBe(ICON_SET['sun-cloud'].d);
  });

  // Purpose: the icon comes only once today's weather is in; while it is to roll, the cloud.
  it('weatherFact: the icon once the weather is in', () => {
    expect(weatherFact({ kind: 'in', result: 'Gale', icon: 'wind' })?.icon).toBe('wind');
    expect(weatherFact({ kind: 'in', result: 'Murk', icon: null })?.icon).toBeUndefined();
    expect(weatherFact({ kind: 'due', table: 'Fen weather' })?.icon).toBeUndefined();
  });
});
