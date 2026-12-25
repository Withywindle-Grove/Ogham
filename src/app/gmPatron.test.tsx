// @vitest-environment jsdom
// The GM's form for a patron's standing (loop 9b, MP-6 #994, frame 84-N3; specs/magic-tab.md, MGT12, #2137, page 104,
// frames 104-F7 and Q24, approved 2026-12-23). Rendered on the stand-in database
// with the real commands, as the GM opens a player's Magic tab from Players. Invented names only (hard rule 2): the
// Fen Rules, Brother Aldo a Lantern Warden (divine, 2 spells a day at level 1, 1 at level 2) serving the Lantern Saint,
// or the Ash Demon. Purposes, each a plain sentence:
//   1. In favour the GM's pop-up, opened from the standing on the patron's page (#2136), has "Favoured" with its switch
//      on, glowing gold; the open book opens the rule on disfavour over it, and the ✕ goes back to the page; no Penalty,
//      Why, To atone or Done.
//   2. Switching Favoured off saves disfavour at once with no toast: the heading, the page's standing and the tile's
//      icon show it, the switch glows once, and Penalty, Why and To atone show.
//   3. −1 to attack saves a penalty of 1, its stepper shows "−1" and steps to "−2", which the pick then says too; Other
//      takes words; Why and To atone save their words when left; each change saves at once.
//   4. Reduced spellcasting opens its sheet (84-N3): a level a row, "normally 2 a day", its stepper from 0 up to the
//      normal count; 0 withholds the level ("normally 1 a day, withheld"); Done closes it, and the pop-up's row says
//      "Level 2 spells withheld".
//   5. Switching Favoured back on clears the penalty, the level counts and the words (Francis, 19 Dec 2026: favoured
//      is the default state with no notes); off again starts empty; the log's Undo brings them back.
//   6. The log's Undo of a change gives the standing before it back.
//   7. A demon patron works the same way.
//   8. The words: a reduced level's row and line, and a level back at its normal count leaving the list.
//   9. Words still being typed when the form is closed, by the ✕ (which an iPad gives no focus) or by Escape, are saved.
//   10. The player whose character it is opens the same standing and finds no form: no switch, no pick, no field. The
//       command and the bare call to the database both refuse them, and the standing stays.
//   11. No figure of the character changes with a penalty to attack: his record is as it was.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoChange } from '../core/undo.ts';
import { setPatronStanding } from '../modules/characters/patronStanding.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { normallyLine, reducedWords, withLevel } from './GmPatronParts.tsx';
import { registry } from './services.ts';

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

/**
 * Brother Aldo, a level 1 Lantern Warden of the Fen Rules (2 spells a day at level 1, 1 at level 2) serving `patron`;
 * the GM, Priya, opens his Magic tab from Players. `standing`: his row in patron_standings, if any (none: favoured).
 */
