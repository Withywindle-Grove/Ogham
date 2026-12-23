// @vitest-environment jsdom
// "Who slipped?" (#1912; docs/specs/scene-build.md, SB4, story 17; page 97, 97-G33, approved 2026-12-21): the whole GM
// page on the stand-in database, from the tap on a rule's box. Invented places, people and words only (hard rule 2).
// In plain words:
//   * the title and the button's words are the rule's; the group's characters, hirelings and animals can be picked;
//   * one tap takes the hit points and puts the condition on, once; the toast's Undo and the log's take all of it back;
//   * a rule with nothing to apply logs who it caught, and the button says so;
//   * nobody picked, a refusal, a place read ahead and between expeditions each say why;
//   * the rule's own words are one tap away, and the picks are kept.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { latestChange, undoChange } from '../core/undo.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { noCaller } from '../testing/noCaller.ts';
import { TEST_UNITS } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampaignLog } from './campaignLog.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { GmPlacePage, NOT_HERE, NOT_UNDER_WAY } from './GmPlacePage.tsx';
import { SceneWaitingProvider } from './sceneWaiting.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;
const ids: Record<string, string> = {};

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  forgetCampaignSetting();
  for (const [name, kind] of [['Mutt', 'animal'], ['Tam', 'hireling'], ['Wren', 'pc'], ['Ash', 'pc']] as const) {
    ids[name] = world.addCharacter(campaign, name, { ownerId: sam, approval: 'approved' });
    Object.assign(world.tables.actors.find((a) => a.id === ids[name])!, { kind, hp_current: 9, hp_max: 9 });
  }
});
afterEach(cleanup);

const HITS = { ask: 'Who slipped?', done: 'in the water', condition: 'soaked', damage: true };
const RULE = { id: 'slick-planks', name: 'Slick planks', text: 'Anyone who runs saves or falls in.' };
const rowOf = (name: string) => world.tables.actors.find((a) => a.id === ids[name])!;
const statuses = () => world.tables.character_statuses.filter((s) => !s.undone).map((s) => [Object.keys(ids).find((n) => ids[n] === s.actor_id), s.name]);
const hits = () => world.tables.rule_hits.filter((h) => !h.undone);

/** The GM's page at the jetty, whose rule has these `hits`; `between`: no expedition under way. */
async function atTheJetty(ruleHits: unknown = HITS, { between = false, condition = {} as Record<string, unknown> } = {}) {
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, overrides: {}, priority: 1 });
  const entry = (kind: string, id: string, name: string, more: Record<string, unknown>) => {
    const data = { id, name, ...more };
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name, data });
    return data;
  };
  const place = (id: string, name: string, key: string) =>
    entry('location', id, name, { type: 'location', key, parentId: 'long-weir', rules: [{ ...RULE, ...(ruleHits ? { hits: ruleHits } : {}) }], gm: { text: { blocks: [{ title: RULE.name, box: [{ p: 'Wet boards.' }], tap: { rule: RULE.id } }] } } });
  entry('location', 'long-weir', 'The Long Weir', { type: 'area' });
  const jetty = place('jetty', 'The Jetty', '1');
  place('sluice', 'The Sluice', '2');
  entry('condition', 'soaked', 'Soaked', { notes: 'Wet through', ...condition });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: 'jetty', name: 'The Jetty', data: jetty } });
  if (!moved.ok) throw new Error(moved.message);
  const row = (await loadGroupPlaces(world.db, campaign, trip))!.get(1)!;
  render(
    <ToastHost>
      <CampaignLog db={world.db} user={gm()} campaignId={campaign}>
        <SceneWaitingProvider>
          <GmPlacePage db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={between ? null : trip} group={1} groupLabel={null} row={row} checks={[]} recent={[]} units={TEST_UNITS} callerNow={noCaller} onChanged={() => undefined} />
        </SceneWaitingProvider>
      </CampaignLog>
    </ToastHost>,
  );
  return userEvent.setup();
}

const box = () => screen.findByRole('button', { name: 'Open the rule: Slick planks' });
const sheet = async (name = 'Who slipped?') => within(await screen.findByRole('dialog', { name }));
/** The sheet open, its people read. */
async function opened(user: ReturnType<typeof userEvent.setup>, name?: string) {
  await user.click(await box());
  const at = await sheet(name);
  await at.findByRole('button', { name: 'Ash' });
  return at;
}

