// @vitest-environment jsdom
// Turn the undead on the Magic tab and At hand (loop 9a, RC-9 #987; mt-10, mt-30; frames 84-B1 and 84-I1) and its
// pop-up (MGT11, #2133; mgt-30; frames 104-E9 and 104-Q16, approved 2026-12-24). Rendered on the stand-in database with
// the real commands. Invented names only (hard rule 2): the Fen Rules, Brother Aldo a Lantern Warden who sends back the
// restless by a table of his level and their Hit Dice. Each test's purpose is its name, or the line over it.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { tipSays } from '../testing/buttonTip.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let me: string;
let campaign: string;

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
  me = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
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
    abilities: [
      {
        name: SEND,
        note: { blocks: [{ p: 'Hold up the lantern and roll.' }, { lead: 'Barrow kings', text: 'No warden can turn them.' }] },
        source: 'p. 19',
        fromLevel,
        ...(uses ? { uses } : {}),
        turningTableId: 'fen-sending',
        turning: { outcomes: ['sent back', 'unmade'], note: 'One bound to a lord counts as tougher.' },
      },
    ],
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

// The tile stands under the row of tiles, until Divinity holds the turning (#2142).
const kept = () => screen.queryByRole('group', { name: 'More magic' });
const turnTile = () => kept()!.querySelector('.magic-turn') as HTMLElement;
const tileLabels = () => [...(kept()?.querySelectorAll('.tile__label') ?? [])].map((l) => l.textContent);
const popUp = () => screen.findByRole('dialog', { name: new RegExp(`^${SEND}`) });
const turnIn = async () => within(await popUp()).getByRole('button', { name: `Turn ${SEND}` });
const kindsIn = (dialog: HTMLElement) => [...dialog.querySelectorAll('.turn-roll__kinds > div')].map((d) => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent]);
const spentNow = () => world.tables.character_play[0]!.uses_spent;
const turnings = () => world.tables.events.filter((e) => e.type === 'character.useAbility');
const undoInLog = () => undoNewestFromLog(world, { id: me, roles: { [campaign]: 'player' } }, campaign, 'character.useAbility');
/** Fails the test if the app makes a random number after this: the player rolls at the table (mgt-30). */
const noRandom = () => vi.spyOn(Math, 'random');

