// @vitest-environment jsdom
// Adjust scores and Who they are with the book's own words (#2500; std-40; the pictures approved on 2026-12-29). The pack
// goes through the real import and attach commands on the fake database (which mirrors the database's read rule), then a
// player of the campaign walks to the step: so a mark that did not reach a player would fail here. Invented content only
// (hard rule 2).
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
import { ADJUST_PANEL, LEANING_PANEL } from '../testing/stepWordsPack.ts';
import { CreationLeave, PickRow } from '../ui/creation.tsx';
import { GuidedInstruction, HelpWords } from '../ui/parts.tsx';
import { StepWords } from '../ui/StepWords.tsx';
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

type Person = ReturnType<typeof userEvent.setup>;
const tap = async (user: Person, name: string | RegExp) => user.click(await screen.findByRole('button', { name }));
const step = (title: string) => screen.findByRole('heading', { level: 1, name: title });

/** Adjust scores, as a player of a campaign whose pack holds these panels (and these changes to its rules). */
async function toAdjust(panels: readonly Record<string, unknown>[], klass = 'Lantern Warden', rules: Record<string, unknown> = {}): Promise<Person> {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaignId = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaignId, me, 'player');
  world.signInAs(gm);
  const by: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
  const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(createAppRegistry(), world.db, by, command, input);
  const read = readPackJson(JSON.stringify({ ...fixture, rulesSets: fixture.rulesSets.map((r, i) => (i === 0 ? { ...r, ...rules, gmReference: panels } : r)) }));
  if (!read.ok) throw new Error(read.message);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);
  Object.assign(world.tables.campaign_packs[0]!, { option_choices: { 'creation-path': 'calling-only' } });
  world.tables.field_definitions.push({ id: 'field-leaning', campaign_id: campaignId, applies_to: 'pc', key: 'alignment', label: 'Leaning', type: 'list', choices: ['Lantern', 'Reed', 'Mire'], field_group: 'Who they are', sort_order: 1, show_on_card: false, hidden: false, fill: null, required: false, from_list: null, created_at: '2026-12-29T12:00:00Z' });
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await tap(user, /The Ash Barrows/);
  await tap(user, 'Create your character');
  await tap(user, /^Guided/);
  for (const [name, value] of [['Muscle', '12'], ['Nimbleness', '10'], ['Grit', '13'], ['Wit', '10'], ['Lore', '13'], ['Charm', '10']] as const) {
    const input = await screen.findByLabelText(name);
    await user.clear(input);
    await user.type(input, value);
  }
  await tap(user, 'Next');
  await user.click(await screen.findByRole('checkbox', { name: `Pick ${klass}` }));
  await step('Adjust scores');
  return user;
}

async function toWho(...from: Parameters<typeof toAdjust>): Promise<Person> {
  const user = await toAdjust(...from);
  await tap(user, 'Next');
  await step('Who they are');
  return user;
}

const rulesTiles = () => within(screen.getByRole('list', { name: 'Rules' })).getAllByRole('button');
const dialog = (name: string) => screen.findByRole('dialog', { name });
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

