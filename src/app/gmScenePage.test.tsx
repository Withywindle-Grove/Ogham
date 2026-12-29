// @vitest-environment jsdom
// The tiles of the GM's Scene page (#1669; scene-build SB2, SB6, SB7; page 97, approved 2026-12-21), with what the time
// strip offers given by the test. Invented words. The caller's tile is callerTile.test.tsx's; the whole page is
// gmPlacePage.test.tsx's. In plain words:
//   * one tile glows at a time: Encounter for a check due, and not while the encounter's own card stands on the page;
//   * a check due for one group of a split party is that group's, and a check with no group is everyone's;
//   * the row holds the weather outside, with or without one to say, and Light while one is lit; in a dungeon Light alone;
//     with no weather rules Light while one is lit or in the dark, else neither (#2357);
//   * the weather's tile glows and asks for the roll while it is due; Caller opens Elect caller and Notes (#1677);
//   * the step stands between Rules and Move on, one tap each; with no step to take, Move on is wide (#2357);
//   * behind Rules (#1742): Region, and Adventure, which opens the reader.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import { NO_WEATHER, type Fact } from '../modules/expedition/sceneTop.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { EncounterStage } from './EncounterStage.tsx';
import { GmBottomTiles, GmTopTiles, type GmBottomTilesProps, type GmTopTilesProps } from './GmScenePage.tsx';
import { checkDueFor } from './gmScenePageNow.tsx';
import { SceneLightOffer, SceneLightProvider, type SceneLight } from './sceneLight.tsx';
import { SceneWaitingProvider, WaitingSource } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const FOG: Fact = { id: 'weather', label: 'Weather', value: 'Freezing fog' } as Fact;
const DARK: SceneLight = { groups: [{ group: 1, lights: [], dark: null, daylight: false }] as unknown as SceneLight['groups'], stepWord: 'turn', waiting: false, rules: [], links: null };
const LIT: SceneLight = { ...DARK, groups: [{ group: 1, lights: [{ name: 'Ash’s torch', stepsLeft: 4 }], dark: null, daylight: false }] as unknown as SceneLight['groups'] };

const topProps =(over: Partial<GmTopTilesProps> = {}): GmTopTilesProps => ({
  db: createFakeDb().db,
  user: { id: 'gm', roles: {} } as CurrentUser,
  campaignId: 'camp',
  group: 1,
  callerNow: noCaller,
  notesOn: null,
  onNoNotes: vi.fn(),
  dungeon: false,
  weather: FOG,
  onWeather: vi.fn(),
  checkDue: false,
  onEncounter: vi.fn(),
  ...over,
});

const words = (label: string) => within(screen.getByRole('group', { name: label })).getAllByRole('button').map((b) => b.textContent);
const glowing = () => [...document.querySelectorAll('.raised-tile--glowing')].map((b) => b.textContent);

