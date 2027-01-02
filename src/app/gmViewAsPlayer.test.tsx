// @vitest-environment jsdom
// The GM's view as the player shows the player's numbers and words, his acts there run as his, and the player-only
// buttons explain (page 32, M3c, M3e, M3f, M3f2, M3h, M3j; approved 2026-11-21; rows C15c and C15d of
// plans/test-feedback-2026-11-19.md). Against P1's Brannoch (Sam's), on the stand-in database. Invented names only.
//   Purpose:
//   1. With an invented cursed spear that reads one figure to its player and a worse one in truth, the GM's view of the
//      Player tab shows the player's figure and nothing else of it, as the player's own tab does (pg32-3, M3e).
//   2. For a character with a hidden field, the Player tab's words in the GM's view equal the player's own (pg32-3,
//      M3c). The status rings are the exception (gms-2, SB25): the GM reads a secret timer's true time left there and
//      has the +; the player has neither.
//   3. The GM's act in the view (hit points) happens at once with no toast, as the player's own, logged as the GM's;
//      the log's Undo gives it back.
//      A cast whose read after it gets no answer keeps the Magic tab and shows page 71's line with Try again, until a
//      read is answered (#2116).
//   4. The GM pins, moves a pin and unpins in the view, each logged as his, with no toast; the log's Undo gives back an
//      unpin and a pin (pg32-9).
//   5. "Take back" in the notices opens "Only Sam can take back this change" with M3f's line, writes no event, and
//      "Go to Waiting for approval" (its foot's one button; the place its words name, audit fix 1) leaves the view for Players
//      at the change waiting (pg32-6).
//   6. The pure words: M3f2's eight pop-ups, word for word; the three that point somewhere, and only those, each naming
//      the place its words name.
//   7. Inside the view of a player's character a player-only button opens its pop-up; on the GM's own character, or
//      outside the view, none opens and the button acts (pg32-7c).
//   8. Cancel on a request, and the answers to the GM's offer, open their pop-ups and write nothing; Cancel's "Go to
//      Waiting for you" names the request.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { addLeft } from '../testing/layoutPlayerLeft.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { BookPopUpScope } from '../ui/Dialog.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { playerOnlyWords, usePlayerOnly, type PlayerOnlyAct } from './playerOnly.tsx';
import { PlayerViewContext, type PlayerView } from './playerView.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;
let sam: string;
let brannoch: string;

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;
const campaignId = () => world.tables.campaigns[0]!.id as string;

/** Brannoch as `head` makes him; `change` adjusts the world before anyone signs in. */
async function setUp(head: Parameters<typeof addP1Character>[1]['head'] = 'four', change: () => void = () => undefined) {
  brannoch = await addP1Character(world, { gm, sam, fenPack, head });
  change();
}

/** Sam's own Player tab. */
async function asSam(): Promise<User> {
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  return user;
}

/** The GM's view of Brannoch's Player tab, from the Players row's View sheet. */
async function inGmView(): Promise<User> {
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
  await screen.findByRole('region', { name: 'Vitals' });
  await waitFor(() => expect(screen.getByRole('note').getAttribute('aria-label')).toMatch(/^Sam’s view of /));
  return user;
}

/** The to-hit line of the weapon in hand. */
async function toHit(): Promise<string> {
  const block = await screen.findByRole('region', { name: 'Weapon in hand' });
  const hit = await waitFor(() => {
    const line = [...block.querySelectorAll('.weapon-tile__roll')].map((roll) => (roll.textContent ?? '').trim())[0];
    expect(line).toMatch(/to hit$/);
    return line!;
  });
  return hit;
}

/** A region's words, settled. */
const wordsOf = async (name: string) => {
  const region = await screen.findByRole('region', { name });
  await new Promise((r) => setTimeout(r, 30));
  return region.textContent ?? '';
};