async function aldoAsGm(standing: Record<string, unknown> | null = null, patron = 'The Lantern Saint') {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    magic: { text: { blocks: [{ h: 'Casting spells' }, { p: 'A caster speaks the words aloud.' }, { h: 'Deity disfavour' }, { p: 'A displeased patron withholds.' }] } },
  });
  entry('class', 'lantern-warden', 'Lantern Warden', {
    spellcasting: { listId: 'fen-list', type: 'divine', castingType: 'divine', recover: 'prayer' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [2, 1] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', duration: 'Instant', notes: 'A small green light.' });
  entry('spell', 'heron-hush', 'Heron hush', { range: 'Touch', notes: 'The marsh falls still.' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer'] }, { level: 2, spells: ['heron-hush'] }] });
  entry('patron', 'the-patron', patron, { blurb: 'Keeper of the marsh lights.' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Brother Aldo', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }],
    creation: { patron: { id: 'the-patron', name: patron } },
  });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [{ spell: 'glimmer', level: 1 }], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true });
  if (standing) world.tables.patron_standings.push({ actor_id: actor, campaign_id: campaign, favoured: true, since: null, rolls: null, spells_a_day: [], other: null, why: null, atone: null, ...standing });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, /^Players/);
  await user.click(await screen.findByRole('button', { name: 'Open Brother Aldo’s magic' }));
  await screen.findByRole('group', { name: 'Magic today' });
  const gmUser = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  return { user, gm, campaign, gmUser, patron };
}

const serves = () => within(screen.getByRole('group', { name: 'Magic today' })).getByRole('button', { name: /^Serves/ });
const row = () => world.tables.patron_standings[0]!;

async function openPopUp(user: ReturnType<typeof userEvent.setup>, patron = 'The Lantern Saint') {
  await user.click(serves());
  const page = await screen.findByRole('dialog', { name: patron });
  await user.click(await within(page).findByRole('button', { name: /^(Favoured|Disfavoured)$/ }));
  return await screen.findByRole('dialog', { name: /^(Favoured|Disfavoured)$/ });
}

const favouredSwitch = (popUp: HTMLElement) => within(popUp).getByRole('switch', { name: 'Favoured' });

describe('the GM’s patron pop-up (MP-6; 84-N2, 84-N2b)', () => {
  it('1. in favour: Favoured on and gold, the rule behind the open book, and the ✕ back to the page; nothing else', async () => {
    const { user } = await aldoAsGm();
    const popUp = await openPopUp(user);
    const card = within(popUp);
    const toggle = favouredSwitch(popUp);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(toggle.className).toContain('switch--favoured');
    expect(card.queryByText('Penalty')).toBeNull();
    expect(card.queryByLabelText('Why')).toBeNull();
    expect(card.queryByLabelText('To atone')).toBeNull();
    await user.click(card.getByRole('button', { name: 'Deity disfavour rule' }));
    const rule = within(await screen.findByRole('dialog', { name: 'Deity disfavour' }));
    expect(rule.getByText('A displeased patron withholds.')).toBeTruthy();
    await user.click(rule.getByRole('button', { name: 'Close' }));
    expect(card.queryByRole('button', { name: 'Done' })).toBeNull();
    await user.click(card.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Favoured' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'The Lantern Saint' })).toBeTruthy();
  });

  it('2. Favoured off: saved at once, no toast; the heading, the page and the tile show it, the switch glows once, Penalty, Why and To atone show', async () => {
    const { user } = await aldoAsGm();
    const popUp = await openPopUp(user);
    await user.click(favouredSwitch(popUp));
    await waitFor(() => expect(row().favoured).toBe(false));
    expect(favouredSwitch(popUp).getAttribute('aria-checked')).toBe('false');
    await waitFor(() => expect(popUp.querySelector('h2')!.textContent).toBe('Disfavoured'));
    expect(within(screen.getByRole('dialog', { name: 'The Lantern Saint' })).getByRole('button', { name: 'Disfavoured' })).toBeTruthy();
    expect(within(serves()).getByRole('img', { name: 'Patron, in disfavour' })).toBeTruthy();
    expect(favouredSwitch(popUp).parentElement!.className).toContain('reveal-glow');
    expect(within(popUp).getByRole('group', { name: 'Penalty' })).toBeTruthy();
    expect(within(popUp).getByLabelText('Why')).toBeTruthy();
    expect(within(popUp).getByLabelText('To atone')).toBeTruthy();
    // No toast (06, table 92-T: the change shows in place; Undo in the log).
    expect(screen.queryByRole('status')?.textContent ?? '').not.toMatch(/Undo/);
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('3. −1 to attack, its stepper, Other, Why and To atone each save at once', async () => {
    const { user } = await aldoAsGm({ favoured: false, since: 0 });
    const popUp = await openPopUp(user);
    const card = within(popUp);
    await user.click(card.getByRole('button', { name: '−1 to attack' }));
    await waitFor(() => expect(row().rolls).toBe(1));
    expect(card.getByRole('button', { name: '−1 to attack' }).getAttribute('aria-pressed')).toBe('true');
    const stepper = card.getByRole('group', { name: 'Penalty to attack' });
    expect(within(stepper).getByText('−1')).toBeTruthy();
    await user.click(within(stepper).getByRole('button', { name: 'More Penalty to attack' }));
    await waitFor(() => expect(row().rolls).toBe(2));
    expect(within(stepper).getByText('−2')).toBeTruthy();

    await user.click(card.getByRole('button', { name: 'Other' }));
    await user.type(card.getByLabelText('Other penalty'), 'No lantern lights for him{Enter}');
    await waitFor(() => expect(row().other).toBe('No lantern lights for him'));

    await user.type(card.getByLabelText('Why'), 'Left the shrine burning.');
    await user.click(card.getByLabelText('To atone'));
    await waitFor(() => expect(row().why).toBe('Left the shrine burning.'));
    await user.type(card.getByLabelText('To atone'), 'Rekindle the shrine lamp.{Enter}');
    await waitFor(() => expect(row().atone).toBe('Rekindle the shrine lamp.'));
    expect(row().rolls).toBe(2);

    // The pick, which says the penalty as it stands, tapped again takes it off.
    await user.click(card.getByRole('button', { name: '−2 to attack' }));
    await waitFor(() => expect(row().rolls).toBeNull());
    expect(card.getByRole('button', { name: '−1 to attack' }).getAttribute('aria-pressed')).toBe('false');
    expect(card.queryByRole('group', { name: 'Penalty to attack' })).toBeNull();
  });

  it('4. Reduced spellcasting: a level a row, 0 withholds, Done closes, the row says so', async () => {
    const { user } = await aldoAsGm({ favoured: false, since: 0 });
    const popUp = await openPopUp(user);
    await user.click(within(popUp).getByRole('button', { name: 'Reduced spellcasting' }));
    const sheet = await screen.findByRole('dialog', { name: 'Reduced spellcasting' });
    const s = within(sheet);
    expect(s.getByText('Brother Aldo can pray for this many spells a day until the GM lifts the penalty.')).toBeTruthy();
    expect(s.getByText('normally 2 a day')).toBeTruthy();
    expect(s.getByText('normally 1 a day')).toBeTruthy();
    const level2 = s.getByRole('group', { name: 'Level 2 spells a day' });
    expect(within(level2).getByText('1')).toBeTruthy();
    await user.click(within(level2).getByRole('button', { name: 'Less Level 2 spells a day' }));
    await waitFor(() => expect(row().spells_a_day).toEqual([{ level: 2, count: 0 }]));
    expect(s.getByText('normally 1 a day, withheld')).toBeTruthy();
    await user.click(within(s.getByRole('group', { name: 'Level 1 spells a day' })).getByRole('button', { name: 'Less Level 1 spells a day' }));
    await waitFor(() => expect(row().spells_a_day).toEqual([{ level: 1, count: 1 }, { level: 2, count: 0 }]));
    await user.click(s.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reduced spellcasting' })).toBeNull());
    expect(within(popUp).getByRole('button', { name: /Level 1: 1 a day, level 2 spells withheld/ })).toBeTruthy();
    expect(within(popUp).getByRole('button', { name: 'Reduced spellcasting' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('5. Favoured back on clears the penalty, the counts and the words; off again starts empty; the log’s Undo brings them back', async () => {
    const { user, campaign, gm, gmUser } = await aldoAsGm({ favoured: false, since: 0, rolls: 1, spells_a_day: [{ level: 2, count: 0 }], other: 'No lantern lights for him', why: 'Left the shrine burning.', atone: 'Rekindle the shrine lamp.' });
    const popUp = await openPopUp(user);
    await user.click(favouredSwitch(popUp));
    await waitFor(() => expect(row().favoured).toBe(true));
    expect(within(popUp).queryByRole('group', { name: 'Penalty' })).toBeNull();
    expect(within(popUp).queryByLabelText('Why')).toBeNull();
    expect(row()).toMatchObject({ rolls: null, spells_a_day: [], other: null, why: null, atone: null });
    await user.click(favouredSwitch(popUp));
    await waitFor(() => expect(row().favoured).toBe(false));
    expect(within(popUp).queryByRole('group', { name: 'Penalty to attack' })).toBeNull();
    expect((within(popUp).getByLabelText('Why') as HTMLInputElement).value).toBe('');
    expect((within(popUp).getByLabelText('To atone') as HTMLInputElement).value).toBe('');
    expect(within(popUp).getByRole('button', { name: 'Reduced spellcasting' }).getAttribute('aria-pressed')).toBe('false');
    // The log's Undo of "favoured" puts the penalty and the words back (the undo of "off again" first).
    for (const nth of [0, 1]) {
      const line = [...world.tables.events].reverse().filter((e) => e.target_table === 'patron_standings' && !e.reverts_event_id && !world.tables.events.some((u) => u.reverts_event_id === e.id))[0]!;
      const undone = await runCommand(registry, world.db, gmUser, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm });
      expect(undone.ok, `undo ${nth + 1}`).toBe(true);
    }
    expect(row()).toMatchObject({ favoured: false, rolls: 1, spells_a_day: [{ level: 2, count: 0 }], other: 'No lantern lights for him', why: 'Left the shrine burning.', atone: 'Rekindle the shrine lamp.' });
  });

  it('6. the log’s Undo of a change gives the standing before it back', async () => {
    const { user, campaign, gm, gmUser } = await aldoAsGm({ favoured: false, since: 0, rolls: 1 });
    const popUp = await openPopUp(user);
    await user.click(within(within(popUp).getByRole('group', { name: 'Penalty to attack' })).getByRole('button', { name: 'More Penalty to attack' }));
    await waitFor(() => expect(row().rolls).toBe(2));
    const line = [...world.tables.events].reverse().find((e) => e.type === 'character.setPatronStanding' || e.table_name === 'patron_standings')!;
    const undone = await runCommand(registry, world.db, gmUser, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gm });
    expect(undone.ok).toBe(true);
    expect(row().rolls).toBe(1);
    expect(row().favoured).toBe(false);
  });

  it('7. a demon patron works the same way', async () => {
    const { user } = await aldoAsGm(null, 'The Ash Demon');
    const popUp = await openPopUp(user, 'The Ash Demon');
    await user.click(favouredSwitch(popUp));
    await waitFor(() => expect(row().favoured).toBe(false));
    await user.click(within(popUp).getByRole('button', { name: '−1 to attack' }));
    await waitFor(() => expect(row().rolls).toBe(1));
  });
});

describe('the form on the page (#2137; 104-F7, Q24)', () => {
  it.each(['Close', 'Escape'])('9. words still being typed are saved when the form closes by %s', async (way) => {
    const { user } = await aldoAsGm({ favoured: false, since: 0 });
    const popUp = await openPopUp(user);
    await user.type(within(popUp).getByLabelText('Why'), 'Left the shrine burning.');
    expect(row().why).toBeNull();
    // fireEvent moves no focus, as a finger's tap on an iPad.
    if (way === 'Close') fireEvent.click(within(popUp).getByRole('button', { name: 'Close' }));
    else fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Disfavoured' })).toBeNull());
    await waitFor(() => expect(row().why).toBe('Left the shrine burning.'));
  });

  it('10. the player finds no form, and the command and the bare call both refuse them', async () => {
    const before = { favoured: false, since: 0, rolls: 1, why: 'Left the shrine burning.' };
    const { gm, campaign } = await aldoAsGm(before);
    cleanup();
    forgetCampaignSetting();
    window.history.replaceState(null, '', '/');
    const sam = String(world.tables.actors[0]!.owner_id ?? world.tables.actors[0]!.owner_user_id);
    expect(sam).not.toBe(gm);
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Magic');
    await screen.findByRole('group', { name: 'Magic today' });
    const popUp = await openPopUp(user);
    const card = within(popUp);
    expect(card.getByText('Left the shrine burning.')).toBeTruthy();
    expect(card.getByText('−1 to attack.')).toBeTruthy();
    expect(card.queryByRole('switch')).toBeNull();
    expect(card.queryByRole('textbox')).toBeNull();
    expect(card.queryByRole('group')).toBeNull();
    expect(card.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Close']);
    const actor = String(world.tables.actors[0]!.id);
    const set = { favoured: true, rolls: null, spellsADay: [], other: null, why: null, atone: null };
    const said = await runCommand(registry, world.db, { id: sam, roles: { [campaign]: 'player' } } as CurrentUser, setPatronStanding, { character: { id: actor, campaignId: campaign }, ...set });
    expect(said.ok).toBe(false);
    const { error } = await world.db.rpc('set_patron_standing', { actor, favoured: true, rolls: null as unknown as number, spells_a_day: [], other: null as unknown as string, why: null as unknown as string, atone: null as unknown as string });
    expect(error).not.toBeNull();
    expect(row()).toMatchObject(before);
  });

  it('11. a penalty to attack changes no figure of the character', async () => {
    const { user } = await aldoAsGm({ favoured: false, since: 0 });
    const was = structuredClone([world.tables.actors, world.tables.character_play]);
    const popUp = await openPopUp(user);
    await user.click(within(popUp).getByRole('button', { name: '−1 to attack' }));
    await waitFor(() => expect(row().rolls).toBe(1));
    expect([world.tables.actors, world.tables.character_play]).toEqual(was);
  });
});

describe('the words (MP-6; 84-N2, 84-N3)', () => {
  it('8. a reduced level’s row and line; a level back at its normal count leaves the list', () => {
    expect(reducedWords([])).toBe('No level reduced');
    expect(reducedWords([{ level: 2, count: 0 }])).toBe('Level 2 spells withheld');
    expect(reducedWords([{ level: 2, count: 0 }, { level: 1, count: 1 }])).toBe('Level 1: 1 a day, level 2 spells withheld');
    expect(normallyLine(2, 2)).toBe('normally 2 a day');
    expect(normallyLine(1, 0)).toBe('normally 1 a day, withheld');
    expect(withLevel([{ level: 2, count: 0 }], 1, 1, 2)).toEqual([{ level: 1, count: 1 }, { level: 2, count: 0 }]);
    expect(withLevel([{ level: 1, count: 1 }], 1, 2, 2)).toEqual([]);
  });
});