describe("Adjust scores with the book's words", () => {
  // Purpose: the book's rule stands in one tile, not on the page; its whole text opens from it, points included,
  // with no button but the ✕. The app's own line on the rule and the list of scores no class trades go.
  it("opens the book's rule from one tile, and says nothing of it on the page", async () => {
    const user = await toAdjust([ADJUST_PANEL], 'Reed Witch', { abilityAdjustment: { ...fixture.rulesSets[0]!.abilityAdjustment, lowerable: ['WIT'] } });
    expect(rulesTiles().map((b) => b.textContent)).toEqual(['Trade One Score for Another']);
    expect(document.body.textContent).not.toMatch(/Your prime is|as rolled in these rules|better at their calling/);
    await user.click(rulesTiles()[0]!);
    const rule = await dialog('Trade One Score for Another');
    expect(rule.textContent).toContain('For each 2 points taken away, 1 point is given.');
    expect(within(rule).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Only a prime score is raised.', 'No score is taken under 7.', 'A Lantern Warden never trades Grit.']);
    expect(within(rule).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Close']);
  });

  // Purpose: Help me choose keeps the experience table only, and not the rule's note a second time.
  it('keeps only the experience table in Help me choose', async () => {
    const user = await toAdjust([ADJUST_PANEL]);
    await tap(user, 'Help me choose');
    const help = await screen.findByRole('dialog');
    expect(within(help).getByRole('table')).toBeTruthy();
    expect(help.textContent).not.toContain("Lower a score that isn't your prime");
  });

  // Purpose: a score this class alone may not lower is still named, one and two of them in good grammar; a class with no
  // rule of its own has no line.
  it('names only the scores this class alone keeps', async () => {
    await toAdjust([ADJUST_PANEL]);
    expect(screen.getByText('Grit stays as rolled in these rules, so it isn’t shown here')).toBeTruthy();
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    forgetAllKept();
    await toAdjust([ADJUST_PANEL], 'Lantern Warden', { abilityAdjustment: { ...fixture.rulesSets[0]!.abilityAdjustment, classExceptions: [{ classId: 'lantern-warden', cannotLower: ['GRT', 'NIM'] }] } });
    expect(screen.getByText('Nimbleness and Grit stay as rolled in these rules, so they aren’t shown here')).toBeTruthy();
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    forgetAllKept();
    await toAdjust([ADJUST_PANEL], 'Reed Witch');
    expect(document.body.textContent).not.toContain('as rolled in these rules');
  });

  // Purpose: with no marked words a player may read (none in the pack, or a panel of the GM alone) the step is as before.
  it.each([
    ['no such panel', []],
    ['a panel of the GM alone', [{ ...ADJUST_PANEL, gmOnly: true }]],
  ])('stays as it is with %s', async (_, panels) => {
    await toAdjust(panels);
    expect(screen.queryByRole('list', { name: 'Rules' })).toBeNull();
    expect(document.body.textContent).toContain('Your prime is Muscle');
    expect(screen.getByText('Grit stays as rolled in these rules, so it isn’t shown here')).toBeTruthy();
  });
});

// Purpose: bold and italics print wherever creation prints a pack's words (Help me choose, a step's line, a tile's lines, an
// entry's), where the words that arrive hold them; a mark is never printed as letters.
describe('bold and italics in the words of creation', () => {
  const marked = 'Pick [[mark:b|one]] way, [[mark:i|not]] two.';
  it.each([
    ['Help me choose', <HelpWords key="a" help={marked} blurbs={[]} />],
    ['a choice in Help me choose', <HelpWords key="b" help={null} blurbs={[{ name: 'Reed', blurb: marked }]} />],
    ["a step's line", <GuidedInstruction key="c">{marked}</GuidedInstruction>],
    ["a tile's line", <PickRow key="d" name="Reed" blurb={marked} picked={false} onPick={() => undefined} />],
    ["a book's words", <StepWords key="e" text={{ blocks: [{ kind: 'p', text: marked }] }} />],
  ])('prints them in %s', (_, words) => {
    const { container } = render(<CreationLeave onLeave={() => undefined}>{words}</CreationLeave>);
    expect([...container.querySelectorAll('b, i')].map((el) => [el.tagName, el.textContent])).toEqual([['B', 'one'], ['I', 'not']]);
    expect(container.textContent).toContain('Pick one way, not two.');
  });
});

const leanings = () => screen.getByRole('group', { name: 'Leaning' });
const tileOf = (name: string) => within(leanings()).getByRole('button', { name });
const pickOf = (name: string) => within(leanings()).getByRole('checkbox', { name: `Pick ${name}` });

describe("the alignments with the book's words", () => {
  // Purpose: the chapter's heading and opening line stand on the page; each alignment is a tile with
  // its name and Pick only; the other rules are tiles; the app's own lines go.
  it('draws the opening line, a tile for each alignment and a tile for each other rule', async () => {
    await toWho([LEANING_PANEL]);
    const words = document.querySelector('.pick-group__words')!;
    expect(words.textContent).toBe('Everybody in the fens leans one of three ways when the lights go out. A player picks one of them for a new marsher.');
    for (const name of ['Lantern', 'Reed', 'Mire']) {
      const row = tileOf(name).closest('.pick-row')!;
      expect(tileOf(name).textContent).toBe(name);
      expect(tileOf(name).getAttribute('aria-haspopup')).toBe('dialog');
      expect(row.querySelector('.pick-row__blurb, .pick-row__words, .pick-row__body svg')).toBeNull();
    }
    expect(rulesTiles().map((b) => b.textContent)).toEqual(['Telling Your Leaning', 'Living by Your Leaning']);
    expect(leanings().textContent).not.toMatch(/Only you and your GM|Which way your character leans/);
  });

  // Purpose: Pick on the tile picks and opens nothing; the tile opens and picks nothing; Pick in the pop-up picks and closes.
  it('picks by Pick, opens by the tile, and picks from the pop-up', async () => {
    const user = await toWho([LEANING_PANEL]);
    await user.click(pickOf('Reed'));
    expect(pickOf('Reed').getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(tileOf('Lantern'));
    const open = await dialog('Lantern');
    expect(pickOf('Lantern').getAttribute('aria-checked')).toBe('false');
    expect(open.textContent).toContain('Lanternwise: Those who lean to the lantern keep it lit for everyone, also for those who would not do the same.');
    expect(open.textContent).not.toMatch(/About|Only you and your GM/);
    await user.click(within(open).getByRole('button', { name: 'Pick Lantern' }));
    await closed();
    expect(pickOf('Lantern').getAttribute('aria-checked')).toBe('true');
    expect(pickOf('Reed').getAttribute('aria-checked')).toBe('false');
  });

  // Purpose: the keyboard reaches the tile and its Pick one after the other, and each does its own thing.
  it('has the tile and its Pick as two stops of the keyboard', async () => {
    const user = await toWho([LEANING_PANEL]);
    tileOf('Mire').focus();
    await user.keyboard('{Enter}');
    expect((await dialog('Mire')).textContent).toContain('Mirewise: Those who lean to the mire let the dark in');
    await user.keyboard('{Escape}');
    await closed();
    await waitFor(() => expect(document.activeElement).toBe(tileOf('Mire')));
    await user.tab();
    expect(document.activeElement).toBe(pickOf('Mire'));
    await user.keyboard(' ');
    expect(pickOf('Mire').getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: an alignment the class may not take stays under its fold with the reason and no Pick; its tile opens the
  // reason, then the book's words on it, and offers to ask the GM, which picks it.
  it('refuses an alignment the class may not take, with the reason and the words', async () => {
    const user = await toWho([LEANING_PANEL], 'Marsh Chaplain');
    await user.click(screen.getByText("1 more needs the GM's approval"));
    expect(screen.getByText('Not open to marsh chaplain')).toBeTruthy();
    expect(within(leanings()).queryByRole('checkbox', { name: 'Pick Mire' })).toBeNull();
    await user.click(within(leanings()).getByRole('button', { name: /^Mire/ }));
    const open = await dialog('Mire');
    expect(open.textContent).toMatch(/Not open to marsh chaplain.*A marsh chaplain can't be Mire\..*Mirewise: Those who lean to the mire/);
    await user.click(within(open).getByRole('button', { name: 'Ask the GM to allow it' }));
    await closed();
    expect(pickOf('Mire').getAttribute('aria-checked')).toBe('true');
  });

  // Purpose: a chapter with no rule beside the alignments keeps the line on who sees one, which nothing else then says.
  it('keeps the line on who sees an alignment when the chapter has no other rule', async () => {
    await toWho([{ ...LEANING_PANEL, entries: LEANING_PANEL.entries.slice(0, 3) }]);
    expect(within(leanings()).getByText('Only you and your GM see it.')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Rules' })).toBeNull();
  });

  // Purpose: with no marked words the group is as before: the setting's line, each alignment's own line, and its ⓘ.
  it('stays as it is with no marks', async () => {
    await toWho([]);
    expect(document.querySelector('.pick-group__words, .rules-tiles, .pick-group--book')).toBeNull();
    expect(leanings().textContent).toMatch(/Which way your character leans.*Only you and your GM see it\./);
    expect(leanings().textContent).toContain('Bends with the wind.');
    expect(leanings().querySelectorAll('.pick-row__body svg')).toHaveLength(3);
  });
});