describe('the player’s numbers in the GM’s view (C15c; pg32-3)', () => {
  it('shows the cursed spear as its player reads it, with nothing of its truth', async () => {
    await setUp('four', () => {
      // An invented curse on the spear in hand: a worse bonus its player never sees (bonusHidden: cursed).
      // A one-off line (no pack to follow, fp-1), so its own weapon data counts.
      const spear = world.tables.inventory_lines.find((l) => l.id === 'line-p1-spear')!;
      const data = spear.item_data as Record<string, unknown>;
      Object.assign(spear, { source_pack_id: null, source_entry_id: null, item_data: { ...data, cursed: true, weapon: { ...(data.weapon as Record<string, unknown>), magicBonus: -4 } } });
    });
    await asSam();
    const sams = await toHit();
    // Sam's figure leaves the curse out (as built: bonusHidden), so it reads 4 better than the truth.
    const [, sign, n] = /^d20 ([+−])(\d+) to hit$/.exec(sams)!;
    const truth = (sign === '−' ? -Number(n) : Number(n)) - 4;
    cleanup();
    await inGmView();
    expect(await toHit()).toBe(sams);
    expect(await toHit()).not.toBe(`d20 ${truth < 0 ? '−' : '+'}${Math.abs(truth)} to hit`);
    expect(document.body.textContent).not.toMatch(/hidden from the player/);
  });

  // Purpose: the view hides the GM's field as the player's tab does; only the status rings tell the GM more (gms-2): the
  // true time left of a secret timer, and the + that opens the list. The player reads "active" and has no +.
  it('shows the Player tab’s words as the player’s, with no hidden field; on the rings the GM reads the true time left and has the +', async () => {
    await setUp('four', () => {
      // A field only the GM sees, with a value, and a secret timer on one status.
      world.tables.field_definitions.push({ id: 'field-p1-curse', campaign_id: campaignId(), applies_to: 'pc', key: 'curse', label: 'Drowned oath', type: 'text', choices: [], field_group: '', sort_order: 99, show_on_card: false, hidden: true, fill: null, required: false, from_list: null, created_at: '2026-11-15T12:00:00Z' });
      const actor = world.tables.actors.find((a) => a.id === brannoch)!;
      actor.fields = { ...(actor.fields as Record<string, unknown>), curse: 'Sworn to the bog' };
      // As the database keeps one: the status says nothing of its time, the GM's own table has it.
      const chilled = world.tables.character_statuses.find((s) => s.id === 'status-p1-chilled')!;
      world.tables.status_secrets.push({ id: chilled.id, campaign_id: campaignId(), ends_at: chilled.ends_at, total_seconds: chilled.total_seconds, unit: chilled.unit });
      Object.assign(chilled, { secret: true, ends_at: null, total_seconds: null, unit: null });
    });
    await asSam();
    const vitals = await wordsOf('Vitals');
    expect(await screen.findByRole('button', { name: 'Chilled, active. Details' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Add a status to/ })).toBeNull();
    cleanup();
    const user = await inGmView();
    expect(await wordsOf('Vitals')).toBe(vitals);
    expect(screen.queryByText('Drowned oath')).toBeNull();
    expect(screen.queryByText('Sworn to the bog')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Chilled, 3 turns left. Details' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Add a status to/ }));
    expect(await screen.findByRole('searchbox', { name: 'Find a status' })).toBeTruthy();
  });

  // Purpose (gms-2, SB25): a tap on a circle of the GM's Scene opens that character's Player tab, whose way back leads to
  // Scene; a hireling has no Player tab, so their tap keeps the details, the one place to add a status to them.
  it('a tap on a Scene circle opens the Player tab, "‹ Scene" leads back; a hireling’s opens their details with + Status', async () => {
    await setUp('four', () => {
      const bree = world.addCharacter(campaignId(), 'Bree', { ownerId: sam });
      world.tables.actors.find((a) => a.id === bree)!.kind = 'hireling';
    });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, /^Scene/);
    await user.click(await screen.findByRole('button', { name: new RegExp(`^${P1_CHARACTER}, .*Open their character$`) }));
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: /^Add a status to/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '‹ Scene' }));
    await user.click(await screen.findByRole('button', { name: /^Bree.*Details$/ }));
    const card = await screen.findByRole('dialog', { name: 'Bree' });
    expect(within(card).getByRole('button', { name: 'Add a status to Bree' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Vitals' })).toBeNull();
  });

  // Purpose: a character whose player is not in the campaign is on no one's list, and the view closes at once for one
  // (pg32-7b), so the tap keeps the details: the GM can still add a status and never bounces back to Scene.
  it('a tap on a character whose player is not in the campaign opens the details, not a view that closes at once', async () => {
    await setUp('four', () => {
      world.addCharacter(campaignId(), 'Ash', { ownerId: world.addPerson('jo@lantern.example', 'Jo') });
    });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, /^Scene/);
    await user.click(await screen.findByRole('button', { name: /^Ash.*Details$/ }));
    const card = await screen.findByRole('dialog', { name: 'Ash' });
    expect(within(card).getByRole('button', { name: 'Add a status to Ash' })).toBeTruthy();
    expect(screen.queryByText('Ash left the campaign.')).toBeNull();
  });

  // Purpose: the GM's act in the view (hit points) happens as the player's own does, with no toast (the figure shows it),
  // logged as the GM's; the log's Undo gives it back.
  it('runs the GM’s act at once with no toast, as the player’s own, logged as his, and the log’s Undo gives it back', async () => {
    await setUp();
    const user = await inGmView();
    const before = world.tables.events.length;
    await user.click(screen.getByRole('button', { name: 'Take 1 damage' }));
    // The burst is sent a moment after the last tap.
    await waitFor(() => expect(world.tables.actors.find((a) => a.id === brannoch)!.hp_current).toBe(10), { timeout: 5000 });
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    const written = world.tables.events.slice(before);
    expect(written.length).toBeGreaterThan(0);
    expect(written.every((e) => e.actor_user_id === gm)).toBe(true);
    expect((await undoNewestFromLog(world, { id: gm, roles: { [campaignId()]: 'gm' } }, campaignId(), 'character.setHp')).ok).toBe(true);
    await waitFor(() => expect(world.tables.actors.find((a) => a.id === brannoch)!.hp_current).toBe(11));
  });

  // Purpose: the GM moves, unpins and pins in the view as Sam does on his screen (pg32-9), with no toast; each is logged
  // as the GM's, and the log's Undo gives an unpin and a pin back.
  it('lets the GM move, unpin and pin in the view, each logged as his, with no toast; unpin and pin undone by the log’s Undo', async () => {
    // Two abilities with uses, at the left in this order.
    await setUp('four', () => {
      addLeft(world, brannoch, 'ten');
      world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins = [{ kind: 'trait', key: 'Steady flame' }, { kind: 'trait', key: 'Heron thoughts' }];
    });
    const gmUser = { id: gm, roles: { [campaignId()]: 'gm' } } as const;
    const user = await inGmView();
    const pins = () => world.tables.character_play.find((p) => p.actor_id === brannoch)!.pins;
    const popUpOf = async (name: string) => {
      const list = await screen.findByRole('list', { name: 'Pinned abilities' });
      await user.click(within(list).getByRole('button', { name: new RegExp(`^${name}`) }));
      return screen.findByRole('dialog', { name: new RegExp(`^${name}`) });
    };
    // Move: Heron thoughts up, above Steady flame, by its row's arrow key.
    let before = world.tables.events.length;
    const mover = await screen.findByRole('slider', { name: 'Move Heron thoughts' });
    act(() => mover.focus());
    await user.keyboard('{ArrowUp}');
    await waitFor(() => expect(pins()).toEqual([{ kind: 'trait', key: 'Heron thoughts' }, { kind: 'trait', key: 'Steady flame' }]));
    expect(world.tables.events.slice(before).map((e) => e.actor_user_id)).toEqual([gm]);
    // Unpin from the pop-up's star, then the log's Undo.
    before = world.tables.events.length;
    await user.click(within(await popUpOf('Steady flame')).getByRole('button', { name: 'Unpin' }));
    await waitFor(() => expect(pins()).toEqual([{ kind: 'trait', key: 'Heron thoughts' }]));
    expect(world.tables.events.slice(before).map((e) => e.actor_user_id)).toEqual([gm]);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, gmUser, campaignId(), 'character.pin')).ok).toBe(true);
    await waitFor(() => expect(pins()).toHaveLength(2));
    // Unpinned again, then pinned from the same star, then Undo.
    await user.click(await within(screen.getByRole('dialog', { name: /^Steady flame/ })).findByRole('button', { name: 'Unpin' }));
    await waitFor(() => expect(pins()).toHaveLength(1));
    before = world.tables.events.length;
    await user.click(await within(screen.getByRole('dialog', { name: /^Steady flame/ })).findByRole('button', { name: 'Pin to top' }));
    await waitFor(() => expect(pins()).toHaveLength(2));
    expect(world.tables.events.slice(before).map((e) => e.actor_user_id)).toEqual([gm]);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, gmUser, campaignId(), 'character.pin')).ok).toBe(true);
    await waitFor(() => expect(pins()).toHaveLength(1));
  });
});

