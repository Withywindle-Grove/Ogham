// @vitest-environment jsdom
// Creation's first step with the book's own words (#2492; std-40; the approved picture of 2026-12-29). The pack goes
// through the real import and attach commands on the fake database (which mirrors the database's read rule), then a player
// of the campaign opens the step: so a mark that did not reach a player would fail here. The database's own proof is
// supabase/tests/step-words.test.ts. Invented content only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { attachPack } from '../modules/library/campaignPacks.ts';
import { importPack } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { METHOD_PANEL } from '../testing/stepWordsPack.ts';
import { BookBlocks } from '../ui/BookBlocks.tsx';
import { CreationLeave, PickRow } from '../ui/creation.tsx';
import { RulesTile } from '../ui/RulesTile.tsx';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetAllKept } from './keptCreation.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry: make } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: make() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  forgetAllKept();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(cleanup);

/** The method step, as a player of a campaign whose GM imported the fixture's pack with this panel. */
async function openStep(panel: Record<string, unknown> | null, on: string[] = []) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaignId = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaignId, me, 'player');
  world.signInAs(gm);
  const user: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
  const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(createAppRegistry(), world.db, user, command, input);
  const read = readPackJson(JSON.stringify({ ...fixture, rulesSets: fixture.rulesSets.map((r, i) => (i === 0 && panel ? { ...r, gmReference: [panel] } : r)) }));
  if (!read.ok) throw new Error(read.message);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);
  Object.assign(world.tables.campaign_packs[0]!, { option_choices: { 'creation-path': 'players-choose', ...Object.fromEntries(on.map((id) => [id, 'on'])) } });
  world.signInAs(me);
  const person = userEvent.setup();
  render(<Root db={world.db} />);
  await person.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await person.click(await screen.findByRole('button', { name: 'Create your character' }));
  await person.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('checkbox', { name: 'Pick Kindred, then calling' });
  return person;
}

const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const tileOf = (method: string) => screen.getByRole('checkbox', { name: `Pick ${method}` }).closest('.pick-row') as HTMLElement;
const rulesTiles = () => within(screen.getByRole('list', { name: 'Rules' })).getAllByRole('button');

