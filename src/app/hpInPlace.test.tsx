// @vitest-environment jsdom
// Hit points in place and the avatar's tap on the Player screen (Francis's rulings after his Player test, 2026-11-08;
// mockup players/04 alternative C). Purposes:
//   Three taps of − within two seconds are one setHp command and one log line, with no toast (the figure shows it);
//   the log's Undo puts the hit points back; the figure moves at once and nothing is sent before the burst's two seconds.
//   + at the most adds one temporary point (#2380); the pop-up's line "Temporary" sets them with the hit points.
//   − stops at 0 (the figure shows it) and a further tap says so in the pop-up from the button; that pop-up says "Down"
//   only when the setting's rules set marks 0 as Down.
//   During a burst, a further tap that moves nothing still says so in the pop-up from the button.
//   On another player's character the squares still draw, and a tap on − or the figure says who may change it, in
//   the pop-up from that button.
//   Tapping the figure opens the small Sheet to type a value.
//   Tapping the avatar opens the portrait sheet with the picker (choose a picture, then save it); for someone who
//   may not change the portrait, the pop-up from the button instead.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import { whoMayChange } from './whoMayChange.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';

// The pretend browser can't draw pictures, so shrinking a photo hands back a small stand-in file.
vi.mock('./image.ts', async (original) => {
  const real = await original<typeof import('./image.ts')>();
  return { ...real, shrinkPortrait: async () => ({ image: new Blob(['a shrunk picture'], { type: 'image/jpeg' }), large: null }) };
});

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  window.history.replaceState(null, '', '/?new=player');
});

afterEach(cleanup);

/**
 * Sam plays Wren (hit points `current` of `max`) in The Ash Barrows. `downAt`: the setting's rules set marks a
 * character Down at that HP. Tam plays Bram.
 */
function table({ current = 9, max = 9, downAt }: { current?: number; max?: number; downAt?: number } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const tam = world.addPerson('tam@lantern.example', 'Tam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  const bram = world.addCharacter(campaign, 'Bram', { ownerId: tam, approval: 'approved' });
  for (const id of [wren, bram]) Object.assign(world.tables.actors.find((a) => a.id === id)!, { level: 1, hp_current: current, hp_max: max });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, tam, 'player', bram);
  if (downAt !== undefined) {
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
    world.tables.library_entries.push({ id: 'entry-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules', death: { at: downAt, belowZero: false, note: 'Down at nothing left.' } } });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  }
  world.signInAs(sam);
  return { campaign, wren, bram, sam };
}

async function openPlayer() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('region', { name: 'Vitals' });
  return user;
}

const hpOf = (id: string) => world.tables.actors.find((a) => a.id === id)?.hp_current;
const hpChanges = () => world.tables.events.filter((e) => e.type === 'character.setHp');
const damage = (user: User) => user.click(screen.getByRole('button', { name: 'Take 1 damage' }));
const heal = (user: User) => user.click(screen.getByRole('button', { name: 'Heal 1' }));
const addTemporary = (user: User) => user.click(screen.getByRole('button', { name: 'Add 1 temporary' }));
const actorOf = (id: string) => world.tables.actors.find((a) => a.id === id)!;

