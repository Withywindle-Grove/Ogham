// @vitest-environment jsdom
// The waiting encounter as a tile on the GM's place page (F-059; spec docs/specs/notices-for-the-gm.md, "The waiting
// encounter tile"; #1362; frames 92-12 to 92-14, 92-P6), on the provider with invented sources, as the GM's campaign
// screen mounts them. In plain words:
//   1. While an encounter waits, its whole card is a tile on the place page, and it stays behind the red "!"; Notices
//      neither holds it nor counts it.
//   2. With nothing waiting, or only a slow item or another urgent kind (a rest), there is no tile.
//   3. One card in one place: the "!" opened takes the card from the tile (no empty tile is left behind it); closed
//      unanswered, the card is back in the tile.
//   4. An answer in either place clears both: answered in the "!", no tile comes back; answered in the tile, the "!"
//      goes quiet.
//   5. Two encounters waiting are two tiles, oldest first (⚑ 15, taken as drawn).
//   6. A split party's second place page draws no tiles: the card is in one tile only.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { WaitingKind } from '../modules/expedition/waitingModel.ts';
import { SceneWaitingProvider, useExpectPanel, useWaitingSource, type WaitingSourceItem } from './sceneWaiting.tsx';
import { GmNoticesDoor, GmUrgentDoor, WaitingPopUps } from './WaitingPopUps.tsx';
import { EncounterTiles } from './EncounterTiles.tsx';

afterEach(cleanup);

interface Thing {
  id: string;
  kind: WaitingKind;
  title: string;
}

function source(things: Thing[], answer: (id: string) => void): WaitingSourceItem[] {
  return things.map((t) => ({
    id: t.id,
    kind: t.kind,
    title: t.title,
    actions: [{ id: 'done', label: 'Done' }],
    card: (
      <section aria-label={t.title}>
        <h3>{t.title}</h3>
        <button type="button" onClick={() => answer(t.id)}>{`Done ${t.title}`}</button>
      </section>
    ),
  }));
}

/** The Scene's side: a place page showing (its signal), its items registered (newest first, as the source lists them). */
function SceneSide({ things, answer }: { things: Thing[]; answer: (id: string) => void }) {
  useExpectPanel(true);
  return <>{useWaitingSource('strip', source(things, answer))}</>;
}

const doors: { arrive?: (t: Thing) => void } = {};

/** The GM's screen as far as the tile goes: the provider, the doors and pop-ups, and one or two place pages' tiles. */
function Screen({ scene: first, pages = 1 }: { scene: Thing[]; pages?: 1 | 2 }) {
  const [scene, setScene] = useState(first);
  useEffect(() => {
    doors.arrive = (t) => setScene((was) => [t, ...was]);
  }, []);
  return (
    <SceneWaitingProvider sceneOpen playersFed>
      <SceneSide things={scene} answer={(id) => setScene((was) => was.filter((t) => t.id !== id))} />
      <GmNoticesDoor players={{ total: 0, read: true, asks: 0 }} onScene toScene={() => undefined} />
      <GmUrgentDoor onScene toScene={() => undefined} />
      <WaitingPopUps playersRead />
      <div data-testid="page-1">
        <EncounterTiles />
      </div>
      {pages === 2 && (
        <div data-testid="page-2">
          <EncounterTiles />
        </div>
      )}
    </SceneWaitingProvider>
  );
}

const lurkers: Thing = { id: 'encounter:1', kind: 'encounter', title: 'Two bog lurkers' };
const herons: Thing = { id: 'encounter:2', kind: 'encounter', title: 'Grey herons' };
const weather: Thing = { id: 'weather:1', kind: 'weather', title: 'Roll the weather' };
const rest: Thing = { id: 'rest:1', kind: 'rest', title: 'A rest is due' };

const tiles = () => [...document.querySelectorAll('.encounter-tile')];
const page = (n: number) => within(screen.getByTestId(`page-${n}`));

describe('the waiting encounter tile (F-059)', () => {
  it('1. draws a waiting encounter’s whole card as a tile, and keeps it behind the "!", out of Notices', async () => {
    render(<Screen scene={[lurkers, weather]} />);
    await waitFor(() => expect(page(1).getByRole('region', { name: 'Two bog lurkers' })).toBeTruthy());
    expect(tiles()).toHaveLength(1);
    expect(tiles()[0]!.className).toContain('tile--outlined');
    expect(page(1).getByRole('button', { name: 'Done Two bog lurkers' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Urgent, 1 waiting' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notices, 1 waiting' })).toBeTruthy();
  });

  it('2. draws no tile with nothing waiting, or only a slow item or a rest', async () => {
    render(<Screen scene={[]} />);
    await screen.findByRole('button', { name: /^Urgent/ });
    expect(tiles()).toHaveLength(0);
    cleanup();
    render(<Screen scene={[weather, rest]} />);
    await screen.findByRole('button', { name: 'Urgent, 1 waiting' });
    expect(tiles()).toHaveLength(0);
    expect(document.querySelector('.encounter-tiles')).toBeNull();
  });

  it('3. the "!" takes the card from the tile while open, and gives it back closed unanswered', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers]} />);
    await waitFor(() => expect(page(1).getByRole('region', { name: 'Two bog lurkers' })).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Urgent, 1 waiting' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Urgent' }));
    expect(popUp.getByRole('region', { name: 'Two bog lurkers' })).toBeTruthy();
    expect(page(1).queryByRole('region', { name: 'Two bog lurkers' })).toBeNull();
    expect(tiles()).toHaveLength(0);
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(page(1).getByRole('region', { name: 'Two bog lurkers' })).toBeTruthy());
  });

  it('4. an answer in either place clears both', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers]} />);
    await user.click(await screen.findByRole('button', { name: 'Urgent, 1 waiting' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Done Two bog lurkers' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Urgent' })).toBeNull());
    expect(tiles()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
    cleanup();
    render(<Screen scene={[lurkers]} />);
    await user.click(await page(1).findByRole('button', { name: 'Done Two bog lurkers' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy());
    expect(tiles()).toHaveLength(0);
  });

  it('5. two encounters waiting are two tiles, oldest first', async () => {
    render(<Screen scene={[lurkers]} />);
    await waitFor(() => expect(tiles()).toHaveLength(1));
    act(() => doors.arrive!(herons));
    await waitFor(() => expect(tiles()).toHaveLength(2));
    expect(tiles().map((t) => t.querySelector('h3')?.textContent)).toEqual(['Two bog lurkers', 'Grey herons']);
  });

  it('6. a split party’s second place page draws no tiles', async () => {
    render(<Screen scene={[lurkers]} pages={2} />);
    await waitFor(() => expect(page(1).getByRole('region', { name: 'Two bog lurkers' })).toBeTruthy());
    expect(tiles()).toHaveLength(1);
    expect(page(2).queryByRole('region', { name: 'Two bog lurkers' })).toBeNull();
  });
});
