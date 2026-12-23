// @vitest-environment jsdom
// sf-3 with ⚑ 4 (plan dec-scene-feedback; page 44, EN1, PS2 B and C, EN7 A, approved 2026-11-26): the encounter's one
// mark, and the two encounter rows gone from the Scene. Clicked through like a person would, against the stand-in
// database. Invented rules only.
//   The crossed swords from the icon set are the encounter's mark on the GM's Encounter tile, on the Facts row's and on
//   the players' revealed card: one icon, named once; the GM's encounter card and its rows in "Waiting for you" too.
//   During an expedition no encounter row stands on the Scene: no "Encounter tables ›" row, and no "<title>, nothing
//   due" line; a step that brings nothing has no toast either (pts-14).
//   "Encounter tables" is the first item of the band's ⋯ menu during an expedition, and opens the tables.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { startExpedition } from '../testing/depart.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { Root } from './App.tsx';
import { RevealedCard } from './CallCard.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { FactsRow } from './SceneBand.tsx';
import { WaitingPanel } from './WaitingForYou.tsx';
import { SceneWaitingProvider, useWaitingPanel, WaitingSource, type WaitingSourceItem } from './sceneWaiting.tsx';
import { openTab } from '../testing/playerTabs.ts';
import { encounterTile, nextStep } from '../testing/nextStep.ts';
import { openDue } from '../testing/openWaiting.ts';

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
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  return { gm, campaign };
}

/** Invented setting rules: a creeping mode whose wandering check, every 2 turns, rolls one of two tables. */
function withSetting(campaign: string, gm: string) {
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [{ id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' }],
          checks: [{ id: 'wander', name: 'Wandering things', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { tableChoices: ['shallows', 'deeps'] } }],
        },
      ],
    },
  });
  entry('table', 'shallows', 'Shallow things', { die: 'd6', rows: [{ min: 1, max: 3, result: 'Bog lurkers' }, { min: 4, max: 6, result: 'Reed wraith' }] });
  entry('table', 'deeps', 'Deep things', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Lantern eels' }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
}

async function openScene(who: string) {
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  await screen.findByRole('heading', { name: 'No session yet' });
  await user.click(screen.getByRole('button', { name: 'Start session' }));
  await screen.findByText('Session 1.');
  return user;
}

/** The one path an icon draws: the set's filled shape (its `d`), or null for anything else. */
const pathOf = (scope: Element | null) => scope?.querySelector('svg.icon--filled path')?.getAttribute('d') ?? null;

/** The first turn's step is saved, and the screen has drawn its answer. */
const stepSaved = async () => {
  await waitFor(() => expect(world.tables.campaign_clocks[0]!.seconds).toBe(600));
  await act(() => new Promise((done) => setTimeout(done, 50)));
};
/** A toast's words, wherever it stands. */
const toastTexts = () => Array.from(document.querySelectorAll('.toast')).map((t) => t.textContent ?? '');

describe('the encounter mark (⚑ 1)', () => {
  // Purpose: the Facts row's Encounter check tile, the GM's page's Encounter tile (#1669) and the players' revealed card
  // all draw the icon set's crossed swords, named once, so the encounter has one mark wherever it shows.
  it("the fact, the GM's Encounter tile and the players' card draw the same crossed swords", async () => {
    expect(ENCOUNTER_MARK).toBe('crossed-swords');
    const swords = ICON_SET['crossed-swords'].d;

    const check: Fact = { id: 'check', label: 'Encounter check', value: 'On every move', sub: '1 in 6', state: 'quiet', warn: false, die: 'd6' };
    const facts = render(<FactsRow facts={[check]} onOpen={() => undefined} />);
    expect(pathOf(screen.getByRole('button', { name: /^Encounter check/ }).querySelector('.scene-fact__icon'))).toBe(swords);
    facts.unmount();

    const card = render(<RevealedCard reveal={{ id: 'reveal-1', words: 'Two grey shapes rise from the weed.', shownAt: '2026-11-26T12:00:00Z' }} onGotIt={() => undefined} />);
    expect(pathOf(card.container)).toBe(swords);
    card.unmount();

    const { gm } = table();
    const user = await openScene(gm);
    await startExpedition(user);
    expect(pathOf(await encounterTile())).toBe(swords);
  });
});

describe("the encounter mark in 'Waiting for you' (sf-3; EN1, PS2 B)", () => {
  // Purpose: the GM's open encounter card and an encounter's one-line row in "Waiting for you" draw the same crossed
  // swords as the band and the tile, while another kind keeps its own step icon.
  it('draws the crossed swords on the open encounter card and on its rows, and not on a rest', async () => {
    const swords = ICON_SET['crossed-swords'].d;
    const item = (id: string, kind: WaitingSourceItem['kind'], title: string): WaitingSourceItem => ({ id, kind, title, actions: [{ id: 'done', label: 'Done' }], card: <section aria-label={title} /> });
    function Panel() {
      return useWaitingPanel()?.hosting ? <WaitingPanel /> : null;
    }
    render(
      <SceneWaitingProvider>
        <WaitingSource sourceKey="strip" items={[item('encounter:1', 'encounter', 'An encounter'), item('encounter:2', 'encounter', 'Reed wraiths')]} />
        <WaitingSource sourceKey="later" items={[item('rest:1', 'rest', 'Rest is due')]} />
        <Panel />
      </SceneWaitingProvider>,
    );
    await waitFor(() => expect(document.querySelector('.waiting-open[data-kind="encounter"]')).not.toBeNull());
    expect(pathOf(document.querySelector('.waiting-open[data-kind="encounter"] .waiting-open__mark'))).toBe(swords);
    expect(pathOf(document.querySelector('.waiting-row[data-kind="encounter"] .waiting-row__mark'))).toBe(swords);
    expect(pathOf(document.querySelector('.waiting-row[data-kind="rest"] .waiting-row__mark'))).not.toBe(swords);
  });
});

