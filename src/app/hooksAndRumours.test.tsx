// @vitest-environment jsdom
// The GM's Hooks and rumours sheet (scene-build SB13; #1685; page 97, frames 97-G41 to 97-G44, approved 2026-12-21),
// clicked through on the stand-in database; and its words as pure rules. Invented content only.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { setPlace } from '../modules/expedition/placePlay.ts';
import { sendHook, type Adventure } from '../modules/library/callsToAdventure.ts';
import { readRumourTable, rumoursPlaceId } from '../modules/library/rumours.ts';
import { endHook } from '../modules/library/sentHooks.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { Root } from './App.tsx';
import { createAppRegistry } from './commandRegistry.ts';
import { HooksAndRumours } from './HooksAndRumours.tsx';
import { givenLines, numbered, tableRow, type PackPlaceId } from './hooksAndRumours.ts';

const units: TimeUnits = { turn: 600, hour: 3600, day: 86400 };
let world: FakeWorld;
let gmId: string;
let tamId: string;
let campaign: string;
let wren: string;
const onClose = vi.fn();
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } });

const SAID = [
  { min: 1, max: 1, result: 'A drowned bell rings under the bar.', truth: 'false' },
  { min: 2, max: 3, result: 'The clerk was paid to look away.', truth: 'true' },
  { min: 4, max: 4, result: 'The ferryman’s boat is cursed.', truth: 'partial' },
  { min: 5, max: 6, result: 'Eels in the well.' },
];

