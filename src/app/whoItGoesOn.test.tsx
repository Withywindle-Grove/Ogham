// @vitest-environment jsdom
// Who a spell's effect goes on (specs/magic-tab.md, MGT7, #1005; mgt-71, mgt-72; page 104, frames 104-H1 to H3, Q22 and
// Q23, approved 2026-12-24). The Player screen on the stand-in database, with the real commands. Invented names only
// (hard rule 2). Purposes:
//   1. A spell that puts a status on someone else asks who: its name, what it puts on, the party (characters first, then
//      hirelings and animals, long names whole), and Cast; nobody is marked at first.
//   2. A tap marks a person and a second tap takes the mark off; Cast puts the status on the people marked alone.
//   3. Cast with nobody marked casts with no status.
//   4. A spell on the caster alone, and one that puts on no status, cast at one tap; a concentration spell puts its ring
//      on the caster.
//   5. The caster is offered only when the spell may go on them.
//   6. A person who has the status already says so with its time left; a time that is the GM's is not said.
//   7. A secret condition: no pop-up and no word of it, on a player's device and on the GM's, and the cast goes through.
//   8. The spell's own pop-up, the pinned spell and the light ring ask the same way.
//   9. A pinned Cast of a level the patron withholds says who withholds it, and spends nothing; the light ring lists no
//      spell of such a level. While the patron's standing could not be read, both say so.
//  10. The Log's Undo and the first cast's toast Undo each take back the cast with its statuses.
//  11. A person who left the party since: the answer says so, the people are read again, and nothing is spent.
//  12. An answer that was lost: a second tap sends the same request, so one casting is spent.
//  13. A party that can't be read says so, with Try again; a caster alone may still cast.
//  14. Offline, no question is asked.
//  15. A spell cast its reversed way puts on that way's own status.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let ids: Record<string, string>;
let campaign: string;
let sam: string;