describe('a tap on a rule’s box', () => {
  // Purpose (97-G33): the rule's own question is the title; the whole group can be picked, characters first, then the
  // hireling and the animal; the button names who is picked, in the rule's words.
  it('asks the rule’s question of everyone in the group', async () => {
    const user = await atTheJetty();
    const at = await opened(user);
    expect(within(at.getByRole('list')).getAllByRole('button').map((b) => b.textContent)).toEqual(['AAsh', 'WWren', 'TTam', 'MMutt']);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    expect(at.getByRole('button', { name: 'Ash' }).getAttribute('aria-pressed')).toBe('true');
    expect(at.getByRole('button', { name: 'Ash is in the water' })).toBeTruthy();
    await user.click(at.getByRole('button', { name: 'Mutt' }));
    expect(at.getByRole('button', { name: 'Ash and Mutt are in the water' })).toBeTruthy();
    await user.click(at.getByRole('button', { name: 'Ash' }));
    expect(at.getByRole('button', { name: 'Mutt is in the water' })).toBeTruthy();
  });

  // Purpose: one tap, even a double one, is one hit: the hit points stepped for each, and the condition on each; the
  // toast's Undo takes all of it back.
  it('applies the rule once to everyone picked, and the toast’s Undo takes it back', async () => {
    const user = await atTheJetty();
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'Tam' }));
    await user.click(at.getByRole('button', { name: 'More hit points Ash loses' }));
    await user.click(at.getByRole('button', { name: 'More hit points Ash loses' }));
    await user.dblClick(at.getByRole('button', { name: 'Ash and Tam are in the water' }));
    expect(await screen.findByText('Ash and Tam are in the water.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.tables.rule_hits).toHaveLength(1);
    expect(world.tables.rule_hits[0]).toMatchObject({ rule_id: 'slick-planks', entry_id: 'jetty', group_number: 1 });
    expect([rowOf('Ash').hp_current, rowOf('Tam').hp_current, rowOf('Wren').hp_current]).toEqual([7, 9, 9]);
    expect(statuses().sort()).toEqual([['Ash', 'Soaked'], ['Tam', 'Soaked']]);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(hits()).toHaveLength(0));
    expect(rowOf('Ash').hp_current).toBe(9);
    expect(statuses()).toEqual([]);
  });

  // Purpose: the log's own Undo of the same tap ends in the same state as the toast's.
  it('is taken back whole from the log too', async () => {
    const user = await atTheJetty();
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'More hit points Ash loses' }));
    await user.click(at.getByRole('button', { name: 'Ash is in the water' }));
    await waitFor(() => expect(rowOf('Ash').hp_current).toBe(8));
    const eventId = await latestChange(world.db, campaign, 'rule.hit', gmId, { table: 'rule_hits', id: String(world.tables.rule_hits[0]!.id) });
    const undone = await runCommand(registry, world.db, gm(), undoChange, { campaignId: campaign, eventId: String(eventId), authorUserId: gmId });
    expect(undone.ok).toBe(true);
    expect([hits().length, rowOf('Ash').hp_current, statuses()]).toEqual([0, 9, []]);
  });

  // Purpose: with no `hits` the title is the rule's name, no hit points are asked for, and the button says it only logs.
  it('logs who it caught where the rule has nothing to apply', async () => {
    const user = await atTheJetty(null);
    const at = await opened(user, 'Slick planks');
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'Wren' }));
    expect(at.queryByRole('group', { name: /hit points/ })).toBeNull();
    await user.click(at.getByRole('button', { name: 'Log Ash and Wren' }));
    expect(await screen.findByText('Logged Ash and Wren.')).toBeTruthy();
    expect([hits().length, rowOf('Ash').hp_current, statuses()]).toEqual([1, 9, []]);
  });

  // Purpose: a condition no attached pack has is not put on, and the button doesn't say it was: it logs, and the toast says why.
  it('says when the packs lack the rule’s condition', async () => {
    const user = await atTheJetty({ ...HITS, damage: false, condition: 'frozen' });
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'Log Ash' }));
    expect(await screen.findByText(/Its condition isn’t in your packs/)).toBeTruthy();
    expect([hits().length, statuses()]).toEqual([1, []]);
  });

  // Purpose: a length the pack sets goes on with the condition; one that needs a roll is asked for, Back keeps the picks,
  // and nothing is written before its Add.
  it('asks for a length that needs a roll, then puts the condition on with it', async () => {
    const user = await atTheJetty({ ...HITS, damage: false }, { condition: { duration: { formula: '1d4', unit: 'turn' } } });
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'Ash is in the water' }));
    const ask = await sheet('Soaked on Ash');
    expect(world.tables.rule_hits).toHaveLength(0);
    await user.click(ask.getByRole('button', { name: 'Back' }));
    await user.click((await sheet()).getByRole('button', { name: 'Ash is in the water' }));
    const again = await sheet('Soaked on Ash');
    await user.click(again.getByRole('button', { name: 'More Roll 1d4' }));
    await user.click(again.getByRole('button', { name: 'Add Soaked' }));
    await waitFor(() => expect(statuses()).toEqual([['Ash', 'Soaked']]));
    // Two turns, of ten minutes each.
    expect(world.tables.character_statuses[0]).toMatchObject({ total_seconds: 1200 });
  });

  // Purpose (#1954): a condition that lasts until a rest goes on with that end, and the toast has no warning, only what happened.
  it('puts on a condition that a rest will end, with no warning', async () => {
    const user = await atTheJetty({ ...HITS, damage: false }, { condition: { duration: { value: 1, unit: 'rest' } } });
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'Ash is in the water' }));
    expect(await screen.findByText('Ash is in the water.')).toBeTruthy();
    expect(screen.queryByText(/rest/)).toBeNull();
    expect(statuses()).toEqual([['Ash', 'Soaked']]);
    expect(world.tables.character_statuses[0]).toMatchObject({ until_rest: true, ends_at: null });
  });

  // Purpose (#1954; hard rule 5): a length until a rest that the pack keeps from players, either way it can say so, is not
  // on the row they read, and the toast tells the GM to take the condition off.
  it.each([{ gmOnly: ['duration'] }, { durationHidden: true }])('keeps a secret length until a rest off the row, and says so: %o', async (secret) => {
    const user = await atTheJetty({ ...HITS, damage: false }, { condition: { duration: { value: 1, unit: 'rest' }, ...secret } });
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'Ash is in the water' }));
    expect(await screen.findByText('Soaked won’t end at a rest by itself. Take it off then.')).toBeTruthy();
    expect(world.tables.character_statuses.map((s) => [s.name, s.until_rest])).toEqual([['Soaked', false]]);
  });

  // Purpose (#1954): an animal has no rest of its own, so the toast names the animal, and not the character beside it.
  it('tells the GM which animal a rest won’t help', async () => {
    const user = await atTheJetty({ ...HITS, damage: false }, { condition: { duration: { value: 1, unit: 'rest' } } });
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'Mutt' }));
    await user.click(at.getByRole('button', { name: 'Ash and Mutt are in the water' }));
    expect(await screen.findByText('Soaked won’t end on Mutt at a rest. Take it off then.')).toBeTruthy();
  });
});

