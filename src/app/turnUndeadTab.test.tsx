// @vitest-environment jsdom
// Turn the undead on the Magic tab and At hand (loop 9a, RC-9 #987; spec magic-tab-read-and-cast, The bento's Turn the
// undead tile, At hand on the Player tab, The screens' Turn; mt-10, mt-30; frames 84-B1 and 84-I1, approved
// 2026-12-10). Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): the Fen
// Rules, Brother Aldo a Lantern Warden who sends back the restless by a table of his level and their Hit Dice. Purposes:
//   1. A turner's tab shows the Turn the undead tile after Running now: "1 to 4 Hit Dice by a roll" and the targets at
//      his level on the d20, with Turn.
//   2. Turn rolls the die, says in the toast which targets the roll meets, and spends a use through
//      `character.useAbility`; the toast's Undo gives the use back.
//   3. With no use left, Turn stays a button, spends nothing and says why in a pop-up.
//   4. The rest of the tile opens Magic rules at the turning section.
//   5. A turner with no spells gets the tile beside the rule buttons; a class that turns only from a later level gets
//      no tile before then.
//   6. A turning with no use limit rolls and toasts, and spends nothing.
//   7. Pinned (a trait pin of its name), Turn the undead shows At hand with its targets and Turn, which turns as the tile.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { tipSays } from '../testing/buttonTip.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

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
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SEND = 'Send back the restless';

/**
 * Brother Aldo, a level 3 Lantern Warden who sends back the restless (two uses a day, `uses` null: no limit); `spells`
 * false: the class casts nothing; `fromLevel`: the level the turning starts; `pins` already stored; `spent` uses spent.
 */
