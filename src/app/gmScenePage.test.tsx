// @vitest-environment jsdom
// The tiles of the GM's Scene page (#1669; scene-build SB2, SB6, SB7; page 97, approved 2026-12-21), with what the time
// strip offers given by the test. Invented words. The caller's tile is callerTile.test.tsx's; the whole page is
// gmPlacePage.test.tsx's. In plain words:
//   * one tile glows at a time: Encounter for a check due, and not while the encounter's own card stands on the page;
//   * a check due for one group of a split party is that group's, and a check with no group is everyone's;
//   * the row holds the weather, or Light in a dungeon and where the setting has no weather;
//   * the weather's tile glows and asks for the roll while it is due; Caller opens Elect caller and Notes (#1677);
//   * Rules and Move on open their small tiles, one row at a time; with no step to take, Move on opens Travel at once;
//   * Rules' three places (#1742; 97-G67): a hat that is a picture only, Region, and Adventure, which opens the reader.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Fact } from '../modules/expedition/sceneTop.ts';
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

const topProps = (over: Partial<GmTopTilesProps> = {}): GmTopTilesProps => ({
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

  // Purpose (SB6): the middle tile is the weather's; Light takes it in a dungeon, and where the setting has no weather;
  // with neither, the row has two tiles and no gap.
  it('holds the weather, or Light in a dungeon and where there is no weather', () => {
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
    expect(row({ weather: null }, DARK)).toEqual(['No caller', 'Light', 'Encounter']);
    expect(row({ weather: null }, null)).toEqual(['No caller', 'Encounter']);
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
  travel: 'Travel',
  onTravel: vi.fn(),
  ...over,
});
const tap = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('the bottom row (#1669)', () => {
  // Purpose (97-G67, 97-G25): one row of small tiles at a time; the step leaves its row open for the next step, Travel
  // closes it.
  it('opens one row at a time; the step keeps it open, Travel closes it', async () => {
    const props = bottomProps();
    render(<GmBottomTiles {...props} />);
    await tap('Rules');
    expect(words('Rules')).toEqual(['Region', 'Adventure']);
    await tap('Move on');
    expect(screen.queryByRole('group', { name: 'Rules' })).toBeNull();
    expect(words('Move on')).toEqual(['Next turn', 'Travel']);
    await tap('Next turn');
    await tap('Next turn');
    expect(props.onStep).toHaveBeenCalledTimes(2);
    await tap('Travel');
    expect(props.onTravel).toHaveBeenCalledOnce();
    expect(screen.queryByRole('group', { name: 'Move on' })).toBeNull();
  });

  // Purpose: with no step to take (between expeditions, a town's day), Move on is Travel itself, and says it opens nothing.
  it('Move on with no step goes straight to Travel', async () => {
    const props = bottomProps({ step: null });
    render(<GmBottomTiles {...props} />);
    expect(screen.getByRole('button', { name: 'Move on' }).hasAttribute('aria-expanded')).toBe(false);
    await tap('Move on');
    expect(props.onTravel).toHaveBeenCalledOnce();
    expect(screen.queryByRole('group', { name: 'Move on' })).toBeNull();
  });

  // Purpose (pts-4; 97-G67): Rules has three places: the hat first, a picture no focus stops on and no tap acts on, which a
  // screen reader passes over; then Region, whose tap gives the page its own tile.
  it('Rules opens three places, the first a picture only', async () => {
    const props = bottomProps();
    render(<GmBottomTiles {...props} />);
    await tap('Rules');
    const [hat, region, adventure] = [...screen.getByRole('group', { name: 'Rules' }).children];
    expect(hat!.textContent).toBe('');
    expect(hat!.querySelector('svg')).not.toBeNull();
    expect(hat!.closest('[aria-hidden="true"]')).toBe(hat);
    expect([region!.tagName, adventure!.tagName]).toEqual(['BUTTON', 'BUTTON']);
    screen.getByRole('button', { name: 'Rules' }).focus();
    await userEvent.tab(); // Move on
    await userEvent.tab();
    expect(document.activeElement).toBe(region);
    await userEvent.click(hat!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(props.onRegion).not.toHaveBeenCalled();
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