describe('a hidden charge count in the view (C15c)', () => {
  // Purpose: with a pinned wand whose charges are hidden from Sam, no part of the view's Player tab shows its count.
  it('shows the hidden count nowhere on the Player tab', async () => {
    await setUp('modes', () => Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-p1-wand')!, { charges_hidden: true, charges_left: 7, pinned: true }));
    await inGmView();
    const wand = String(world.tables.inventory_lines.find((l) => l.id === 'line-p1-wand')!.name);
    await within(await screen.findByRole('region', { name: 'Pinned' })).findByRole('button', { name: new RegExp(`^${wand}`) });
    const main = document.querySelector('.player') as HTMLElement;
    expect(main.textContent).not.toMatch(/\b7 (left|charges)/);
  });
});

describe('Set max in the view (⚑ 42, ruled 2026-11-21)', () => {
  // Purpose: in the view the GM's Set max writes at once, as his own change does outside it, logged as his: no request
  // for Sam's approval, no "Only Sam can …" pop-up.
  it('writes the most hit points at once, logged as the GM’s, with no request', async () => {
    await setUp('four', () => Object.assign(world.tables.actors.find((a) => a.id === brannoch)!, { hp_max: null }));
    const user = await inGmView();
    await user.click(await screen.findByRole('button', { name: 'Set max' }));
    const pop = await screen.findByRole('dialog', { name: 'Max hit points' });
    await user.type(within(pop).getByLabelText('Max HP'), '18');
    const before = world.tables.events.length;
    await user.click(within(pop).getByRole('button', { name: 'Set' }));
    await waitFor(() => expect(world.tables.actors.find((a) => a.id === brannoch)!.hp_max).toBe(18));
    expect(world.tables.events.slice(before).map((e) => e.actor_user_id)).toEqual([gm]);
    expect(world.tables.sheet_changes).toEqual([]);
    expect(screen.queryByRole('dialog', { name: /^Only Sam can/ })).toBeNull();
  });
});

describe('the GM’s Cast in the view (C15c; M3h)', () => {
  // Purpose: the GM's Cast on the Magic tab of his view acts at once, with no toast as on the player's own tab, logged
  // as his; the log's Undo gives the casting back.
  it('casts at once with no toast, logged as the GM’s; the log’s Undo gives it back', async () => {
    const campaign = world.addCampaign('The Reed Marches', gm);
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push(
      { id: 'entry-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules' } },
      { id: 'entry-witch', pack_id: 'pack-fen', kind: 'class', pack_entry_id: 'reed-witch', name: 'Reed witch', data: { id: 'reed-witch', name: 'Reed witch', spellcasting: { listId: 'witch-list', type: 'arcane', castingType: 'arcane' }, progression: [{ level: 1, hitDice: '1d4', spellSlots: [2] }] } },
      { id: 'entry-lamp', pack_id: 'pack-fen', kind: 'spell', pack_entry_id: 'mire-lamp', name: 'Mire lamp', data: { id: 'mire-lamp', name: 'Mire lamp', range: '30 paces' } },
      { id: 'entry-list', pack_id: 'pack-fen', kind: 'spellList', pack_entry_id: 'witch-list', name: 'Witch spells', data: { id: 'witch-list', name: 'Witch spells', levels: [{ level: 1, spells: ['mire-lamp'] }] } },
    );
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, hp_current: 4, hp_max: 4, classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }] });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [{ spell: 'mire-lamp', level: 1 }], uses_spent: {}, ac_override: null, form_id: null, version: 1 });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: "Open Wren’s magic" }));
    const before = world.tables.events.length;
    await user.click(await screen.findByRole('button', { name: 'Cast Mire lamp' }));
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:mire-lamp': 1 }));
    expect(world.tables.events.slice(before).map((e) => [e.type, e.actor_user_id])).toEqual([['character.castSpell', gm]]);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, { id: gm, roles: { [campaign]: 'gm' } }, campaign, 'character.castSpell')).ok).toBe(true);
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast ?? {}).toEqual({}));
  });

  it('keeps the Magic tab and says the server didn’t answer when the read after a cast fails; the line goes at the next answer (#2116)', async () => {
    const campaign = world.addCampaign('The Reed Marches', gm);
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
    world.tables.library_entries.push(
      { id: 'entry-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules' } },
      { id: 'entry-witch', pack_id: 'pack-fen', kind: 'class', pack_entry_id: 'reed-witch', name: 'Reed witch', data: { id: 'reed-witch', name: 'Reed witch', spellcasting: { listId: 'witch-list', type: 'arcane', castingType: 'arcane' }, progression: [{ level: 1, hitDice: '1d4', spellSlots: [2] }] } },
      { id: 'entry-lamp', pack_id: 'pack-fen', kind: 'spell', pack_entry_id: 'mire-lamp', name: 'Mire lamp', data: { id: 'mire-lamp', name: 'Mire lamp', range: '30 paces' } },
      { id: 'entry-list', pack_id: 'pack-fen', kind: 'spellList', pack_entry_id: 'witch-list', name: 'Witch spells', data: { id: 'witch-list', name: 'Witch spells', levels: [{ level: 1, spells: ['mire-lamp'] }] } },
    );
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { level: 1, hp_current: 4, hp_max: 4, classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }] });
    world.addMember(campaign, sam, 'player', wren);
    world.tables.character_play.push({ actor_id: wren, campaign_id: campaign, prepared: [{ spell: 'mire-lamp', level: 1 }, { spell: 'mire-lamp', level: 1 }], uses_spent: {}, ac_override: null, form_id: null, version: 1 });
    // While `silent`, a read of what is ready, cast and used gets no answer.
    const plays = { silent: false, unanswered: 0 };
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never) as unknown as { select: (...args: unknown[]) => unknown };
      if (table !== 'character_play') return query;
      const select = query.select.bind(query);
      query.select = (...args) => {
        const rows = select(...args) as { maybeSingle: () => PromiseLike<unknown> };
        const one = rows.maybeSingle.bind(rows);
        rows.maybeSingle = () => {
          if (!plays.silent) return one();
          plays.unanswered += 1;
          return Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
        };
        return rows;
      };
      return query;
    }) as unknown as typeof world.db.from);
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Reed Marches/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: "Open Wren’s magic" }));
    const cast = await screen.findByRole('button', { name: 'Cast Mire lamp' });
    plays.silent = true;
    await user.click(cast);
    await waitFor(() => expect(world.tables.character_play[0]!.spells_cast).toEqual({ '1:mire-lamp': 1 }));
    await waitFor(() => expect(plays.unanswered).toBeGreaterThan(0));
    expect((await screen.findByRole('alert')).textContent).toBe('The server didn’t answer.');
    expect(screen.getByRole('button', { name: 'Cast Mire lamp' })).toBeTruthy();
    // Try again with no answer: the line and the content stay.
    const before = plays.unanswered;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(plays.unanswered).toBeGreaterThan(before));
    expect(screen.getByRole('alert').textContent).toBe('The server didn’t answer.');
    expect(screen.getByRole('button', { name: 'Cast Mire lamp' })).toBeTruthy();
    plays.silent = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getByRole('button', { name: 'Cast Mire lamp' })).toBeTruthy();
  });
});