describe('hit points in place', () => {
  // Purpose: three taps of − fold into one command and one log line, with no toast and no Undo button (the figure shows
  // it); the log's Undo puts the hit points back.
  it('folds three taps of − into one command and one log line with no toast, and the log’s Undo puts them back', async () => {
    const { wren, campaign, sam } = table();
    const user = await openPlayer();
    await damage(user);
    await damage(user);
    await damage(user);
    // The figure moves at once; no toast; nothing is sent yet.
    expect(screen.getByRole('button', { name: 'Hit points 6 of 9. Type a value' })).toBeTruthy();
    expect(screen.queryByText('Took 3 damage, 6 of 9')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(hpChanges()).toHaveLength(0);
    // Two seconds after the last tap: one command, so one log line, still with no toast.
    await vi.waitFor(() => expect(hpOf(wren)).toBe(6), { timeout: 4000 });
    expect(hpChanges()).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, { id: sam, roles: { [campaign]: 'player' } } as CurrentUser, campaign, 'character.setHp')).ok).toBe(true);
    await vi.waitFor(() => expect(hpOf(wren)).toBe(9));
    // The figure shows it too, once the screen reads the character again (review of #1337, a counted nit).
    expect(await screen.findByRole('button', { name: 'Hit points 9 of 9. Type a value' })).toBeTruthy();
  });

  // Purpose: two taps of − move the figure at once and show no toast or Undo; nothing is sent until two seconds after
  // the last tap, then one command goes.
  it('moves the figure at once with no toast and sends nothing until the burst’s two seconds are over', async () => {
    const { wren } = table();
    const user = await openPlayer();
    await damage(user);
    await damage(user);
    expect(screen.getByRole('button', { name: 'Hit points 7 of 9. Type a value' })).toBeTruthy();
    expect(screen.queryByText('Took 2 damage, 7 of 9')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(hpChanges()).toHaveLength(0);
    expect(hpOf(wren)).toBe(9);
    await vi.waitFor(() => expect(hpOf(wren)).toBe(7), { timeout: 4000 });
    expect(hpChanges()).toHaveLength(1);
  });

  // Purpose (#2380): + at the most adds one temporary point, with no toast and no source on the tile; it is kept with a
  // source of its own and no end, so neither a rest nor the clock ends it; the next − takes it back.
  it('+ at the most adds one temporary point, kept with no end, and one − takes it back', async () => {
    const { wren } = table({ current: 8, max: 9 });
    const user = await openPlayer();
    await heal(user);
    await addTemporary(user);
    expect(screen.getByRole('button', { name: 'Hit points 9 of 9, and 1 temporary. Type a value' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '1 temporary hit point' }).textContent).toBe('+1 temporary');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await vi.waitFor(() => expect(actorOf(wren)).toMatchObject({ hp_current: 9, bonus_hp: 1, bonus_hp_source: { name: 'by hand' }, bonus_hp_until_rest: false, bonus_hp_ends_at: null }), { timeout: 4000 });
    expect(hpChanges()).toHaveLength(1);
    await damage(user);
    expect(screen.getByRole('button', { name: 'Hit points 9 of 9. Type a value' })).toBeTruthy();
    await vi.waitFor(() => expect(actorOf(wren)).toMatchObject({ hp_current: 9, bonus_hp: null, bonus_hp_source: null }), { timeout: 4000 });
  });

  // Purpose (#2380): points added by hand to an ability's keep its source and its end, two bursts in a row make one part by
  // hand, and the log's Undo of the second puts the first back.
  it('+ at the most joins an ability’s points, which keep their source and end', async () => {
    const { wren, campaign, sam } = table({ current: 9, max: 9 });
    const gift = { id: 'reed-luck', name: 'Reed luck' };
    Object.assign(actorOf(wren), { bonus_hp: 4, bonus_hp_source: gift, bonus_hp_until_rest: true, bonus_hp_ends_at: null });
    const user = await openPlayer();
    await addTemporary(user);
    const joined = (byHand: number) => ({ bonus_hp: 4 + byHand, bonus_hp_source: { ...gift, parts: [{ name: 'by hand', amount: byHand }, { ...gift, amount: 4 }] }, bonus_hp_until_rest: true });
    await vi.waitFor(() => expect(actorOf(wren)).toMatchObject(joined(1)), { timeout: 4000 });
    await addTemporary(user);
    await addTemporary(user);
    await vi.waitFor(() => expect(actorOf(wren)).toMatchObject(joined(3)), { timeout: 4000 });
    expect(screen.getByText(/^Reed luck, until you rest/)).toBeTruthy();
    expect((await undoNewestFromLog(world, { id: sam, roles: { [campaign]: 'player' } } as CurrentUser, campaign, 'character.setHp')).ok).toBe(true);
    await vi.waitFor(() => expect(actorOf(wren)).toMatchObject(joined(1)));
  });

  // Purpose (#2380): the pop-up's line starts at 0 and − there says why; Set keeps both numbers in one log line, and one
  // Undo takes both back; Cancel keeps neither.
  it('the pop-up sets hit points and temporary ones in one change, and Cancel keeps neither', async () => {
    const { wren, campaign, sam } = table({ current: 5, max: 5 });
    const user = await openPlayer();
    const open = async (figure: string) => {
      await user.click(screen.getByRole('button', { name: `Hit points ${figure}. Type a value` }));
      return within(await screen.findByRole('dialog', { name: 'Hit points' }));
    };
    let sheet = await open('5 of 5');
    await user.click(sheet.getByRole('button', { name: 'Less temporary hit points' }));
    expect(await tipSays('Wren has no temporary hit points')).toBeTruthy();
    await closeTip(user);
    await user.click(sheet.getByRole('button', { name: 'More temporary hit points' }));
    await user.click(sheet.getByRole('button', { name: 'Cancel' }));
    expect(hpChanges()).toHaveLength(0);
    sheet = await open('5 of 5');
    for (let i = 0; i < 3; i += 1) await user.click(sheet.getByRole('button', { name: 'More temporary hit points' }));
    await user.clear(sheet.getByLabelText('Current HP (max 5)'));
    await user.type(sheet.getByLabelText('Current HP (max 5)'), '3');
    await user.click(sheet.getByRole('button', { name: 'Set' }));
    expect(await screen.findByRole('button', { name: 'Hit points 3 of 5, and 3 temporary. Type a value' })).toBeTruthy();
    await vi.waitFor(() => expect(actorOf(wren)).toMatchObject({ hp_current: 3, bonus_hp: 3 }));
    expect(hpChanges()).toHaveLength(1);
    expect((await undoNewestFromLog(world, { id: sam, roles: { [campaign]: 'player' } } as CurrentUser, campaign, 'character.setHp')).ok).toBe(true);
    await vi.waitFor(() => expect(actorOf(wren)).toMatchObject({ hp_current: 5, bonus_hp: null, bonus_hp_source: null }));
  });

  // Purpose (#2380): hit points stored above the most before this stay, with "over max", until Set turns the part above
  // into temporary points.
  it('hit points stored above the most say "over max" until Set makes the part above temporary', async () => {
    const { wren } = table({ current: 11, max: 9 });
    const user = await openPlayer();
    expect(screen.getByText('over max')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hit points 11 of 9, over max. Type a value' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Hit points' })).getByRole('button', { name: 'Set' }));
    await vi.waitFor(() => expect(actorOf(wren)).toMatchObject({ hp_current: 9, bonus_hp: 2 }));
    expect(screen.queryByText('over max')).toBeNull();
  });

  // Purpose: − stops at 0 with no toast (the figure shows it); a further tap says it is at the lowest in the pop-up from
  // the button, and with no Down in the rules it never says Down.
  it('− stops at 0 with no toast, and a further tap says so in the pop-up from the button, never saying Down with no rule', async () => {
    const { wren } = table({ current: 2, max: 9 });
    const user = await openPlayer();
    await damage(user);
    await damage(user);
    await damage(user);
    expect(screen.queryByText('Took 2 damage, 0 of 9, the lowest it goes')).toBeNull();
    expect(screen.getByRole('button', { name: 'Hit points 0 of 9. Type a value' })).toBeTruthy();
    await vi.waitFor(() => expect(hpOf(wren)).toBe(0), { timeout: 4000 });
    // The third tap, at 0 during the burst, said so already; its pop-up closes first, so this tap acts.
    await closeTip(user);
    await damage(user);
    expect((await tipSays('Wren is at the lowest already, 0 of 9')).textContent).not.toContain('Down');
  });

  // Purpose: with the setting's rules marking 0 as Down, a tap at 0 says Down in the pop-up from the button; the burst
  // that got there shows no toast.
  it('− at 0 says Down in the pop-up from the button when the setting’s rules set marks 0 as Down', async () => {
    const { wren } = table({ current: 2, max: 9, downAt: 0 });
    const user = await openPlayer();
    await damage(user);
    await damage(user);
    await damage(user);
    expect(screen.queryByText('Took 2 damage, 0 of 9: Down')).toBeNull();
    await vi.waitFor(() => expect(hpOf(wren)).toBe(0), { timeout: 4000 });
    // The third tap, at 0 during the burst, said so already; its pop-up closes first, so this tap acts.
    await closeTip(user);
    await damage(user);
    expect(await tipSays('Wren is at the lowest already, 0 of 9: Down')).toBeTruthy();
  });

  // Purpose: during a burst, a further − at 0 still says so in the pop-up from that button (review of #1337, Important
  // 3), and the burst is sent as it would have been: one write, to 0.
  it('a − at 0 during a burst says so in the pop-up from the button, and the burst still goes once', async () => {
    const { wren } = table({ current: 2, max: 9 });
    const user = await openPlayer();
    await damage(user);
    await damage(user);
    await damage(user);
    const tip = await tipSays('Wren is at the lowest already, 0 of 9');
    expect(tip.closest('[role="status"]')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(hpChanges()).toHaveLength(0);
    await vi.waitFor(() => expect(hpOf(wren)).toBe(0), { timeout: 4000 });
    expect(hpChanges()).toHaveLength(1);
  });

  // Purpose: where the viewer may not change them, the squares still draw, and a tap on − or on the figure says who may
  // in the pop-up from that button, never the centred sheet (review of #1337, Important 4). The Player screen shows only
  // the viewer's own characters today, so "not yours" is checked through its words (whoMayChange, below) and the
  // screen's path through a campaign where nothing may change (retired).
  it('where the viewer may not change them, the squares still draw and a tap says who may in the pop-up from the button', async () => {
    const { campaign, wren } = table({ current: 5, max: 9 });
    world.tables.campaigns.find((c) => c.id === campaign)!.retired_at = '2026-10-22T09:00:00Z';
    const user = await openPlayer();
    await damage(user);
    expect((await tipSays('Take damage')).closest('[role="status"]')!.textContent).toMatch(/retired/);
    expect(screen.queryByRole('dialog', { name: 'Take damage' })).toBeNull();
    await closeTip(user);
    await user.click(screen.getByRole('button', { name: 'Hit points 5 of 9. Type a value' }));
    expect((await tipSays('Hit points')).closest('[role="status"]')!.textContent).toMatch(/retired/);
    expect(screen.queryByRole('dialog', { name: 'Hit points' })).toBeNull();
    expect(hpOf(wren)).toBe(5);
  });

  it("names who may change another player's character", () => {
    const sam: CurrentUser = { id: 'sam', roles: { ash: 'player' } } as CurrentUser;
    const bram = { id: 'bram', campaignId: 'ash', ownerType: 'user', ownerUserId: 'tam', approval: 'approved', archived: false, name: 'Bram' } as MyCharacter;
    expect(whoMayChange(sam, bram, "Bram’s hit points")).toBe("Only Bram’s player and the GM can change Bram’s hit points.");
    expect(whoMayChange(sam, bram, "Bram’s portrait")).toBe("Only Bram’s player and the GM can change Bram’s portrait.");
  });

  it('tapping the figure opens the small Sheet to type a value', async () => {
    const { wren } = table({ current: 7, max: 9 });
    const user = await openPlayer();
    await user.click(screen.getByRole('button', { name: 'Hit points 7 of 9. Type a value' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Hit points' }));
    const box = sheet.getByLabelText('Current HP (max 9)');
    await user.clear(box);
    await user.type(box, '4');
    await user.click(sheet.getByRole('button', { name: 'Set' }));
    await vi.waitFor(() => expect(hpOf(wren)).toBe(4));
  });

  // Purpose: a tap straight after a save starts from the saved figure, and an open hit-points sheet stays open across
  // the reload (fix-hp-remount-race: the box was drawn again from the old character when the log reloaded).
  it('a tap straight after a save starts from the saved figure, and an open hit-points sheet stays open across the reload', async () => {
    const { wren } = table({ current: 9, max: 9 });
    const user = await openPlayer();
    await damage(user);
    // Tapping the figure sends the burst (8 of 9) and opens the typing Sheet.
    await user.click(screen.getByRole('button', { name: 'Hit points 8 of 9. Type a value' }));
    await screen.findByRole('dialog', { name: 'Hit points' });
    expect(hpOf(wren)).toBe(8);
    // Watch the figure while the log reloads the screen: it never goes back to the old 9.
    const seen = new Set<string>();
    const look = () => document.querySelectorAll('.hp-box__figure').forEach((b) => seen.add(b.getAttribute('aria-label') ?? ''));
    const watcher = new MutationObserver(look);
    watcher.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    await new Promise((done) => setTimeout(done, 1500));
    watcher.disconnect();
    expect([...seen].filter((label) => label.includes('9 of 9'))).toEqual([]);
    expect(screen.getByRole('dialog', { name: 'Hit points' })).toBeTruthy();
    await user.click(within(screen.getByRole('dialog', { name: 'Hit points' })).getByRole('button', { name: 'Cancel' }));
    // The next tap starts from 8, so it writes 7 (the figure shows 7, with no toast).
    await damage(user);
    expect(screen.getByRole('button', { name: 'Hit points 7 of 9. Type a value' })).toBeTruthy();
    expect(screen.queryByText('Took 1 damage, 7 of 9')).toBeNull();
    await vi.waitFor(() => expect(hpOf(wren)).toBe(7), { timeout: 4000 });
  });
});

describe('the avatar', () => {
  // Purpose: the tap opens the portrait sheet with the picker; a chosen picture is saved, the sheet closes and no toast
  // says so (the portrait shows it).
  it('opens the portrait sheet with the picker; a chosen picture is saved with no toast', async () => {
    const { wren } = table();
    const user = await openPlayer();
    await user.click(screen.getByRole('button', { name: 'Add a portrait for Wren' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Portrait' }));
    await user.upload(sheet.getByLabelText('Add a portrait (optional)'), new File(['a picture'], 'wren.png', { type: 'image/png' }));
    await user.click(await sheet.findByRole('button', { name: 'Save portrait' }));
    await vi.waitFor(() => expect(world.tables.actors.find((a) => a.id === wren)?.portrait_asset_id).toBeTruthy());
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Portrait' })).toBeNull());
    expect(screen.queryByText("Wren’s portrait was saved.")).toBeNull();
  });

  // Purpose: where the viewer may not change the portrait, the tap says who may in the pop-up from the button, and the
  // picker never opens.
  it('where the viewer may not change the portrait, the tap says so in the pop-up from the button, not the picker', async () => {
    const { campaign } = table();
    world.tables.campaigns.find((c) => c.id === campaign)!.retired_at = '2026-10-22T09:00:00Z';
    const user = await openPlayer();
    await user.click(screen.getByRole('button', { name: 'Add a portrait for Wren' }));
    expect(await tipSays('Portrait')).toBeTruthy();
    expect(screen.getByText(/retired/).closest('[role="status"]')).toBeTruthy();
    expect(screen.queryByLabelText('Add a portrait (optional)')).toBeNull();
  });
});

describe('a burst the database refuses (perf P7b, #730; page 71, A2, P1)', () => {
  /**
   * The next write of hit points waits until the test opens the gate, then matches no row (the access rules refusing
   * it); every write after it goes through.
   */
  function refuseNextHpWrite() {
    const from = world.db.from.bind(world.db);
    let open: () => void = () => undefined;
    const gate = new Promise<void>((done) => (open = done));
    let updates = 0;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never) as unknown as { update: (patch: unknown) => unknown; then: (done?: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => unknown };
      if (table !== 'actors') return query;
      const update = query.update.bind(query);
      query.update = (patch: unknown) => {
        updates += 1;
        if (updates === 1) query.then = (done, fail) => gate.then(() => ({ data: [], error: null })).then(done, fail);
        return update(patch);
      };
      return query;
    }) as never);
    return { open, updates: () => updates };
  }

  // Purpose (pst-1, pst-8; ⚑ 1 of P7b, C): refused, the figure goes back with the fade, and the error toast says
  // "You can't change this now.", with no Undo and no Try again (the burst itself showed no toast).
  it('shows the error toast and brings the figure back with the fade when the burst is refused', async () => {
    const { wren } = table();
    const user = await openPlayer();
    const write = refuseNextHpWrite();
    await damage(user);
    expect(screen.getByRole('button', { name: 'Hit points 8 of 9. Type a value' })).toBeTruthy();
    expect(screen.queryByText('Took 1 damage, 8 of 9')).toBeNull();
    write.open();
    const refusal = await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(refusal.textContent).toBe("Problem: You can't change this now.");
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    const figure = await screen.findByRole('button', { name: 'Hit points 9 of 9. Type a value' });
    expect(figure.querySelector('.value-return')).toBeTruthy();
    expect(hpOf(wren)).toBe(9);
    expect(hpChanges()).toHaveLength(0);
  });

  // Purpose (P7b ⚑4, Francis: A): a value typed in the pop-up and refused says ruling 1's sentence, once the answer is in.
  it('says the refusal in its sentence when a typed value is refused', async () => {
    const { wren } = table({ current: 7, max: 9 });
    const user = await openPlayer();
    const write = refuseNextHpWrite();
    write.open();
    await user.click(screen.getByRole('button', { name: 'Hit points 7 of 9. Type a value' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Hit points' }));
    const box = sheet.getByLabelText('Current HP (max 9)');
    await user.clear(box);
    await user.type(box, '4');
    await user.click(sheet.getByRole('button', { name: 'Set' }));
    expect(await sheet.findByText("You can't change this now.")).toBeTruthy();
    expect(hpOf(wren)).toBe(7);
  });

  // Purpose (#2380): a + at the most refused takes the temporary point back and says why; Set refused does too.
  it('takes the temporary points back when a + at the most or a Set is refused', async () => {
    const { wren } = table();
    const user = await openPlayer();
    refuseNextHpWrite().open();
    await addTemporary(user);
    expect(screen.getByRole('button', { name: 'Hit points 9 of 9, and 1 temporary. Type a value' })).toBeTruthy();
    expect((await screen.findByRole('alert', {}, { timeout: 4000 })).textContent).toBe("Problem: You can't change this now.");
    await user.click(await screen.findByRole('button', { name: 'Hit points 9 of 9. Type a value' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Hit points' }));
    vi.restoreAllMocks();
    refuseNextHpWrite().open();
    await user.click(sheet.getByRole('button', { name: 'More temporary hit points' }));
    await user.click(sheet.getByRole('button', { name: 'Set' }));
    expect(await sheet.findByText("You can't change this now.")).toBeTruthy();
    expect(document.querySelector('.hp-band')).toBeNull();
    expect(actorOf(wren).bonus_hp ?? null).toBeNull();
    expect(hpChanges()).toHaveLength(0);
  });

  // Purpose: with the burst out and its answer waiting, there is no Undo button to tap; the burst refused, only one
  // write was tried, nothing is logged and the figure goes back.
  it('offers no Undo button while the burst is out, and a refused burst writes once and logs nothing', async () => {
    const { wren } = table();
    const user = await openPlayer();
    const write = refuseNextHpWrite();
    await damage(user);
    // The burst goes after two seconds; its answer waits at the gate.
    await new Promise((done) => setTimeout(done, 2300));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    write.open();
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toBeTruthy();
    await new Promise((done) => setTimeout(done, 300));
    expect(write.updates()).toBe(1);
    expect(hpChanges()).toHaveLength(0);
    expect(hpOf(wren)).toBe(9);
  });
});
