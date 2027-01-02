// @vitest-environment jsdom
// A guided character that the GM sent back opens on creation's review (#672; rulings creation-672 sb-1 to sb-6; page
// creation/18, 18-A1 to 18-C1), on the invented fixture pack scripts/fixtures/m5b-creation.fixture.json. The GM sends it
// back with the real command, so the log holds the line that the app reads. Every name is invented.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { editCharacter, reviewCharacter, type CharacterRef } from '../modules/characters/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const registry = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: registry.createAppRegistry() };
});

type User = ReturnType<typeof userEvent.setup>;
type Row = Record<string, unknown>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[] };

const pack = JSON.parse(fixture) as Record<string, Row[]>;
const SCORES = { MUS: 10, NIM: 10, GRT: 10, WIT: 10, LORE: 13, CHARM: 10 };
const APPROVED = [{ step: 'class', entryId: 'reed-witch', name: 'Reed Witch', requirement: 'LORE 14' }];

let world: FakeWorld;
let campaign: string;
let gm: CurrentUser;
let me: CurrentUser;
let tamId: string;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(() => {
  cleanup();
});

const tam = () => world.tables.actors.find((a) => a.id === tamId)!;
const refOfTam = () => ({ id: tamId, campaignId: campaign, ownerType: 'user' as const, ownerUserId: me.id, approval: tam().approval as CharacterRef['approval'], archived: false });

/** One command as this person, on their own device. */
async function as<Input, Target, Output>(who: CurrentUser, command: Command<Input, Target, Output>, input: Input) {
  world.signInAs(who.id);
  const done = await runCommand(createAppRegistry(), world.db, who, command, input);
  world.signInAs(me.id);
  if (!done.ok) throw new Error(done.message);
}

/** Tam the Reed Witch, with two first spells of their own beside the given one, waiting for the GM. */
function fenWorld({ settings = {}, creation = {} }: { settings?: Row; creation?: Row } = {}) {
  const gmId = world.addPerson('priya@lantern.example', 'Priya');
  const meId = world.addPerson('wren@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  gm = { id: gmId, roles: { [campaign]: 'gm' } };
  me = { id: meId, roles: { [campaign]: 'player' } };
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gmId, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Row) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  const kinds = { rulesSet: 'rulesSets', race: 'races', class: 'classes', spell: 'spells', spellList: 'spellLists', table: 'tables', item: 'items' };
  // The Reed Witch's first spells: one given, two of the player's own, no roll.
  const plain = (data: Row) => (data.id === 'reed-witch' ? { ...data, spellcasting: { listId: 'witch-list', type: 'book', firstSpells: { choose: 2, given: ['glimmer'] } } } : data);
  for (const [kind, key] of Object.entries(kinds)) for (const data of pack[key]!) entry(kind, plain(data));
  entry('hook', { id: 'by-level', name: 'By level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['attack', 'saves'] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const layout = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => !['background', 'omen', 'languages', 'hp', 'alignment'].includes(f.key));
  layout.forEach((f, order) =>
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, created_at: '2026-10-18T12:00:00Z' }),
  );
  tamId = world.addCharacter(campaign, 'Tam', { ownerId: meId, approval: 'pending' });
  world.addMember(campaign, meId, 'player');
  Object.assign(tam(), {
    level: 1,
    hp_current: 3,
    hp_max: 3,
    backstory: 'Born on the ferry.',
    race_ref: 'bog-folk',
    classes: [{ classRef: 'reed-witch', level: 1, xp: 0 }],
    fields: { ...SCORES, motto: 'Still water', saveMire: 11, attack: 20, hark: 6, movement: '30' },
    edited_fields: ['motto'],
    spell_book: ['glimmer', 'reed-whisper', 'mire-grip'],
    creation: { method: null, rolled: SCORES, scores: SCORES, startingMoney: 40, moneyRecorded: 40, spentBase: 0, gearDone: true, specialApprovals: APPROVED, ...creation },
  });
}

const sendBack = (sections: string[], note = 'Your second spell, please.') => as(gm, reviewCharacter, { character: refOfTam(), decision: 'rejected', note, sections });