describe('the player-only actions in the GM’s view (C15d; pg32-6)', () => {
  it('Take back opens “Only Sam can take back this change”, writes nothing, and goes to Waiting for approval, the place its words name', async () => {
    await setUp('finish');
    const user = await inGmView();
    // The notices box, or the Menu bar's Notices (a tablet, mpd-3; kept in the GM's view for this).
    await user.click(await screen.findByRole('button', { name: /notice/i }));
    const before = world.tables.events.length;
    await user.click(await screen.findByRole('button', { name: /^Take back / }));
    const pop = await screen.findByRole('dialog', { name: 'Only Sam can take back this change' });
    expect(within(pop).getByText('Sam asked you for it. You can answer it instead: Approve or Refuse it in Waiting for approval.')).toBeTruthy();
    const foot = [...pop.querySelectorAll('.dialog__reading-foot button')].map((b) => b.textContent);
    expect(foot).toEqual(['Go to Waiting for approval']);
    expect(world.tables.events.length).toBe(before);
    expect(world.tables.sheet_changes[0]).toMatchObject({ status: 'waiting' });
    await user.click(within(pop).getByRole('button', { name: 'Go to Waiting for approval' }));
    // Out of the view, on Players, the change waiting where the GM answers it.
    await screen.findByRole('button', { name: 'Invite a player' });
    expect(screen.queryByRole('note')).toBeNull();
    const approval = screen.getByRole('heading', { name: 'Waiting for approval' });
    expect(approval.id).toBe('gm-waiting-approval');
    expect(within(approval.nextElementSibling as HTMLElement).getByText(/Muscle/)).toBeTruthy();
  });
});

