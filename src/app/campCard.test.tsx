// @vitest-environment jsdom
// The camp card (M5b step 4, build orders 1–4; docs/05 Camp), clicked through against a stand-in database whose camp
// functions are stubbed. Invented rules and items.
//   The camp's steps show in the pack's order, with the campfire, cooking, campfire talk and eating put in D13's place.
//   Add firewood from packs lists the player's own firewood and puts the bundles on with the light type's burning time.
//   Eat suggests a portion from the pot first; a character who ate reads what they ate.
//   The GM sees who hasn't eaten. Campfire talk is It worked / It didn't work.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { CampEntry } from '../modules/expedition/camp.ts';
import { whyNoCamp, type CampRow } from '../modules/expedition/campPlay.ts';
import { loadCasters } from '../modules/expedition/campPlay.ts';
import { readExploration } from '../modules/expedition/modes.ts';
import { campaignUnits } from '../modules/expedition/play.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { CampCard } from './CampCard.tsx';
import { WatchesStep } from './CampNight.tsx';
import { entryOf, settingOfEntries, type FixtureEntry } from '../testing/settingFixture.ts';
import { campInfo, type CampInfo } from './campView.ts';
import { PlayerViewContext } from './playerView.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => cleanup());

const rules = {
  id: 'reed-rules',
  name: 'Reedwalk rules',
  time: { roundSeconds: 6, turnMinutes: 10, dayHours: 24 },
  exploration: {
    modes: [
      {
        id: 'roam',
        name: 'Roaming',
        step: { value: 1, unit: 'day' },
        procedure: [],
        camp: {
          procedure: [
            { id: 'setup', name: 'Pitch camp', icon: 'camp', kind: 'note', note: 'Find dry ground.' },
            { id: 'watches', name: 'Set watches', icon: 'watch', kind: 'watches' },
          ],
          fire: { lightTypeId: 'reed-fire' },
          cooking: { portions: 2, bonus: [{ heal: 1 }] },
          sleep: { difficulties: [{ id: 'easy', name: 'Easy', result: 'good' }], rows: [], modifiers: [{ when: 'campfire-talk', add: 1 }] },
        },
      },
    ],
  },
};
const exploration = readExploration([rules]);
const mode = exploration.modes[0]!;
const units = campaignUnits(null, [rules]);
/** The campaign's setting with this rules set: a reed fire for light and an eel to eat, and any other entries. */
const settingOf = (rulesSet: Record<string, unknown>, more: FixtureEntry[] = []) =>
  settingOfEntries([
    entryOf('rulesSet', rulesSet),
    entryOf('lightType', { id: 'reed-fire', name: 'Reed fire', duration: 2, unit: 'hour', fuelItemId: 'bog-wood' }),
    entryOf('item', { id: 'eel', name: 'Eel', food: 'fresh' }),
    ...more,
  ]);
const setting = settingOf(rules);

const player: CurrentUser = { id: 'sam', roles: { camp: 'player' } };
const gmUser: CurrentUser = { id: 'gm', roles: { camp: 'gm' } };
const campaign = { id: 'camp', name: 'The Ash Barrows', role: 'player' as const, line: null };
const camp: CampRow = { id: 'camp-1', campaignId: 'camp', expeditionId: 'exp', group: 1, day: 0, quick: false, fireTypeId: 'reed-fire', fireName: 'Reed fire', fuelItem: 'bog-wood', appliedAt: null, createdBy: 'gm' };
const members = [
  { id: 'reed', name: 'Reed the Ferrywarden', ownerUserId: 'sam' },
  { id: 'moss', name: 'Moss of the Bog Lights', ownerUserId: 'kit' },
];
const line = (id: string, actor: string, entry: string, name: string, qty: number, food?: string) => ({
  id, campaign_id: 'camp', actor_id: actor, location_id: null, name, category: 'gear', stack: 1, qty, item_data: food ? { food } : {}, source_entry_id: entry, approval: 'approved', version: 1,
});
const lines = [line('wood', 'reed', 'bog-wood', 'Bog-wood bundle', 3), line('eel', 'reed', 'eel', 'Eel', 2, 'fresh')];
const entry = (kind: CampEntry['kind'], extra: Partial<CampEntry>): CampEntry => ({ id: `${kind}-${extra.actorId}`, campId: 'camp-1', kind, actorId: 'reed', qty: 0, seconds: 0, at: 0, lineId: null, foodName: null, foodKind: null, fromPot: false, outcome: null, detail: [], createdBy: null, createdAt: '', ...extra });

let rpc: Mock<(name: string, args?: unknown) => Promise<unknown>>;
beforeEach(() => {
  rpc = vi.fn(async () => ({ data: { id: 'entry-1', camp_id: 'camp-1', kind: 'meal', actor_id: 'reed' }, error: null }));
});

function table() {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order', 'limit', 'in']) chain[m] = () => chain;
  chain.maybeSingle = async () => ({ data: null, error: null });
  chain.then = (resolve: (v: unknown) => void) => resolve({ data: lines, error: null });
  return chain;
}

