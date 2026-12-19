// @vitest-environment jsdom
// A supplement's GM toolkit and Adventures (docs/specs/supplement-switches.md, "GM toolkit and Adventures", C05, ticket
// #326; mockup december/56, frames 56-1 and 56-3, approved 2026-11-30), in both places (sp-2): set-up step 3 and the
// Rules tab, through the whole app on the fake database. Invented packs only: "The Reed Zine" (`reed-zine`) on "Fen
// Rules" (`fen-rules`).
// What it checks:
//   * one row per article, the whole row a Switch saying what it holds; the allowed ones always show, the rest fold
//     ("2 more, none allowed"), never one row alone;
//   * allowing a toolkit article brings its creature to Add foe and its thing to Add item and the shop; Undo takes them out;
//   * an adventure allowed lists its own rules under it, "From <adventure>", on; switched off, they hide (sp-4, sp-13);
//   * a switch that fails to save stays as it was, with the error toast; a retired campaign says why.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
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

const ABBEY = 'The Drowned Abbey of the Seventeen Lanterns, its undercroft and the river gate';
const onOff = [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }];

function addPack(id: string, name: string, kind: 'setting' | 'homebrew', meta: Record<string, unknown>, entries: { kind: string; data: Record<string, unknown> }[]) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind, format_version: 3, source: '', notes: '', extra_meta: meta, updated_at: '2026-12-02T12:00:00Z' });
  for (const { kind: entryKind, data } of entries) world.tables.library_entries.push({ id: `${id}-${String(data.id)}`, pack_id: id, kind: entryKind, pack_entry_id: String(data.id), name: String(data.name), data });
}

/** Fen Rules with a creature of its own; the zine with four toolkit articles and one long-named adventure with two rules. */
function packs() {
  addPack('pack-fen', 'Fen Rules', 'setting', { id: 'fen-rules', shortName: 'Fen Rules' }, [{ kind: 'statBlock', data: { id: 'marsh-hound', name: 'Marsh hound' } }]);
  addPack(
    'pack-zine',
    'The Reed Zine',
    'homebrew',
    {
      id: 'reed-zine',
      shortName: 'Reed Zine',
      prefers: 'fen-rules',
      $parts: [
        { id: 'marsh', name: 'Marsh creatures', kind: 'toolkit', source: 'Reed Zine 2' },
        { id: 'herbs', name: 'Fen herbs and remedies', kind: 'toolkit', source: 'Reed Zine 3' },
        { id: 'boats', name: 'Reed boats', kind: 'toolkit', source: 'Reed Zine 4' },
        { id: 'songs', name: 'Songs of the fen', kind: 'toolkit', source: 'Reed Zine 5' },
        { id: 'abbey', name: ABBEY, kind: 'adventure', source: 'Reed Zine 3' },
      ],
    },
    [
      { kind: 'statBlock', data: { id: 'bog-lurker', name: 'Bog lurker', part: 'marsh' } },
      { kind: 'table', data: { id: 'marsh-encounters', name: 'Marsh encounters', part: 'marsh', rows: [] } },
      { kind: 'item', data: { id: 'mire-moss', name: 'Mire moss', part: 'herbs' } },
      { kind: 'item', data: { id: 'reed-punt', name: 'Reed punt', part: 'boats' } },
      { kind: 'table', data: { id: 'fen-songs', name: 'Fen songs', part: 'songs', rows: [] } },
      { kind: 'option', data: { id: 'rising-water', name: 'Rising water', part: 'abbey', default: 'off', changeLater: 'allow', choices: onOff } },
      { kind: 'option', data: { id: 'lamp-oil', name: 'Lamp oil runs short', part: 'abbey', default: 'off', changeLater: 'allow', choices: onOff } },
    ],
  );
}

const zineGroup = () => within(screen.getByRole('region', { name: 'The Reed Zine' }));
const article = (name: string | RegExp) => zineGroup().getByRole('switch', { name: typeof name === 'string' ? new RegExp(`^${name}\\.`) : name });

/** What the campaign offers, as Add foe (its creatures), Add item and the shop (its things) read the setting. */
async function offered(campaignId: string) {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  return {
    foes: entriesInPlay(setting!.all).filter((e) => e.kind === 'statBlock').map((e) => e.packEntryId).sort(),
    items: entriesInPlay(setting!.items).map((e) => e.packEntryId).sort(),
  };
}