beforeEach(() => {
  world = createFakeDb();
  ids = {};
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TURN = 600;
const LONG = 'Ottoline of the Nine Drowned Lanterns';
const FRIENDS = { text: 'friends within 10 paces', mayIncludeCaster: true };
const OTHERS = { text: 'one friend' };
const SPELLS: [id: string, name: string, data: Record<string, unknown>][] = [
  ['fen-ward', 'Ward of the fen', { conditionId: 'warded', targets: FRIENDS, duration: { value: 6, unit: 'turn' } }],
  ['reed-gift', 'Reed gift', { conditionId: 'warded', targets: OTHERS, duration: { value: 6, unit: 'turn' } }],
  ['own-shell', 'Own shell', { conditionId: 'warded', targets: 'self', duration: { value: 6, unit: 'turn' } }],
  ['plain-spark', 'Plain spark', { targets: FRIENDS }],
  ['long-gaze', 'Long gaze', { targets: FRIENDS, duration: 'concentration' }],
  ['rook-mark', 'Rook mark', { conditionId: 'rook-claimed', targets: FRIENDS, duration: { value: 6, unit: 'turn' } }],
  ['ward-lamp', 'Ward lamp', { conditionId: 'warded', targets: FRIENDS, duration: { value: 6, unit: 'turn' }, lightTypeId: 'fen-glow' }],
  ['unmake-fear', 'Unmake fear', { targets: FRIENDS, reversible: true, reversedName: 'Make fear', reversed: { name: 'Make fear', conditionId: 'frighted' } }],
];

/**
 * Wenna Rook, a level 1 caster with `spells` ready twice each and the first of them pinned, in a party with two
 * characters, a hireling and a mule. `alone`: nobody else is there; `divine`: she serves the Lantern Saint, who
 * withholds level 1; `first`: she has not rested yet, so her first cast closes her first spells; `as`: who opens it.
 */
async function wenna(spells: string[], { alone = false, divine = false, first = false, tab = 'Magic', as = 'player' }: { alone?: boolean; divine?: boolean; first?: boolean; tab?: 'Magic' | 'Player'; as?: 'player' | 'gm' } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  const ode = world.addPerson('ode@lantern.example', 'Ode');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }] });
  entry('class', 'reed-reader', 'Reed-reader', {
    spellcasting: { listId: 'fen-list', reverseAt: 'cast', ...(divine ? { type: 'divine', castingType: 'divine', recover: 'prayer' } : { type: 'book', castingType: 'arcane', recover: 'restAndStudy' }) },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [8] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('lightType', 'fen-glow', 'Fen glow', { duration: 6, unit: 'turn', radius: '20 ft', warnAt: 1 });
  entry('condition', 'warded', 'Warded', {});
  entry('condition', 'frighted', 'Frighted', {});
  entry('condition', 'rook-claimed', 'Rook-claimed', { appearsAs: 'Uneasy', notes: 'The rooks know the way', gmOnly: ['name', 'notes'] });
  entry('patron', 'lantern-saint', 'The Lantern Saint', { followers: { classes: ['reed-reader'] } });
  for (const [id, name, data] of SPELLS) entry('spell', id, name, data);
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: SPELLS.map(([id]) => id) }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const person = (name: string, kind: string, ownerId?: string) => {
    ids[name] = world.addCharacter(campaign, name, { ownerId });
    Object.assign(world.tables.actors.find((a) => a.id === ids[name])!, { kind, level: 1, hp_current: 6, hp_max: 6 });
  };
  if (!alone) {
    person('Bramble', 'animal');
    person('Pell', 'hireling');
    person('Fen', 'pc', ode);
    person(LONG, 'pc', ode);
  }
  person('Wenna Rook', 'pc', sam);
  const actor = ids['Wenna Rook']!;
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    fields: { STR: 10 },
    classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }],
    spell_book: divine ? [] : spells,
    creation: divine ? { patron: { id: 'lantern-saint', name: 'The Lantern Saint' } } : {},
  });
  world.tables.character_play.push({
    actor_id: actor,
    campaign_id: campaign,
    prepared: spells.flatMap((spell) => [{ spell, level: 1 }, { spell, level: 1 }]),
    chosen: null,
    spells_cast: {},
    uses_spent: {},
    ac_override: null,
    form_id: null,
    version: 1,
    rested_once: !first,
    pins: [{ kind: 'spell', key: spells[0] }],
  });
  if (divine) world.tables.patron_standings.push({ actor_id: actor, campaign_id: campaign, favoured: false, since: null, rolls: null, spells_a_day: [{ level: 1, count: 0 }], other: null, why: null, atone: null });
  world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 10 * TURN;
  // A ward lamp that ended, so its ring is on the Player tab.
  if (spells[0] === 'ward-lamp')
    world.tables.character_lights.push({ id: 'light-wenna', actor_id: actor, campaign_id: campaign, line_id: null, type_id: 'fen-glow', name: 'Ward lamp', lit_at: null, burn_seconds: 6 * TURN, full_seconds: 6 * TURN, warn_seconds: TURN, left_seconds: null, consumed: false, fuel_item: null, keep_lit: false, out_at: 6 * TURN, spell_id: 'ward-lamp', before_cast: null, version: 1 });
  world.addMember(campaign, sam, 'player', actor);
  world.signInAs(as === 'gm' ? gm : sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: /^Open .* magic$/ }));
  } else await openTab(user, tab);
  return user;
}

type User = Awaited<ReturnType<typeof wenna>>;
const me = () => ({ id: sam, roles: { [campaign]: 'player' as const } });
const castButton = (name: string) => screen.findByRole('button', { name: `Cast ${name}` });
/** The pop-up that asks who, its people read. */
async function asked(name: string) {
  const at = within(await screen.findByRole('dialog', { name }));
  await at.findByRole('list', { name: 'Who it goes on' });
  return at;
}
const peopleIn = (at: ReturnType<typeof within>) => within(at.getByRole('list', { name: 'Who it goes on' })).getAllByRole('button');
const castFrom = (user: User, at: ReturnType<typeof within>) => user.click(at.getByRole('button', { name: /^Cast / }));
/** The statuses that are on: who has which. */
const on = () => world.tables.character_statuses.filter((s) => !s.undone && s.ended_at === null).map((s) => [Object.keys(ids).find((n) => ids[n] === s.actor_id), s.name]);
const spent = () => world.tables.character_play[0]!.spells_cast;
const casts = () => world.tables.events.filter((e) => e.type === 'character.castSpell' && e.target_table === 'character_play');
/** A status Warded that Fen has already, with 2 turns left of 6; `more` changes the row. */
const fenIsWarded = (more: Record<string, unknown> = {}) =>
  world.tables.character_statuses.push({
    id: 'status-fen', campaign_id: campaign, actor_id: ids.Fen, name: 'Warded', condition_id: 'warded', icon: null, source: 'condition', stacks: 1, stacking: false, levels: null, level: null, note: null,
    started_at: 6 * TURN, ends_at: 12 * TURN, total_seconds: 6 * TURN, unit: 'turn', secret: false, until_rest: false, ended_at: null, end_reason: null, caster_id: null, length_figures: null, ended_for: null,
    concentration_id: null, undone: false, version: 1, created_at: '2026-12-02T10:00:00Z', ...more,
  });

