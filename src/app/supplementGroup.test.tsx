// @vitest-environment jsdom
// A supplement's group on the Optional rules list (docs/specs/supplement-switches.md, C2, ticket #325; mockup
// december/56, frames 56-1, 56-3 and 56-6, approved 2026-11-30), in both places (sp-2): set-up step 3 and the Rules tab.
// Invented packs only: "The Reed Zine, issues 1 to 7" (`reed-zine`), written for "Fen Rules, Advanced" (`fen-rules`).
// What it checks:
//   * its name is a heading, with what it holds and "Written for" under it; on another setting, the warning, and
//     nothing blocked;
//   * the Optional rules kind is a fold, open on set-up and folded on the Rules tab; its three topics are folds, a topic
//     holding a choice open first; the timing once on the topic's line, a row that differs saying its own;
//   * a pick-one says "Pick one." before its source and its first choice is the setting's name;
//   * a switch there saves as any rule does, and the counts follow;
//   * a pack without parts beside it draws as today;
//   * on the Rules tab, an adventure allowed again shows its rules as the GM left them (#446; december/60, frame 60-4).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
});

afterEach(() => cleanup());

const onOff = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, default: 'off', changeLater: 'allow', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], ...extra });

function addPack(id: string, name: string, kind: 'setting' | 'homebrew', meta: Record<string, unknown>, entries: { kind: string; data: Record<string, unknown> }[]) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind, format_version: 3, source: '', notes: '', extra_meta: meta, updated_at: '2026-11-30T12:00:00Z' });
  for (const { kind: entryKind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind: entryKind, pack_entry_id: String(data.id), name: String(data.name), data });
}

function fenRules() {
  addPack('pack-fen', 'Fen Rules, Advanced', 'setting', { id: 'fen-rules', shortName: 'Fen Rules' }, [{ kind: 'option', data: onOff('reroll-hp', 'Re-roll low hit points', { source: 'p. 14' }) }]);
}

function mossRules() {
  addPack('pack-moss', 'Moss Rules', 'setting', { id: 'moss-rules', shortName: 'Moss Rules' }, [{ kind: 'option', data: onOff('moss-bed', 'Sleep on moss', { source: 'p. 3' }) }]);
}