describe('no encounter row on the Scene (⚑ 4)', () => {
  // Purpose: in the setting's own mode, during an expedition, the Scene draws no "Encounter tables ›" row, open or after
  // a turn; a turn that brings nothing leaves no "<title>, nothing due" line, and has no toast (pts-14).
  it("in the setting's mode: no tables row, no 'nothing due' line, and no toast after the step", async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm);
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    expect(screen.queryByRole('button', { name: /^Encounter tables/ })).toBeNull();
    expect(document.querySelector('.encounter-row, .encounter-row__none')).toBeNull();
    await user.click(await nextStep());
    await screen.findByRole('heading', { name: 'Creeping, turn 2' });
    await stepSaved();
    expect(toastTexts()).toEqual([]);
    expect(screen.queryByText(/, nothing due$/)).toBeNull();
    expect(screen.queryByRole('button', { name: /^Encounter tables/ })).toBeNull();
  });

  // Purpose: a check that came due, answered with a miss, leaves no "Encounter check, nothing due" line on the Scene: the
  // miss's own toast says what came of it.
  it("after a due check and a miss, no 'Encounter check, nothing due' line", async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm);
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Creeping, turn 1' });
    await user.click(await nextStep());
    await screen.findByRole('heading', { name: 'Creeping, turn 2' });
    await user.click(await nextStep());
    await screen.findByRole('heading', { name: 'Creeping, turn 3' });
    const due = await openDue(user, 'Wandering things');
    await user.click(due.getByRole('button', { name: /^Miss, Wandering things/ }));
    await waitFor(() => expect(toastTexts().some((t) => /^Wandering things.*: a miss/.test(t))).toBe(true));
    expect(screen.queryByText('Encounter check, nothing due')).toBeNull();
    expect(screen.queryByText(/, nothing due$/)).toBeNull();
  });

  // Purpose: in the fallback mode (no setting rules: Dungeon, no checks) the Scene has no encounter row either, and its
  // turn has no toast.
  it('in the fallback mode with no setting: no tables row, no nothing-due line and no toast', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await startExpedition(user);
    await screen.findByRole('heading', { name: 'Dungeon, turn 1' });
    expect(document.querySelector('.encounter-row, .encounter-row__none')).toBeNull();
    await user.click(await nextStep());
    await screen.findByRole('heading', { name: 'Dungeon, turn 2' });
    await stepSaved();
    expect(toastTexts()).toEqual([]);
    expect(screen.queryByText(/, nothing due$/)).toBeNull();
    expect(document.querySelector('.encounter-row, .encounter-row__none')).toBeNull();
  });
});

describe('"Encounter tables" in the ⋯ menu (⚑ 4; EN7 A)', () => {
  // Purpose: during an expedition the band's ⋯ menu lists "Encounter tables" first, and a tap opens the Encounter
  // tables screen (the library still at its foot).
  it('is the first item during an expedition, and opens the tables', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm);
    await startExpedition(user);
    await user.click(await screen.findByRole('button', { name: 'Time options' }));
    const items = Array.from(document.querySelectorAll('.more-menu__item'));
    expect(items[0]?.textContent).toBe('Encounter tables');
    await user.click(items[0]!);
    const tables = within(await screen.findByRole('dialog', { name: 'Encounter tables' }));
    expect(tables.getByRole('button', { name: /^Shallow things/ })).toBeTruthy();
    expect(tables.getByRole('button', { name: 'Table library ›' })).toBeTruthy();
  });

  // Purpose: with no tables in the setting, the item is still there and still opens the screen, which says why it is
  // empty (never a button that does nothing), in one sentence (#1133 c, R4-58: "A pack with tables adds them here." is gone).
  it('with no tables, still opens the screen, which says there are none in one sentence', async () => {
    const { gm } = table();
    const user = await openScene(gm);
    await startExpedition(user);
    await user.click(await screen.findByRole('button', { name: 'Time options' }));
    await user.click(document.querySelectorAll('.more-menu__item')[0]!);
    const tables = within(await screen.findByRole('dialog', { name: 'Encounter tables' }));
    expect(tables.getByText('No encounter tables in this setting.')).toBeTruthy();
    expect(tables.queryByText(/A pack with tables adds them here/)).toBeNull();
  });

  // Purpose: between expeditions the ⋯ menu holds no "Encounter tables" (the band's "Table library ›" stays the way to
  // the tables then, as built).
  it('is not in the menu between expeditions', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const user = await openScene(gm);
    expect(await screen.findByRole('button', { name: 'Table library ›' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    expect(Array.from(document.querySelectorAll('.more-menu__item')).map((i) => i.textContent)).not.toContain('Encounter tables');
  });
});