describe('a spell that puts a status on someone else (104-H1, H2)', () => {
  // Purpose: the pop-up says the spell, what it puts on and the party in order, with nobody marked and nothing cast yet.
  it('asks who: what it puts on, the characters first, then the hireling and the animal, long names whole', async () => {
    const user = await wenna(['fen-ward']);
    await user.click(await castButton('Ward of the fen'));
    const at = await asked('Ward of the fen');
    expect(at.getByText('Warded, 6 turns')).toBeTruthy();
    expect(peopleIn(at).map((b) => b.querySelector('.picked-people__name')!.textContent)).toEqual(['Fen', LONG, 'Wenna Rook', 'Pell', 'Bramble']);
    expect(peopleIn(at).map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false', 'false', 'false']);
    expect(spent()).toEqual({});
  });

  // Purpose: a mark goes on and off by a tap, and the status, with its time, goes on the people marked alone.
  it('puts it on the people marked alone, a mark taken off again left out', async () => {
    const user = await wenna(['fen-ward']);
    await user.click(await castButton('Ward of the fen'));
    const at = await asked('Ward of the fen');
    for (const name of ['Fen', 'Pell', 'Bramble', 'Pell']) await user.click(at.getByRole('button', { name }));
    expect(at.getByRole('button', { name: 'Fen' }).getAttribute('aria-pressed')).toBe('true');
    expect(at.getByRole('button', { name: 'Pell' }).getAttribute('aria-pressed')).toBe('false');
    await castFrom(user, at);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(on().sort()).toEqual([['Bramble', 'Warded'], ['Fen', 'Warded']]);
    expect(world.tables.character_statuses[0]).toMatchObject({ condition_id: 'warded', total_seconds: 6 * TURN, unit: 'turn', caster_id: ids['Wenna Rook'] });
    expect(spent()).toEqual({ '1:fen-ward': 1 });
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose: a foe, or all saved: Cast with nobody marked spends the casting and puts nothing on.
  it('casts with no status when nobody is marked', async () => {
    const user = await wenna(['fen-ward']);
    await user.click(await castButton('Ward of the fen'));
    await castFrom(user, await asked('Ward of the fen'));
    await waitFor(() => expect(spent()).toEqual({ '1:fen-ward': 1 }));
    expect(on()).toEqual([]);
  });

  // Purpose: closing the pop-up is no cast.
  it('casts nothing when it is closed', async () => {
    const user = await wenna(['fen-ward']);
    await user.click(await castButton('Ward of the fen'));
    const at = await asked('Ward of the fen');
    await user.click(at.getByRole('button', { name: 'Fen' }));
    await user.click(at.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect([spent(), on()]).toEqual([{}, []]);
  });

  // Purpose: the caster stands among the people only when the pack says the spell may include them.
  it('leaves the caster out when the spell goes on others', async () => {
    const user = await wenna(['reed-gift']);
    await user.click(await castButton('Reed gift'));
    expect(peopleIn(await asked('Reed gift')).map((b) => b.querySelector('.picked-people__name')!.textContent)).toEqual(['Fen', LONG, 'Pell', 'Bramble']);
  });
});

describe('a party in two groups', () => {
  // Purpose: only the caster's own group is there to choose from, as the server allows.
  it('shows the people of the caster’s group alone', async () => {
    const user = await wenna(['fen-ward']);
    for (const name of ['Fen', 'Bramble']) world.tables.party_group_members.push({ campaign_id: campaign, actor_id: ids[name], group_number: 2, version: 1 });
    await user.click(await castButton('Ward of the fen'));
    expect(peopleIn(await asked('Ward of the fen')).map((b) => b.querySelector('.picked-people__name')!.textContent)).toEqual([LONG, 'Wenna Rook', 'Pell']);
  });
});

describe('a person who has the status already (104-H1)', () => {
  // Purpose: the tile says the status and the time it has left, so the caster sees who is warded still.
  it('says it with the time left', async () => {
    const user = await wenna(['fen-ward']);
    fenIsWarded();
    await user.click(await castButton('Ward of the fen'));
    expect((await asked('Ward of the fen')).getByRole('button', { name: /^Fen/ }).textContent).toContain('Fen, Warded, 2 turns left');
  });

  // Purpose: a time that the GM keeps secret is not told, nor hinted at (hard rule 5); the status itself is known.
  it('does not say a time that is the GM’s', async () => {
    const user = await wenna(['fen-ward']);
    fenIsWarded({ secret: true, ends_at: null, total_seconds: null, unit: null });
    await user.click(await castButton('Ward of the fen'));
    const words = (await asked('Ward of the fen')).getByRole('button', { name: /^Fen/ }).textContent;
    expect(words).toContain('Warded');
    expect(words).not.toMatch(/left|turn|secret|hidden/i);
  });
});

describe('a cast that asks nothing', () => {
  // Purpose: one tap puts a spell on the caster alone onto the caster.
  it('puts a spell on the caster alone on the caster', async () => {
    const user = await wenna(['own-shell']);
    await user.click(await castButton('Own shell'));
    await waitFor(() => expect(on()).toEqual([['Wenna Rook', 'Warded']]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: a spell with no status is one tap as before, whatever its targets say.
  it('casts a spell with no status at once', async () => {
    const user = await wenna(['plain-spark']);
    await user.click(await castButton('Plain spark'));
    await waitFor(() => expect(spent()).toEqual({ '1:plain-spark': 1 }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(on()).toEqual([]);
  });

  // Purpose: a concentration spell with no status still puts its ring on the caster (mgt-72).
  it('puts the ring of a concentration spell on the caster', async () => {
    const user = await wenna(['long-gaze']);
    await user.click(await castButton('Long gaze'));
    await waitFor(() => expect(on()).toHaveLength(1));
    expect(on()[0]![0]).toBe('Wenna Rook');
    expect(world.tables.character_statuses[0]!.concentration_id).toBe(world.tables.character_statuses[0]!.id);
  });

  // Purpose (hard rule 5): nothing on a player's screen tells that a spell has a secret condition behind it, and the
  // GM's device, which can read it, sends no status that the server would refuse.
  it.each(['player', 'gm'] as const)('casts a spell with a secret condition at once, with no word of it (the %s’s device)', async (as) => {
    const user = await wenna(['rook-mark'], { as });
    await user.click(await castButton('Rook mark'));
    await waitFor(() => expect(spent()).toEqual({ '1:rook-mark': 1 }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(on()).toEqual([]);
    if (as === 'player') expect(document.body.textContent).not.toMatch(/Rook-claimed|Uneasy|rooks know/);
  });

  // Purpose: the party can't be read offline, so the cast goes as every other one does, and no pop-up waits.
  it('asks nothing offline', async () => {
    const user = await wenna(['fen-ward']);
    const cast = await castButton('Ward of the fen');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await user.click(cast);
    expect(screen.queryByRole('list', { name: 'Who it goes on' })).toBeNull();
  });
});

describe('every way to cast asks the same', () => {
  // Purpose: the spell's own pop-up asks above itself, and puts the status on.
  it('from the spell’s own pop-up', async () => {
    const user = await wenna(['fen-ward']);
    await user.click(await screen.findByRole('button', { name: /^Ward of the fen, 2 of 2/ }));
    await user.click(within(await screen.findByRole('dialog', { name: /^Ward of the fen, 2 of 2/ })).getByRole('button', { name: 'Cast Ward of the fen' }));
    const at = await asked('Ward of the fen');
    await user.click(at.getByRole('button', { name: 'Fen' }));
    await castFrom(user, at);
    await waitFor(() => expect(on()).toEqual([['Fen', 'Warded']]));
  });

  // Purpose: a pinned spell on the Player tab asks as the Magic tab does.
  it('from the pinned spell on the Player tab', async () => {
    const user = await wenna(['fen-ward'], { tab: 'Player' });
    await user.click(within(await screen.findByRole('list', { name: 'Pinned spells' })).getByRole('button', { name: 'Cast Ward of the fen' }));
    const at = await asked('Ward of the fen');
    await user.click(at.getByRole('button', { name: LONG }));
    await castFrom(user, at);
    await waitFor(() => expect(on()).toEqual([[LONG, 'Warded']]));
    expect(spent()).toEqual({ '1:fen-ward': 1 });
  });

  // Purpose: a light spell cast from the light ring, whose pop-up closes first, still asks, and lights as it casts.
  it('from the light ring', async () => {
    const user = await wenna(['ward-lamp'], { tab: 'Player' });
    await user.click(await screen.findByRole('button', { name: 'Light Ward lamp' }));
    await user.click(await within(await screen.findByRole('dialog', { name: 'Light which?' })).findByRole('button', { name: /^Cast Ward lamp/ }));
    const at = await asked('Ward lamp');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await user.click(at.getByRole('button', { name: 'Fen' }));
    await castFrom(user, at);
    await waitFor(() => expect(on()).toEqual([['Fen', 'Warded']]));
    expect(world.tables.character_lights[0]!.lit_at).toBe(10 * TURN);
  });

  // Purpose: the reversed way has its own status and its own name; the other way puts none on, so it asks nothing.
  it('for the reversed way, with that way’s own status', async () => {
    const user = await wenna(['unmake-fear']);
    await user.click(await screen.findByRole('button', { name: /^Unmake fear, 2 of 2/ }));
    const sheet = within(await screen.findByRole('dialog', { name: /^Unmake fear, 2 of 2/ }));
    await user.click(sheet.getByRole('button', { name: 'Reverse' }));
    await user.click(sheet.getByRole('button', { name: 'Cast Make fear' }));
    const at = await asked('Make fear');
    expect(at.getByText('Frighted')).toBeTruthy();
    await user.click(at.getByRole('button', { name: 'Fen' }));
    await castFrom(user, at);
    await waitFor(() => expect(on()).toEqual([['Fen', 'Frighted']]));
  });
});

describe('a pinned spell of a withheld level (#2141)', () => {
  // Purpose: the pinned Cast gives the Magic tab's own answer: who withholds the level, and nothing is asked or spent.
  it('says who withholds it, and asks and spends nothing', async () => {
    const user = await wenna(['fen-ward'], { divine: true, tab: 'Player' });
    const pinned = within(await screen.findByRole('list', { name: 'Pinned spells' }));
    await waitFor(async () => {
      await user.click(pinned.getByRole('button', { name: 'Cast Ward of the fen' }));
      expect(screen.getByText('Level 1 spells are withheld. They are withheld by the Lantern Saint until you atone.')).toBeTruthy();
    });
    expect(screen.queryByRole('list', { name: 'Who it goes on' })).toBeNull();
    expect([spent(), on()]).toEqual([{}, []]);
  });

  // Purpose (review of PR 2182, nit 5): while the standing could not be read, the pinned Cast and the light ring's Cast
  // say so; nothing is asked or spent.
  it('a standing that could not be read: the pinned Cast and the light ring say so', async () => {
    world.failTable('patron_standings', 'Failed to fetch');
    const user = await wenna(['ward-lamp'], { divine: true, tab: 'Player' });
    const words = 'Couldn’t read your patron’s favour. Check your connection and try again.';
    const pinned = within(await screen.findByRole('list', { name: 'Pinned spells' }));
    await waitFor(async () => {
      await user.click(pinned.getByRole('button', { name: 'Cast Ward lamp' }));
      expect(screen.getByText(words)).toBeTruthy();
    });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByText(words)).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Light Ward lamp' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Light which?' })).getByRole('button', { name: /^Cast Ward lamp/ }));
    // Said at the row, with no toast (#1398).
    const why = await screen.findByText('Couldn’t read your patron’s favour.');
    expect(why.closest('.button-tip')!.textContent).toBe('Couldn’t read your patron’s favour.Check your connection and try again.');
    expect(document.querySelector('.toast')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Who it goes on' })).toBeNull();
    expect([spent(), on()]).toEqual([{}, []]);
  });

  // Purpose: the light ring lists only what can be cast now, so a light spell of a withheld level is not on it.
  it('leaves its light spell out of the light ring', async () => {
    const user = await wenna(['ward-lamp'], { divine: true, tab: 'Player' });
    await user.click(await screen.findByRole('button', { name: 'Light Ward lamp' }));
    // The pinned spell keeps its own Cast on the page, so only the pop-up is read.
    await waitFor(() => expect(within(screen.getByRole('dialog')).queryByRole('button', { name: /^Cast Ward lamp/ })).toBeNull());
    expect(within(screen.getByRole('dialog', { name: 'Nothing to light' })).getByText('No refills, and nothing else to light.')).toBeTruthy();
  });
});

describe('Undo', () => {
  async function castOnTwo(first: boolean) {
    const user = await wenna(['fen-ward'], { first });
    await user.click(await castButton('Ward of the fen'));
    const at = await asked('Ward of the fen');
    await user.click(at.getByRole('button', { name: 'Fen' }));
    await user.click(at.getByRole('button', { name: 'Pell' }));
    await castFrom(user, at);
    await waitFor(() => expect(on()).toHaveLength(2));
    return user;
  }

  // Purpose: the Log's one Undo takes back the casting and both statuses.
  it('from the Log takes back the cast and both statuses', async () => {
    await castOnTwo(false);
    expect((await undoNewestFromLog(world, me(), campaign, 'character.castSpell')).ok).toBe(true);
    expect([spent(), on()]).toEqual([{}, []]);
  });

  // Purpose: the toast of the cast that closes the first spells undoes the same whole change, not the casting alone.
  it('from the first cast’s toast takes back the same', async () => {
    const user = await castOnTwo(true);
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect([spent(), on()]).toEqual([{}, []]));
  });
});

describe('when the cast can’t go as asked', () => {
  // Purpose: someone who left while the pop-up was open: the answer says so, the people are read again, and the mark on
  // the one who left goes, so the next Cast goes through.
  it('says someone left, and reads the people again', async () => {
    const user = await wenna(['fen-ward']);
    await user.click(await castButton('Ward of the fen'));
    const at = await asked('Ward of the fen');
    await user.click(at.getByRole('button', { name: 'Fen' }));
    await user.click(at.getByRole('button', { name: 'Pell' }));
    world.tables.actors.find((a) => a.id === ids.Fen)!.status = 'dead';
    await castFrom(user, at);
    expect(await screen.findByText("Someone you chose isn't in your party now. Choose again.")).toBeTruthy();
    expect([spent(), on()]).toEqual([{}, []]);
    await waitFor(() => expect(at.queryByRole('button', { name: 'Fen' })).toBeNull());
    await user.click(document.body);
    await castFrom(user, at);
    await waitFor(() => expect(on()).toEqual([['Pell', 'Warded']]));
  });

  // Purpose: the server cast it but its answer was lost: a second tap must not spend a second casting.
  it('spends one casting when the answer was lost and Cast is tapped again', async () => {
    const user = await wenna(['fen-ward']);
    await user.click(await castButton('Ward of the fen'));
    const at = await asked('Ward of the fen');
    await user.click(at.getByRole('button', { name: 'Fen' }));
    const real = world.db.rpc.bind(world.db);
    let lost = false;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
      const call = real(name as never, args);
      if (name !== 'cast_spell' || lost) return call;
      const then = call.then.bind(call);
      call.then = ((done: (r: unknown) => unknown, failed: never) =>
        then(() => {
          lost = true;
          return done({ data: null, error: { message: 'TypeError: Failed to fetch' } });
        }, failed)) as never;
      return call;
    }) as never);
    await castFrom(user, at);
    await waitFor(() => expect(lost).toBe(true));
    expect(screen.getByRole('list', { name: 'Who it goes on' })).toBeTruthy();
    await user.click(document.body);
    await castFrom(user, at);
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Who it goes on' })).toBeNull());
    expect(casts()).toHaveLength(1);
    expect(spent()).toEqual({ '1:fen-ward': 1 });
    expect(on()).toEqual([['Fen', 'Warded']]);
  });

  // Purpose: a failed read is no empty party: it says so, and Try again reads it.
  it('says the party couldn’t load, and Try again reads it', async () => {
    const user = await wenna(['fen-ward']);
    const cast = await castButton('Ward of the fen');
    world.failTable('character_statuses', 'no connection');
    await user.click(cast);
    const at = within(await screen.findByRole('dialog', { name: 'Ward of the fen' }));
    expect(await at.findByText('The party couldn’t load.')).toBeTruthy();
    world.failTable('character_statuses', null);
    await user.click(at.getByRole('button', { name: /Try again/ }));
    expect(await at.findByRole('button', { name: 'Fen' })).toBeTruthy();
  });

  // Purpose: with nobody else there the spell can still go on a foe.
  it('says nobody else is there, and still casts', async () => {
    const user = await wenna(['reed-gift'], { alone: true });
    await user.click(await castButton('Reed gift'));
    const at = within(await screen.findByRole('dialog', { name: 'Reed gift' }));
    expect(await at.findByText('Nobody else is with you.')).toBeTruthy();
    await castFrom(user, at);
    await waitFor(() => expect(spent()).toEqual({ '1:reed-gift': 1 }));
  });
});