describe('the view’s bar on a phone (M3j; pg32-match)', () => {
  // Purpose: on a phone the view's top row carries only ⋯ at the right; Notices, ✉ and Reference are its first rows, and
  // each opens what its icon opened. On a tablet the bar keeps them (M3c).
  it('carries only ⋯ at the right, with Notices, Messages and Reference first inside it', async () => {
    const wide = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    window.matchMedia = ((query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query);
      const min = /min-width:\s*(\d+)px/.exec(query);
      const matches = (!min || 375 >= Number(min[1])) && (!max || 375 <= Number(max[1])) && Boolean(min || max);
      return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
    }) as typeof window.matchMedia;
    try {
      await setUp();
      const user = await inGmView();
      const end = document.querySelector('.top-row__end') as HTMLElement;
      expect(within(end).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Character options']);
      await user.click(within(end).getByRole('button', { name: 'Character options' }));
      const more = await screen.findByRole('dialog', { name: 'More' });
      expect(within(more).getAllByRole('button').map((b) => b.textContent).slice(1, 4)).toEqual(['Notices', 'Messages', 'Reference']);
      await user.click(within(more).getByRole('button', { name: 'Reference' }));
      expect(await screen.findByRole('dialog', { name: 'Reference' })).toBeTruthy();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: wide });
      delete (window as { matchMedia?: unknown }).matchMedia;
    }
  });
});

