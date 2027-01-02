// @vitest-environment jsdom
// The guards round a campaign and round the app (#2696; page 143, approved 2027-01-02). Through the whole app:
// cantOpen.test.tsx. Invented names only. Each test's purpose stands above it.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_FAULT, AppGuard } from './AppGuard.tsx';
import { CAMPAIGN_FAULT, CAMPAIGN_FAULT_AGAIN, CampaignGuard, OPENED_WELL_MS } from './CampaignGuard.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { keptPlace, notePlace } from './placeOnReload.ts';

const FENWICK: OpenCampaign = { id: 'fenwick', name: 'Fenwick Hole', role: 'player', line: null, retiredAt: null };
const LANTERN: OpenCampaign = { ...FENWICK, id: 'lantern', name: 'The Lantern Road' };
const ROLES = { fenwick: 'player', lantern: 'player' } as const;

const lamp = { broken: true };
function Lamp() {
  if (lamp.broken) throw new Error('the lamp is broken');
  return <p>Lamp lit</p>;
}

const reload = vi.fn();
const onBack = vi.fn();

/** The campaign as a fresh start of the app draws it. */
function open(campaign = FENWICK) {
  cleanup();
  render(
    <CampaignGuard key={campaign.id} userId="sam" campaign={campaign} onBack={onBack} reload={reload}>
      <Lamp />
    </CampaignGuard>,
  );
}
const words = () => screen.getByRole('alert').textContent;
const tap = (name: string) => act(() => screen.getByRole('button', { name }).click());

beforeEach(() => {
  lamp.broken = true;
  sessionStorage.clear();
  localStorage.clear();
  notePlace('sam', null);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  reload.mockReset();
  onBack.mockReset();
});

describe('a campaign’s guard', () => {
  // Purpose: Reload opens the same campaign again, also from a screen that notes no place of its own.
  it('keeps the campaign as the place for Reload', () => {
    open();
    expect(words()).toBe(CAMPAIGN_FAULT);
    tap('Reload');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(keptPlace('sam', ROLES)).toMatchObject({ kind: 'campaign', campaign: { id: 'fenwick' } });
  });

  // Purpose: after Reload the same fault says "still"; another campaign's fault is that one's first.
  it('says "still" after Reload, for that campaign alone', () => {
    open();
    tap('Reload');
    open(LANTERN);
    expect(words()).toBe(CAMPAIGN_FAULT);
    open();
    expect(words()).toBe(CAMPAIGN_FAULT_AGAIN);
  });

  // Purpose: with no Reload between, opening it again is not "still".
  it('says the first words again when nobody tapped Reload', () => {
    open();
    open();
    expect(words()).toBe(CAMPAIGN_FAULT);
  });

  // Purpose: a campaign that has stood a while opened well, so a later fault is a new one; one that broke sooner did not.
  it.each([
    [OPENED_WELL_MS, CAMPAIGN_FAULT],
    [OPENED_WELL_MS - 1, CAMPAIGN_FAULT_AGAIN],
  ])('after %i ms without a fault, the next one says "%s"', (stood, expected) => {
    vi.useFakeTimers();
    open();
    tap('Reload');
    lamp.broken = false;
    open();
    expect(screen.getByText('Lamp lit')).toBeTruthy();
    act(() => void vi.advanceTimersByTime(stood));
    lamp.broken = true;
    open();
    expect(words()).toBe(expected);
  });

  // Purpose: the time the band itself stands is not the campaign opening well.
  it('keeps "still" however long the band stands', () => {
    vi.useFakeTimers();
    open();
    tap('Reload');
    open();
    act(() => void vi.advanceTimersByTime(OPENED_WELL_MS * 2));
    open();
    expect(words()).toBe(CAMPAIGN_FAULT_AGAIN);
  });

  // Purpose: the way back drops the kept place, so a later start does not open the broken campaign by itself.
  it('drops the kept place on the way back', () => {
    open();
    tap('Reload');
    tap('‹ Your campaigns');
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(keptPlace('sam', ROLES)).toBeNull();
  });

  // Purpose: with the browser's storage blocked, the band, Reload and the way back still work, with the first words.
  it('works with the storage blocked', () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    open();
    tap('Reload');
    expect(reload).toHaveBeenCalledTimes(1);
    open();
    expect(words()).toBe(CAMPAIGN_FAULT);
    tap('‹ Your campaigns');
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

// Purpose: nothing that the device keeps is cleared (cco-4), by a fault, by Reload or by the way back, and no button offers it.
describe('what the device keeps', () => {
  it('stays, whatever is tapped', () => {
    const deleted = vi.fn();
    vi.stubGlobal('indexedDB', { deleteDatabase: deleted, open: deleted });
    const cleared = vi.spyOn(Storage.prototype, 'clear');
    localStorage.setItem('kept', 'the lantern');
    open();
    expect(screen.queryByRole('button', { name: /clear|delete|remove/i })).toBeNull();
    tap('Reload');
    tap('‹ Your campaigns');
    cleanup();
    render(
      <AppGuard reload={reload}>
        <Lamp />
      </AppGuard>,
    );
    expect(words()).toBe(APP_FAULT);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    tap('Reload');
    expect(reload).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem('kept')).toBe('the lantern');
    expect(cleared).not.toHaveBeenCalled();
    expect(deleted).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