describe('set-up step 3: the GM toolkit and Adventures (56-1)', () => {
  // Purpose: each kind is open, a row per article saying what it holds; with none allowed the first two show and the
  // rest fold, "2 more, none allowed"; allowing the adventure lists its two rules under it, "From <adventure>", on, and
  // switching it off hides them; the campaign keeps what is allowed when it is created.
  it('draws a row per article, folds the rest, lists an allowed adventure’s rules, and keeps them on create', async () => {
    packs();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
    await user.type(screen.getByLabelText('Campaign name'), 'The Lantern Road');
    await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
    await screen.findByRole('heading', { name: 'Setting rules' });
    await user.click(screen.getByRole('checkbox', { name: 'Pick Fen Rules' }));
    await user.click(screen.getByRole('checkbox', { name: 'Pick The Reed Zine' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Optional rules' });
    expect(article('Marsh creatures').textContent).toBe('Marsh creatures. Reed Zine 2. 1 creature, 1 table');
    expect(article('Fen herbs and remedies').getAttribute('aria-checked')).toBe('false');
    expect(zineGroup().queryByRole('switch', { name: /^Reed boats/ })).toBeNull();
    const more = zineGroup().getByRole('button', { name: '2 more, none allowed' });
    await user.click(more);
    expect(article('Reed boats')).toBeTruthy();
    expect(article('Songs of the fen')).toBeTruthy();
    // The adventure: its rules show only while it is allowed, each from it, on with it.
    expect(zineGroup().queryByRole('switch', { name: 'Rising water' })).toBeNull();
    await user.click(article(ABBEY));
    expect(article(ABBEY).getAttribute('aria-checked')).toBe('true');
    const own = within(zineGroup().getByRole('group', { name: `${ABBEY}: its own rules` }));
    expect(own.getAllByText(`From ${ABBEY}`)).toHaveLength(2);
    expect(own.getByRole('switch', { name: 'Rising water' }).getAttribute('aria-checked')).toBe('true');
    expect(zineGroup().getByText('4 toolkit, 1 adventure, 1 on')).toBeTruthy();
    await user.click(article(ABBEY));
    expect(zineGroup().queryByRole('switch', { name: 'Rising water' })).toBeNull();
    await user.click(article(ABBEY));
    await user.click(article('Marsh creatures'));
    await user.click(screen.getByRole('button', { name: 'Create campaign' }));
    await waitFor(() =>
      expect(world.tables.campaign_packs.find((l) => l.pack_id === 'pack-zine')?.option_choices).toEqual({ '$part:abbey': 'on', 'rising-water': 'on', 'lamp-oil': 'on', '$part:marsh': 'on' }),
    );
  });
});

describe('the Rules tab: the GM toolkit and Adventures (56-3)', () => {
  function campaign(zineChoices: Record<string, string> = {}) {
    packs();
    const campaignId = world.addCampaign('The Ash Barrows', gm);
    world.tables.campaign_packs.push(
      { id: 'link-fen', campaign_id: campaignId, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 },
      { id: 'link-zine', campaign_id: campaignId, pack_id: 'pack-zine', pack_name: 'The Reed Zine', option_choices: zineChoices, priority: 2 },
    );
    return campaignId;
  }

  /** The Rules tab, its GM toolkit and Adventures kinds opened (they start folded there). */
  async function openKinds() {
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Rules');
    const rules = within(await screen.findByRole('region', { name: 'Rules for this campaign' }));
    const zine = within(await rules.findByRole('region', { name: 'The Reed Zine' }));
    await user.click(zine.getByRole('button', { name: /^GM toolkit, / }));
    await user.click(zine.getByRole('button', { name: /^Adventures, / }));
    return { user, zine };
  }

  const stored = () => world.tables.campaign_packs.find((l) => l.id === 'link-zine')!.option_choices as Record<string, string>;

  // Purpose: allowing the creatures' article brings its creature to Add foe, one logged change, with no toast: its
  // switch moves and its row glows once (page 92 part 2, 92-6); allowing the herbs brings its thing to Add item and the
  // shop, and a second tap takes them out again. An allowed article always shows, even past the first two (C9), and
  // one row left over is never folded alone.
  it('allows a toolkit article with no toast, its things offered, a second tap taking them out', async () => {
    const campaignId = campaign({ '$part:songs': 'on' });
    const { user, zine } = await openKinds();
    expect(zine.getByRole('switch', { name: /^Songs of the fen\./ }).getAttribute('aria-checked')).toBe('true');
    // Past the first two, the allowed one shows; the one left over shows too, since a fold would hide it alone.
    expect(zine.getAllByRole('switch').map((s) => s.textContent?.split('.')[0])).toEqual(['Marsh creatures', 'Fen herbs and remedies', 'Reed boats', 'Songs of the fen', ABBEY]);
    expect(zine.queryByRole('button', { name: /more, / })).toBeNull();
    expect(await offered(campaignId)).toEqual({ foes: ['marsh-hound'], items: [] });
    await user.click(zine.getByRole('switch', { name: /^Marsh creatures\./ }));
    expect(zine.getByRole('switch', { name: /^Marsh creatures\./ }).closest('.part-row')!.classList.contains('reveal-glow')).toBe(true);
    await waitFor(() => expect(stored()).toEqual({ '$part:songs': 'on', '$part:marsh': 'on' }));
    expect(screen.queryByText('Allowed Marsh creatures.')).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
    expect(world.tables.events.filter((e) => e.type === 'rules.setOptions')).toHaveLength(1);
    expect(await offered(campaignId)).toEqual({ foes: ['bog-lurker', 'marsh-hound'], items: [] });
    await waitFor(() => expect(zine.getByRole('switch', { name: /^Marsh creatures\./ }).getAttribute('aria-checked')).toBe('true'));
    await user.click(zine.getByRole('switch', { name: /^Fen herbs and remedies\./ }));
    await waitFor(() => expect(stored()['$part:herbs']).toBe('on'));
    expect(await offered(campaignId)).toEqual({ foes: ['bog-lurker', 'marsh-hound'], items: ['mire-moss'] });
    // A second tap on the herbs puts back only what it moved: the herbs go, the creatures stay.
    await waitFor(() => expect(zine.getByRole('switch', { name: /^Fen herbs and remedies\./ }).getAttribute('aria-checked')).toBe('true'));
    await user.click(zine.getByRole('switch', { name: /^Fen herbs and remedies\./ }));
    await waitFor(() => expect(stored()).toEqual({ '$part:songs': 'on', '$part:marsh': 'on', '$part:herbs': 'off' }));
    expect(await offered(campaignId)).toEqual({ foes: ['bog-lurker', 'marsh-hound'], items: [] });
  });

  // Purpose: an adventure allowed on the Rules tab turns its own rules on in the same change and lists them under it,
  // "From <adventure>", each its own Switch (sp-4, sp-13); one switched off stays off; the adventure switched off hides
  // them, their choices kept, with no toast (an on/off control, page 92 part 2, 92-6).
  it('lists an allowed adventure’s own rules, each its own switch, hidden with it, no toast', async () => {
    campaign();
    const { user, zine } = await openKinds();
    expect(zine.queryByRole('switch', { name: 'Rising water' })).toBeNull();
    await user.click(zine.getByRole('switch', { name: new RegExp(`^${ABBEY}\\.`) }));
    await waitFor(() => expect(stored()).toEqual({ '$part:abbey': 'on', 'rising-water': 'on', 'lamp-oil': 'on' }));
    const own = within(await zine.findByRole('group', { name: `${ABBEY}: its own rules` }));
    expect(own.getAllByText(`From ${ABBEY}`)).toHaveLength(2);
    await user.click(own.getByRole('switch', { name: 'Lamp oil runs short' }));
    await waitFor(() => expect(stored()['lamp-oil']).toBe('off'));
    await user.click(zine.getByRole('switch', { name: new RegExp(`^${ABBEY}\\.`) }));
    await waitFor(() => expect(stored()).toEqual({ '$part:abbey': 'off', 'rising-water': 'on', 'lamp-oil': 'off' }));
    await waitFor(() => expect(zine.queryByRole('switch', { name: 'Rising water' })).toBeNull());
    expect(screen.queryByText(`Switched off ${ABBEY}.`)).toBeNull();
    expect(document.querySelector('.toast')).toBeNull();
  });

  // Purpose: an article switched on and, a moment later, before that save is done, one of the adventure's own rules
  // switched off are both kept: neither save overwrites the other, whichever kind comes first.
  it('keeps both an allow switch and a quick rule switch after it', async () => {
    campaign({ '$part:abbey': 'on', 'rising-water': 'on', 'lamp-oil': 'on' });
    const { zine } = await openKinds();
    const own = within(await zine.findByRole('group', { name: `${ABBEY}: its own rules` }));
    fireEvent.click(zine.getByRole('switch', { name: /^Marsh creatures\./ }));
    fireEvent.click(own.getByRole('switch', { name: 'Rising water' }));
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'rules.setOptions')).toHaveLength(2));
    await waitFor(() => expect(stored()).toEqual({ '$part:abbey': 'on', 'rising-water': 'off', 'lamp-oil': 'on', '$part:marsh': 'on' }));
  });

  // Purpose: the same, the other way round: a rule switched off, then an article switched on before that save is done.
  it('keeps both a rule switch and a quick allow switch after it', async () => {
    campaign({ '$part:abbey': 'on', 'rising-water': 'on', 'lamp-oil': 'on' });
    const { zine } = await openKinds();
    const own = within(await zine.findByRole('group', { name: `${ABBEY}: its own rules` }));
    fireEvent.click(own.getByRole('switch', { name: 'Rising water' }));
    fireEvent.click(zine.getByRole('switch', { name: /^Marsh creatures\./ }));
    await waitFor(() => expect(world.tables.events.filter((e) => e.type === 'rules.setOptions')).toHaveLength(2));
    await waitFor(() => expect(stored()).toEqual({ '$part:abbey': 'on', 'rising-water': 'off', 'lamp-oil': 'on', '$part:marsh': 'on' }));
  });

  // Purpose: a switch that fails to save stays as it was and today's error toast says why; on a retired campaign a tap
  // says why and saves nothing (never disabled).
  it('stays as it was when the save fails; a retired campaign says why', async () => {
    const campaignId = campaign();
    const { user, zine } = await openKinds();
    const from = world.db.from.bind(world.db);
    const failing = { eq: () => ({ select: () => Promise.resolve({ data: [], error: null }) }) };
    const spy = vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const builder = from(table as never);
      return table === 'campaign_packs' ? new Proxy(builder, { get: (target, key) => (key === 'update' ? () => failing : Reflect.get(target, key)) }) : builder;
    }) as unknown as typeof world.db.from);
    await user.click(zine.getByRole('switch', { name: /^Marsh creatures\./ }));
    expect(await screen.findByText("You don't have permission to do that.")).toBeTruthy();
    spy.mockRestore();
    expect(zine.getByRole('switch', { name: /^Marsh creatures\./ }).getAttribute('aria-checked')).toBe('false');
    expect(stored()).toEqual({});
    cleanup();
    world.tables.campaigns.find((c) => c.id === campaignId)!.retired_at = '2026-12-01T12:00:00Z';
    forgetCampaignSetting();
    const again = await openKinds();
    await again.user.click(again.zine.getByRole('switch', { name: /^Marsh creatures\./ }));
    expect(await screen.findByText(/This campaign is retired/)).toBeTruthy();
    expect(stored()).toEqual({});
  });

  // Purpose: when the campaign's rules can't be read again before saving (the link gone), the tap says so and saves
  // nothing, never doing nothing silently.
  it('says so when the campaign’s rules cannot be read first', async () => {
    campaign();
    const { user, zine } = await openKinds();
    world.tables.campaign_packs.splice(world.tables.campaign_packs.findIndex((l) => l.id === 'link-zine'), 1);
    forgetCampaignSetting();
    await user.click(zine.getByRole('switch', { name: /^Marsh creatures\./ }));
    expect(await screen.findByText("Couldn't read this campaign's rules, so nothing changed. Try again.")).toBeTruthy();
    expect(world.tables.events.filter((e) => e.type === 'rules.setOptions')).toHaveLength(0);
  });
});
