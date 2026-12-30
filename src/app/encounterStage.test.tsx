// @vitest-environment jsdom
// The place's card and the encounters over it on the GM's place page (scene-build SB7, "The panel"; #1679; page 97,
// 97-G13 and 97-G83; before it the tile of F-059), on the provider with invented sources, as the GM's campaign screen
// mounts them. In plain words:
//   1. While an encounter waits, its whole panel is over the place's card, which is shrunk under it and can't be reached
//      by a tap or a key; it stays behind the red "!", and Notices neither holds it nor counts it.
//   2. With nothing waiting, or only a slow item or another urgent kind (a rest), the place's card stands alone, whole.
//   3. One panel in one place: the "!" opened takes the panel from the page, whose place is whole; closed unanswered,
//      the panel is back in front.
//   4. An answer in either place clears both, and the place's card is back whole.
//   5. A tap on the shrunk card brings the place back and the encounter is a bar; a tap on the bar swaps them again. The
//      focus goes to what came to the front.
//   6. With two encounters waiting the newest is in front and the other is a bar; when the one in front ends, the place
//      is back and the other stays a bar.
//   7. What was typed on the place's card is still there after a swap.
//   8. A split party's second place page shows no encounter: the panel is in one place only.
//   9. An encounter that arrives takes the focus from the place's card, which it puts out of reach, and from nowhere else.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { WaitingKind } from '../modules/expedition/waitingModel.ts';
import { SceneWaitingProvider, useExpectPanel, useWaitingSource, type WaitingSourceItem } from './sceneWaiting.tsx';
import { GmNoticesDoor, GmUrgentDoor, WaitingPopUps } from './WaitingPopUps.tsx';
import { EncounterStage } from './EncounterStage.tsx';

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

const Place = () => (
  <EncounterStage
    name="The jetty"
    place={
      <section aria-label="The place">
        <input aria-label="A note" />
      </section>
    }
  />
);

/** The GM's screen as far as the stage goes: the provider, the doors and pop-ups, and one or two place pages. */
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
        <Place />
      </div>
      {pages === 2 && (
        <div data-testid="page-2">
          <Place />
        </div>
      )}
    </SceneWaitingProvider>
  );
}

const lurkers: Thing = { id: 'encounter:1', kind: 'encounter', title: 'Two bog lurkers' };
const herons: Thing = { id: 'encounter:2', kind: 'encounter', title: 'Grey herons' };
const weather: Thing = { id: 'weather:1', kind: 'weather', title: 'Roll the weather' };
const rest: Thing = { id: 'rest:1', kind: 'rest', title: 'A rest is due' };

const page = (n: number) => within(screen.getByTestId(`page-${n}`));
/** What the first page shows: the panel in front, whether the place is shrunk and out of reach, and the bars. */
const stage = () => {
  const root = screen.getByTestId('page-1');
  const shrunk = root.querySelector('.encounter-stage__place--shrunk') !== null;
  expect(root.querySelector('section[aria-label="The place"]')!.closest('[inert]') !== null).toBe(shrunk);
  return {
    front: root.querySelector('.encounter-stage__panel h3')?.textContent ?? null,
    shrunk,
    bars: [...root.querySelectorAll('.encounter-stage__bar')].map((b) => b.textContent),
  };
};
const WHOLE = { front: null, shrunk: false, bars: [] };