describe('“Go to Waiting for you” lands once (the review of #36)', () => {
  // Purpose: once "Go to Waiting for you" has brought Players to the change, a later return to Players (from the view
  // again) neither scrolls back to it nor reopens anything.
  it('scrolls to Waiting for approval once, and not again on a later return', async () => {
    const scrolled: Element[] = [];
    const was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    try {
      await setUp('finish');
      const user = await inGmView();
      await user.click(await screen.findByRole('button', { name: /notice/i }));
      await user.click(await screen.findByRole('button', { name: /^Take back / }));
      await user.click(within(await screen.findByRole('dialog', { name: 'Only Sam can take back this change' })).getByRole('button', { name: 'Go to Waiting for approval' }));
      await screen.findByRole('button', { name: 'Invite a player' });
      await waitFor(() => expect(scrolled.filter((el) => el.id === 'gm-waiting-approval')).toHaveLength(1));
      // Into the view again and back: no second scroll.
      await user.click(screen.getByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
      await screen.findByRole('region', { name: 'Vitals' });
      await user.click(screen.getByRole('button', { name: '‹ Players' }));
      await screen.findByRole('button', { name: 'Invite a player' });
      await new Promise((r) => setTimeout(r, 50));
      expect(scrolled.filter((el) => el.id === 'gm-waiting-approval')).toHaveLength(1);
    } finally {
      Element.prototype.scrollIntoView = was;
    }
  });
});

describe('the pop-ups’ words (M3f2)', () => {
  // Purpose (audit fix 1, ⚑ 51): the three that point somewhere name in their button the place their words name:
  // Waiting for you for the two requests, Waiting for approval for a sheet change.
  it('reads M3f2’s eight pop-ups word for word, three pointing where their words say', () => {
    const all: PlayerOnlyAct[] = ['askChange', 'sendRequest', 'takeBackRequest', 'chooseCharacter', 'takeBackChange', 'answerOffer', 'stayHere', 'undoPurchase'];
    expect(Object.fromEntries(all.map((act) => [act, playerOnlyWords(act, 'Sam', 'Wren')]))).toEqual({
      askChange: { title: 'Only Sam can ask for a change', why: 'A change Sam asks for comes to you to approve. To change Wren’s sheet yourself, use Edit in ⋯ on Players.', goTo: null },
      sendRequest: { title: 'Only Sam can send this request', why: 'A request goes from Sam to you. When Sam sends it, it waits for you in Waiting for you.', goTo: 'Waiting for you' },
      takeBackRequest: { title: 'Only Sam can take back this request', why: 'You can answer it instead: it waits for you in Waiting for you.', goTo: 'Waiting for you' },
      chooseCharacter: { title: 'Only Sam can choose who they play', why: 'Sam picks from Your characters on their own screen.', goTo: null },
      takeBackChange: { title: 'Only Sam can take back this change', why: 'Sam asked you for it. You can answer it instead: Approve or Refuse it in Waiting for approval.', goTo: 'Waiting for approval' },
      answerOffer: { title: 'Only Sam can answer your offer', why: 'Sam accepts or declines it on their own screen.', goTo: null },
      stayHere: { title: 'Only Sam can choose where Wren stays', why: 'Sam picks a lodging on their own screen.', goTo: null },
      undoPurchase: { title: 'Only Sam can undo this purchase', why: 'The purchase was Sam’s, so its Undo is too.', goTo: null },
    });
  });
});

/** A button that is player-only: `acted` counts the taps that went through. */
function Button({ act, acted }: { act: PlayerOnlyAct; acted: () => void }) {
  const only = usePlayerOnly();
  return (
    <>
      <button type="button" onClick={() => only.blocked(act, { request: 'req-1' }) || acted()}>
        Tap
      </button>
      {only.sheet}
    </>
  );
}

describe('where a player-only pop-up opens (pg32-7c)', () => {
  const tap = async (view: PlayerView | null, act: PlayerOnlyAct) => {
    const acted = vi.fn();
    const user = userEvent.setup();
    render(
      <ToastHost>
        <PlayerViewContext.Provider value={view}>
          <Button act={act} acted={acted} />
        </PlayerViewContext.Provider>
      </ToastHost>,
    );
    await user.click(screen.getByRole('button', { name: 'Tap' }));
    return { acted, user };
  };

  it('opens in the view of a player’s character, the go-there button naming the request', async () => {
    const goToWaiting = vi.fn();
    const { acted, user } = await tap({ player: 'Sam', character: 'Wren', goToWaiting }, 'takeBackRequest');
    expect(acted).not.toHaveBeenCalled();
    const pop = await screen.findByRole('dialog', { name: 'Only Sam can take back this request' });
    await user.click(within(pop).getByRole('button', { name: 'Go to Waiting for you' }));
    expect(goToWaiting).toHaveBeenCalledWith({ request: 'req-1' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has no foot, only its ✕, where the way forward is not Waiting for you', async () => {
    await tap({ player: 'Sam', character: 'Wren', goToWaiting: vi.fn() }, 'answerOffer');
    const pop = await screen.findByRole('dialog', { name: 'Only Sam can answer your offer' });
    expect(pop.querySelector('.dialog__reading-foot')).toBeNull();
    expect(within(pop).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close']);
  });

  // Purpose (audit fix 3a): after ✕, keyboard focus is back on the button that opened the pop-up.
  it('puts focus back on the button that opened it after ✕', async () => {
    const { user } = await tap({ player: 'Sam', character: 'Wren', goToWaiting: vi.fn() }, 'answerOffer');
    const pop = await screen.findByRole('dialog', { name: 'Only Sam can answer your offer' });
    await user.click(within(pop).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Tap' }));
  });

  // Purpose (std-5, #2321): the pop-up has the one title every pop-up has, with no look of its own, on the Player tab too
  // (inside the book's pop-up scope). It replaces M3f's title in ink (audit fix 4).
  it('titles the pop-up with the one title, inside the book’s pop-up scope too', async () => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <BookPopUpScope.Provider value>
          <PlayerViewContext.Provider value={{ player: 'Sam', character: 'Wren', goToWaiting: vi.fn() }}>
            <Button act="takeBackChange" acted={vi.fn()} />
          </PlayerViewContext.Provider>
        </BookPopUpScope.Provider>
      </ToastHost>,
    );
    await user.click(screen.getByRole('button', { name: 'Tap' }));
    const pop = await screen.findByRole('dialog', { name: 'Only Sam can take back this change' });
    const title = within(pop).getByRole('heading', { name: 'Only Sam can take back this change' });
    expect(title.className).toBe('dialog__title');
  });

  it('opens none on the GM’s own character, nor outside the view: the button acts', async () => {
    const own = await tap({ player: null, character: 'Ash' }, 'takeBackRequest');
    expect(own.acted).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    const outside = await tap(null, 'takeBackRequest');
    expect(outside.acted).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