function reedZine() {
  addPack(
    'pack-zine',
    'The Reed Zine, issues 1 to 7',
    'homebrew',
    {
      id: 'reed-zine',
      shortName: 'Reed Zine',
      prefers: 'fen-rules',
      $parts: [
        { id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' },
        { id: 'marsh', name: 'Marsh creatures', kind: 'toolkit' },
        { id: 'herbs', name: 'Fen herbs and remedies', kind: 'toolkit' },
        { id: 'abbey', name: 'The Drowned Abbey', kind: 'adventure' },
      ],
      $groups: [
        { id: 'characters', name: 'Characters' },
        { id: 'new-classes', name: 'New classes', parentId: 'characters', mode: 'pickMany', of: 'classes' },
        { id: 'magic', name: 'Magic' },
        { id: 'casting', name: 'Spell casting', parentId: 'magic', mode: 'pickOne' },
        { id: 'fights', name: 'Fights, equipment and treasure' },
      ],
    },
    [
      { kind: 'option', data: onOff('start-zero', 'Start at level 0', { part: 'reed-1', group: 'characters', changeLater: 'lock', source: 'Reed Zine 5, p. 30' }) },
      { kind: 'option', data: onOff('extra-hp', 'Hardy at the start', { part: 'reed-1', group: 'characters', source: 'Reed Zine 1, p. 6' }) },
      {
        kind: 'option',
        data: {
          id: 'zine-casting', name: 'Spell casting', part: 'reed-1', group: 'casting', source: 'Reed Zine 6, p. 14', default: 'setting', changeLater: 'allow',
          choices: [{ id: 'setting', name: "The setting's way" }, { id: 'tiring', name: 'Tiring' }, { id: 'wild', name: 'Wild' }],
        },
      },
      { kind: 'option', data: onOff('cantrips', 'Cantrips', { part: 'reed-1', group: 'magic', source: 'Reed Zine 5, p. 8' }) },
      { kind: 'option', data: onOff('sharp-reeds', 'Sharp reeds', { part: 'reed-1', group: 'fights', source: 'Reed Zine 2, p. 9' }) },
      { kind: 'option', data: onOff('rising-water', 'Rising water', { part: 'abbey', source: 'Reed Zine 3, p. 40' }) },
      { kind: 'class', data: { id: 'reed-witch', name: 'Reed witch', part: 'reed-1', group: 'new-classes' } },
      { kind: 'monster', data: { id: 'bog-lurker', name: 'Bog lurker', part: 'marsh' } },
    ],
  );
}

async function toRulesStep(...names: string[]) {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
  await user.type(screen.getByLabelText('Campaign name'), 'The Lantern Road');
  await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
  await screen.findByRole('heading', { name: 'Setting rules' });
  for (const name of names) await user.click(screen.getByRole('checkbox', { name: `Pick ${name}` }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Optional rules' });
  return user;
}

const zineGroup = () => within(screen.getByRole('region', { name: 'The Reed Zine, issues 1 to 7' }));

describe("set-up step 3: a supplement's group (56-1, 56-6)", () => {
  // Purpose: the supplement's name is a heading with what it holds ("7 rules" counts the pick list, not the adventure's
  // own rule) and "Written for" under it; its Optional rules kind starts open, its three topics are folds, those holding
  // a choice open; the setting beside it draws as today (one folded group with its count).
  it('draws the head, the open kind and its topics; a pack without parts as today', async () => {
    fenRules();
    reedZine();
    await toRulesStep('Fen Rules, Advanced', 'The Reed Zine, issues 1 to 7');
    const zine = zineGroup();
    expect(zine.getByRole('heading', { name: 'The Reed Zine, issues 1 to 7' })).toBeTruthy();
    expect(zine.getByText('6 rules, 2 toolkit, 1 adventure, none on')).toBeTruthy();
    expect(zine.getByText('Written for Fen Rules, Advanced')).toBeTruthy();
    expect(zine.getByRole('button', { name: 'Optional rules, 6, none on', expanded: true })).toBeTruthy();
    expect(zine.getByRole('button', { name: 'Characters, 3 rules, none on. Can change any time', expanded: true })).toBeTruthy();
    expect(zine.getByRole('button', { name: /^Magic, 2 rules, none on/, expanded: true })).toBeTruthy();
    expect(zine.getByRole('button', { name: 'Fights, equipment and treasure, 1 rule, none on', expanded: false })).toBeTruthy();
    expect(zine.queryByRole('group', { name: 'Rising water' })).toBeNull();
    expect(screen.getByRole('button', { name: /^Fen Rules, Advanced, 1 rule, none changed/ })).toBeTruthy();
  });

  // Purpose: the GM toolkit and Adventures kinds are folds with their counts, open on set-up like the rules kind; a
  // supplement with no toolkit draws no GM toolkit fold (38). Their rows are #326's.
  it('draws the toolkit and adventure kinds, and no fold for a kind it has none of', async () => {
    fenRules();
    reedZine();
    await toRulesStep('Fen Rules, Advanced', 'The Reed Zine, issues 1 to 7');
    expect(zineGroup().getByRole('button', { name: 'GM toolkit, 2, none allowed', expanded: true })).toBeTruthy();
    expect(zineGroup().getByRole('button', { name: 'Adventures, 1, none allowed', expanded: true })).toBeTruthy();
    cleanup();
    const zine = world.tables.packs.find((p) => p.id === 'pack-zine')!;
    const meta = zine.extra_meta as { $parts: { kind: string }[] };
    zine.extra_meta = { ...meta, $parts: meta.$parts.filter((p) => p.kind !== 'toolkit') };
    await toRulesStep('Fen Rules, Advanced', 'The Reed Zine, issues 1 to 7');
    expect(zineGroup().getByText('6 rules, 1 adventure, none on')).toBeTruthy();
    expect(zineGroup().queryByRole('button', { name: /^GM toolkit/ })).toBeNull();
    expect(zineGroup().getByRole('button', { name: 'Adventures, 1, none allowed' })).toBeTruthy();
  });

  // Purpose: the timing is said once on the topic's line; a row that differs ends its source line with its own; a
  // pick-one says "Pick one." before its source and shows the setting's name as its first choice (C3, C10).
  it('says the timing once, and a pick-one by the setting', async () => {
    fenRules();
    reedZine();
    await toRulesStep('Fen Rules, Advanced', 'The Reed Zine, issues 1 to 7');
    const zine = zineGroup();
    const characters = within(zine.getByRole('group', { name: 'Characters' }));
    expect(characters.getByText('Can change any time')).toBeTruthy();
    expect(within(characters.getByRole('group', { name: 'Start at level 0' })).getByText('Reed Zine 5, p. 30. Until the campaign starts')).toBeTruthy();
    expect(within(characters.getByRole('group', { name: 'Hardy at the start' })).getByText('Reed Zine 1, p. 6')).toBeTruthy();
    const casting = within(zine.getByRole('group', { name: 'Spell casting' }));
    expect(casting.getByText('Pick one. Reed Zine 6, p. 14')).toBeTruthy();
    // "Fen Rules, Advanced" is longer than a segment takes (tf-3 as built, C-3): the ▾ button, the setting's name first.
    expect(casting.getByRole('button', { name: 'Spell casting: Fen Rules, Advanced, 1 of 3. Change' })).toBeTruthy();
  });

  // Purpose: a switch in the supplement's group saves as any rule does, and the counts on the topic, the kind and the
  // head follow at once.
  it('a switch counts as on at once', async () => {
    fenRules();
    reedZine();
    const user = await toRulesStep('Fen Rules, Advanced', 'The Reed Zine, issues 1 to 7');
    const zine = zineGroup();
    await user.click(within(zine.getByRole('group', { name: 'Cantrips' })).getByRole('switch', { checked: false }));
    expect(zine.getByText('6 rules, 2 toolkit, 1 adventure, 1 on')).toBeTruthy();
    expect(zine.getByRole('button', { name: 'Optional rules, 6, 1 on' })).toBeTruthy();
    expect(zine.getByRole('button', { name: /^Magic, 2 rules, 1 on/ })).toBeTruthy();
  });

  // Purpose: on another setting, "Written for" carries the warning, and the step still goes on (nothing blocked; sp-9).
  it('warns on another setting and blocks nothing', async () => {
    mossRules();
    fenRules();
    reedZine();
    await toRulesStep('Moss Rules', 'The Reed Zine, issues 1 to 7');
    expect(zineGroup().getByText('Written for Fen Rules, Advanced; some rules may not fit.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create campaign' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe("the Rules tab: a supplement's group (56-3)", () => {
  /** A campaign with Fen Rules and the zine attached. */
  function campaign(zineChoices: Record<string, string> = {}) {
    fenRules();
    reedZine();
    const campaignId = world.addCampaign('The Ash Barrows', gm);
    world.tables.campaign_packs.push(
      { id: 'link-fen', campaign_id: campaignId, pack_id: 'pack-fen', pack_name: 'Fen Rules, Advanced', option_choices: {}, priority: 1 },
      { id: 'link-zine', campaign_id: campaignId, pack_id: 'pack-zine', pack_name: 'The Reed Zine, issues 1 to 7', option_choices: zineChoices, priority: 2 },
    );
  }

  async function openRules() {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
    return { user, rules };
  }

  // Purpose: on the Rules tab the head shows what is on (an allowed toolkit article counting), the kind starts folded,
  // a topic with no choice in it starts folded too, and a switch inside saves through rules.setOptions, shown by the
  // switch with no toast (page 92 part 2, 92-6), as the built list's rows do.
  it('draws the head, the kind folded, and a switch saves with no toast', async () => {
    campaign({ cantrips: 'on', '$part:marsh': 'on' });
    const { user, rules } = await openRules();
    const zine = within(await rules.findByRole('region', { name: 'The Reed Zine, issues 1 to 7' }));
    expect(zine.getByText('6 rules, 2 toolkit, 1 adventure, 2 on')).toBeTruthy();
    expect(zine.getByText('Written for Fen Rules, Advanced')).toBeTruthy();
    await user.click(zine.getByRole('button', { name: 'Optional rules, 6, 1 on', expanded: false }));
    await user.click(zine.getByRole('button', { name: 'Fights, equipment and treasure, 1 rule, none on', expanded: false }));
    await user.click(within(zine.getByRole('group', { name: 'Sharp reeds' })).getByRole('switch', { checked: false }));
    await waitFor(() => expect(world.tables.campaign_packs.find((l) => l.id === 'link-zine')?.option_choices).toMatchObject({ 'sharp-reeds': 'on', cantrips: 'on' }));
    expect(world.tables.events.filter((e) => e.type === 'rules.setOptions')).toHaveLength(1);
    await waitFor(() => expect(within(zine.getByRole('group', { name: 'Sharp reeds' })).getByRole('switch').getAttribute('aria-checked')).toBe('true'));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  const stored = () => world.tables.campaign_packs.find((l) => l.id === 'link-zine')?.option_choices;

  // Purpose: an adventure switched off and allowed again brings back the GM's earlier choice: the rule comes back off, and
  // its row says so as any changed rule does (60-4).
  it("brings back an adventure's rules as the GM left them", async () => {
    campaign({ '$part:abbey': 'on', 'rising-water': 'on' });
    const { user, rules } = await openRules();
    const zine = within(await rules.findByRole('region', { name: 'The Reed Zine, issues 1 to 7' }));
    await user.click(zine.getByRole('button', { name: 'Adventures, 1, 1 allowed' }));
    await user.click(within(zine.getByRole('group', { name: 'Rising water' })).getByRole('switch', { checked: true }));
    await waitFor(() => expect(stored()).toEqual({ '$part:abbey': 'on', 'rising-water': 'off' }));
    await user.click(await zine.findByRole('switch', { name: /^The Drowned Abbey/, checked: true }));
    await waitFor(() => expect(zine.queryByRole('group', { name: 'Rising water' })).toBeNull());
    await user.click(await zine.findByRole('switch', { name: /^The Drowned Abbey/, checked: false }));
    const row = await zine.findByRole('group', { name: 'Rising water' });
    expect(within(row).getByRole('switch').getAttribute('aria-checked')).toBe('false');
    expect(row.textContent).toContain('From The Drowned Abbey, changed (the book: On)');
    expect(stored()).toEqual({ '$part:abbey': 'on', 'rising-water': 'off' });
  });

  // Purpose: Reset to the books' defaults puts the own rules of an adventure allowed now or before to on, which is how they
  // start, so a reset is never read later as the GM's own "off"; the adventure itself stays as it is.
  it.each([
    ['allowed', 'on'],
    ['switched off', 'off'],
  ])("resets the rules of an adventure that is %s to on", async (_state, part) => {
    campaign({ '$part:abbey': part, 'rising-water': 'off' });
    const { user, rules } = await openRules();
    await rules.findByRole('region', { name: 'The Reed Zine, issues 1 to 7' });
    await user.click(screen.getByRole('button', { name: "Reset to the books' defaults" }));
    await waitFor(() => expect(stored()).toMatchObject({ '$part:abbey': part, 'rising-water': 'on' }));
  });

  // Purpose: the rules of an adventure never allowed start on by themselves, so a reset has nothing to change there.
  it('leaves the rules of an adventure never allowed', async () => {
    campaign({ 'rising-water': 'off' });
    const { user, rules } = await openRules();
    await rules.findByRole('region', { name: 'The Reed Zine, issues 1 to 7' });
    await user.click(screen.getByRole('button', { name: "Reset to the books' defaults" }));
    expect(await screen.findByText(/at the books' defaults already/)).toBeTruthy();
    expect(stored()).toEqual({ 'rising-water': 'off' });
  });
});