/** What Turn must not show: a toast, so no roll in words and no Undo on the screen. */
function noToast() {
  expect(screen.queryByText(/Rolled/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
}

describe('Turn the undead on the Magic tab (RC-9; 84-B1)', () => {
  it('shows the tile alone under the row: the Hit Dice reached, the targets on the d20, and Turn', async () => {
    await aldo();
    expect(tileLabels()).toEqual(['Turn the undead']);
    const tile = within(turnTile());
    expect(tile.getByText('1 to 4 Hit Dice by a roll')).toBeTruthy();
    expect(turnTile().querySelector('.turn-targets')!.textContent).toBe('1 HD: S, 2 HD: 5+, 3 HD: 9+, 4 HD: 13+ on d20');
    expect(turnTile().querySelector('.die-glyph--d20')).not.toBeNull();
    expect(tile.getByRole('button', { name: 'Turn' })).toBeTruthy();
  });

  // Purpose: a tap on the tile opens the pop-up of 104-E9: the embers beside the name, the die, a number for each kind
  // (one that cannot be turned too), the pack's whole words with the table's and the note, the page, the star and Turn.
  it('the tile opens the pop-up: the die, the number for each kind, the pack’s words and Turn', async () => {
    const user = await aldo({ spent: 1 });
    await user.click(within(turnTile()).getByRole('button', { name: /^Turn the undead/ }));
    const dialog = await popUp();
    expect(dialog.getAttribute('aria-label') ?? dialog.textContent).toContain(SEND);
    expect(dialog.querySelectorAll('.dialog__title .embers__ember')).toHaveLength(1);
    expect(dialog.querySelectorAll('.dialog__title .embers__spent')).toHaveLength(1);
    expect(dialog.querySelector('.turn-roll__die')!.textContent).toBe('d20 the number or higher');
    expect(dialog.querySelector('.turn-roll__die .die-glyph--d20')).not.toBeNull();
    expect(kindsIn(dialog)).toEqual([['1 HD', 'S'], ['2 HD', '5'], ['3 HD', '9'], ['4 HD', '13'], ['5 HD', 'Cannot']]);
    for (const words of ['Hold up the lantern and roll.', 'No warden can turn them.', 'Roll d20 and reach the number for the restless one’s Hit Dice.', 'One bound to a lord counts as tougher.']) expect(dialog.textContent).toContain(words);
    expect(within(dialog).getByText('Fen Rules, p. 19')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Pin to top' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: `Turn ${SEND}` }).textContent).toBe('Turn');
  });

  // Purpose: the tile's Turn only opens the pop-up; Turn there spends one use, closes it, writes one line in the Log,
  // rolls nothing and shows no toast; the Log's Undo gives the use back.
  it('Turn spends one use with no roll and no toast, and the Log’s Undo gives it back', async () => {
    const user = await aldo();
    await user.click(within(turnTile()).getByRole('button', { name: 'Turn' }));
    const button = await turnIn();
    expect(spentNow()).toEqual({});
    const random = noRandom();
    await user.click(button);
    await waitFor(() => expect(spentNow()).toEqual({ [SEND]: 1 }));
    expect(random).not.toHaveBeenCalled();
    expect(turnings()).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    noToast();
    expect((await undoInLog()).ok).toBe(true);
    expect(spentNow()).toEqual({});
  });

  // Purpose: with no use left, Turn spends nothing and says why in the pop-up from the Turn button (a status card).
  it('with no use left, Turn spends nothing and says why from the button', async () => {
    const user = await aldo({ spent: 2 });
    await user.click(within(turnTile()).getByRole('button', { name: 'Turn' }));
    await user.click(await turnIn());
    const why = (await tipSays("Can't turn now")).closest('[role="status"]') as HTMLElement;
    expect(why.textContent).toContain(`No uses of ${SEND} left. They come back each day.`);
    expect(spentNow()).toEqual({ [SEND]: 2 });
    expect(turnings()).toHaveLength(0);
  });

  it('a turner with no spells has the portrait, Spellcasting and the tile, and no way to memorise or pray', async () => {
    await aldo({ spells: false });
    expect(tileLabels()).toEqual(['Turn the undead']);
    expect(within(screen.getByRole('group', { name: 'Magic today' })).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Brother Aldo, open the Player tab', 'Spellcasting']);
    expect(within(turnTile()).getByRole('button', { name: 'Turn' })).toBeTruthy();
  });

  // Purpose: a table kept the GM's (no `"gmOnly": false`) never reaches the player's device: the tile and the pop-up fall
  // back to the ability's words, with no numbers and no die, and Turn still spends a use: the player rolls (RC-9's ⚑ 1).
  it('a turning table kept the GM’s: the ability’s words, no numbers, and Turn still works', async () => {
    const user = await aldo({ tableOpen: false });
    expect(within(turnTile()).getByText('By a roll')).toBeTruthy();
    await user.click(within(turnTile()).getByRole('button', { name: 'Turn' }));
    const dialog = await popUp();
    expect(dialog.querySelector('.turn-roll')).toBeNull();
    expect(dialog.textContent).toContain('Hold up the lantern and roll.');
    await user.click(await turnIn());
    await waitFor(() => expect(spentNow()).toEqual({ [SEND]: 1 }));
  });

  it('no tile before the level the turning starts', async () => {
    await aldo({ fromLevel: 4 });
    expect(kept()).toBeNull();
  });

  // Purpose: with no limit of uses the pop-up has no embers and no count, and each Turn writes its own line in the Log,
  // the second as the first.
  it('a turning with no use limit writes the Log each time, and shows no embers', async () => {
    const user = await aldo({ uses: null });
    for (const n of [1, 2]) {
      await user.click(within(turnTile()).getByRole('button', { name: 'Turn' }));
      const dialog = await popUp();
      expect(dialog.querySelector('.embers')).toBeNull();
      expect(dialog.textContent).not.toMatch(/left today/);
      const random = noRandom();
      await user.click(await turnIn());
      await waitFor(() => expect(turnings()).toHaveLength(n));
      expect(random).not.toHaveBeenCalled();
      noToast();
    }
    expect((await undoInLog()).ok).toBe(true);
  });
});

describe('Turn the undead pinned At hand (RC-9; 84-I1)', () => {
  // Purpose: the pinned block's face is as it was, and its name and its Turn open the same pop-up, whose count is in
  // words on the Player tab (question 6 of the spec); Turn there spends one use, with no roll and no toast.
  it('shows its targets, and its name and Turn open the same pop-up', async () => {
    const user = await aldo({ pins: [{ kind: 'trait', key: SEND }], tab: 'Player' });
    const block = within(await screen.findByRole('list', { name: 'Pinned turning' }));
    expect(block.getByText(/1 HD: S, 2 HD: 5\+, 3 HD: 9\+, 4 HD: 13\+ on/)).toBeTruthy();
    await user.click(block.getByText(SEND));
    expect(kindsIn(await popUp())).toHaveLength(5);
    await user.click(within(await popUp()).getByRole('button', { name: 'Close' }));
    await user.click(block.getByRole('button', { name: `Turn ${SEND}` }));
    expect(within(await popUp()).getByText('2 of 2 left today')).toBeTruthy();
    const random = noRandom();
    await user.click(await turnIn());
    await waitFor(() => expect(spentNow()).toEqual({ [SEND]: 1 }));
    expect(random).not.toHaveBeenCalled();
    expect(turnings()).toHaveLength(1);
    noToast();
  });

  it('is not At hand while unpinned', async () => {
    await aldo({ tab: 'Player' });
    await screen.findByRole('region', { name: 'Abilities and traits' });
    expect(screen.queryByRole('list', { name: 'Pinned turning' })).toBeNull();
  });
});
