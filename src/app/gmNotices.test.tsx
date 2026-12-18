// @vitest-environment jsdom
// Notices and the urgent "!" for the GM (spec docs/specs/notices-for-the-gm.md, ticket T2; page 92, frames 92-1, 92-2,
// 92-4, 92-5), on the provider with invented sources, as the GM's campaign screen mounts them. In plain words:
//   1. Notices counts the players' items and the Scene's slow items, and a tap opens the Notices pop-up: "Notices",
//      "N waiting" and ✕ in its head, the Scene's group then the Players' group, each item's source line over its whole
//      card; an urgent item is never in it.
//   2. A card answered in Notices leaves the list, and the counts go down.
//   3. The "!" is named "Urgent, N waiting" while something urgent waits; a tap opens the Urgent pop-up with its cards;
//      the last answered, it closes and the "!" is "Urgent, nothing waiting".
//   4. A quiet "!" says "Nothing urgent." in a pop-up; neither pop-up ever opens by itself, however much arrives.
//   5. Rules in order, urgent against slow: a rest (urgent by kind) goes behind the "!", a reminder of the same words to
//      Notices.
//   6. Rules in order, a stub against quiet: off Scene, the Scene's urgent item keeps the "!" on, and a tap goes to Scene
//      and opens the pop-up there, where its card is drawn; with no stub the "!" is quiet.
//   7. Notices's three answers, tried in order: still reading (even with nothing counted), nothing, the list.
//   8. No accent inside the pop-ups: a card that holds the page's accent while closed draws its button plain in one.
//   9. One card in one place: while Notices is open its card is in the pop-up, not in the Players tab's place; closed,
//      it is back.
//  10. "A new version is ready" (#1340) is a slow item: it counts in Notices, last under Scene ("Scene, app"), with no
//      toast, and still counts off Scene.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { WaitingKind } from '../modules/expedition/waitingModel.ts';
import { CardHost, SceneWaitingProvider, useExpectPanel, useWaitingAccentItem, useWaitingSource, type SceneStub, type WaitingSourceItem } from './sceneWaiting.tsx';
import { GmNoticesDoor, GmUrgentDoor, noticesAnswer, WaitingPopUps } from './WaitingPopUps.tsx';
import { APP_KEY } from './waitingPopUpState.ts';

afterEach(cleanup);

interface Thing {
  id: string;
  kind: WaitingKind;
  title: string;
  player?: string;
}

/** A card whose one button answers it; its button is the page's accent while its item holds it. */
function Card({ thing, onAnswer }: { thing: Thing; onAnswer: () => void }) {
  const accent = useWaitingAccentItem() === thing.id;
  return (
    <section aria-label={thing.title}>
      <h3>{thing.title}</h3>
      <button type="button" className={accent ? 'button-primary' : 'button-secondary'} onClick={onAnswer}>
        {`Answer ${thing.title}`}
      </button>
    </section>
  );
}

function source(things: Thing[], answer: (id: string) => void): WaitingSourceItem[] {
  return things.map((t) => ({ id: t.id, kind: t.kind, title: t.title, ...(t.player ? { player: t.player } : {}), actions: [{ id: 'answer', label: 'Answer' }], card: <Card thing={t} onAnswer={() => answer(t.id)} /> }));
}

/** The Scene's side: a place page coming (its panel's signal), its items registered. */
function SceneSide({ things, answer }: { things: Thing[]; answer: (id: string) => void }) {
  useExpectPanel(true);
  return <>{useWaitingSource('strip', source(things, answer))}</>;
}

function PlayersSide({ things, answer }: { things: Thing[]; answer: (id: string) => void }) {
  return <>{useWaitingSource('players', source(things, answer), { inPlace: false })}</>;
}

/** The test's ways in: something arriving on Scene, and leaving Scene (set by the screen as it mounts). */
const doors: { arrive?: (t: Thing) => void; leave?: () => void } = {};

/** The GM's screen as far as Notices goes: the provider above the doors, the pop-ups, and the Players tab's place. */
function Screen({ scene: firstScene, players: firstPlayers, read = true, onScene: startOnScene = true }: { scene: Thing[]; players: Thing[]; read?: boolean; onScene?: boolean }) {
  const [scene, setScene] = useState(firstScene);
  const [players, setPlayers] = useState(firstPlayers);
  const [onScene, setOnScene] = useState(startOnScene);
  const [stub, setStub] = useState<SceneStub>({ state: 'unknown', items: [] });
  // Test-only doors: what arrives, and leaving Scene.
  useEffect(() => {
    doors.arrive = (t) => setScene((was) => [...was, t]);
    doors.leave = () => setOnScene(false);
  }, []);
  return (
    <SceneWaitingProvider sceneOpen={onScene} stub={stub} onStub={setStub} playersFed>
      {onScene && <SceneSide things={scene} answer={(id) => setScene((was) => was.filter((t) => t.id !== id))} />}
      <PlayersSide things={players} answer={(id) => setPlayers((was) => was.filter((t) => t.id !== id))} />
      <GmNoticesDoor players={{ total: players.length, read, asks: 0 }} onScene={onScene} toScene={() => setOnScene(true)} />
      <GmUrgentDoor onScene={onScene} toScene={() => setOnScene(true)} />
      <WaitingPopUps playersRead={read} />
      {!onScene && (
        <div data-testid="players-tab">
          {players.map((t) => (
            <CardHost key={t.id} id={t.id} />
          ))}
        </div>
      )}
    </SceneWaitingProvider>
  );
}

