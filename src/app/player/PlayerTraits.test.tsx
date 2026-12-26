// @vitest-environment jsdom
// The Pin star on an ability's entry (euf-2; review of #1337, Important 1). Invented names only. The star in the books,
// its glow and its limit: playerPage/playerPageRight.test.tsx and tests/layout/playerSkillsAbilities.spec.ts. Purpose:
//   A first pin makes the play row, which the log cannot undo, so it keeps its toast with Undo.
//   The star that the sheet gives an entry's pop-up is the plain one (99-P20).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import { loadCharacterPlay, type CharacterPlay } from '../../modules/characters/playState.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { undoNewestFromLog } from '../../testing/logUndo.ts';
import { ToastHost } from '../../ui/ToastHost.tsx';
import { EntryPinStar } from './PlayerTraits.tsx';
import { sheetPinsOf } from './sheetPins.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;
let wren: MyCharacter;
let user: CurrentUser;

beforeEach(() => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player');
  const id = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  wren = { id, campaignId: campaign, ownerUserId: sam, level: 1 } as MyCharacter;
  world.signInAs(sam);
  user = { id: sam, roles: { [campaign]: 'player' } };
});

afterEach(cleanup);

/** Two abilities' stars, drawn again from the stored pins after each change, as the Player screen does (`onChanged`). */
function Stars() {
  const [play, setPlay] = useState<CharacterPlay | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    void loadCharacterPlay(world.db, wren.id).then(setPlay);
  }, [version]);
  const noRow = !world.tables.character_play.some((p) => p.actor_id === wren.id);
  return play && ['Steady flame', 'Fen sight'].map((name) => <EntryPinStar key={name} named db={world.db} user={user} character={wren} name={name} pins={play.pins} noRow={noRow} onChanged={() => setVersion((v) => v + 1)} />);
}
const storedOrder = async () => (await loadCharacterPlay(world.db, wren.id))!.pins.map((p) => p.key);

// Purpose: the star that the sheet's entry pop-ups are given is the plain one, as a spell's pop-up has (99-P20).
it('gives an entry’s pop-up the plain star', async () => {
  world.tables.character_play.push({ actor_id: wren.id, campaign_id: campaign, pins: [{ kind: 'trait', key: 'Fen sight' }], uses_spent: {} });
  const play = (await loadCharacterPlay(world.db, wren.id))!;
  const pins = sheetPinsOf({ db: world.db, user, character: wren, play, withUses: [], onChanged: () => undefined, onRefused: () => undefined });
  render(<ToastHost>{pins.star('Fen sight')}</ToastHost>);
  const star = screen.getByRole('button', { name: 'Unpin' });
  expect(star.getAttribute('aria-pressed')).toBe('true');
  expect(star.classList.contains('pin-star--plain')).toBe(true);
});

// Purpose: a first pin makes the play row, so its toast with Undo stays and that Undo unpins it; a pin once the row is
// there has no toast (review of #1337, Important 1).
it('keeps the toast with Undo on the first pin, and none once the play row is there', async () => {
  render(
    <ToastHost>
      <Stars />
    </ToastHost>,
  );
  const tap = userEvent.setup();
  await tap.click(await screen.findByRole('button', { name: 'Pin Steady flame to top' }));
  expect(await screen.findByText('Steady flame pinned to the top')).toBeTruthy();
  await expect(undoNewestFromLog(world, user, campaign, 'character.pin')).rejects.toThrow(/offers no Undo/);
  await tap.click(screen.getByRole('button', { name: 'Undo' }));
  await waitFor(async () => expect(await storedOrder()).toEqual([]));
  await tap.click(await screen.findByRole('button', { name: 'Pin Fen sight to top' }));
  await waitFor(async () => expect(await storedOrder()).toEqual(['Fen sight']));
  expect(screen.queryByText('Fen sight pinned to the top')).toBeNull();
});