describe('the top row (#1669)', () => {
  // Purpose (SB7, "Only one tile glows at a time"): a check due makes Encounter glow, and it alone, and its name says why.
  it('glows Encounter for a check due, and nothing without one', () => {
    const { rerender } = render(<GmTopTiles {...topProps()} />);
    expect(glowing()).toEqual([]);
    rerender(<GmTopTiles {...topProps({ checkDue: true })} />);
    expect(glowing()).toEqual(['Encounter']);
    expect(screen.getByRole('button', { name: 'Encounter: a check is due' })).toBeTruthy();
  });

  // Purpose (F-059): with a check due and an encounter's own panel on the page at once, the panel is the one that asks:
  // the tile does not glow. Something else waiting (a player's ask) leaves the glow.
  it('does not glow while an encounter’s own panel stands, a check due or not', () => {
    const waiting = (kind: 'encounter' | 'playerItem') => (
      <SceneWaitingProvider>
        <WaitingSource sourceKey="strip" items={[{ id: `${kind}:1`, kind, title: 'Bog lurkers', actions: [{ id: 'go', label: 'Go' }], card: <p>Bog lurkers</p> }]} />
        <GmTopTiles {...topProps({ checkDue: true })} />
        <EncounterStage place={<p>The jetty</p>} name="The jetty" />
      </SceneWaitingProvider>
    );
    render(waiting('playerItem'));
    expect(glowing()).toEqual(['Encounter']);
    cleanup();
    render(waiting('encounter'));
    expect(glowing()).toEqual([]);
  });

  // Purpose (SB6; #2357): outside a dungeon the weather's tile stands, also where there is none to say, and Light beside it
  // only while something is lit; in a dungeon Light alone. In a campaign with no weather rules Light stands while something
  // is lit and in the dark; else, or with no light read, the row has two tiles and no gap.
  it('holds the weather outside, with Light while one is lit, and Light alone in a dungeon or with no weather rules', () => {
    const row = (over: Partial<GmTopTilesProps>, light: SceneLight | null) => {
      cleanup();
      render(
        <SceneLightProvider>
          <SceneLightOffer light={light} />
          <GmTopTiles {...topProps(over)} />
        </SceneLightProvider>,
      );
      return words('The party now');
    };
    expect(row({}, DARK)).toEqual(['No caller', 'Freezing fog', 'Encounter']);
    expect(row({ dungeon: true }, DARK)).toEqual(['No caller', 'Light', 'Encounter']);
    // As the strip offers it: a copy, not the constant itself.
    expect(row({ weather: { ...NO_WEATHER } }, DARK)).toEqual(['No caller', 'Weather', 'Encounter']);
    expect(screen.getByRole('button', { name: 'Weather' })).toBeTruthy();
    expect(row({ weather: null }, DARK)).toEqual(['No caller', 'Light', 'Encounter']);
    expect(row({ weather: null, byDay: true }, DARK)).toEqual(['No caller', 'Encounter']);
    expect(row({ weather: null, byDay: true, dungeon: true }, DARK)).toEqual(['No caller', 'Light', 'Encounter']);
    expect(row({ weather: null }, null)).toEqual(['No caller', 'Encounter']);
    expect(row({ byDay: true }, LIT)).toEqual(['No caller', 'Freezing fog', 'Light', 'Encounter']);
    expect(row({ weather: NO_WEATHER }, LIT)).toEqual(['No caller', 'Weather', 'Light', 'Encounter']);
    expect(row({ weather: null, byDay: true }, LIT)).toEqual(['No caller', 'Light', 'Encounter']);
    expect(row({ dungeon: true }, LIT)).toEqual(['No caller', 'Light', 'Encounter']);
    // Another group's light is not this group's.
    expect(row({ byDay: true, group: 2 }, LIT)).toEqual(['No caller', 'Freezing fog', 'Encounter']);
    // The light not read yet: still never the weather in a dungeon.
    expect(row({ dungeon: true }, null)).toEqual(['No caller', 'Encounter']);
  });

  // Purpose (SB6; 97-G9): while the weather's roll is due its tile glows with the die and asks for it, and opens the sheet;
  // once it is in the tile is quiet and shows the weather's name; in a dungeon a due roll does not show.
  it('asks for the weather’s roll while it is due, glowing; not in a dungeon', async () => {
    const due = { id: 'weather', label: 'Weather', value: 'To roll', state: 'due' } as Fact;
    const onWeather = vi.fn();
    const { rerender } = render(<GmTopTiles {...topProps({ weather: due, onWeather })} />);
    expect(words('The party now')).toEqual(['No caller', 'Roll for weather', 'Encounter']);
    expect(glowing()).toEqual(['Roll for weather']);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Roll for weather' }));
    expect(onWeather).toHaveBeenCalledTimes(1);
    rerender(<GmTopTiles {...topProps()} />);
    expect(glowing()).toEqual([]);
    rerender(<GmTopTiles {...topProps({ weather: due, dungeon: true })} />);
    expect(words('The party now')).toEqual(['No caller', 'Encounter']);
  });

  // Purpose (SB6; 97-G5): the Caller tile opens two small tiles, and a second tap hides them; with no place to write on
  // Notes stays tappable and says why.
  it('opens Elect caller and Notes under Caller; Notes says why where there is no place', async () => {
    const onNoNotes = vi.fn();
    render(<GmTopTiles {...topProps({ onNoNotes })} />);
    const user = userEvent.setup();
    const tile = screen.getByRole('button', { name: 'Caller: No caller' });
    expect(screen.queryByRole('group', { name: 'Caller' })).toBeNull();
    await user.click(tile);
    expect(tile.getAttribute('aria-expanded')).toBe('true');
    expect(words('Caller')).toEqual(['Elect caller', 'Notes']);
    await user.click(screen.getByRole('button', { name: 'Notes' }));
    expect(onNoNotes).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(tile);
    expect(screen.queryByRole('group', { name: 'Caller' })).toBeNull();
  });

  // Purpose: each tile does its own thing, and the Encounter tile gives itself for a refusal's pop-up to point at.
  it('acts through what the page gives it', async () => {
    const props = topProps();
    render(<GmTopTiles {...props} />);
    await userEvent.click(screen.getByRole('button', { name: /Freezing fog/ }));
    expect(props.onWeather).toHaveBeenCalledOnce();
    const encounter = screen.getByRole('button', { name: 'Encounter' });
    await userEvent.click(encounter);
    expect(props.onEncounter).toHaveBeenCalledExactlyOnceWith(encounter);
  });
});