async function openTam(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Open Tam' }));
  await screen.findByRole('button', { name: 'Send to the GM' });
  return user;
}

const note = () => screen.getByRole('complementary', { name: 'Note from your GM' });
const foot = () => screen.getByRole('status', { name: 'Step status' }).textContent ?? '';
const card = (title: string) => screen.getByRole('button', { name: `Change ${title}` }).closest('.creation-review__part')!;
const marked = (title: string) => card(title).classList.contains('creation-review__part--flagged');
const send = (user: User) => user.click(screen.getByRole('button', { name: 'Send to the GM' }));
/** Who they are, opened by Change: another backstory, then the way back to the review. */
async function changeBackstory(user: User, words: string) {
  await user.click(screen.getByRole('button', { name: 'Change Who they are' }));
  await user.type(await screen.findByLabelText('Backstory (optional)'), words);
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('button', { name: 'Send to the GM' });
}

describe('a character that the GM sent back opens on creation’s review (#672)', () => {
  // Purpose (#672, the fault): the player reaches First spells again, as in a draft; what they pick there is saved.
  it('First spells has its Change, the step opens with the spells as picked, and another pick is saved', async () => {
    fenWorld();
    await sendBack([]);
    const user = await openTam();
    await user.click(screen.getByRole('button', { name: 'Change First spells' }));
    await screen.findByRole('heading', { name: 'First spells' });
    const pick = (name: string) => screen.getByRole('checkbox', { name: `Pick ${name}` });
    expect(pick('Mire grip').getAttribute('aria-checked')).toBe('true');
    await user.click(pick('Mire grip'));
    await user.click(pick('Damp wick'));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('button', { name: 'Send to the GM' });
    expect(tam().spell_book).toEqual(['glimmer', 'reed-whisper', 'damp-wick']);
    expect(tam().approval).toBe('rejected');
  });

  // Purpose (sb-2): the GM's note, with who sent it and when, stands on the review and on each step opened from it.
  it('the GM’s note stands on the review and on a step', async () => {
    fenWorld();
    await sendBack(['story']);
    const user = await openTam();
    expect(within(note()).getByText('Your second spell, please.')).toBeTruthy();
    await waitFor(() => expect(note().textContent).toContain('Priya, your GM, today'));
    await user.click(screen.getByRole('button', { name: 'Change First spells' }));
    await screen.findByRole('heading', { name: 'First spells' });
    expect(within(note()).getByText('Your second spell, please.')).toBeTruthy();
    expect(screen.getAllByRole('complementary', { name: 'Note from your GM' })).toHaveLength(1);
  });

  // Purpose (sb-1, sb-6): the foot counts the marked cards, and has Back and Send, never Start over or Save and leave.
  it('marks the card that holds the ticked section, counts it, and has no Start over and no Save and leave', async () => {
    fenWorld();
    await sendBack(['story']);
    await openTam();
    expect(marked('Who they are')).toBe(true);
    expect(card('Who they are').textContent).toContain('Your GM asks for a change here');
    expect(marked('First spells')).toBe(false);
    expect(foot()).toBe('1 part marked');
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save and leave' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Back' }).length).toBeGreaterThan(0);
  });

  // Purpose (sb-5): with the marked part as it was, Send says what is left; Fix opens its step; Resend anyway sends it.
  it('Send names a marked part that did not change; Fix opens its step, Resend anyway sends it', async () => {
    fenWorld();
    await sendBack(['story']);
    const user = await openTam();
    await send(user);
    const asked = () => within(screen.getByRole('dialog', { name: '1 thing still to do' }));
    expect(asked().getByText('Backstory: your GM asks for a change.')).toBeTruthy();
    expect(asked().getByRole('button', { name: 'Fix Who they are' }).className).toBe('button-primary');
    expect(asked().getByRole('button', { name: 'Resend anyway' }).className).toBe('button-secondary');
    await user.click(asked().getByRole('button', { name: 'Fix Who they are' }));
    await screen.findByLabelText('Backstory (optional)');
    await user.click(screen.getAllByRole('button', { name: 'Back to review' }).at(-1)!);
    await user.click(await screen.findByRole('button', { name: 'Send to the GM' }));
    await user.click(asked().getByRole('button', { name: 'Resend anyway' }));
    await waitFor(() => expect(tam().approval).toBe('pending'));
  });

  // Purpose (sb-3, sb-6): a changed part keeps its mark, also after Back and another visit, but is no longer asked about:
  // the send goes at once, says "again", and is a resend in the Log.
  it('a changed part stays marked; after Back and a new visit Send goes at once, as a resend', async () => {
    fenWorld();
    await sendBack(['story']);
    let user = await openTam();
    await changeBackstory(user, ' The songs came from Aunt Rill.');
    expect(marked('Who they are')).toBe(true);
    await user.click(screen.getAllByRole('button', { name: 'Back' }).at(-1)!);
    await screen.findByRole('button', { name: 'Open Tam' });
    expect(tam()).toMatchObject({ approval: 'rejected', backstory: 'Born on the ferry. The songs came from Aunt Rill.' });
    cleanup();
    forgetCampaignSetting();
    user = await openTam();
    expect(marked('Who they are')).toBe(true);
    await send(user);
    expect(await screen.findByText('Sent Tam to your GM again.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(tam().approval).toBe('pending');
    const types = world.tables.events.filter((e) => e.target_id === tamId).map((e) => e.type);
    expect(types.at(-1)).toBe('character.resubmit');
    expect(types).not.toContain('character.send');
  });

  // Purpose: a change taken back again is no change: the pop-up still asks.
  it('a part changed and put back as it was is still to do', async () => {
    fenWorld();
    await sendBack(['story']);
    await as(me, editCharacter, { character: refOfTam(), changes: { backstory: 'Another tale.' } });
    await as(me, editCharacter, { character: refOfTam(), changes: { backstory: 'Born on the ferry.' } });
    const user = await openTam();
    await send(user);
    expect(await screen.findByRole('dialog', { name: '1 thing still to do' })).toBeTruthy();
  });

  // Purpose: a resend keeps what the GM already approved, and everything that nobody changed.
  it('a resend keeps the special approval, the hit points, the spells, the fields and the creation record', async () => {
    fenWorld();
    await sendBack([]);
    const before = structuredClone(tam());
    const user = await openTam();
    await send(user);
    await waitFor(() => expect(tam().approval).toBe('pending'));
    for (const key of ['hp_max', 'hp_current', 'level', 'classes', 'race_ref', 'fields', 'edited_fields', 'spell_book', 'backstory', 'creation']) expect(tam()[key], key).toEqual(before[key]);
    expect((tam().creation as Row).specialApprovals).toEqual(APPROVED);
  });

  // Purpose (sb-4): the special approval's card stands first, under the note.
  it('the special approval’s card stands before the step cards', async () => {
    fenWorld();
    await sendBack([]);
    await openTam();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings[0]).toMatch(/special approval/i);
  });

  // Purpose: a figure is the one of the level the GM asks for, a figure changed by hand stays, and the hit points are
  // asked again on Who they are; without them it can still go.
  it('the GM asks for another level: the rules’ figures follow, and the hit points are still to do', async () => {
    fenWorld({ settings: { hpRequired: true } });
    await as(gm, reviewCharacter, { character: refOfTam(), decision: 'level', level: 3 });
    const user = await openTam();
    expect(within(note()).getByText('Your GM asks for level 3.')).toBeTruthy();
    await send(user);
    const asked = within(await screen.findByRole('dialog', { name: '1 thing still to do' }));
    expect(asked.getByText('Hit points: the GM asked you to roll again.')).toBeTruthy();
    await user.click(asked.getByRole('button', { name: 'Resend anyway' }));
    await waitFor(() => expect(tam()).toMatchObject({ approval: 'pending', level: 3, fields: { saveMire: 10, motto: 'Still water' } }));
  });

  // Purpose: a Freeform character has no steps to change, so it stays on the page with the GM's own sections.
  it('a Freeform character stays on the older page', async () => {
    fenWorld({ creation: { freeform: true } });
    await sendBack(['story']);
    await openTam();
    expect(screen.getByRole('button', { name: 'Change Backstory' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Change First spells' })).toBeNull();
  });
});