describe('the place’s card and the encounter panels over it (SB7)', () => {
  it('1. draws a waiting encounter’s panel over the shrunk place, and keeps it behind the "!", out of Notices', async () => {
    render(<Screen scene={[lurkers, weather]} />);
    await waitFor(() => expect(stage()).toEqual({ front: 'Two bog lurkers', shrunk: true, bars: [] }));
    expect(page(1).getByRole('button', { name: 'Done Two bog lurkers' })).toBeTruthy();
    expect(page(1).getByRole('button', { name: 'Open The jetty' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Urgent, 1 waiting' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Notices, 1 waiting' })).toBeTruthy();
  });

  it('2. draws the place alone with nothing waiting, or only a slow item or a rest', async () => {
    render(<Screen scene={[]} />);
    await screen.findByRole('button', { name: /^Urgent/ });
    expect(stage()).toEqual(WHOLE);
    cleanup();
    render(<Screen scene={[weather, rest]} />);
    await screen.findByRole('button', { name: 'Urgent, 1 waiting' });
    expect(stage()).toEqual(WHOLE);
  });

  it('3. the "!" takes the panel while open, and gives it back closed unanswered', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers]} />);
    await waitFor(() => expect(stage().front).toBe('Two bog lurkers'));
    await user.click(screen.getByRole('button', { name: 'Urgent, 1 waiting' }));
    const popUp = within(await screen.findByRole('dialog', { name: 'Urgent' }));
    expect(popUp.getByRole('region', { name: 'Two bog lurkers' })).toBeTruthy();
    expect(stage()).toEqual(WHOLE);
    await user.click(popUp.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(stage()).toEqual({ front: 'Two bog lurkers', shrunk: true, bars: [] }));
  });

  it('4. an answer in either place clears both, and the place is whole again', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers]} />);
    await user.click(await screen.findByRole('button', { name: 'Urgent, 1 waiting' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Done Two bog lurkers' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Urgent' })).toBeNull());
    expect(stage()).toEqual(WHOLE);
    expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy();
    cleanup();
    render(<Screen scene={[lurkers]} />);
    await user.click(await page(1).findByRole('button', { name: 'Done Two bog lurkers' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Urgent, nothing waiting' })).toBeTruthy());
    expect(stage()).toEqual(WHOLE);
  });

  it('5. a tap on the shrunk card brings the place back, and a tap on the bar swaps them again', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers]} />);
    await user.click(await page(1).findByRole('button', { name: 'Open The jetty' }));
    expect(stage()).toEqual({ front: null, shrunk: false, bars: ['Two bog lurkers'] });
    expect(page(1).queryByRole('button', { name: 'Open The jetty' })).toBeNull();
    // The button tapped is gone, so the focus goes to what came to the front, for the keyboard and a screen reader.
    expect(document.activeElement?.className).toBe('encounter-stage__card');
    await user.click(page(1).getByRole('button', { name: 'Open the encounter: Two bog lurkers' }));
    expect(stage()).toEqual({ front: 'Two bog lurkers', shrunk: true, bars: [] });
    expect(document.activeElement?.className).toBe('encounter-stage__panel');
  });

  it('6. of two encounters the newest is in front and the other a bar; the place is back when the one in front ends', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[lurkers]} />);
    await waitFor(() => expect(stage().front).toBe('Two bog lurkers'));
    act(() => doors.arrive!(herons));
    await waitFor(() => expect(stage()).toEqual({ front: 'Grey herons', shrunk: true, bars: ['Two bog lurkers'] }));
    await user.click(await page(1).findByRole('button', { name: 'Done Grey herons' }));
    await waitFor(() => expect(stage()).toEqual({ front: null, shrunk: false, bars: ['Two bog lurkers'] }));
  });

  it('7. keeps what was typed on the place’s card across a swap', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[]} />);
    await user.type(await page(1).findByRole('textbox', { name: 'A note' }), 'low tide');
    act(() => doors.arrive!(lurkers));
    await user.click(await page(1).findByRole('button', { name: 'Open The jetty' }));
    expect(page(1).getByRole('textbox', { name: 'A note' })).toHaveProperty('value', 'low tide');
  });

  it('8. a split party’s second place page shows no encounter', async () => {
    render(<Screen scene={[lurkers]} pages={2} />);
    await waitFor(() => expect(stage().front).toBe('Two bog lurkers'));
    expect(page(2).queryByRole('region', { name: 'Two bog lurkers' })).toBeNull();
    expect(page(2).queryByRole('button', { name: 'Open The jetty' })).toBeNull();
  });

  it('9. moves the focus to a new encounter only from the place’s card', async () => {
    const user = userEvent.setup();
    render(<Screen scene={[]} />);
    await user.click(await page(1).findByRole('textbox', { name: 'A note' }));
    act(() => doors.arrive!(lurkers));
    await waitFor(() => expect(document.activeElement?.className).toBe('encounter-stage__panel'));
    const urgent = screen.getByRole('button', { name: 'Urgent, 1 waiting' });
    act(() => urgent.focus());
    act(() => doors.arrive!(herons));
    await waitFor(() => expect(stage().front).toBe('Grey herons'));
    expect(document.activeElement).toBe(urgent);
  });
});