async function aldo({
  spells = true,
  fromLevel = 1,
  uses = { count: 2, per: 'day' } as { count: number; per: string } | null,
  pins = [] as { kind: string; key: string }[],
  spent = 0,
  tab = 'Magic',
  tableOpen = true,
} = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    saveCategories: [{ key: 'R', name: 'Save vs river' }],
    magic: { text: { blocks: [{ h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }, { h: 'Turning the restless' }, { p: 'A warden holds up the lantern.' }] } },
  });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    ...(spells ? { spellcasting: { listId: 'warden-list', type: 'divine', castingType: 'divine', recover: 'prayer' } } : {}),
    abilities: [{ name: SEND, note: 'Hold up the lantern and roll.', fromLevel, ...(uses ? { uses } : {}), turningTableId: 'fen-sending', turning: { outcomes: ['sent back', 'unmade'] } }],
    progression: [{ level: 3, hitDice: '3d8', thac0: 19, saves: { R: 12 }, ...(spells ? { spellSlots: [2] } : {}) }],
  });
  // A table reaches a player only marked `"gmOnly": false` (07, GM-only sections; ds4-Fd's "a class's own table is the
  // players'" is ruled, not built): RC-9's ⚑ 1.
  entry('table', 'fen-sending', 'Sending back the restless', {
    ...(tableOpen ? { gmOnly: false } : {}),
    kind: 'matrix',
    description: 'Roll d20 and reach the number for the restless one’s Hit Dice.',
    columns: ['1 HD', '2 HD', '3 HD', '4 HD', '5 HD'],
    rows: [
      { level: '1-2', results: ['7', '10', '13', '16', '—'] },
      { level: '3+', results: ['S', '5', '9', '13', '—'] },
    ],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'saves', 'spellSlots'] });
  entry('spell', 'mend-wounds', 'Mend wounds', { range: 'Touch' });
  entry('spellList', 'warden-list', 'Warden spells', { levels: [{ level: 1, spells: ['mend-wounds'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Brother Aldo', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, { level: 3, hp_current: 12, hp_max: 12, fields: { STR: 10 }, classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }] });
  world.tables.character_play.push({
    actor_id: actor,
    campaign_id: campaign,
    prepared: spells ? [{ spell: 'mend-wounds', level: 1 }] : [],
    spells_cast: {},
    uses_spent: spent > 0 ? { [SEND]: spent } : {},
    ac_override: null,
    form_id: null,
    pins,
    version: 1,
  });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  if (tab === 'Magic') {
    await openTab(user, 'Magic');
    await screen.findByRole('group', { name: 'Magic today' });
  }
  return user;
}

const bento = () => within(screen.getByRole('group', { name: 'Magic today' }));
const turnTile = () => screen.getByRole('group', { name: 'Magic today' }).querySelector('.magic-turn') as HTMLElement;
const tileLabels = () => [...screen.getByRole('group', { name: 'Magic today' }).querySelectorAll('.tile__label')].map((l) => l.textContent);

describe('Turn the undead on the Magic tab (RC-9; 84-B1)', () => {
  it('shows the tile after Running now: the Hit Dice reached, the targets on the d20, and Turn', async () => {
    await aldo();
    expect(tileLabels().slice(-2)).toEqual(['Running now', 'Turn the undead']);
    const tile = within(turnTile());
    expect(tile.getByText('1 to 4 Hit Dice by a roll')).toBeTruthy();
    expect(turnTile().querySelector('.turn-targets')!.textContent).toBe('1 HD: S, 2 HD: 5+, 3 HD: 9+, 4 HD: 13+ on d20');
    expect(turnTile().querySelector('.die-glyph--d20')).not.toBeNull();
    expect(tile.getByRole('button', { name: 'Turn' })).toBeTruthy();
  });

  it('Turn rolls, toasts the targets met, spends a use, and Undo gives it back', async () => {
    const user = await aldo();
    vi.spyOn(Math, 'random').mockReturnValue(0.5); // a roll of 11
    await user.click(within(turnTile()).getByRole('button', { name: 'Turn' }));
    expect(await screen.findByText('Rolled 11: turns 1 HD (S), 2 HD and 3 HD')).toBeTruthy();
    await waitFor(() => expect(world.tables.character_play[0]!.uses_spent).toEqual({ [SEND]: 1 }));
    expect(world.tables.events.filter((e) => e.type === 'character.useAbility')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.character_play[0]!.uses_spent).toEqual({}));
  });

  // Purpose: with no use left, Turn spends nothing and says why in the pop-up from the Turn button (a status card).
  it('with no use left, Turn spends nothing and says why in the pop-up from the button', async () => {
    const user = await aldo({ spent: 2 });
    await user.click(within(turnTile()).getByRole('button', { name: 'Turn' }));
    const why = (await tipSays("Can't turn now")).closest('[role="status"]') as HTMLElement;
    expect(why.textContent).toContain(`No uses of ${SEND} left. They come back each day.`);
    expect(world.tables.character_play[0]!.uses_spent).toEqual({ [SEND]: 2 });
    expect(world.tables.events.filter((e) => e.type === 'character.useAbility')).toHaveLength(0);
  });

  it('the rest of the tile opens Magic rules at the turning section', async () => {
    const user = await aldo();
    await user.click(within(turnTile()).getByRole('button', { name: /^Turn the undead/ }));
    const rules = within(await screen.findByRole('dialog', { name: 'Magic rules' }));
    expect(rules.getByRole('heading', { name: 'Turning the restless' })).toBeTruthy();
  });

  it('a turner with no spells keeps the tile beside the rule buttons', async () => {
    await aldo({ spells: false });
    expect(tileLabels()).toEqual(['Turn the undead']);
    expect(bento().getByRole('button', { name: 'Magic rules' })).toBeTruthy();
    expect(within(turnTile()).getByRole('button', { name: 'Turn' })).toBeTruthy();
  });

  // Purpose: a table kept the GM's (no `"gmOnly": false`) never reaches the player's device: the tile falls back to the
  // ability's words, and Turn, with no die in them, says why it can't roll rather than guess, in the pop-up from the
  // Turn button (RC-9's ⚑ 1).
  it('a turning table kept the GM’s: the ability’s words, and the pop-up from Turn says why it can’t roll', async () => {
    const user = await aldo({ tableOpen: false });
    expect(within(turnTile()).getByText('By a roll')).toBeTruthy();
    expect(turnTile().querySelector('.turn-targets')!.textContent).toBe('Hold up the lantern and roll.');
    await user.click(within(turnTile()).getByRole('button', { name: 'Turn' }));
    expect(await tipSays(`Can't roll ${SEND}`)).toBeTruthy();
    expect(world.tables.events.filter((e) => e.type === 'character.useAbility')).toHaveLength(0);
  });

  it('no tile before the level the turning starts', async () => {
    await aldo({ fromLevel: 4 });
    expect(tileLabels()).not.toContain('Turn the undead');
  });

  it('a turning with no use limit rolls and toasts, and spends nothing', async () => {
    const user = await aldo({ uses: null });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    await user.click(within(turnTile()).getByRole('button', { name: 'Turn' }));
    expect(await screen.findByText('Rolled 1: turns 1 HD (S)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'character.useAbility')).toHaveLength(0);
  });
});

describe('Turn the undead pinned At hand (RC-9; 84-I1)', () => {
  it('shows its targets and Turn, which turns as the tile does', async () => {
    const user = await aldo({ pins: [{ kind: 'trait', key: SEND }], tab: 'Player' });
    const block = within(await screen.findByRole('list', { name: 'Pinned turning' }));
    expect(block.getByText(SEND)).toBeTruthy();
    expect(block.getByText(/1 HD: S, 2 HD: 5\+, 3 HD: 9\+, 4 HD: 13\+ on/)).toBeTruthy();
    vi.spyOn(Math, 'random').mockReturnValue(0.95); // a roll of 20
    await user.click(block.getByRole('button', { name: `Turn ${SEND}` }));
    expect(await screen.findByText('Rolled 20: turns 1 HD (S), 2 HD, 3 HD and 4 HD')).toBeTruthy();
    await waitFor(() => expect(world.tables.character_play[0]!.uses_spent).toEqual({ [SEND]: 1 }));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.character_play[0]!.uses_spent).toEqual({}));
  });

  it('is not At hand while unpinned', async () => {
    await aldo({ tab: 'Player' });
    await screen.findByRole('region', { name: 'Abilities and traits' });
    expect(screen.queryByRole('list', { name: 'Pinned turning' })).toBeNull();
  });
});