const arrive = (t: Thing) => act(() => doors.arrive!(t));
const leave = () => act(() => doors.leave!());

const weather: Thing = { id: 'weather:1', kind: 'weather', title: 'Roll the weather' };
const lurkers: Thing = { id: 'encounter:1', kind: 'encounter', title: '3 bog lurkers' };
const odo: Thing = { id: 'request:1', kind: 'playerItem', title: 'Muscle 16 to 17', player: 'Odo Marsh' };

describe('Notices and the urgent "!"', () => {
  it('1. Notices counts both sides and opens every slow item, grouped, each with its source line', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[weather, lurkers]} players={[odo]} />);
    await user.click(await screen.findByRole('button', { name: 'Notices, 2 waiting' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Notices' }));
    expect(popUp.getByText('2 waiting')).toBeTruthy();
    expect(popUp.getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(popUp.getAllByRole('heading', { level: 3 }).filter((h) => h.className.includes('label')).map((h) => h.textContent)).toEqual(['Scene', 'Players']);
    expect(within(popUp.getByRole('region', { name: 'Scene' })).getByText('Scene, weather')).toBeTruthy();
    expect(within(popUp.getByRole('region', { name: 'Scene' })).getByRole('button', { name: 'Answer Roll the weather' })).toBeTruthy();
    expect(within(popUp.getByRole('region', { name: 'Players' })).getByText('Players, Odo Marsh')).toBeTruthy();
    expect(within(popUp.getByRole('region', { name: 'Players' })).getByRole('button', { name: 'Answer Muscle 16 to 17' })).toBeTruthy();
    expect(popUp.queryByText('3 bog lurkers')).toBeNull();
  });

  it('2. a card answered in Notices leaves, and the counts go down', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[weather]} players={[odo]} />);
    await user.click(await screen.findByRole('button', { name: 'Notices, 2 waiting' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Notices' }));
    await user.click(popUp.getByRole('button', { name: 'Answer Roll the weather' }));
    await waitFor(() => expect(popUp.getByText('1 waiting')).toBeTruthy());
    expect(popUp.queryByRole('region', { name: 'Scene' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Notices, 1 waiting' })).toBeTruthy();
    // Notices stays open while the GM clears it.
    expect(screen.getByRole('dialog', { name: 'Notices' })).toBeTruthy();
  });

  it('3. the "!" names what is urgent, opens it, and closes when the last is answered', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers, weather]} players={[]} />);
    await user.click(await screen.findByRole('button', { name: 'Urgent, 1 waiting' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Urgent' }));
    expect(popUp.getByText('1 waiting')).toBeTruthy();
    expect(popUp.getByText('Scene, encounter')).toBeTruthy();
    expect(popUp.queryByText('Roll the weather')).toBeNull();
    await user.click(popUp.getByRole('button', { name: 'Answer 3 bog lurkers' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Urgent' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
  });

  it('4. a quiet "!" says "Nothing urgent."; neither pop-up opens by itself', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[weather]} players={[]} />);
    await user.click(await screen.findByRole('button', { name: 'Urgent, nothing waiting' }));
    const quiet = await screen.findByRole('dialog', { name: 'Nothing urgent.' });
    await user.click(within(quiet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    arrive(lurkers);
    arrive({ id: 'reminder:1', kind: 'reminder', title: 'Torches gutter' });
    expect(await screen.findByRole('button', { name: 'Urgent, 1 waiting' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notices, 2 waiting' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('5. rules in order, urgent against slow: a rest goes behind the "!", a reminder of the same words to Notices', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[{ id: 'rest:1', kind: 'rest', title: 'Turn 18' }, { id: 'reminder:1', kind: 'reminder', title: 'Turn 18' }]} players={[]} />);
    await user.click(await screen.findByRole('button', { name: 'Urgent, 1 waiting' }));
    expect(within(await screen.findByRole('dialog', { name: 'Urgent' })).getByText('Scene, rest')).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Notices, 1 waiting' }));
    expect(within(await screen.findByRole('dialog', { name: 'Notices' })).getByText('Scene, reminder')).toBeTruthy();
  });

  it('6. rules in order, a stub against quiet: off Scene the stub keeps the "!" on, and a tap goes to Scene and opens it', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers]} players={[]} />);
    await screen.findByRole('button', { name: 'Urgent, 1 waiting' });
    leave();
    // The Scene's source is gone; its stub counts.
    expect(screen.getByRole('button', { name: 'Urgent, 1 waiting' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Urgent, 1 waiting' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Urgent' }));
    expect(await popUp.findByRole('button', { name: 'Answer 3 bog lurkers' })).toBeTruthy();
    expect(popUp.getByText('Scene, encounter')).toBeTruthy();
  });

  it('6b. with no stub (only slow items on Scene), the "!" off Scene is quiet', async () => {
    render(<Screen scene={[weather]} players={[]} />);
    await screen.findByRole('button', { name: 'Notices, 1 waiting' });
    leave();
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
    // The weather's stub still counts in Notices.
    expect(screen.getByRole('button', { name: 'Notices, 1 waiting' })).toBeTruthy();
  });

  it('7. Notices\'s three answers, in order: still reading, nothing, the list', async () => {
    expect(noticesAnswer({ reading: true, count: 0 })).toBe('reading');
    expect(noticesAnswer({ reading: true, count: 3 })).toBe('reading');
    expect(noticesAnswer({ reading: false, count: 0 })).toBe('nothing');
    expect(noticesAnswer({ reading: false, count: 3 })).toBe('list');
    const user = userEvent.setup();
    render(<Screen scene={[]} players={[]} read={false} />);
    await user.click(await screen.findByRole('button', { name: 'Notices' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Notices' }));
    expect(popUp.getByRole('status').textContent).toBe('Still reading what waits.');
    cleanup();
    render(<Screen scene={[]} players={[]} />);
    await user.click(await screen.findByRole('button', { name: 'Notices' }));
    expect(await screen.findByRole('dialog', { name: 'Nothing waits for you.' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Notices' })).toBeNull();
  });

  it('8. no accent inside the pop-ups', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers]} players={[]} />);
    await user.click(await screen.findByRole('button', { name: 'Urgent, 1 waiting' }));
    const popUp = await screen.findByRole('dialog', { name: 'Urgent' });
    const answer = await within(popUp).findByRole('button', { name: 'Answer 3 bog lurkers' });
    expect(answer.className).toBe('button-secondary');
    expect(popUp.querySelector('.button-primary')).toBeNull();
  });

  it('9. one card in one place: Notices takes the Players tab\'s card while open, and gives it back', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[]} players={[odo]} onScene={false} />);
    const tab = screen.getByTestId('players-tab');
    expect(await within(tab).findByRole('button', { name: 'Answer Muscle 16 to 17' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Notices, 1 waiting' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Notices' }));
    expect(await popUp.findByRole('button', { name: 'Answer Muscle 16 to 17' })).toBeTruthy();
    expect(within(tab).queryByRole('button', { name: 'Answer Muscle 16 to 17' })).toBeNull();
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(within(tab).getByRole('button', { name: 'Answer Muscle 16 to 17' })).toBeTruthy());
  });

  // Purpose (#1340, table 92-T): "A new version is ready" is a slow item in Notices, not a toast: it counts in Notices,
  // sits last in the Scene group as "Scene, app", and stays counted off Scene (it is read on every tab).
  it('10. a new version held is an item in Notices: counted, last under Scene, with no toast', async () => {
    const user = userEvent.setup();
    render(
      <SceneWaitingProvider sceneOpen playersFed>
        <SceneSide things={[weather]} answer={() => undefined} />
        <AppSide />
        <GmNoticesDoor players={{ total: 0, read: true, asks: 0 }} onScene toScene={() => undefined} />
        <GmUrgentDoor onScene toScene={() => undefined} />
        <WaitingPopUps playersRead />
      </SceneWaitingProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'Notices, 2 waiting' }));
    const scene = within(within(await screen.findByRole('dialog', { name: 'Notices' })).getByRole('region', { name: 'Scene' }));
    expect(scene.getAllByText(/^Scene, /).map((line) => line.textContent)).toEqual(['Scene, weather', 'Scene, app']);
    expect(scene.getByRole('button', { name: 'Answer A new version is ready' })).toBeTruthy();
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
  });

  it('10b. off Scene, the new version still counts in Notices', async () => {
    render(
      <SceneWaitingProvider sceneOpen={false} playersFed>
        <AppSide />
        <GmNoticesDoor players={{ total: 0, read: true, asks: 0 }} onScene={false} toScene={() => undefined} />
        <WaitingPopUps playersRead />
      </SceneWaitingProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Notices, 1 waiting' })).toBeTruthy();
  });
});

/** "A new version is ready", registered as the GM's campaign screen registers it (AppUpdateWaiting, read on every tab). */
function AppSide() {
  const app: Thing = { id: 'app:new-version', kind: 'app', title: 'A new version is ready' };
  return <>{useWaitingSource(APP_KEY, source([app], () => undefined), { inPlace: false })}</>;
}