describe("the first step with the book's words", () => {
  // Purpose: the title and line are the book's, each method's tile holds its words whole and the app's own line
  // after them, and nothing of a tile opens: no ⓘ, no app's question, no app's line.
  it('draws the title, the line and each method in the words of the book', async () => {
    await openStep(METHOD_PANEL);
    expect(title()).toBe('Two Ways to Begin');
    expect(screen.queryByText('How do you want to build?')).toBeNull();
    const line = document.querySelector('.creation-step__intro')!;
    expect(line.textContent).toBe('A marsher is made in one of two ways: one for a table in a hurry, and one for a table that likes to linger over who somebody is.');
    const first = tileOf('Kindred, then calling');
    const words = first.querySelector('.pick-row__words')!;
    expect(words.textContent).toBe(
      'By this way a marsher is two things: the people they were born to, and the calling they took up. The player picks both, one after the other.' +
        'Kindred and Calling Apart' +
        'The player picks a kindred and a calling. A kindred gives its gifts whatever the calling is, so a bog-born warden and a stone-born warden are not the same warden.' +
        'A marsher of two callings may also be allowed.',
    );
    expect(words.nextElementSibling?.className).toBe('pick-row__lines');
    expect(words.nextElementSibling?.textContent).toMatch(/^about \d+ steps/);
    expect(first.textContent).not.toContain('p. 4');
    for (const tile of [first, tileOf('Calling as kindred')]) expect(within(tile).queryAllByRole('button')).toEqual([]);
    expect(document.body.textContent).not.toContain('The Making Room');
  });

  // Purpose: the book's bold and italics print on a tile and in a rule's pop-up, where the words that arrive hold them.
  it('prints bold and italics', async () => {
    const marked = { blocks: [{ kind: 'p' as const, text: 'A kindred [[mark:i|and]] a calling, or [[mark:b|two callings]].' }] };
    render(
      <CreationLeave onLeave={() => undefined}>
        <PickRow name="Kindred" words={marked} picked={false} onPick={() => undefined} />
        <RulesTile name="Which Way">
          <BookBlocks text={marked} />
        </RulesTile>
      </CreationLeave>,
    );
    const styles = (at: Element) => [...at.querySelectorAll('i, b')].map((el) => [el.tagName, el.textContent]);
    const both = [['I', 'and'], ['B', 'two callings']];
    expect(styles(document.querySelector('.pick-row__words')!)).toEqual(both);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Which Way' }));
    expect(styles(await screen.findByRole('dialog', { name: 'Which Way' }))).toEqual(both);
  });

  // Purpose: a tile is picked and taken off by its Pick, and its words stay.
  it('picks a method and takes it off', async () => {
    const user = await openStep(METHOD_PANEL);
    const pick = () => screen.getByRole('checkbox', { name: 'Pick Calling as kindred' });
    await user.click(pick());
    expect(pick().getAttribute('aria-checked')).toBe('true');
    expect(tileOf('Calling as kindred').textContent).toContain('one thing: the calling');
    await user.click(pick());
    expect(pick().getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: every other rule of the page is a tile that says it opens; its whole text comes in a pop-up under its name,
  // by a tap and by the keyboard, with no button but the ✕, and focus returns to the tile.
  it("opens a rule's whole text from its tile", async () => {
    const user = await openStep(METHOD_PANEL);
    expect(rulesTiles().map((b) => b.textContent)).toEqual(['Which Way to Take', 'For and Against']);
    for (const tile of rulesTiles()) {
      expect(tile.getAttribute('aria-haspopup')).toBe('dialog');
      expect(tile.querySelector('svg')).toBeNull();
    }
    await user.click(rulesTiles()[0]!);
    const which = await screen.findByRole('dialog', { name: 'Which Way to Take' });
    expect(which.textContent).toContain('The table picks one way, and all its marshers are made by it.');
    expect(which.textContent).toContain('Mixed tables. Both ways may sit at one table, where the GM says so.');
    expect(within(which).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Close']);
    await user.click(within(which).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    rulesTiles()[1]!.focus();
    await user.keyboard('{Enter}');
    const against = await screen.findByRole('dialog', { name: 'For and Against' });
    expect(within(against).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['The short way is quick, and asks little.', 'The long way gives more to choose from.']);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(rulesTiles()[1]));
  });

  // Purpose: the text of an optional rule is not on a player's page while the GM has the rule off (std-39), and is there
  // while it is on; one that names two rules waits for both.
  it('leaves out the text of an optional rule that is off', async () => {
    await openStep(METHOD_PANEL);
    expect(document.body.textContent).not.toMatch(/Two Callings at Once|Rules a Table May Add/);
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    await openStep(METHOD_PANEL, ['fen-two-bands']);
    expect(tileOf('Kindred, then calling').textContent).toContain('Two Callings at Once');
    expect(rulesTiles()).toHaveLength(2);
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    await openStep(METHOD_PANEL, ['fen-two-bands', 'fen-omens']);
    expect(rulesTiles().map((b) => b.textContent)).toContain('Rules a Table May Add');
  });

  // Purpose: with no marked words a player may read (none in the pack, or a panel of the GM alone) the step is as before.
  it.each([
    ['no such panel', null],
    ['a panel of the GM alone', { ...METHOD_PANEL, gmOnly: true }],
    ['a panel with no marks', { ...METHOD_PANEL, entries: METHOD_PANEL.entries.map(({ heading, text }) => ({ heading, text })) }],
  ])('stays as it is with %s', async (_, panel) => {
    await openStep(panel);
    expect(title()).toBe('How do you want to build?');
    expect(document.querySelector('.pick-row__words, .rules-tiles, .creation-step__intro')).toBeNull();
    expect(within(tileOf('Kindred, then calling')).getAllByRole('button').length).toBeGreaterThan(0);
  });
});