function show(entries: CampEntry[] = [], user: CurrentUser = player, watching = false) {
  const db = { rpc, from: () => table() } as unknown as Db;
  const info = campInfo({ setting, mode, modes: exploration.modes, units, choices: {}, gm: user === gmUser })!;
  return render(
    <ToastHost>
      <CampCard db={db} user={user} campaign={campaign} groupLabel={null} info={info} camp={camp} entries={entries} members={members} now={0} hour={3600} onChanged={() => undefined} watching={watching} />
    </ToastHost>,
  );
}

describe('the camp card (M5b step 4)', () => {
  // Purpose (#2685): a player whose only character died reads the group's camp, its fire, its pot and its watches, and no
  // step asks them for a tap, for the database would refuse each.
  it('has nothing to tap for one who only watches the group', () => {
    show([entry('watches', { actorId: 'moss', qty: 1 })], { id: 'ana', roles: { camp: 'player' } }, true);
    expect(screen.getByText('Reed fire, Not lit yet')).toBeTruthy();
    expect(screen.getByText('Nothing cooked yet')).toBeTruthy();
    expect(screen.getByText('Nobody has led it yet')).toBeTruthy();
    expect(screen.queryAllByRole('button').map((b) => b.textContent)).toEqual([]);
  });

  it("shows the camp's steps in the pack's order, with the campfire, cooking, talk and eating in their place", () => {
    const { container } = show();
    expect([...container.querySelectorAll('.camp__step > .camp__name')].map((s) => s.textContent)).toEqual(['Pitch camp', 'Campfire', 'Cooking', 'Campfire talk', 'Eat', 'Set watches']);
    expect(screen.getByText('Reed fire, Not lit yet')).toBeTruthy();
    expect(screen.getByText('A portion also gives: Heal 1')).toBeTruthy();
  });

  // Purpose (std-26, #2457): Eat, Cook in its pop-up and Put on the fire have the main color where the button stands alone;
  // two characters to feed are a list, and a choice between two answers has none.
  it('the one clear end button has the main color, and a list has none', async () => {
    const user = userEvent.setup();
    const { unmount } = show();
    const color = () => [...document.querySelectorAll('.button-primary')].map((b) => b.textContent);
    expect(color()).toEqual(['Eat']);
    await user.click(screen.getByRole('button', { name: 'Cook' }));
    expect((await screen.findByRole('dialog', { name: 'Cook' })).querySelector('.button-primary')?.textContent).toBe('Cook');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Add firewood from packs' }));
    expect((await within(screen.getByRole('dialog')).findByRole('button', { name: 'Put on the fire' })).className).toBe('button-primary');
    unmount();
    show([], gmUser);
    expect(screen.getAllByRole('button', { name: 'Eat' })).toHaveLength(2);
    expect(color()).toEqual([]);
  });

  it("puts the player's own firewood on the fire with the light type's burning time", async () => {
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Add firewood from packs' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add firewood from packs' });
    await waitFor(() => expect(within(sheet).getByText('Bog-wood bundle ×3, Reed the Ferrywarden')).toBeTruthy());
    await userEvent.click(within(sheet).getByRole('button', { name: 'More bundles of Bog-wood bundle' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Put on the fire' }));
    expect(rpc).toHaveBeenCalledWith('add_camp_fuel', { camp: 'camp-1', actor: 'reed', line: 'wood', qty: 2, seconds_each: 7200 });
    expect(await screen.findByText('2 bundles on the fire, from Reed the Ferrywarden’s pack')).toBeTruthy();
  });

  // Purpose (#1474): the firewood stepper says why it stops at 1 bundle and at the stack, in the approved words.
  it('the firewood stepper says why at each limit', async () => {
    show();
    const user = userEvent.setup();
    const tip = () => document.querySelector('.button-tip__words')?.textContent;
    await user.click(screen.getByRole('button', { name: 'Add firewood from packs' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Add firewood from packs' }));
    await user.click(await sheet.findByRole('button', { name: 'Less bundles of Bog-wood bundle' }));
    expect(tip()).toBe('1 bundle at least.To add none, close this.');
    await user.click(document.body);
    const more = sheet.getByRole('button', { name: 'More bundles of Bog-wood bundle' });
    await user.click(more);
    await user.click(more);
    expect(tip()).toBeUndefined();
    await user.click(more);
    expect(tip()).toBe("3 bundles at most.That's the whole stack.");
  });

  // Purpose (#1474): the cooking stepper says why it stops at none and at the stack, in the approved words.
  it('the food to cook says why at each limit', async () => {
    show();
    const user = userEvent.setup();
    const tip = () => document.querySelector('.button-tip__words')?.textContent;
    await user.click(screen.getByRole('button', { name: 'Cook' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Cook' }));
    await user.click(await sheet.findByRole('button', { name: 'Less Eel to cook' }));
    expect(tip()).toBe('None picked.Tap + to cook some.');
    await user.click(document.body);
    const more = sheet.getByRole('button', { name: 'More Eel to cook' });
    await user.click(more);
    await user.click(more);
    await user.click(more);
    expect(tip()).toBe("2 at most.That's the whole stack.");
  });

  it('suggests a portion from the pot first; a character who ate reads what they ate', async () => {
    show([entry('cook', { qty: 2 })]);
    expect(screen.getByText('The pot: 2 of 2 portions left')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Eat' }));
    const sheet = await screen.findByRole('dialog', { name: 'What does Reed the Ferrywarden eat?' });
    await within(sheet).findByText('Eel ×2 (fresh)');
    const choices = within(sheet).getAllByRole('button').filter((b) => b.classList.contains('camp__food'));
    expect(choices.map((b) => b.firstChild?.textContent)).toEqual(['A portion from the pot (cooked)', 'Eel ×2 (fresh)']);
    expect(within(choices[0]!).getByText('Suggested')).toBeTruthy();
    await userEvent.click(choices[0]!);
    expect(rpc).toHaveBeenCalledWith('eat_at_camp', { camp: 'camp-1', actor: 'reed', from_pot: true, line: undefined });
    cleanup();
    show([entry('cook', { qty: 2 }), entry('meal', { actorId: 'reed', fromPot: true, foodKind: 'cooked' })]);
    expect(screen.getByText('✓ Ate a portion')).toBeTruthy();
  });

  it("the GM sees who hasn't eaten; campfire talk is It worked or It didn't work", async () => {
    show([entry('meal', { actorId: 'reed', foodName: 'Eel', foodKind: 'fresh', lineId: 'eel' })], gmUser);
    expect(screen.getByText('Not eaten yet: Moss of the Bog Lights')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Eat' }).length).toBe(1);
    // la-4 (79-4 G2; #1121): the two answers are one button group.
    const group = screen.getByRole('button', { name: 'It worked' }).closest('.button-group');
    expect([...(group?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual(['It worked', 'It didn’t work']);
    await userEvent.click(screen.getByRole('button', { name: 'It worked' }));
    expect(rpc).toHaveBeenCalledWith('camp_talk', { camp: 'camp-1', actor: 'reed', outcome: 'worked' });
  });
});

// Part 2 (watches and sleep): a camp whose procedure has the watches and a sleep step with a good rest's heal.
const nightRules = {
  ...rules,
  exploration: {
    modes: [
      {
        ...rules.exploration.modes[0]!,
        camp: {
          procedure: [
            { id: 'watches', name: 'Set watches', icon: 'watch', kind: 'watches', watchLength: { value: 2, unit: 'hour' } },
            { id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'roll', onGoodRest: [{ heal: 1 }] },
          ],
          sleep: { difficulties: [{ id: 'easy', name: 'Easy', result: 'good' }, { id: 'hard', name: 'Hard', result: 'check', add: -1 }], rows: [{ fire: true, difficulty: 'easy' }, { difficulty: 'hard' }], checkAbility: 'WIS' },
        },
      },
    ],
  },
};
const nightExploration = readExploration([nightRules]);

function showNight(entries: CampEntry[] = [], user: CurrentUser = player, forcedMarch = false, from: () => unknown = table) {
  const db = { rpc, from } as unknown as Db;
  const info = campInfo({ setting: settingOf(nightRules), mode: nightExploration.modes[0]!, modes: nightExploration.modes, units, choices: {}, gm: user === gmUser })!;
  const hurt = members.map((m) => ({ ...m, hpCurrent: 3, hpMax: 8 }));
  return render(
    <ToastHost>
      <CampCard db={db} user={user} campaign={campaign} groupLabel={null} info={info} camp={camp} entries={entries} members={hurt} now={0} hour={3600} forcedMarch={forcedMarch} onChanged={() => undefined} />
    </ToastHost>,
  );
}

describe('the camp card at night (M5b step 4, part 2)', () => {
  // Purpose: + Add on a watch's box lists only who's free, and one tap puts them on that watch (the order is sent whole).
  it("puts a character on a watch from its box's + Add, listing who's free; the order is sent whole", async () => {
    showNight();
    expect(screen.getByText("Each watch: 2 hours, the night's length is the GM's call")).toBeTruthy();
    expect(screen.getByText('Reed the Ferrywarden, not on watch')).toBeTruthy();
    expect(screen.getByText('Not on watch: Reed the Ferrywarden, Moss of the Bog Lights')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Add to the 1st watch' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Add to the 1st watch' }));
    expect(sheet.getByRole('button', { name: 'Reed the Ferrywarden' })).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Moss of the Bog Lights' })).toBeTruthy();
    await userEvent.click(sheet.getByRole('button', { name: 'Reed the Ferrywarden' }));
    expect(rpc).toHaveBeenCalledWith('set_camp_watches', { camp: 'camp-1', actor: 'reed', watches: [['reed']] });
  });

  // Purpose: a name's ✕ on a watch takes only that one off, and the rest of the order is sent whole.
  it("takes someone off a watch with the ✕ on their name; the box shows the others and who's off watch", async () => {
    showNight([entry('watches', { actorId: 'reed', watches: [['reed', 'moss']] })]);
    const first = within(screen.getByRole('listitem', { name: '1st watch' }));
    expect(first.getByText('Reed the Ferrywarden')).toBeTruthy();
    expect(screen.getByText('Reed the Ferrywarden, your watch: 1st')).toBeTruthy();
    expect(screen.getByText('Everyone is on a watch')).toBeTruthy();
    await userEvent.click(first.getByRole('button', { name: 'Take Moss of the Bog Lights off the 1st watch' }));
    expect(rpc).toHaveBeenCalledWith('set_camp_watches', { camp: 'camp-1', actor: 'reed', watches: [['reed']] });
  });

  it('shows the sleep difficulty and the check, and records Slept well with the roll', async () => {
    showNight();
    expect(screen.getByText('Reed the Ferrywarden, Hard')).toBeTruthy();
    expect(screen.getByText('Roll WIS, −1 Hard')).toBeTruthy();
    await userEvent.type(screen.getByRole('textbox', { name: "Reed the Ferrywarden’s roll" }), '5');
    await userEvent.click(screen.getByRole('button', { name: 'Slept well' }));
    expect(rpc).toHaveBeenCalledWith('camp_sleep', { camp: 'camp-1', actor: 'reed', difficulty: undefined, roll: '5', outcome: 'good' });
  });

  // Purpose: a force-marched group's Sleep step says its rest is due (SC-4-3 A); a group that didn't march sees no such line.
  it('says "Rest due (forced march)" in the Sleep step only after a forced march', () => {
    showNight([], player, true);
    expect(screen.getByText('Rest due (forced march)')).toBeTruthy();
    cleanup();
    showNight();
    expect(screen.queryByText('Rest due (forced march)')).toBeNull();
  });

  it('after a good rest offers the heal, never applying it by itself; the GM can change the difficulty', async () => {
    showNight([entry('sleep', { actorId: 'reed', outcome: 'good' })]);
    expect(screen.getByText('✓ Slept well')).toBeTruthy();
    expect(screen.getByText('A good rest: heal 1 HP to:')).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
    cleanup();
    showNight([], gmUser);
    await userEvent.click(within(screen.getByRole('group', { name: "How hard is Moss of the Bog Lights’ sleep?" })).getByRole('button', { name: 'Easy' }));
    expect(rpc).toHaveBeenCalledWith('camp_sleep', { camp: 'camp-1', actor: 'moss', difficulty: 'easy', roll: undefined, outcome: undefined });
  });
});

describe("a good rest's heal refused (P7b ⚑4, Francis: A)", () => {
  // Purpose: a heal the database refuses (no row matched: the access rules) says ruling 1's sentence, once the answer
  // is in, not the command's own words; Heal is still on screen, so it is the pop-up from that button, not an error
  // toast (92-T, an error back while the button stands; #1342).
  it("says the refusal in ruling 1's sentence, in the pop-up from Heal", async () => {
    const refusing = () => {
      const chain = table();
      chain.update = () => chain;
      chain.then = (resolve: (v: unknown) => void) => resolve({ data: [], error: null });
      return chain;
    };
    showNight([entry('sleep', { actorId: 'reed', outcome: 'good' })], gmUser, false, refusing);
    await userEvent.click(screen.getByRole('button', { name: 'Heal 1' }));
    const tip = await waitFor(() => {
      const found = document.querySelector('.button-tip');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(tip.textContent).toContain("You can't change this now.");
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

// The Watches step on its own (fl-3): four watches of 2 hours from 18:00, five characters, Fern a caster.
describe('the Watches step by watch (fl-3)', () => {
  const five = ['Ash', 'Bram', 'Fern', 'Moss', 'Reed'].map((name) => ({ id: name.toLowerCase(), name, ownerUserId: 'sam' }));
  const fourWatches = { night: { watchMinutes: 120, minutes: 480, watches: 4, startsAt: 18 * 60, dayMinutes: 1440 } } as unknown as CampInfo;
  const step = (watches: string[][], onSet: (next: string[][] | 'full') => void, order?: string[]) =>
    render(<WatchesStep info={fourWatches} members={five} mine={five} watches={watches} casters={new Set(['fern'])} order={order} onSet={onSet} />);

  // Purpose: a full watch (3) hides its + Add; a watch with room keeps it; only the first empty watch takes names.
  it('hides + Add on a full watch; an empty watch after the first empty one waits for it', () => {
    step([['ash', 'bram', 'fern'], ['moss']], () => undefined);
    expect(screen.queryByRole('button', { name: 'Add to the 1st watch' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add to the 2nd watch' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add to the 3rd watch' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add to the 4th watch' })).toBeNull();
    expect(within(screen.getByRole('listitem', { name: '4th watch' })).getByText('No one yet, fill the 3rd first')).toBeTruthy();
    expect(within(screen.getByRole('listitem', { name: '1st watch' })).getByText('18:00–20:00')).toBeTruthy();
    expect(screen.getByText('Not on watch: Reed')).toBeTruthy();
    expect(screen.getByText('Casters on watch: Fern')).toBeTruthy();
  });

  // Purpose: + Add lists only the characters on no watch, in marching order.
  it("+ Add lists only who's free, in marching order", async () => {
    step([['ash']], () => undefined, ['reed', 'ash', 'moss', 'bram', 'fern']);
    await userEvent.click(screen.getByRole('button', { name: 'Add to the 1st watch' }));
    const sheet = within(screen.getByRole('dialog', { name: 'Add to the 1st watch' }));
    expect(sheet.queryByRole('button', { name: 'Ash' })).toBeNull();
    const names = sheet.getAllByRole('button').map((b) => b.textContent ?? '').filter((t) => ['Reed', 'Moss', 'Bram', 'Fern'].includes(t));
    expect(names).toEqual(['Reed', 'Moss', 'Bram', 'Fern']);
  });

  // Purpose: Split evenly fills every watch in marching order and keeps the caster off the last watch.
  it('Split evenly fills the watches in marching order, the caster off the last', async () => {
    const onSet = vi.fn();
    step([], onSet, ['reed', 'ash', 'moss', 'bram', 'fern']);
    expect(screen.getByText('5 characters → 4 watches, in marching order')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Split evenly' }));
    expect(onSet).toHaveBeenCalledWith([['reed', 'ash'], ['moss'], ['fern'], ['bram']]);
  });

  // Purpose: with the pack's watches known, Split evenly doesn't ask how many (bq3-4 asks only when the pack doesn't say).
  it("doesn't ask how many watches when the pack gives the night's watches", () => {
    step([], () => undefined);
    expect(screen.queryByRole('group', { name: 'How many watches tonight?' })).toBeNull();
  });
});

// A class with minor spells only is no caster at camp (#717; ⚑ #625 B, sitting C of #651, 6 Dec): neither the
// "Casters on watch" line nor Split evenly's last-watch rule counts it. Through the real path: the setting's classes,
// campInfo, loadCasters (a stand-in actors table), then the Watches step. Invented classes.
describe('the Watches step and a class with minor spells only (#717)', () => {
  const five = ['Ash', 'Bram', 'Fern', 'Moss', 'Reed'].map((name) => ({ id: name.toLowerCase(), name, ownerUserId: 'sam' }));
  const classes = [
    // A full caster: its own list and spell slots.
    { kind: 'class', packEntryId: 'lantern-warden', data: { id: 'lantern-warden', name: 'Lantern Warden', spellcasting: { listId: 'warden-spells' }, progression: [{ level: 1, spellSlots: [1] }] } },
    // Minor spells only: `known` from another list, no list of its own, no slots.
    { kind: 'class', packEntryId: 'reed-whisperer', data: { id: 'reed-whisperer', name: 'Reed Whisperer', spellcasting: { known: { listId: 'reed-charms', byLevel: [2] } }, progression: [{ level: 1 }] } },
  ];
  const fourWatches = { watchMinutes: 120, minutes: 480, watches: 4, startsAt: 18 * 60, dayMinutes: 1440 };
  async function step(classOf: Record<string, string>, watches: string[][], order: string[], onSet: (next: string[][] | 'full') => void = () => undefined) {
    const info = campInfo({ setting: settingOf(nightRules, classes), mode: nightExploration.modes[0]!, modes: nightExploration.modes, units, choices: {}, gm: false })!;
    const rows = Object.entries(classOf).map(([id, classRef]) => ({ id, classes: [{ classRef }] }));
    const db = { from: () => ({ select: () => ({ in: async () => ({ data: rows, error: null }) }) }) } as unknown as Db;
    const casters = await loadCasters(db, five.map((m) => m.id), info.casterClasses);
    return render(<WatchesStep info={{ ...info, night: fourWatches }} members={five} mine={five} watches={watches} casters={casters} order={order} onSet={onSet} />);
  }

  // Purpose: a minor-only caster alone on watch makes no "Casters on watch" line, and Split evenly leaves them on the
  // last watch when the marching order puts them there.
  it('a minor-only caster alone: no casters line, and Split evenly may put them on the last watch', async () => {
    const onSet = vi.fn();
    await step({ fern: 'reed-whisperer' }, [['ash'], ['fern']], ['reed', 'ash', 'moss', 'bram', 'fern'], onSet);
    expect(screen.queryByText(/^Casters on watch/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Split evenly' }));
    expect(onSet).toHaveBeenCalledWith([['reed', 'ash'], ['moss'], ['bram'], ['fern']]);
  });

  // Purpose: with a full caster on watch too, the line names only the full caster, and Split evenly keeps the full
  // caster off the last watch while the minor-only caster may take it.
  it('a minor-only caster with a full caster: the line names the full caster only, who alone is kept off the last watch', async () => {
    const onSet = vi.fn();
    await step({ fern: 'reed-whisperer', bram: 'lantern-warden' }, [['bram'], ['fern']], ['reed', 'ash', 'moss', 'fern', 'bram'], onSet);
    expect(screen.getByText('Casters on watch: Bram')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Split evenly' }));
    expect(onSet).toHaveBeenCalledWith([['reed', 'ash'], ['moss'], ['bram'], ['fern']]);
  });

  // Purpose: with no full caster on watch (the party's full caster is off watch), a minor-only caster on watch makes
  // no "Casters on watch" line.
  it('no full caster on watch: a minor-only caster on watch makes no casters line', async () => {
    await step({ fern: 'reed-whisperer', bram: 'lantern-warden' }, [['ash'], ['fern']], ['reed', 'ash', 'moss', 'bram', 'fern']);
    expect(screen.getByText('Not on watch: Bram, Moss, Reed')).toBeTruthy();
    expect(screen.queryByText(/^Casters on watch/)).toBeNull();
  });
});

// The Watches step with no night's length (bq3-4 C, 2026-11-04), as on the fixture pack's Fen trek (no daylight table).
describe("the Watches step with no night's length (bq3-4)", () => {
  const five = ['Ash', 'Bram', 'Fern', 'Moss', 'Reed'].map((name) => ({ id: name.toLowerCase(), name, ownerUserId: 'sam' }));
  const unknownNight = { night: { watchMinutes: 120, minutes: null, watches: null, startsAt: null, dayMinutes: 1440 } } as unknown as CampInfo;
  const step = (watches: string[][], onSet: (next: string[][] | 'full') => void) =>
    render(<WatchesStep info={unknownNight} members={five} mine={five} watches={watches} casters={new Set()} order={['ash', 'bram', 'fern', 'moss', 'reed']} onSet={onSet} />);

  // Purpose: Split evenly isn't hidden: it asks "How many watches tonight?" (starting at 3), then splits into that many.
  it('asks how many watches tonight, then splits the characters across that many', async () => {
    const onSet = vi.fn();
    step([], onSet);
    const count = within(screen.getByRole('group', { name: 'How many watches tonight?' }));
    expect(count.getByText('3')).toBeTruthy();
    expect(screen.getByText('5 characters → 3 watches, in marching order')).toBeTruthy();
    await userEvent.click(count.getByRole('button', { name: 'More watches tonight' }));
    expect(screen.getByText('5 characters → 4 watches, in marching order')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Split evenly' }));
    expect(onSet).toHaveBeenCalledWith([['ash', 'bram'], ['fern'], ['moss'], ['reed']]);
  });

  // Purpose: the count starts at the watches already set, so a second split keeps the group's number.
  it('starts at the number of watches already set', () => {
    step([['ash'], ['bram']], () => undefined);
    expect(within(screen.getByRole('group', { name: 'How many watches tonight?' })).getByText('2')).toBeTruthy();
  });

  // Purpose: a count that would leave a watch empty or hold more than 3 can't be picked, but the step stays tappable
  // and a pop-up says why (never a disabled button).
  it('explains why past the limits: no more watches than characters, none over 3', async () => {
    step([], () => undefined);
    const count = within(screen.getByRole('group', { name: 'How many watches tonight?' }));
    const more = count.getByRole('button', { name: 'More watches tonight' });
    await userEvent.click(more);
    await userEvent.click(more);
    expect(count.getByText('5')).toBeTruthy();
    expect((more as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(more);
    expect(within(screen.getByRole('dialog', { name: 'How many watches tonight?' })).getByText('At most 5 watches: each watch needs someone on it, and there are 5 characters.')).toBeTruthy();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    const less = count.getByRole('button', { name: 'Less watches tonight' });
    for (let i = 0; i < 3; i++) await userEvent.click(less);
    expect(count.getByText('2')).toBeTruthy();
    await userEvent.click(less);
    expect(within(screen.getByRole('dialog', { name: 'How many watches tonight?' })).getByText('At least 2 watches: up to 3 on each, for 5 characters.')).toBeTruthy();
  });
});

// Make camp, blocked (plan scene-point-to-point B18; p2p-23; its ⚑ 7 ruled 2026-11-18: the pop-up is the rule, the
// database refuses nothing). The words of the pop-up; the tent's own tap is clicked through in sceneTools.test.tsx.
describe('why Make camp is blocked (B18)', () => {
  // Purpose: with nothing waiting, at a place the pack doesn't mark, nothing blocks a camp.
  it('nothing blocks a camp with no encounter waiting and no mark', () => {
    expect(whyNoCamp({ encountersWaiting: 0, noCampAt: null })).toBeNull();
  });

  // Purpose: while an encounter waits the pop-up is titled as the button and says so, and where to deal with it.
  it('one encounter waiting: says so and where to answer it', () => {
    expect(whyNoCamp({ encountersWaiting: 1, noCampAt: null })).toEqual({ title: 'Make camp', words: 'An encounter is waiting. Start it or dismiss it behind the "!", then make camp.' });
  });

  // Purpose: with several waiting, the count is given and the words agree with it.
  it('several waiting: the count, in the plural', () => {
    expect(whyNoCamp({ encountersWaiting: 3, noCampAt: null })?.words).toBe('3 encounters are waiting. Start or dismiss them behind the "!", then make camp.');
  });

  // Purpose: at a Location the pack marks "no camp here" the pop-up has its own words, naming the place and what to do.
  it('a Location marked "no camp here": its own words, naming the place', () => {
    expect(whyNoCamp({ encountersWaiting: 0, noCampAt: 'The Wreck' })).toEqual({ title: 'Make camp', words: 'The adventure pack says there is no camp at The Wreck. Move on, then make camp.' });
  });

  // Purpose: with both, the waiting encounter is said first: it is the one thing the GM can clear where they stand.
  it('both at once: the waiting encounter is said', () => {
    expect(whyNoCamp({ encountersWaiting: 1, noCampAt: 'The Wreck' })?.words).toMatch(/^An encounter is waiting\./);
  });

  // Purpose (the review of #1020): what the app has not read yet is not "nothing". While either read is still coming,
  // the pop-up says it is still reading and to try again in a moment.
  it('still reading: says so, and to try again in a moment', () => {
    expect(whyNoCamp({ encountersWaiting: 0, noCampAt: null, unread: 'reading' })).toEqual({ title: 'Make camp', words: 'Still reading what is waiting here. Try again in a moment.' });
  });

  // Purpose (the review of #1020): a read that failed is not "nothing" either: the pop-up says it couldn't read, in
  // the app's usual words for a lost connection.
  it('a read that failed: says it could not read, and to check the connection', () => {
    expect(whyNoCamp({ encountersWaiting: 0, noCampAt: null, unread: 'failed' })).toEqual({ title: 'Make camp', words: "Couldn't read what is waiting here. Check your connection and try again." });
  });

  // Purpose: what is known for sure is said before what is not: an encounter known to wait, or a mark that was read,
  // is the reason given even while the other read is missing.
  it('a known reason is said before a missing read', () => {
    expect(whyNoCamp({ encountersWaiting: 2, noCampAt: null, unread: 'failed' })?.words).toMatch(/^2 encounters are waiting\./);
    expect(whyNoCamp({ encountersWaiting: 0, noCampAt: 'The Wreck', unread: 'reading' })?.words).toMatch(/no camp at The Wreck/);
  });

  // Purpose: a very long place name is given whole, never cut, so the GM reads which place it is.
  it('a long name is given whole', () => {
    const long = 'The Long Stair of the Drowned Customs House below the Old Lantern, seaward side';
    expect(whyNoCamp({ encountersWaiting: 0, noCampAt: long })?.words).toContain(long);
  });
});

// A heal never lowers hit points (FX3-13, #835): a good rest at camp heals as the scene's rest pad does.
describe("a good rest's heal with no HP maximum (FX3-13)", () => {
  // Purpose: a good rest offers its heal to a character with no HP maximum and adds the amount, never healing them to 0.
  it('heals a character with no maximum by the amount', async () => {
    const written: unknown[] = [];
    const healing = () => {
      const chain = table();
      chain.update = (columns: unknown) => {
        written.push(columns);
        chain.then = (resolve: (v: unknown) => void) => resolve({ data: [{ id: 'reed', hp_current: 5 }], error: null });
        return chain;
      };
      return chain;
    };
    const db = { rpc, from: healing } as unknown as Db;
    const info = campInfo({ setting: settingOf(nightRules), mode: nightExploration.modes[0]!, modes: nightExploration.modes, units, choices: {}, gm: false })!;
    const noMax = members.map((m) => ({ ...m, hpCurrent: 4, hpMax: null }));
    render(
      <ToastHost>
        <CampCard db={db} user={player} campaign={campaign} groupLabel={null} info={info} camp={camp} entries={[entry('sleep', { actorId: 'reed', outcome: 'good' })]} members={noMax} now={0} hour={3600} onChanged={() => undefined} />
      </ToastHost>,
    );
    expect(screen.getByText('A good rest: heal 1 HP to:')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Heal 1' }));
    expect(await screen.findByText('Healed 1 HP: Reed the Ferrywarden')).toBeTruthy();
    expect(written).toEqual([{ hp_current: 5 }]);
  });
});

// The GM's view as a player shows exactly what that player sees (pg32-3; #1071): the camp card too.
describe("the camp card in the GM's view as a player (#1071)", () => {
  const viewRules = {
    ...rules,
    exploration: {
      modes: [
        {
          ...rules.exploration.modes[0]!,
          camp: {
            ...rules.exploration.modes[0]!.camp,
            procedure: [...rules.exploration.modes[0]!.camp.procedure, { id: 'night', name: 'Night check', icon: 'watch', kind: 'check' }],
          },
        },
      ],
    },
  };
  const viewExploration = readExploration([viewRules]);

  // Purpose: in the GM's view as Sam, the camp card lists only Sam's characters to eat, hides the GM-only "Not eaten
  // yet" line, and offers the player's night note behind its ⓘ; a tap on Eat still runs (as the GM, through can()).
  it("lists only the viewed player's characters and hides the GM-only lines; the GM's taps still run", async () => {
    // Moss (Kit's) carries food too: the view as Sam never offers it to Reed.
    const withMoss = () => {
      const chain = table();
      chain.then = (resolve: (v: unknown) => void) => resolve({ data: [...lines, line('moss-eel', 'moss', 'eel', 'Eel', 1, 'fresh')], error: null });
      return chain;
    };
    const db = { rpc, from: withMoss } as unknown as Db;
    const info = campInfo({ setting: settingOf(viewRules), mode: viewExploration.modes[0]!, modes: viewExploration.modes, units, choices: {}, gm: false })!;
    render(
      <ToastHost>
        <PlayerViewContext.Provider value={{ player: 'Sam', character: 'Reed the Ferrywarden' }}>
          <CampCard db={db} user={gmUser} campaign={campaign} groupLabel={null} info={info} camp={camp} entries={[]} members={members} now={0} hour={3600} onChanged={() => undefined} {...({ player: 'sam' } as object)} />
        </PlayerViewContext.Provider>
      </ToastHost>,
    );
    expect(screen.getAllByRole('button', { name: 'Eat' }).length).toBe(1);
    expect(screen.queryByText(/Not eaten yet|Everyone has eaten/)).toBeNull();
    // The player's night note is behind the ⓘ beside the step's name (#1133 C-34), not on the face.
    expect(screen.queryByText('The GM rolls it in the night.')).toBeNull();
    expect(screen.getByRole('button', { name: 'The GM rolls it in the night.' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Eat' }));
    const sheet = await screen.findByRole('dialog', { name: 'What does Reed the Ferrywarden eat?' });
    await within(sheet).findByText('Eel ×2 (fresh)');
    expect(within(sheet).queryByText(/Moss/)).toBeNull();
    await userEvent.click(within(sheet).getByText('Eel ×2 (fresh)'));
    expect(rpc).toHaveBeenCalledWith('eat_at_camp', expect.objectContaining({ camp: 'camp-1', actor: 'reed', line: 'eel' }));
  });
});

// #1133 group e (rules 3 and 4; Francis's pick of 19 Dec 2026, "Take your advice"): the camp's buttons draw their icon at
// the left of the word, and its explainer lines are off the face, behind an ⓘ or gone.
describe('the camp card, #1133 group e', () => {
  const iconFirst = (button: HTMLElement) => button.firstElementChild?.tagName.toLowerCase() === 'svg';

  // Purpose (C-3): the camp's talk answers It worked and It didn't work each draw their icon first.
  it("the camp's talk: It worked and It didn't work each draw their icon first", () => {
    show([], gmUser);
    expect(iconFirst(screen.getByRole('button', { name: 'It worked' }))).toBe(true);
    expect(iconFirst(screen.getByRole('button', { name: 'It didn’t work' }))).toBe(true);
  });

  // Purpose (C-4): Slept well draws its icon first; Slept badly has none of the app's that fits, so it stays words only.
  it('the sleep step: Slept well draws its icon first, Slept badly none', () => {
    showNight();
    expect(iconFirst(screen.getByRole('button', { name: 'Slept well' }))).toBe(true);
    expect(screen.getByRole('button', { name: 'Slept badly' }).querySelector('svg')).toBeNull();
  });

  // Purpose (C-35): a quick camp's how-to is off the face; it opens from the ⓘ beside "Quick camp".
  it("a quick camp: its line opens from the ⓘ beside Quick camp, not the face", async () => {
    const db = { rpc, from: () => table() } as unknown as Db;
    const info = campInfo({ setting, mode, modes: exploration.modes, units, choices: {}, gm: false })!;
    render(
      <ToastHost>
        <CampCard db={db} user={player} campaign={campaign} groupLabel={null} info={info} camp={{ ...camp, quick: true }} entries={[]} members={members} now={0} hour={3600} onChanged={() => undefined} />
      </ToastHost>,
    );
    const about = 'Quick camp: one tap, as the optional rule says. The night passes on Next day.';
    expect(screen.getByText('Quick camp')).toBeTruthy();
    expect(screen.queryByText(about)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: about }));
    expect(within(await screen.findByRole('dialog', { name: 'Quick camp' })).getByText(about)).toBeTruthy();
  });

  // Purpose (C-36): with no firewood in the player's packs, the fuel sheet says that fact only; "Someone with some can
  // add it, or gather more." is gone.
  it('the fuel sheet with no firewood says the fact only', async () => {
    const noWood = () => {
      const chain = table();
      chain.then = (resolve: (v: unknown) => void) => resolve({ data: lines.filter((l) => l.id !== 'wood'), error: null });
      return chain;
    };
    const db = { rpc, from: noWood } as unknown as Db;
    const info = campInfo({ setting, mode, modes: exploration.modes, units, choices: {}, gm: false })!;
    render(
      <ToastHost>
        <CampCard db={db} user={player} campaign={campaign} groupLabel={null} info={info} camp={camp} entries={[]} members={members} now={0} hour={3600} onChanged={() => undefined} />
      </ToastHost>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Add firewood from packs' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Add firewood from packs' }));
    expect(await sheet.findByText('No firewood in your packs.')).toBeTruthy();
    expect(sheet.queryByText(/gather more/)).toBeNull();
  });

  // Purpose (C-39, C-40): with everyone on a watch, the + Add pop-up says so; how to move someone and the cap open from
  // their ⓘ, neither on the face.
  it("the watches' + Add with everyone on a watch: the how-to and the cap open from their ⓘ", async () => {
    showNight([entry('watches', { actorId: 'reed', watches: [['reed', 'moss']] })]);
    await userEvent.click(screen.getByRole('button', { name: 'Add to the 2nd watch' }));
    const pop = within(screen.getByRole('dialog', { name: 'Add to the 2nd watch' }));
    expect(pop.getByText('Everyone is on a watch.')).toBeTruthy();
    const move = 'To move someone here, take them off their watch first (✕).';
    expect(pop.queryByText(move)).toBeNull();
    expect(pop.queryByText('Up to 3 on each watch.')).toBeNull();
    expect(pop.getByRole('button', { name: 'Up to 3 on each watch.' })).toBeTruthy();
    await userEvent.click(pop.getByRole('button', { name: move }));
    expect(within(await screen.findByRole('dialog', { name: 'Everyone is on a watch.' })).getByText(move)).toBeTruthy();
  });
});