describe('a tap that can’t act', () => {
  // Purpose (hard rule 10): the button with nobody picked says why, and writes nothing.
  it('says why with nobody picked', async () => {
    const user = await atTheJetty();
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'In the water' }));
    expect(await screen.findByText('Nobody is picked.')).toBeTruthy();
    expect(world.tables.rule_hits).toHaveLength(0);
  });

  // Purpose: a refused hit says the database's words, and the sheet keeps the picks for another try.
  it('says why when the hit is refused, with the picks kept', async () => {
    const user = await atTheJetty();
    rowOf('Ash').hp_current = null;
    rowOf('Ash').hp_max = null;
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'More hit points Ash loses' }));
    await user.click(at.getByRole('button', { name: 'Ash is in the water' }));
    expect(await screen.findByText('Ash has no hit points written down. Write them down first, or take 0.')).toBeTruthy();
    expect(at.getByRole('button', { name: 'Ash', hidden: true }).getAttribute('aria-pressed')).toBe('true');
    expect([hits().length, statuses()]).toEqual([0, []]);
  });

  // Purpose: who is in the party can't be read: the sheet says so, and Try again reads them.
  it('says a failed read, and Try again reads the party', async () => {
    const user = await atTheJetty();
    await box();
    world.failTable('party_group_members', 'offline');
    await user.click(await box());
    const at = await sheet();
    expect(await at.findByText('The party couldn’t load.')).toBeTruthy();
    world.failTable('party_group_members', null);
    await user.click(at.getByRole('button', { name: 'Try again' }));
    expect(await at.findByRole('button', { name: 'Ash' })).toBeTruthy();
  });

  // Purpose: between expeditions the box says why, as a danger box does, and opens nothing.
  it('between expeditions says why', async () => {
    const user = await atTheJetty(HITS, { between: true });
    await user.click(await box());
    expect(await screen.findByText(NOT_UNDER_WAY.title)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Who slipped?' })).toBeNull();
  });

  // Purpose: at a place read ahead the party isn't there, so its rule catches nobody.
  it('at a place read ahead says that the party isn’t there', async () => {
    const user = await atTheJetty();
    await user.click(await screen.findByRole('button', { name: /The Long Weir/ }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /The Sluice/ }));
    const ahead = await screen.findByRole('region', { name: 'Reading ahead: 2. The Sluice' });
    await user.click(await within(ahead).findByRole('button', { name: 'Open the rule: Slick planks' }));
    expect(await screen.findByText(NOT_HERE.title)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Who slipped?' })).toBeNull();
  });
});

describe('the open book beside the ✕', () => {
  // Purpose: the rule's own words are one tap away, and closing them comes back to the sheet as it was.
  it('opens the rule’s words over the sheet, and the picks stay', async () => {
    const user = await atTheJetty();
    const at = await opened(user);
    await user.click(at.getByRole('button', { name: 'Ash' }));
    await user.click(at.getByRole('button', { name: 'Slick planks rule' }));
    const rule = await sheet('Slick planks');
    expect(rule.getByText('Anyone who runs saves or falls in.')).toBeTruthy();
    await user.click(rule.getByRole('button', { name: 'Got it' }));
    expect((await sheet()).getByRole('button', { name: 'Ash is in the water' })).toBeTruthy();
  });
});
