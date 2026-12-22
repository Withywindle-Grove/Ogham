// @vitest-environment jsdom
// The players' Scene's "Light which?" by itself (scene-build SB17 "Light"; #1692; page 97, 97-P9), on a light given to
// it: the ways the Scene's own tests (playersTop.test.tsx) have no pack for. Invented lights only (hard rule 2):
//   1. A lantern that burnt out says that lighting it uses one refill, and how many are left; one put out says its time.
//   2. A light spell ready now is a row, "Cast ‹spell›", with its castings; its tap casts it and shuts the sheet.
//   3. With no light in the pack at all a ready spell is still offered.
//   4. The light still loading: still bars, never "nothing to light".
//   5. Lit from another device while the sheet is open: the sheet goes.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CharacterLight, LightOption } from '../../modules/expedition/lightPlay.ts';
import type { InventoryLine } from '../../modules/inventory/inventory.ts';
import type { CharacterLightView, LightCast } from '../LightSection.tsx';
import { SceneLightSheet } from './SceneLightSheet.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const TURN = { name: 'turn', seconds: 600 };
const lantern = (id: string, name: string, line: Partial<LightOption['line']>): LightOption => ({
  line: { id, name, qty: 1, version: 1, needsFuel: false, fuelLeftSeconds: null, ...line },
  type: { id, name, seconds: 24 * 600, warnSeconds: 600, consumed: false, fuel: 'fen-oil' } as LightOption['type'],
  unit: TURN,
  radius: null,
});
const oil = { id: 'line-oil', name: 'Fen oil', qty: 2, sourceEntryId: 'fen-oil', approval: 'approved' } as InventoryLine;

function viewOf(over: Partial<CharacterLightView>): CharacterLightView {
  const none = vi.fn(async () => undefined);
  const lightIt = vi.fn(async () => true);
  const refillAndLight = vi.fn(async () => true);
  return { light: null, now: 0, options: [], lines: [], units: {}, fuel: { left: 0, name: null }, unitOf: () => TURN, lightIt, lightAnother: none, douse: none, refill: none, refillAndLight, reload: vi.fn(), ...over };
}
const glimmer = (): LightCast => ({ key: 'glimmer', name: 'Glimmer', castings: { left: 1, spent: 1, kind: 'arcane' }, run: vi.fn(async () => true) });
const rows = () => screen.getAllByRole('button').filter((b) => b.classList.contains('list-row__body')).map((b) => b.getAttribute('aria-label'));

describe('“Light which?” on the players’ Scene', () => {
  // Purposes 1 and 2: every kind of way in one list, each with what it takes.
  it('says what each way takes, and casts a spell from its row', async () => {
    const cast = glimmer();
    const onClose = vi.fn();
    const view = viewOf({ options: [lantern('storm', 'Storm lantern', { needsFuel: true }), lantern('reed', 'Reed lamp', { fuelLeftSeconds: 1800 })], lines: [oil] });
    render(<SceneLightSheet view={view} casts={[cast]} onClose={onClose} />);
    expect(rows()).toEqual(['Light Reed lamp, 3 turns left', 'Light Storm lantern, Uses one refill (2 left)', 'Cast Glimmer, 1 of 2 left']);
    await userEvent.click(screen.getByRole('button', { name: /^Cast Glimmer/ }));
    expect(cast.run).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  // Purpose 2: a spell cast at will has no castings to count, so none are drawn or read out.
  it('says a spell cast at will is at will', () => {
    render(<SceneLightSheet view={viewOf({})} casts={[{ ...glimmer(), castings: null }]} onClose={() => undefined} />);
    expect(rows()).toEqual(['Cast Glimmer, At will']);
    expect(document.querySelector('.embers')).toBeNull();
  });

  // Purpose 1: the lantern's row refills it first.
  it('refills and lights a burnt-out lantern', async () => {
    const view = viewOf({ options: [lantern('storm', 'Storm lantern', { needsFuel: true })], lines: [oil] });
    render(<SceneLightSheet view={view} casts={[]} onClose={() => undefined} />);
    await userEvent.click(screen.getByRole('button', { name: /^Light Storm lantern/ }));
    expect(view.refillAndLight).toHaveBeenCalledOnce();
    expect(view.lightIt).not.toHaveBeenCalled();
  });

  // Purpose 3.
  it('offers a ready spell with no light in the pack', () => {
    render(<SceneLightSheet view={viewOf({})} casts={[glimmer()]} onClose={() => undefined} />);
    expect(rows()).toEqual(['Cast Glimmer, 1 of 2 left']);
  });

  // Purpose 4.
  it('shows still bars while the light loads', () => {
    render(<SceneLightSheet view={viewOf({ light: undefined })} casts={[]} onClose={() => undefined} />);
    expect(screen.getByRole('status', { name: 'Loading your lights' })).toBeTruthy();
    expect(screen.queryByText(/Nothing to light|No light in your pack/)).toBeNull();
  });

  // Purpose 5.
  it('goes once a light is lit from another device', () => {
    const lit = { id: 'l', actorId: 'wren', lineId: 'reed', typeId: 'reed', name: 'Reed lamp', litAt: 0, burnSeconds: 3600, fullSeconds: 3600, warnSeconds: 600, leftSeconds: null, outAt: null, spellId: null, fuelItem: null, consumed: false, version: 2 } as unknown as CharacterLight;
    const onClose = vi.fn();
    render(<SceneLightSheet view={viewOf({ light: lit, options: [lantern('reed', 'Reed lamp', {})] })} casts={[]} onClose={onClose} />);
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