describe('a check due, by group (#1669)', () => {
  // Purpose (SB2, "A split party shows one group"): the shown group's tile answers its own check, or one that is
  // everyone's, never the other group's; group 1 is not taken for group 11.
  it('finds the shown group’s check, or everyone’s', () => {
    expect(checkDueFor([], 1)).toBeNull();
    expect(checkDueFor(['wandering'], 2)).toBe('wandering');
    expect(checkDueFor(['wandering@group2'], 1)).toBeNull();
    expect(checkDueFor(['wandering@group2', 'wandering@group1'], 1)).toBe('wandering@group1');
    expect(checkDueFor(['wandering@group11'], 1)).toBeNull();
  });
});

const bottomProps = (over: Partial<GmBottomTilesProps> = {}): GmBottomTilesProps => ({
  db: createFakeDb().db,
  user: { id: 'gm', roles: {} } as CurrentUser,
  campaignId: 'camp',
  party: [],
  onRegion: vi.fn(),
  accent: true,
  step: 'Next turn',
  onStep: vi.fn(),
  onMoveOn: vi.fn(),
  ...over,
});
const tap = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('the bottom row (#1669)', () => {
  // Purpose (#2357; Francis, 28 Dec 2026): the step stands between Rules and Move on, and each acts at one tap: the step
  // gives its own tile and leaves Rules' row as it is, Move on goes on and shuts it.
  it('holds Rules, the step and Move on, one tap each', async () => {
    const props = bottomProps();
    render(<GmBottomTiles {...props} />);
    expect(words('Where to')).toEqual(['Rules', 'Next turn', 'Move on']);
    await tap('Rules');
    await tap('Next turn');
    expect(props.onStep).toHaveBeenCalledExactlyOnceWith(screen.getByRole('button', { name: 'Next turn' }));
    expect(words('Rules')).toEqual(['Region', 'Adventure']);
    expect(props.onMoveOn).not.toHaveBeenCalled();
    await tap('Move on');
    expect(props.onMoveOn).toHaveBeenCalledOnce();
    expect(screen.queryByRole('group', { name: 'Rules' })).toBeNull();
  });

  // Purpose (#2357): at no place yet the tile beside the step says what its tap does, "Set place".
  it('is Set place beside the step while the party is at no place', async () => {
    const props = bottomProps({ noPlace: true });
    render(<GmBottomTiles {...props} />);
    expect(words('Where to')).toEqual(['Rules', 'Next turn', 'Set place']);
    await tap('Set place');
    expect(props.onMoveOn).toHaveBeenCalledOnce();
  });

  // Purpose: with no step to take (between expeditions, a town's day), Rules and a wide Move on stand alone.
  it('with no step, Move on is wide', async () => {
    const props = bottomProps({ step: null });
    render(<GmBottomTiles {...props} />);
    expect(words('Where to')).toEqual(['Rules', 'Move on']);
    expect(screen.getByRole('button', { name: 'Move on' }).className).toContain('raised-tile--wide');
    await tap('Move on');
    expect(props.onMoveOn).toHaveBeenCalledOnce();
  });

  // Purpose (#2357; Francis, 28 Dec 2026): behind Rules stand Region and Adventure alone, with no empty place; Region's tap
  // gives the page its own tile.
  it('Rules opens Region and Adventure, and nothing else', async () => {
    const props = bottomProps();
    render(<GmBottomTiles {...props} />);
    await tap('Rules');
    const [region, ...others] = [...screen.getByRole('group', { name: 'Rules' }).children];
    expect(others.map((el) => el.textContent)).toEqual(['Adventure']);
    await tap('Region');
    expect(props.onRegion).toHaveBeenCalledExactlyOnceWith(region);
  });

  // Purpose (pts-5): Adventure opens the rule reader on the campaign's own rules; with none loaded or marked it still opens
  // and says so, and the row stays open behind it.
  it('Adventure opens the rule reader', async () => {
    render(<GmBottomTiles {...bottomProps()} />);
    await tap('Rules');
    await tap('Adventure');
    const reader = await screen.findByRole('dialog', { name: 'Adventure' });
    await vi.waitFor(() => expect(within(reader).getByRole('status').textContent).toMatch(/no adventuring rules yet|Couldn’t load the rules/));
    await userEvent.click(within(reader).getByRole('button', { name: /Close/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(words('Rules')).toEqual(['Region', 'Adventure']);
  });
});