const pack = (id: string, name: string, priority: number, kind = 'adventure') => {
  world.tables.packs.push({ id, owner_user_id: gmId, campaign_id: null, name, kind, version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: `cp-${id}`, campaign_id: campaign, pack_id: id, option_choices: {}, priority });
};
const entry = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
  world.tables.library_entries.push({ id: `entry-${packId}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: data as never });

/** The Reed Marches: two hooks and a rumours table heard at Reedmouth. The Lantern Barrow: one table heard anywhere. */
function adventures() {
  pack('weirs', 'The Reed Marches', 1);
  entry('weirs', 'adventureHook', 'manifest', 'The harbour office wants a manifest', {
    text: 'Bring the manifest back.\n\nAsk nobody why.',
    pays: '40 marks',
    suits: 'Someone who can read.',
    giver: { name: 'Old Sedge', role: 'harbour clerk', place: '' },
    order: 0,
  });
  entry('weirs', 'adventureHook', 'lamps', 'The guild wants its lamps', { text: 'Three lamps are gone.', pays: '', giver: null, order: 1 });
  entry('weirs', 'location', 'reedmouth', 'Reedmouth', { key: '1' });
  entry('weirs', 'table', 'talk', 'What they say in Reedmouth', {
    uses: ['world.rumours'],
    die: 'd6',
    description: 'Roll 1d6 + the hearer’s Wit modifier.',
    rows: SAID.map((row) => ({ ...row, givenAt: 'reedmouth', note: 'The GM’s own note.' })),
  });
  pack('barrow', 'The Lantern Barrow', 2);
  entry('barrow', 'table', 'talk', 'Barrow talk', { uses: ['world.rumours'], die: 'd6', rows: SAID });
}

beforeEach(() => {
  onClose.mockReset();
  world = createFakeDb();
  gmId = world.addPerson('priya@weirs.example', 'Priya');
  tamId = world.addPerson('tam@weirs.example', 'Tam');
  campaign = world.addCampaign('The Eel Weirs', gmId);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: tamId });
  world.addMember(campaign, tamId, 'player', wren);
  world.signInAs(gmId);
});
afterEach(cleanup);

/** The sheet, with the party at a place of a pack, or at none. */
const show = (at?: PackPlaceId | null) =>
  render(
    <ToastHost>
      <HooksAndRumours db={world.db} user={gm()} campaignId={campaign} units={units} at={at} onClose={onClose} />
    </ToastHost>,
  );
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const tap = async (name: string | RegExp) => userEvent.click(await button(name));
const openTable = async () => {
  show();
  await tap('Reedmouth, What they say in Reedmouth');
};
const openHooks = async () => {
  show();
  await tap('The Reed Marches');
};
/** Holds every send of a hook on its way until `let`; `asked` counts them. */
function holdSend() {
  const real = world.db.rpc.bind(world.db) as unknown as (name: string, args: unknown) => PromiseLike<unknown> & { setHeader?: (key: string, value: string) => unknown };
  let open = () => {};
  const gate = new Promise<void>((settle) => (open = settle));
  let asked = 0;
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    const request = real(name, args);
    if (name !== 'send_hook') return request;
    asked += 1;
    const held = {
      setHeader: (key: string, value: string) => (request.setHeader?.(key, value), held),
      abortSignal: () => held,
      then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => gate.then(() => request).then(done, fail),
    };
    return held;
  }) as never);
  return { let: () => open(), asked: () => asked };
}
/** Holds the answer of every read of the ended hooks asked from now until `rest`; `let` gives those held, as they stood when asked. */
function holdReads() {
  const real = world.db.from.bind(world.db) as (table: string) => object;
  let open = () => {};
  const gate = new Promise<void>((settle) => (open = settle));
  let holding = true;
  let held = 0;
  const hold = (query: object): object =>
    new Proxy(query, {
      get(on, key) {
        const value = Reflect.get(on, key) as unknown;
        if (typeof value !== 'function') return value;
        if (key !== 'then') return (...args: unknown[]) => hold(value.apply(on, args) as object);
        return (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => {
          held += 1;
          const answer = new Promise((settle, refuse) => void value.call(on, settle, refuse));
          return gate.then(() => answer).then(done, fail);
        };
      },
    });
  vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (holding && table === 'hook_send_ends' ? hold(real(table)) : real(table))) as never);
  return { rest: () => (holding = false), let: () => open(), held: () => held };
}
/** Lets what has already been answered run to its end, so that a "nothing moved" is looked at after it. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 0)));
/** The log's Undo on the newest line of this command, as LogView runs it. */
const undoFromLog = (type: string) => {
  const line = world.tables.events.filter((e) => e.type === type).at(-1)!;
  return runCommand(createAppRegistry(), world.db, gm(), undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: gmId });
};

describe('the list (97-G41)', () => {
  // Purpose: each adventure with hooks is a row by its name, then each rumours table by the place it is heard at with
  // the table's name under it; a table heard at no one place has its own name over its adventure's. No title repeats
  // the row that opened the sheet (#1745), and the sheet keeps its spoken name.
  it('lists the adventures with hooks, then the rumours by place', async () => {
    adventures();
    show();
    await button('The Reed Marches');
    const sheet = screen.getByRole('dialog', { name: 'Hooks and rumours' });
    expect(within(sheet).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Adventure hooks', 'Rumours']);
    expect(within(sheet).getByRole('button', { name: 'Reedmouth, What they say in Reedmouth' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Barrow talk, The Lantern Barrow' })).toBeTruthy();
    // The Lantern Barrow has no hooks, so it has no row of its own.
    expect(within(sheet).queryByRole('button', { name: 'The Lantern Barrow' })).toBeNull();
  });

  // Purpose (#2087): the setting rules' hooks and rumours stand in a section of their own below the adventures', folded
  // under its heading while the party is at no place of theirs; opened, they are told as an adventure's are, and the
  // section is still open on the way back.
  it('lists the setting rules below the adventures, and tells a rumour of theirs', async () => {
    adventures();
    pack('fen', 'The Fen Country', 0, 'setting');
    entry('fen', 'adventureHook', 'ferry', 'The ferry has stopped', { text: 'Nobody has crossed for a week.', pays: '', giver: null, order: 0 });
    entry('fen', 'table', 'fen-talk', 'Fen talk', { uses: ['world.rumours'], die: 'd6', rows: SAID });
    show();
    const fold = await button('Setting rules');
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('button', { name: 'The Fen Country' })).toBeNull();
    await userEvent.click(fold);
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    await button('The Fen Country');
    const sheet = screen.getByRole('dialog', { name: 'Hooks and rumours' });
    expect(within(sheet).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Adventure hooks', 'Rumours', 'Setting rules']);
    const rows = [...sheet.querySelectorAll('[data-row]')].map((row) => row.querySelector('button')!.getAttribute('aria-label'));
    expect(rows).toEqual(['The Reed Marches', 'Reedmouth, What they say in Reedmouth', 'Barrow talk, The Lantern Barrow', 'The Fen Country', 'Fen talk, The Fen Country']);
    await tap('Fen talk, The Fen Country');
    await tap(/^2 to 3: The clerk was paid/);
    await tap('Tell the party');
    expect(await button(/^2 to 3: The clerk was paid.*Heard by the party, Day 1\.$/)).toBeTruthy();
    expect(world.tables.hook_sends[0]).toMatchObject({ pack_id: 'fen', kind: 'rumour', name: 'A rumour', body: 'The clerk was paid to look away.' });
    await tap('Back to Hooks and rumours');
    expect((await button('Setting rules')).getAttribute('aria-expanded')).toBe('true');
  });

  // Purpose (#2087; Francis, 23 Dec 2026): a section starts open where the party is at a place with a hook or a rumour of
  // its packs: the place itself, one it sits in, or one directly inside it. A hook's place is where it is given, else
  // where its giver is, by the pack's words or the person's own entry; a rumour's is its row's. The GM can fold it.
  it.each([
    ['the place a rumour is heard at', 'sluice', true],
    ['a room of that place', 'sluice-cellar', true],
    ['the town that place is directly inside', 'eelmarket', true],
    ['the region two levels above it', 'low-fen', false],
    ['the town of a place whose parent the pack keeps for the GM', 'stonebridge', true],
    ['where a hook is given, not where its giver is', 'jetty', true],
    ['where that hook’s giver is', 'sedge-house', false],
    ['where a hook is given, not where the giver the pack names in words is', 'market', true],
    ['where that hook’s giver in words is', 'mill', false],
    ['where a giver the pack names in words is', 'weir', true],
    ['where a giver with an entry of their own is', 'chapel', true],
    ['a place with nothing of its own', 'bare-hill', false],
    ['a place the pack no longer has', 'gone', false],
    ['no place', null, false],
  ])('starts the setting rules open or folded by where the party is: %s', async (_where, entryId, open) => {
    adventures();
    pack('fen', 'The Fen Country', 0, 'setting');
    const parents: Record<string, string> = { sluice: 'eelmarket', 'sluice-cellar': 'sluice', eelmarket: 'low-fen' };
    for (const id of ['sluice', 'sluice-cellar', 'eelmarket', 'low-fen', 'stonebridge', 'den', 'jetty', 'sedge-house', 'market', 'mill', 'weir', 'chapel', 'bare-hill']) entry('fen', 'location', id, id, parents[id] ? { parentId: parents[id] } : {});
    world.tables.library_entry_secrets.push({ id: 'entry-fen-den', pack_id: 'fen', data: { gmOnly: ['parentId'], parentId: 'stonebridge' } });
    entry('fen', 'npc', 'sedge', 'Widow Sedge', { locationId: 'sedge-house' });
    entry('fen', 'npc', 'moss', 'Brother Moss', { locationId: 'chapel' });
    entry('fen', 'adventureHook', 'ferry', 'The ferry has stopped', { text: 'Nobody has crossed.', pays: '', giverNpcId: 'sedge', givenAt: 'jetty', giver: { name: 'Widow Sedge', role: '', place: '' }, order: 0 });
    entry('fen', 'adventureHook', 'flour', 'Grit in the flour', { text: 'Somebody salts the mill.', pays: '', givenAt: 'market', giver: { name: 'The miller', role: '', place: 'The mill', placeId: 'mill' }, order: 1 });
    entry('fen', 'adventureHook', 'eels', 'No eels', { text: 'The traps are empty.', pays: '', giver: { name: 'The eel wife', role: '', place: 'The weir', placeId: 'weir' }, order: 2 });
    entry('fen', 'adventureHook', 'bell', 'The chapel bell', { text: 'It rings alone.', pays: '', giverNpcId: 'moss', giver: { name: 'Brother Moss', role: '', place: '' }, order: 3 });
    entry('fen', 'table', 'fen-talk', 'Fen talk', { uses: ['world.rumours'], die: 'd6', rows: SAID.map((row, n) => ({ ...row, ...([{}, { givenAt: 'sluice' }, { givenAt: 'den' }][n] ?? {}) })) });
    show(entryId === null ? null : { packId: 'fen', entryId });
    const fold = await button('Setting rules');
    expect(fold.getAttribute('aria-expanded')).toBe(String(open));
    expect(screen.queryAllByRole('button', { name: 'Fen talk, The Fen Country' })).toHaveLength(open ? 1 : 0);
    await userEvent.click(fold);
    expect(screen.queryAllByRole('button', { name: 'Fen talk, The Fen Country' })).toHaveLength(open ? 0 : 1);
  });

  // Purpose: with no adventure in the campaign, the setting rules' section stands first, its heading beside the ✕, and
  // is open wherever the party is.
  it('lists the setting rules alone', async () => {
    pack('fen', 'The Fen Country', 0, 'setting');
    entry('fen', 'table', 'fen-talk', 'Fen talk', { uses: ['world.rumours'], die: 'd6', rows: SAID });
    show();
    await button('Fen talk, The Fen Country');
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Setting rules']);
    expect(screen.queryByRole('button', { name: 'Setting rules' })).toBeNull();
  });

  // Purpose: with no pack that has hooks or rumours, the sheet says so in words.
  it('says so when there is nothing to tell', async () => {
    show();
    expect(await screen.findByText('This campaign has no hooks and no rumours.')).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  // Purpose: a read that fails is said in words, never shown as "nothing here"; Try again reads it once more.
  it('says a failed read, and Try again reads it', async () => {
    adventures();
    world.failTable('hook_sends', 'offline');
    show();
    expect(await screen.findByText(/Couldn’t read the hooks and rumours/)).toBeTruthy();
    expect(screen.queryByText(/has no hooks/)).toBeNull();
    world.failTable('hook_sends', null);
    await tap('Try again');
    expect(await button('The Reed Marches')).toBeTruthy();
  });
});

describe("an adventure's hooks (97-G42)", () => {
  // Purpose: each hook has its number, and under its name who it was given to and on which day, or "Not given"; the way
  // back and Escape both go to the list, and the focus stands on the row it was opened from.
  it('says given or not given, and goes back to the row it came from', async () => {
    adventures();
    await openHooks();
    expect(screen.getByRole('dialog', { name: 'The Reed Marches' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'The Reed Marches' })).toBeNull();
    expect(await button('1. The harbour office wants a manifest, Not given')).toBeTruthy();
    await tap('Back to Hooks and rumours');
    const row = await button('The Reed Marches');
    await waitFor(() => expect(document.activeElement).toBe(row));
    await userEvent.click(row);
    await button(/^2\. The guild wants its lamps/);
    await userEvent.keyboard('{Escape}');
    expect(await button('The Reed Marches')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  // Purpose: "Tell the party" is chosen at first; the send carries the book's words and pay, never the "may suit" line;
  // no toast (92-7): the row says who has it, and the focus is on it. The log's Undo takes it back.
  it("tells a hook to the party; the row says so; the log's Undo takes it back", async () => {
    adventures();
    await openHooks();
    await tap(/^1\. The harbour office/);
    const who = screen.getByRole('dialog', { name: 'Who hears it?' });
    expect(within(who).getByText('Ask nobody why.')).toBeTruthy();
    expect(within(who).getByText('Someone who can read.')).toBeTruthy();
    expect(within(who).getByText(/Old Sedge, harbour clerk/)).toBeTruthy();
    expect(within(who).getByRole('radio', { name: 'The party' }).getAttribute('aria-checked')).toBe('true');
    await userEvent.click(within(who).getByRole('button', { name: 'Tell the party' }));
    const row = await button('1. The harbour office wants a manifest, Given to the party, Day 1');
    await waitFor(() => expect(document.activeElement).toBe(row));
    const [sent] = world.tables.hook_sends;
    expect(sent).toMatchObject({ actor_id: null, pays: '40 marks', body: 'Bring the manifest back.\n\nAsk nobody why.' });
    expect(JSON.stringify(sent)).not.toContain('Someone who can read');
    expect(document.querySelector('.toast')).toBeNull();

    expect(await undoFromLog('hook.send')).toMatchObject({ ok: true });
    cleanup();
    await openHooks();
    expect(await button('1. The harbour office wants a manifest, Not given')).toBeTruthy();
  });

  // Purpose: a hook told to one character names them on the button and on the row; a second send to the same one is
  // refused in words and writes nothing, and the sheet stays open on the choice.
  it('tells one character, and refuses a second send in words', async () => {
    adventures();
    await openHooks();
    await tap(/^2\. The guild/);
    await userEvent.click(screen.getByRole('radio', { name: 'Wren' }));
    await tap('Tell Wren');
    await tap('2. The guild wants its lamps, Given to Wren, Day 1');
    expect(world.tables.hook_sends[0]).toMatchObject({ actor_id: wren });
    await userEvent.click(screen.getByRole('radio', { name: 'Wren' }));
    await tap('Tell Wren');
    expect(await screen.findByText("It wasn't sent again: Wren already has it. Nothing changed.")).toBeTruthy();
    expect(world.tables.hook_sends).toHaveLength(1);
    expect(screen.getByRole('radio', { name: 'Wren', hidden: true })).toBeTruthy();
  });

  // Purpose: two taps on Tell while the first is on its way ask the database once.
  it('sends once on a double tap', async () => {
    adventures();
    const sending = holdSend();
    await openHooks();
    await tap(/^2\. The guild/);
    await userEvent.dblClick(await button('Tell the party'));
    sending.let();
    await button(/^2\. The guild.*Given to the party/);
    expect(sending.asked()).toBe(1);
  });

  // Purpose: "Who hears it?" stays open, its button busy, until the new read is in: the GM never comes back to a row that
  // still reads "Not given".
  it('goes back only when the row can say who has it', async () => {
    adventures();
    await openHooks();
    await tap(/^2\. The guild/);
    const reads = holdReads();
    await tap('Tell the party');
    await waitFor(() => expect(reads.held()).toBeGreaterThan(0));
    await settle();
    expect(world.tables.hook_sends).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Tell the party' }).getAttribute('aria-busy')).toBe('true');
    reads.let();
    expect(await button('2. The guild wants its lamps, Given to the party, Day 1')).toBeTruthy();
  });

  // Purpose: an answer that comes back after the GM has left the step and opened one again leaves the open one alone;
  // the list says who has the hook as they come back to it.
  it('a late answer does not shut the step the GM has gone on to', async () => {
    adventures();
    const sending = holdSend();
    await openHooks();
    await tap(/^2\. The guild/);
    await tap('Tell the party');
    await tap('Close');
    await tap(/^2\. The guild/);
    sending.let();
    // The words that only the read after the telling can bring.
    expect(await screen.findByText('Given to the party')).toBeTruthy();
    await settle();
    expect(screen.getByRole('dialog', { name: 'Who hears it?' })).toBeTruthy();
    await tap('Close');
    expect(await button('2. The guild wants its lamps, Given to the party, Day 1')).toBeTruthy();
  });

  // Purpose: when the read after a telling fails, the sheet says so and keeps what it had, and Try again brings the row
  // up to date: a row that still reads "Not given" is never left without a word.
  it('says when what changed could not be read, and Try again reads it', async () => {
    adventures();
    await openHooks();
    await tap(/^2\. The guild/);
    const sending = holdSend();
    await tap('Tell the party');
    world.failTable('hook_sends', 'offline');
    sending.let();
    expect(await screen.findByText(/Couldn’t read what changed here/)).toBeTruthy();
    expect(await button('2. The guild wants its lamps, Not given')).toBeTruthy();
    world.failTable('hook_sends', null);
    await tap('Try again');
    expect(await button('2. The guild wants its lamps, Given to the party, Day 1')).toBeTruthy();
    expect(screen.queryByText(/Couldn’t read what changed here/)).toBeNull();
  });

  // Purpose: the GM ends a send of a hook (scn-16, #1728): the row says "ended"; the toast's Undo opens it again, and
  // the log's Undo does the same.
  it("ends a hook; the toast's Undo and the log's Undo each take the end back", async () => {
    adventures();
    await openHooks();
    await tap(/^2\. The guild/);
    await tap('Tell the party');
    await tap(/^2\. The guild.*Given to the party/);
    await tap('End it for the party');
    expect(await screen.findByText('Ended')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'End it for the party' })).toBeNull();
    // The button that held the focus has gone: the focus stays in the sheet, on the list it stood in.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('list', { name: 'Who has it already' })));
    await tap('Undo');
    expect(await button('End it for the party')).toBeTruthy();
    expect(world.tables.hook_send_ends.map((e) => e.undone)).toEqual([true]);

    await tap('End it for the party');
    await screen.findByText('Ended');
    await tap('Close');
    expect(await button('2. The guild wants its lamps, Given to the party, Day 1, ended')).toBeTruthy();
    expect(await undoFromLog('hook.end')).toMatchObject({ ok: true });
    expect(world.tables.hook_send_ends.map((e) => e.undone)).toEqual([true, true]);
  });

  // Purpose: End stays busy until the row reads "Ended", so a second tap in between asks nothing more and is not told
  // that the hook has ended already.
  it('ends once on a second tap before the row has changed', async () => {
    adventures();
    await openHooks();
    await tap(/^2\. The guild/);
    await tap('Tell the party');
    await tap(/^2\. The guild.*Given to the party/);
    const reads = holdReads();
    await tap('End it for the party');
    await waitFor(() => expect(reads.held()).toBeGreaterThan(0));
    await tap('End it for the party');
    await settle();
    expect(screen.queryByText(/has already ended/)).toBeNull();
    reads.let();
    expect(await screen.findByText('Ended')).toBeTruthy();
    expect(world.tables.hook_send_ends).toHaveLength(1);
  });

  // Purpose: an end the database refuses (ended meanwhile on another device) is said in its own words, which stay when the
  // row reads "Ended" and its End has gone.
  it('says why a hook could not be ended', async () => {
    adventures();
    await openHooks();
    await tap(/^2\. The guild/);
    await tap('Tell the party');
    await tap(/^2\. The guild.*Given to the party/);
    await button('End it for the party');
    world.tables.hook_send_ends.push({ id: 'end-elsewhere', campaign_id: campaign, send_id: world.tables.hook_sends[0]!.id, undone: false, created_at: '', updated_at: '' });
    await tap('End it for the party');
    expect(await screen.findByText(/has already ended\. Nothing changed\./)).toBeTruthy();
    await screen.findByText('Ended');
    // Any later change of the page makes a pop-up whose button has gone shut itself (ButtonTip).
    const later = document.body.appendChild(document.createElement('i'));
    await settle();
    later.remove();
    expect(screen.getByText(/has already ended\. Nothing changed\./)).toBeTruthy();
  });

  // Purpose: a hook with no words the players can read is refused before it is sent, with where to mend it.
  it('refuses a hook with no words', async () => {
    adventures();
    entry('weirs', 'adventureHook', 'blank', 'A blank call', { text: '', pays: '', giver: null, order: 2 });
    await openHooks();
    await tap(/^3\. A blank call/);
    await tap('Tell the party');
    expect(await screen.findByText(/no words the players can read/)).toBeTruthy();
    expect(world.tables.hook_sends).toHaveLength(0);
  });

  // Purpose: the reasons are tried in order, the first one said: a hook already sent whose name is now too long and whose
  // words are gone is "already has it"; one never sent with the same faults is refused for its name, not for its words.
  it('says the first reason that holds: sent already, then its name, then its words', async () => {
    adventures();
    const tooLong = 'A bell '.repeat(40);
    entry('weirs', 'adventureHook', 'blank', tooLong, { text: '', pays: '', giver: null, order: 2 });
    await openHooks();
    await tap(/^2\. The guild/);
    await tap('Tell the party');
    await button(/^2\. The guild.*Given to the party/);
    cleanup();
    const lamps = world.tables.library_entries.find((e) => e.id === 'entry-weirs-lamps')!;
    Object.assign(lamps, { name: tooLong, data: { text: '', pays: '', giver: null, order: 1 } });
    await openHooks();
    await tap(/^2\. .*Given to the party/);
    await tap('Tell the party');
    expect(await screen.findByText(/the party already has it/)).toBeTruthy();
    await userEvent.keyboard('{Escape}');
    await tap('Close');
    await tap(/^3\. /);
    await tap('Tell the party');
    expect(await screen.findByText(/name is at most 200 characters/)).toBeTruthy();
    expect(world.tables.hook_sends).toHaveLength(1);
  });
});

describe('a rumours table (97-G43)', () => {
  // Purpose: the roll line in the book's words, then every row with its numbers, its truth as one letter to look at and
  // a word to hear, and its words; a row with no truth says none; the GM's own note on a row is not shown.
  it('shows the roll line, and each row with its truth', async () => {
    adventures();
    await openTable();
    const sheet = screen.getByRole('dialog', { name: 'What they say in Reedmouth' });
    expect(sheet.textContent).toContain('Roll 1d6 + the hearer’s Wit modifier. Tap the row.');
    expect(within(sheet).getByRole('button', { name: '1: A drowned bell rings under the bar. False.' }).textContent).toBe('1FA drowned bell rings under the bar.');
    expect(within(sheet).getByRole('button', { name: '2 to 3: The clerk was paid to look away. True.' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: '4: The ferryman’s boat is cursed. Partly true.' })).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: '5 to 6: Eels in the well.' })).toBeTruthy();
    expect(sheet.textContent).not.toContain('own note');
  });

  // Purpose: "Who hears it?" shows the words and the truth, marked as the GM's alone; telling gives the words alone (hard
  // rule 5); then the row has its tick and says who heard it, with the focus on it; the log's Undo takes the tick away.
  it("tells a rumour without its truth; the row gets its tick; the log's Undo takes it back", async () => {
    adventures();
    await openTable();
    await tap(/^1: A drowned bell/);
    const who = screen.getByRole('dialog', { name: 'Who hears it?' });
    expect(within(who).getByText(/\(False\)/).textContent).toBe('Only you see this: (False)');
    await userEvent.click(within(who).getByRole('button', { name: 'Tell the party' }));
    const row = await button('1: A drowned bell rings under the bar. False. Heard by the party, Day 1.');
    expect(row.querySelector('.rumours__heard svg')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(row));
    expect(world.tables.hook_sends[0]).toMatchObject({ kind: 'rumour', name: 'A rumour', body: 'A drowned bell rings under the bar.', actor_id: null });
    expect(JSON.stringify(world.tables.hook_sends[0]).toLowerCase()).not.toMatch(/truth|"false"|what they say|own note/);
    expect(document.querySelector('.toast')).toBeNull();

    expect(await undoFromLog('rumour.give')).toMatchObject({ ok: true });
    cleanup();
    await openTable();
    expect((await button('1: A drowned bell rings under the bar. False.')).querySelector('.rumours__heard svg')).toBeNull();
  });

  // Purpose: the ✕ of "Who hears it?" goes back to the table and tells nobody; the table's own ✕ closes the sheet. A
  // rumour already heard says by whom and has no End (only a hook ends).
  it('closes back to the table, and a heard rumour has no End', async () => {
    adventures();
    await openTable();
    await tap(/^2 to 3:/);
    await userEvent.click(screen.getByRole('radio', { name: 'Wren' }));
    await tap('Tell Wren');
    await tap(/^2 to 3:.*Heard by Wren, Day 1\.$/);
    expect(await screen.findByText('Heard by Wren')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^End it/ })).toBeNull();
    await tap('Close');
    await button(/^1: A drowned bell/);
    expect(world.tables.hook_sends).toHaveLength(1);
    await tap('Close');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Purpose: two adventures' tables with the same id stay apart: a rumour told from one has no tick in the other.
  it('keeps two tables with one id apart', async () => {
    adventures();
    await openTable();
    await tap(/^1:/);
    await tap('Tell the party');
    await button(/^1:.*Heard by the party/);
    await tap('Back to Hooks and rumours');
    await tap('Barrow talk, The Lantern Barrow');
    expect(await button('1: A drowned bell rings under the bar. False.')).toBeTruthy();
  });
});

describe('in the Scene (SB2, the ⋯ menu)', () => {
  const openScene = async (who: string) => {
    world.signInAs(who);
    render(<Root db={world.db} />);
    await tap(/The Eel Weirs/);
    await openTab(userEvent.setup(), 'Scene');
  };

  // Purpose: the GM's ⋯ has "Hooks and rumours", which opens the sheet; a hook told from outside it
  // reaches the open sheet as the log's version moves, with no tap here; ✕ closes it.
  it('opens from the ⋯ menu, and follows the log', async () => {
    adventures();
    await openScene(gmId);
    await tap('Time options');
    await userEvent.click(await screen.findByText('Hooks and rumours'));
    await tap('The Reed Marches');
    await button('2. The guild wants its lamps, Not given');
    const sent = await runCommand(createAppRegistry(), world.db, gm(), sendHook, { campaignId: campaign, packId: 'weirs', hookId: 'lamps', actorId: null, body: 'Three lamps are gone.', pays: '' });
    expect(sent).toMatchObject({ ok: true });
    expect(await button('2. The guild wants its lamps, Given to the party, Day 1')).toBeTruthy();
    await tap('Close');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose (#2087): the Scene tells the sheet where the party is, also between expeditions, when it is where the last one
  // left it (a town's rumours are told there): the setting rules' section is open in both.
  it.each(['under way', 'ended'])('opens the setting rules where the party is, its expedition %s', async (state) => {
    adventures();
    pack('fen', 'The Fen Country', 0, 'setting');
    entry('fen', 'location', 'eelmarket', 'Eelmarket', { type: 'location', settlement: {} });
    entry('fen', 'table', 'fen-talk', 'Fen talk', { uses: ['world.rumours'], die: 'd6', rows: SAID.map((row) => ({ ...row, givenAt: 'eelmarket' })) });
    world.signInAs(gmId);
    const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'dungeon' });
    const trip = started.data as unknown as { id: string; version: number };
    const registry = createAppRegistry();
    expect(await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'fen', packEntryId: 'eelmarket', name: 'Eelmarket', data: { type: 'location' } } })).toMatchObject({ ok: true });
    if (state === 'ended') {
      const now = world.tables.expeditions.find((e) => e.id === trip.id)!;
      expect((await world.db.rpc('end_expedition', { expedition: trip.id, seen_version: Number(now.version) })).error).toBeNull();
      expect(world.tables.expeditions.find((e) => e.id === trip.id)!.ended_at).not.toBeNull();
    }
    await openScene(gmId);
    await tap('Time options');
    await userEvent.click(await screen.findByText('Hooks and rumours'));
    expect((await button('Setting rules')).getAttribute('aria-expanded')).toBe('true');
    expect(await button('Eelmarket, Fen talk')).toBeTruthy();
  });

  // Purpose: two reads on their way at once, the older one in last: the sheet keeps what the newer one said.
  it('lets go of an older read that comes in after a newer one', async () => {
    adventures();
    await openScene(gmId);
    await tap('Time options');
    await userEvent.click(await screen.findByText('Hooks and rumours'));
    await tap('The Reed Marches');
    const registry = createAppRegistry();
    const reads = holdReads();
    const sent = await runCommand(registry, world.db, gm(), sendHook, { campaignId: campaign, packId: 'weirs', hookId: 'lamps', actorId: null, body: 'Three lamps are gone.', pays: '' });
    if (!sent.ok) throw new Error(sent.message);
    await waitFor(() => expect(reads.held()).toBeGreaterThan(0));
    reads.rest();
    const send = { id: world.tables.hook_sends[0]!.id, campaignId: campaign };
    expect(await runCommand(registry, world.db, gm(), endHook, { send })).toMatchObject({ ok: true });
    const ended = '2. The guild wants its lamps, Given to the party, Day 1, ended';
    await button(ended);
    reads.let();
    await settle();
    expect(screen.getByRole('button', { name: ended })).toBeTruthy();
  });

  // Purpose: the sheet is the GM's: a player's Scene has no row that opens it (hard rule 5: its reads are the GM's too).
  it('a player has no such row', async () => {
    adventures();
    await openScene(tamId);
    expect(await screen.findByRole('heading', { name: 'No session yet' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Time options' })).toBeNull();
    expect(screen.queryByText('Hooks and rumours')).toBeNull();
  });
});

describe('the words', () => {
  const hearers = [{ id: 'a', name: 'Wren', player: 'Tam' }];
  // Purpose: a hook sent more than once has a line for each; an ended one says so; a character no longer in play is
  // "a character", never an empty name.
  it('says each send on its own line', () => {
    const sends = [
      { id: 's1', actorId: null, clockSeconds: 0 },
      { id: 's2', actorId: 'a', clockSeconds: 86400 },
      { id: 's3', actorId: 'gone', clockSeconds: 0 },
    ];
    expect(givenLines(sends, { ended: new Set(['s2']), hearers }, units)).toEqual(['Given to the party, Day 1', 'Given to Wren, Day 2, ended', 'Given to a character, Day 1']);
    expect(givenLines([], { ended: new Set(), hearers }, units)).toEqual(['Not given']);
  });

  // Purpose: a hook the book numbers itself isn't numbered twice; a name that starts with a count is numbered.
  it('numbers a hook once', () => {
    expect(numbered('The lost lamp', 0)).toBe('1. The lost lamp');
    expect(numbered('3. The lost lamp', 0)).toBe('3. The lost lamp');
    expect(numbered('12 lamps are gone', 1)).toBe('2. 12 lamps are gone');
  });

  // Purpose: a table is heard at a place only when every row names that place; a place that could not be named (gone
  // from the pack) leaves the table under its own name.
  it('names the one place a table is heard at', () => {
    const read = (places: (string | undefined)[]) =>
      readRumourTable('p', 't', 'Talk', { uses: ['world.rumours'], rows: places.map((givenAt, n) => ({ min: n + 1, max: n + 1, result: 'Said.', givenAt })) })!;
    expect(rumoursPlaceId(read(['quay', 'quay']))).toBe('quay');
    expect(rumoursPlaceId(read(['quay', 'mill']))).toBeNull();
    expect(rumoursPlaceId(read(['quay', undefined]))).toBeNull();
    expect(rumoursPlaceId(read([undefined, undefined]))).toBeNull();
    const adventure: Adventure = { packId: 'p', kind: 'adventure', name: 'The Reed Marches', hooks: [], rumours: [] };
    expect(tableRow(read(['quay']), adventure, new Map([['p/quay', 'The Quay']]))).toEqual({ title: 'The Quay', under: 'Talk' });
    expect(tableRow(read(['quay']), adventure, new Map())).toEqual({ title: 'Talk', under: 'The Reed Marches' });
  });
});
