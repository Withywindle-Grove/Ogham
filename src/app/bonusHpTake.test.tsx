// @vitest-environment jsdom
// Taking a trait's temporary hit points and what the hit points box shows of them (pp-28, pp-33, ticket #637; page 66 of
// december, approved 2026-12-06). Seam 2: the screens rendered over an invented setting. Purposes, in plain words:
//   1. A kindred's trait that grants temporary hit points has "Take temporary hit points" straight after its Counts line; a
//      picked trait that grants none has no button (66-A1).
//   2. Its tap asks for the roll: the dice for the character's level named ("Roll 2d4"), the stepper opening at the
//      middle (5), a step past the limit saying what the dice roll in a toast; taking them keeps the amount, the trait
//      as their source and "until rest", closes the ask and the entry, and shows "Took 4 temporary hit points from Moss
//      hide" with Undo, which puts back what was there (66-B1, C1).
//   3. With some of its own left, the ask says the roll takes their place, and it does (66-B2); another source's points
//      stay, the roll is added to them, and the ask says that (#2380).
//   4. A figure worked out (the formula `level`) is taken at once, with no ask.
//   5. The hit points box shows the band, "+4 temporary" with "Moss hide, until you rest", and never counts the bonus into
//      its figure (66-C1); none held: no band.
//   6. − takes the bonus first, a point a tap: three taps leave hit points as they are and the toast's second line is
//      "3 from temporary HP, 0 from HP"; six cross into hit points, "4 from temporary HP, 2 from HP"; one write, one log line;
//      Undo puts back both, the bonus with its source (66-D1, D2; R1, R7).
//   7. The pop-up's line "Temporary" steps them (#2380): one Set keeps both numbers, with the ability's source and end;
//      left alone, a typed figure at or under the most leaves them as they are.
//   8. Temporary hit points past their end on the clock show no band.
//   9. Someone who may not take them still sees the button; its tap says who may (R8).
//  10. The character overview a marching circle opens says "+4 temporary" with the bar (R4; #1128 moved it from under the
//      circle); how a grant ends is read from its length.
// Every name and number is invented (hard rule 2).
import { cleanup, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { toCharacterRef } from '../modules/characters/commands.ts';
import { grantBonusHp, setHp } from '../modules/characters/hp.ts';
import { registry } from './services.ts';
import { undoNewestFromLog } from '../testing/logUndo.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { LogView } from './LogView.tsx';
import { forgetFileLinks } from '../core/files.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import { traitsOf } from '../modules/characters/bonuses.ts';
import { countsContext, traitEntry } from '../modules/characters/listEntries.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { Icon } from '../ui/icons.tsx';
import { Root } from './App.tsx';
import { addP1Character, P1_CAMPAIGN, P1_CHARACTER } from '../testing/layoutP1Character.ts';
import { bonusEndOf, useBonusHpHeld } from './bonusHpHeld.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { CharacterOverview } from './CharacterOverview.tsx';
import { whoMayChange } from './whoMayChange.ts';
import { openTab } from '../testing/playerTabs.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const MOSS = { name: 'Moss hide', note: 'Moss grows thick on your skin after a rest.', grantsTempHp: { byLevel: [{ level: 1, dice: '1d4' }, { level: 3, dice: '2d4' }], duration: 'until rest' } };
const BARK = { name: 'Bark sense', note: 'You feel the trees close by.', grantsTempHp: { formula: 'level', duration: 'until rest' } };
const hedgeGifts = { id: 'hedge-gifts', name: 'Hedge gifts', entries: [{ id: 'reed-whistle', name: 'Reed whistle', blurb: 'You call birds to you.' }] };

let world: FakeWorld;
const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean; from?: string };

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Sam plays Reed, a level 3 Bog folk Lantern Warden (9 of 9 hit points) who picked Reed whistle; his kindred has Moss hide (and `trait`). */
function fenWorld({ held, trait = MOSS, retired = false }: { held?: Record<string, unknown>; trait?: Record<string, unknown>; retired?: boolean } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r.id === 'bog-folk' ? { ...r, abilities: [...(Array.isArray(r.abilities) ? r.abilities : []), trait] } : r);
  for (const c of pack.classes!) entry('class', c);
  for (const h of pack.hooks!) entry('hook', h);
  for (const t of pack.fieldTemplates!) entry('fieldTemplate', t);
  entry('traitList', hedgeGifts);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const fields = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => f.key !== 'hp' && !f.from);
  fields.forEach((f, order) => {
    const type = f.type === 'list' && !f.choices?.length ? 'text' : f.type;
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: !!f.required, from_list: null, created_at: '2026-10-18T12:00:00Z' });
  });
  world.tables.field_definitions.push({ id: 'field-gift', campaign_id: campaign, applies_to: 'pc', key: 'gift', label: 'Hedge gift', type: 'list', choices: [], field_group: 'Details', sort_order: fields.length, show_on_card: false, hidden: false, fill: null, required: false, from_list: 'hedge-gifts', created_at: '2026-10-18T12:00:00Z' });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: me, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === reed)!, { level: 3, hp_current: 9, hp_max: 9, race_ref: 'bog-folk', fields: { MUS: 10, NIM: 10, gift: 'reed-whistle' }, classes: [{ classRef: 'lantern-warden', level: 3, xp: 0 }], ...(held ?? {}) });
  world.addMember(campaign, me, 'player', reed);
  if (retired) world.tables.campaigns.find((c) => c.id === campaign)!.retired_at = '2026-10-22T09:00:00Z';
  world.signInAs(me);
  return { campaign, reed };
}

const HELD_4 = { bonus_hp: 4, bonus_hp_source: { id: 'kindred:9', name: 'Moss hide' }, bonus_hp_until_rest: true, bonus_hp_ends_at: null };
const actor = (id: string) => world.tables.actors.find((a) => a.id === id)!;

async function openPlayer() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('region', { name: 'Vitals' });
  return user;
}

/** The full sheet open, then a kindred trait's entry opened from the Traits section. */
async function openTrait(name: string) {
  const user = await openPlayer();
  await openFullSheetFromMenu(user);
  const traits = within(await screen.findByRole('region', { name: 'Traits' }));
  await user.click(traits.getByRole('button', { name: new RegExp(`^${name}`) }));
  return { user, entry: within(await screen.findByRole('dialog', { name })) };
}

describe('taking a trait’s temporary hit points (pp-33)', () => {
  // Purpose 1.
  it('puts the button straight after the Counts line of a trait that grants them, and none on one that does not', async () => {
    fenWorld();
    const { user, entry } = await openTrait('Moss hide');
    const counts = entry.getByText('Temporary hit points at your level (3): 2d4, until you rest.');
    const take = entry.getByRole('button', { name: 'Take temporary hit points' });
    // Straight after it in the entry's order: the Counts line, then the button.
    expect(counts.compareDocumentPosition(take) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(entry.getByRole('button', { name: 'Close' }));
    // The pick shows twice since #691: as a chip and as its Details value; both open the same entry.
    await user.click((await screen.findAllByRole('button', { name: 'Reed whistle: open its entry' }))[0]!);
    const reed = within(await screen.findByRole('dialog', { name: 'Reed whistle' }));
    expect(reed.queryByRole('button', { name: 'Take temporary hit points' })).toBeNull();
  });

  // Purpose 2.
  // Purpose: the tap asks for the roll; a step past the limit says what the dice roll in the pop-up from the stepper's
  // button; taking them keeps the amount, source and end, closes the ask and the entry with no toast, and the log's Undo
  // puts back none.
  it('asks for the roll, keeps what is taken with its source and end with no toast, and the log’s Undo puts back none', async () => {
    const { reed, campaign } = fenWorld();
    const { user, entry } = await openTrait('Moss hide');
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    const ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    expect(ask.getByText('Moss hide’s temporary hit points, at your level (3). They last until you rest.')).toBeTruthy();
    expect(ask.getByText('Roll 2d4')).toBeTruthy();
    expect(ask.getByText('2d4 rolls 2 to 8.')).toBeTruthy();
    expect(ask.getByRole('button', { name: 'Take 5 temporary hit points' })).toBeTruthy();
    // The standard look (std-5, prt-7; #2380): no title, which would repeat the tapped button; Back in the first row, not the foot.
    expect(ask.queryByRole('heading')).toBeNull();
    expect(ask.getByRole('button', { name: 'Back' }).closest('.dialog__head')).toBeTruthy();
    // #1133 C-28 (Francis, 2026-12-19): Back carries the back arrow and Take the grabbing hand, at the left of the words.
    const back = render(<Icon name="back" size={20} />).container.querySelector('svg')!.innerHTML;
    expect(ask.getByRole('button', { name: 'Back' }).firstElementChild!.innerHTML).toBe(back);
    expect(ask.getByRole('button', { name: 'Take 5 temporary hit points' }).firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.grab.d);
    // Down to the least it rolls, then one past it: the pop-up from the button says why and the figure stays.
    for (let i = 0; i < 4; i += 1) await user.click(ask.getByRole('button', { name: 'Less Roll 2d4' }));
    expect(ask.getByRole('button', { name: 'Take 2 temporary hit points' })).toBeTruthy();
    expect(await tipSays('2d4 rolls 2 to 8.')).toBeTruthy();
    // Escape closes the pop-up and changes nothing.
    await closeTip(user);
    await user.click(ask.getByRole('button', { name: 'More Roll 2d4' }));
    await user.click(ask.getByRole('button', { name: 'More Roll 2d4' }));
    await user.click(ask.getByRole('button', { name: 'Take 4 temporary hit points' }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(4));
    expect(actor(reed).bonus_hp_source).toMatchObject({ name: 'Moss hide' });
    expect(actor(reed).bonus_hp_until_rest).toBe(true);
    expect(world.tables.events.filter((e) => e.type === 'character.grantBonusHp')).toHaveLength(1);
    // The ask and the entry close; no toast says what was taken.
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Take temporary hit points' })).toBeNull());
    expect(screen.queryByRole('dialog', { name: 'Moss hide' })).toBeNull();
    expect(screen.queryByText('Took 4 temporary hit points from Moss hide')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    const sam = actor(reed).owner_user_id as string;
    expect((await undoNewestFromLog(world, { id: sam, roles: { [campaign]: 'player' } }, campaign, 'character.grantBonusHp')).ok).toBe(true);
    await vi.waitFor(() => expect(actor(reed).bonus_hp ?? null).toBeNull());
  });

  /** Sam also plays Moth; the grant of 3 temporary hit points to Moth, as Sam's own change. */
  function addMoth(campaign: string, reed: string) {
    const sam = actor(reed).owner_user_id as string;
    const moth = world.addCharacter(campaign, 'Moth', { ownerId: sam, approval: 'approved' });
    Object.assign(actor(moth), { hp_current: 6, hp_max: 6 });
    const me: CurrentUser = { id: sam, roles: { [campaign]: 'player' } };
    const grantMoth = async () => {
      const done = await runCommand(registry, world.db, me, grantBonusHp, { character: toCharacterRef(actor(moth) as Parameters<typeof toCharacterRef>[0]), amount: 3, source: { name: 'Moss hide' }, ends: 'rest' });
      if (!done.ok) throw new Error(done.message);
    };
    return { moth, me, grantMoth };
  }

  // Retro of #651, item 3 (the take's door): with no toast, the log's Undo of the newest grant by this person takes back
  // the grant that was taken last, even when the same person granted another character temporary hit points just before it.
  it('with no toast after the take, the log’s Undo takes back the grant taken last, and leaves another’s made just before', async () => {
    const { campaign, reed } = fenWorld();
    const { moth, me, grantMoth } = addMoth(campaign, reed);
    const { user, entry } = await openTrait('Moss hide');
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    const ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    await grantMoth();
    await user.click(ask.getByRole('button', { name: 'Take 5 temporary hit points' }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(5));
    expect(screen.queryByText('Took 5 temporary hit points from Moss hide')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(actor(moth).bonus_hp).toBe(3);
    // The log's own line for Reed's grant, as the person undoes it (review of #1337, nit 5: not the newest-change helper).
    cleanup();
    render(<LogView db={world.db} user={me} campaignId={campaign} />);
    const reedLine = (await screen.findAllByRole('button', { name: /Reed/ })).find((b) => !/^Undo/.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))!;
    await user.click(reedLine);
    await user.click(await screen.findByRole('button', { name: /^Undo: .*Reed/ }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp ?? null).toBeNull());
    expect(actor(moth).bonus_hp).toBe(3);
  });

  // Retro of #651, item 3 (the log's door): the log's Undo of the same grant leaves the same state as the toast's,
  // Reed's grant gone and Moth's kept.
  it('the log’s Undo takes back this character’s grant and leaves another’s', async () => {
    const { campaign, reed } = fenWorld();
    const { moth, me, grantMoth } = addMoth(campaign, reed);
    const granted = await runCommand(registry, world.db, me, grantBonusHp, { character: toCharacterRef(actor(reed) as Parameters<typeof toCharacterRef>[0]), amount: 5, source: { name: 'Moss hide' }, ends: 'rest' });
    expect(granted.ok).toBe(true);
    await grantMoth();
    const user = userEvent.setup();
    render(<LogView db={world.db} user={me} campaignId={campaign} />);
    const reedLine = (await screen.findAllByRole('button', { name: /Reed/ })).find((b) => !/^Undo/.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))!;
    await user.click(reedLine);
    await user.click(await screen.findByRole('button', { name: /^Undo: .*Reed/ }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp ?? null).toBeNull());
    expect(actor(moth).bonus_hp).toBe(3);
  });

  // Purpose 3.
  it('says a new roll of the same trait replaces what is left, and replaces it', async () => {
    const { reed } = fenWorld({ held: { ...HELD_4, bonus_hp: 2 } });
    const { user, entry } = await openTrait('Moss hide');
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    const ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    expect(ask.getByText('You have +2 temporary left.')).toBeTruthy();
    expect(ask.getByText(/This roll takes its place: it is not added\./)).toBeTruthy();
    await user.click(ask.getByRole('button', { name: 'More Roll 2d4' }));
    await user.click(ask.getByRole('button', { name: 'More Roll 2d4' }));
    await user.click(ask.getByRole('button', { name: 'Take 7 temporary hit points' }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(7));
  });

  // Purpose (#2380): a roll is added to points another source gave, and the ask says so; the same trait's roll again takes
  // the place of its own points alone, and the ask names them.
  it('says a roll is added to points by hand, and the next one takes the place of the trait’s own only', async () => {
    const { reed } = fenWorld({ held: { bonus_hp: 3, bonus_hp_source: { name: 'by hand' }, bonus_hp_until_rest: false, bonus_hp_ends_at: null } });
    const { user, entry } = await openTrait('Moss hide');
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    let ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    expect(ask.getByText('You have +3 temporary left.').parentElement!.textContent).toBe('You have +3 temporary left. This roll is added.');
    await user.click(ask.getByRole('button', { name: 'Take 5 temporary hit points' }));
    await vi.waitFor(() => expect(actor(reed)).toMatchObject({ bonus_hp: 8, bonus_hp_source: { name: 'Moss hide' }, bonus_hp_until_rest: true }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Take temporary hit points' })).toBeNull());
    await user.click(within(await screen.findByRole('region', { name: 'Traits' })).getByRole('button', { name: /^Moss hide/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Moss hide' })).getByRole('button', { name: 'Take temporary hit points' }));
    ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    expect(ask.getByText('You have +8 temporary left.').parentElement!.textContent).toBe('You have +8 temporary left. This roll takes the place of the 5 from Moss hide. The rest stay.');
    await user.click(ask.getByRole('button', { name: 'More Roll 2d4' }));
    await user.click(ask.getByRole('button', { name: 'Take 6 temporary hit points' }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(9));
  });

  // Purpose 4.
  // Purpose: a figure worked out is taken at once, with no ask and no toast (the band shows it).
  it('takes a figure worked out at once, with no ask and no toast', async () => {
    const { reed } = fenWorld({ trait: BARK });
    const { user, entry } = await openTrait('Bark sense');
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(3));
    expect(screen.queryByRole('dialog', { name: 'Take temporary hit points' })).toBeNull();
    expect(screen.queryByText('Took 3 temporary hit points from Bark sense')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  // Purpose 4, when the clock can't be read (#718, item 1): a length on the clock whose clock read fails takes nothing and
  // says so, rather than keeping temporary hit points with no end; a length the app can't read is still taken with no end.
  // The clock fails only once the screen is open: on a player's own screen it comes in the campaign store's one first
  // read, and a failed first read draws the Error line alone (pst-4), so the take's own clock read is the one that fails.
  it('with the clock unread, a length on the clock takes nothing and says so; a length it cannot read is still taken', async () => {
    const timed = { name: 'Bark sense', note: 'You feel the trees close by.', grantsTempHp: { formula: 'level', duration: '6 turns' } };
    const { reed } = fenWorld({ trait: timed });
    const { user, entry } = await openTrait('Bark sense');
    const from = world.db.from.bind(world.db);
    const failing: unknown = new Proxy({}, { get: (_t, key) => (key === 'then' ? (done: (r: unknown) => void) => done({ data: null, error: { message: 'Failed to fetch' } }) : () => failing) });
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'campaign_clocks' ? failing : from(table as never))) as typeof world.db.from);
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    expect(await screen.findByText("Couldn't read the campaign's clock. Nothing was taken. Try again.")).toBeTruthy();
    expect(actor(reed).bonus_hp ?? 0).toBe(0);
    expect(screen.queryByText(/^Took /)).toBeNull();
  });

  it('with the clock unread, a length the app cannot read ("until dawn") is still taken with no end', async () => {
    const { reed } = fenWorld({ trait: { ...BARK, grantsTempHp: { formula: 'level', duration: 'until dawn' } } });
    const { user, entry } = await openTrait('Bark sense');
    const from = world.db.from.bind(world.db);
    const failing: unknown = new Proxy({}, { get: (_t, key) => (key === 'then' ? (done: (r: unknown) => void) => done({ data: null, error: { message: 'Failed to fetch' } }) : () => failing) });
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'campaign_clocks' ? failing : from(table as never))) as typeof world.db.from);
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(3));
  });

  // Purpose (#2462): a length the pack writes as a dawn ends at the next one, worked out from the clock at the tap, and
  // the box says "until dawn"; one that no night ends is taken with no end; an open one keeps the book's words.
  it('ends them at the next dawn, or not at all, as the pack says', async () => {
    const take = async (duration: object, dawnAndDusk?: object) => {
      cleanup();
      world = createFakeDb();
      forgetCampaignSetting();
      const { reed } = fenWorld({ trait: { ...BARK, grantsTempHp: { formula: 'level', duration } } });
      const campaign = world.tables.campaigns[0]!;
      if (dawnAndDusk) campaign.settings = { ...(campaign.settings as object | null), dawnAndDusk };
      const { user, entry } = await openTrait('Bark sense');
      await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
      await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(3));
      const { bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at } = actor(reed);
      return [bonus_hp_source, bonus_hp_until_rest, bonus_hp_ends_at];
    };
    expect(await take({ value: 1, unit: 'dawn' })).toEqual([expect.objectContaining({ name: 'Bark sense', untilDawn: true }), false, 6 * 3600]);
    // The GM's own hour of dawn (#2421).
    expect(await take({ value: 1, unit: 'dawn' }, { dawn: 8 * 3600, dusk: 20 * 3600 })).toEqual([expect.objectContaining({ untilDawn: true }), false, 8 * 3600]);
    expect(await take({ value: 1, unit: 'rest', night: 'stays' })).toEqual([expect.not.objectContaining({ words: expect.anything() }), false, null]);
    expect(await take({ value: 1, unit: 'rest', text: 'Until the traveler rests.' })).toEqual([expect.objectContaining({ words: 'Until the traveler rests.' }), true, null]);
  });

  // Purpose 9: the tap says who may in the pop-up from Take, never the centred sheet (review of #1337, Important 4).
  it('shows the button to someone who may not take them, and its tap says who may in the pop-up from the button', async () => {
    fenWorld({ retired: true });
    const { user, entry } = await openTrait('Moss hide');
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    expect(await tipSays('Take temporary hit points')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Take temporary hit points' })).toBeNull();
    expect(screen.queryByText('Roll 2d4')).toBeNull();
    const sam = { id: 'sam', roles: { ash: 'player' } } as unknown as CurrentUser;
    const bram = { id: 'bram', campaignId: 'ash', ownerType: 'user', ownerUserId: 'tam', approval: 'approved', archived: false, name: 'Bram' } as MyCharacter;
    expect(whoMayChange(sam, bram, 'Bram’s temporary hit points', 'take')).toBe('Only Bram’s player and the GM can take Bram’s temporary hit points.');
  });
});

describe('the hit points box with temporary hit points (pp-33)', () => {
  const figure = (words: string) => screen.getByRole('button', { name: `Hit points ${words}. Type a value` });
  const damage = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Take 1 damage' }));
  const setHps = () => world.tables.events.filter((e) => e.type === 'character.setHp');

  // Purpose 5.
  it('draws the band under the bar, never counted into the figure; none held, no band', async () => {
    fenWorld({ held: HELD_4 });
    await openPlayer();
    expect(figure('9 of 9, and 4 temporary')).toBeTruthy();
    const band = screen.getByRole('img', { name: '4 temporary hit points from Moss hide, until you rest' });
    expect(within(band).getByText('+4 temporary')).toBeTruthy();
    expect(band.querySelectorAll('.hp-band__pip')).toHaveLength(4);
    cleanup();
    world = createFakeDb();
    forgetCampaignSetting();
    fenWorld();
    await openPlayer();
    expect(document.querySelector('.hp-band')).toBeNull();
  });

  // Purpose 6: inside the bonus. Three taps take the bonus first and leave hit points as they are, in one write; a burst
  // that took temporary hit points keeps its toast with Undo and the split (⚑ 1 of #1337's review, ruled 18 Dec: + never
  // refills the bonus, so a mis-tap needs a quick way back).
  it('takes the bonus first: three taps leave hit points as they are, with the split in a toast with Undo, in one write', async () => {
    const { reed } = fenWorld({ held: HELD_4 });
    const user = await openPlayer();
    await damage(user);
    await damage(user);
    await damage(user);
    expect(figure('9 of 9, and 1 temporary')).toBeTruthy();
    // Hit points still at their most, so the built words say so; the second line is the split.
    expect(screen.getByText('Took 3 damage, 9 of 9, at the most')).toBeTruthy();
    expect(screen.getByText('3 from temporary HP, 0 from HP')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /^1 temporary hit point.* from Moss hide, until you rest$/ })).toBeTruthy();
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(1), { timeout: 4000 });
    expect(actor(reed).hp_current).toBe(9);
    expect(setHps()).toHaveLength(1);
  });

  // Purpose 6: crossing into hit points, and both doors of Undo. Six taps empty the bonus and cross into hit points, with
  // the toast and its split; the toast's Undo and the log's Undo each put back both, the bonus with its source, and
  // leave the same state.
  it('crosses into hit points once the bonus is gone, and the toast’s Undo and the log’s Undo each put back both, the bonus with its source', async () => {
    const { reed, campaign } = fenWorld({ held: HELD_4 });
    const sam = actor(reed).owner_user_id as string;
    const backAgain = () => ({ hp: actor(reed).hp_current, bonus: actor(reed).bonus_hp, source: (actor(reed).bonus_hp_source as { name?: string } | null)?.name, untilRest: actor(reed).bonus_hp_until_rest });
    const user = await openPlayer();
    for (let i = 0; i < 6; i += 1) await damage(user);
    expect(screen.getByText('Took 6 damage, 7 of 9')).toBeTruthy();
    expect(screen.getByText('4 from temporary HP, 2 from HP')).toBeTruthy();
    expect(figure('7 of 9')).toBeTruthy();
    expect(document.querySelector('.hp-band')).toBeNull();
    await vi.waitFor(() => expect(actor(reed).hp_current).toBe(7), { timeout: 4000 });
    expect(actor(reed).bonus_hp ?? null).toBeNull();
    expect(setHps()).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(4));
    const fromToast = backAgain();
    expect(fromToast).toEqual({ hp: 9, bonus: 4, source: 'Moss hide', untilRest: true });
    // The log's door, on a second burst like it: the same state.
    for (let i = 0; i < 6; i += 1) await damage(user);
    await vi.waitFor(() => expect(actor(reed).hp_current).toBe(7), { timeout: 4000 });
    expect((await undoNewestFromLog(world, { id: sam, roles: { [campaign]: 'player' } }, campaign, 'character.setHp')).ok).toBe(true);
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(4));
    expect(backAgain()).toEqual(fromToast);
  });

  // Purpose 7.
  // Purpose (#2380): points added in the pop-up join an ability's points: one write, and its source and end stay.
  it('points added in the pop-up join the ability’s: the source and the end stay, in one write with the hit points', async () => {
    const { reed } = fenWorld({ held: HELD_4 });
    const user = await openPlayer();
    await user.click(figure('9 of 9, and 4 temporary'));
    const sheet = within(await screen.findByRole('dialog', { name: 'Hit points' }));
    await user.click(sheet.getByRole('button', { name: 'More temporary hit points' }));
    await user.clear(sheet.getByLabelText('Current HP (max 9)'));
    await user.type(sheet.getByLabelText('Current HP (max 9)'), '7');
    await user.click(sheet.getByRole('button', { name: 'Set' }));
    await vi.waitFor(() => expect(actor(reed)).toMatchObject({ hp_current: 7, bonus_hp: 5, bonus_hp_source: { id: 'kindred:9', name: 'Moss hide' }, bonus_hp_until_rest: true }));
    expect(setHps()).toHaveLength(1);
    expect(await screen.findByRole('img', { name: '5 temporary hit points from Moss hide, until you rest' })).toBeTruthy();
  });

  // Purpose (#2380): a burst that crosses the most up and then down is one log line, and its Undo gives back the hit
  // points, the amount, the source and the end.
  it('a burst over the most and back down is one log line, and its Undo gives back all four', async () => {
    const { reed, campaign } = fenWorld({ held: { ...HELD_4, bonus_hp: 1, hp_current: 8 } });
    const sam = actor(reed).owner_user_id as string;
    const user = await openPlayer();
    await user.click(screen.getByRole('button', { name: 'Heal 1' }));
    await user.click(screen.getByRole('button', { name: 'Add 1 temporary' }));
    expect(figure('9 of 9, and 2 temporary')).toBeTruthy();
    for (let i = 0; i < 4; i += 1) await damage(user);
    expect(figure('7 of 9')).toBeTruthy();
    await vi.waitFor(() => expect(actor(reed).hp_current).toBe(7), { timeout: 4000 });
    expect(actor(reed).bonus_hp ?? null).toBeNull();
    expect(setHps()).toHaveLength(1);
    expect((await undoNewestFromLog(world, { id: sam, roles: { [campaign]: 'player' } }, campaign, 'character.setHp')).ok).toBe(true);
    await vi.waitFor(() => expect(actor(reed)).toMatchObject({ hp_current: 8, bonus_hp: 1, bonus_hp_source: { id: 'kindred:9', name: 'Moss hide' }, bonus_hp_until_rest: true }));
  });

  // Purpose (#2380): a − then a + at the most gives the point back: the toast of the − goes, and nothing is sent.
  it('a − given back by + at the most takes its toast down and sends nothing', async () => {
    const { reed } = fenWorld({ held: HELD_4 });
    const user = await openPlayer();
    await damage(user);
    expect(screen.getByText('1 from temporary HP, 0 from HP')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Add 1 temporary' }));
    expect(figure('9 of 9, and 4 temporary')).toBeTruthy();
    expect(screen.queryByText('1 from temporary HP, 0 from HP')).toBeNull();
    await new Promise((done) => setTimeout(done, 2300));
    expect(setHps()).toHaveLength(0);
    expect(actor(reed).bonus_hp).toBe(4);
  });

  it('a typed figure leaves temporary hit points alone when their line is not touched', async () => {
    const { reed } = fenWorld({ held: HELD_4 });
    const user = await openPlayer();
    await user.click(figure('9 of 9, and 4 temporary'));
    const sheet = within(await screen.findByRole('dialog', { name: 'Hit points' }));
    expect(within(sheet.getByRole('group', { name: 'temporary hit points' })).getByText('4')).toBeTruthy();
    expect(sheet.queryByText(/stays as it is/)).toBeNull();
    const box = sheet.getByLabelText('Current HP (max 9)');
    await user.clear(box);
    await user.type(box, '5');
    await user.click(sheet.getByRole('button', { name: 'Set' }));
    await vi.waitFor(() => expect(actor(reed).hp_current).toBe(5));
    expect(actor(reed).bonus_hp).toBe(4);
  });

  // Purpose 8.
  it('shows no band once the clock has passed their end', async () => {
    const { campaign } = fenWorld({ held: { ...HELD_4, bonus_hp_until_rest: false, bonus_hp_ends_at: 600 } });
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 900;
    await openPlayer();
    await vi.waitFor(() => expect(document.querySelector('.hp-band')).toBeNull());
    expect(figure('9 of 9')).toBeTruthy();
  });

  // Purpose 8, when the clock can't be read (review of #651, finding 1): temporary hit points with an end on the clock are
  // drawn but take nothing, since they may have ended; a − tap takes from hit points and the bonus stays as stored.
  // On a player's own screen the clock comes in the campaign store's one read and cannot fail alone (perf P3b; no answer
  // keeps the last content, pst-4): the clock's own reads are the GM's view of the player's, as here.
  it('with the clock unread, draws a clock-ended bonus but takes nothing from it', async () => {
    const { campaign, reed } = fenWorld({ held: { ...HELD_4, bonus_hp_until_rest: false, bonus_hp_ends_at: 600 } });
    const from = world.db.from.bind(world.db);
    const failing: unknown = new Proxy({}, { get: (_t, key) => (key === 'then' ? (done: (r: unknown) => void) => done({ data: null, error: { message: 'Failed to fetch' } }) : () => failing) });
    // `from` is typed by the database's table names; this stand-in fails the clock's reads and passes every other one on.
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'campaign_clocks' ? failing : from(table as never))) as typeof world.db.from);
    world.signInAs(world.tables.members.find((m) => m.campaign_id === campaign && m.base_role === 'gm')!.user_id as string);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'View Reed’s sheet' }));
    await screen.findByRole('region', { name: 'Vitals' });
    expect(figure('9 of 9, and 4 temporary')).toBeTruthy();
    await damage(user);
    expect(figure('8 of 9, and 4 temporary')).toBeTruthy();
    expect(screen.queryByText(/from temporary HP/)).toBeNull();
    await vi.waitFor(() => expect(actor(reed).hp_current).toBe(8), { timeout: 4000 });
    expect(actor(reed).bonus_hp).toBe(4);
    // None is added to points that may have ended either (#2380): + at the most, and the pop-up's line, say why.
    await user.click(screen.getByRole('button', { name: 'Heal 1' }));
    await user.click(screen.getByRole('button', { name: 'Add 1 temporary' }));
    expect(await tipSays("Couldn't read the campaign's clock. Try again.")).toBeTruthy();
    await closeTip(user);
    await user.click(figure('9 of 9, and 4 temporary'));
    await user.click(within(await screen.findByRole('dialog', { name: 'Hit points' })).getByRole('button', { name: 'More temporary hit points' }));
    expect(await tipSays("Couldn't read the campaign's clock. Try again.")).toBeTruthy();
  });

  // Finding 4 of #651's review, the toast's door: a burst's Undo puts back this character's change, even when the same
  // person changed another character's hit points after it (Sam plays two). The box keeps its write's event when the
  // look-up after the write works; here that look-up fails, so the Undo looks the change up again, after the other one.
  it('the toast’s Undo of a burst that took temporary hit points undoes this character’s change, not a later one to another', async () => {
    const { campaign, reed } = fenWorld({ held: HELD_4 });
    const sam = actor(reed).owner_user_id as string;
    const moth = world.addCharacter(campaign, 'Moth', { ownerId: sam, approval: 'approved' });
    Object.assign(actor(moth), { hp_current: 6, hp_max: 6 });
    const from = world.db.from.bind(world.db);
    let logFails = false;
    const failing: unknown = new Proxy({}, { get: (_t, key) => (key === 'then' ? (done: (r: unknown) => void) => done({ data: null, error: { message: 'Failed to fetch' } }) : () => failing) });
    // `from` is typed by the database's table names; this stand-in fails the log's reads while asked to.
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => (table === 'events' && logFails ? failing : from(table as never))) as typeof world.db.from);
    const user = await openPlayer();
    logFails = true;
    await damage(user);
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(3), { timeout: 4000 });
    await new Promise((done) => setTimeout(done, 50));
    logFails = false;
    const me: CurrentUser = { id: sam, roles: { [campaign]: 'player' } };
    expect(await runCommand(registry, world.db, me, setHp, { character: toCharacterRef(actor(moth) as Parameters<typeof toCharacterRef>[0]), hpCurrent: 2 })).toMatchObject({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(4));
    expect(actor(moth).hp_current).toBe(2);
  });

  // Finding 4 of #651's review, the log's door: a burst's Undo puts back this character's change and leaves another
  // character's hit points (Sam plays two) as they were set before it.
  it('the log’s Undo of a burst that took temporary hit points undoes this character’s change, and leaves one made to another before it', async () => {
    const { campaign, reed } = fenWorld({ held: HELD_4 });
    const sam = actor(reed).owner_user_id as string;
    const moth = world.addCharacter(campaign, 'Moth', { ownerId: sam, approval: 'approved' });
    Object.assign(actor(moth), { hp_current: 6, hp_max: 6 });
    const me: CurrentUser = { id: sam, roles: { [campaign]: 'player' } };
    expect(await runCommand(registry, world.db, me, setHp, { character: toCharacterRef(actor(moth) as Parameters<typeof toCharacterRef>[0]), hpCurrent: 2 })).toMatchObject({ ok: true });
    const user = await openPlayer();
    await damage(user);
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(3), { timeout: 4000 });
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect((await undoNewestFromLog(world, me, campaign, 'character.setHp')).ok).toBe(true);
    await vi.waitFor(() => expect(actor(reed).bonus_hp).toBe(4));
    expect(actor(moth).hp_current).toBe(2);
  });
});

// The Player tab and the GM's view of it (66-C1, 66-E1), on P1's Brannoch (`bonushp`: Bark hide, picked, grants 2d4 at
// level 3): the entry opens from Details in the hosted sheet, while the hit points box reads the Player screen's own
// copy of the character, so the taking must reach both.
describe('on the Player tab and in the GM’s view (pp-33)', () => {
  const fenPack = pack;
  async function openBark(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Character' }));
    await user.click(screen.getByRole('button', { name: 'Abilities' }));
    const book = within(await screen.findByRole('dialog', { name: 'Abilities' }));
    await user.click(book.getByRole('button', { name: 'Bark hide' }));
    return book;
  }
  const vitals = () => within(screen.getByRole('region', { name: 'Vitals' }));

  // Purposes 2 and 5 on the Player tab: the ask opens over the Abilities book, Back comes back to the page, and once
  // taken the Vitals' box shows the band, with no toast; the log's Undo takes it away again.
  it('takes them from the Player tab: the ask over the ability’s page, the band in Vitals with no toast, the log’s Undo', async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'bonushp' });
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await screen.findByRole('region', { name: 'Vitals' });
    const entry = await openBark(user);
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    let ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    await user.click(ask.getByRole('button', { name: 'Back' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Take temporary hit points' })).toBeNull());
    expect(entry.getByRole('heading', { name: 'Bark hide' })).toBeTruthy();
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    await user.click(ask.getByRole('button', { name: 'Take 5 temporary hit points' }));
    await vi.waitFor(() => expect(actor(brannoch).bonus_hp).toBe(5));
    expect(await vitals().findByRole('img', { name: '5 temporary hit points from Bark hide, until you rest' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await undoNewestFromLog(world, { id: sam, roles: { [world.tables.campaigns[0]!.id as string]: 'player' } }, world.tables.campaigns[0]!.id as string, 'character.grantBonusHp')).ok).toBe(true);
    await vi.waitFor(() => expect(actor(brannoch).bonus_hp ?? null).toBeNull());
    await vi.waitFor(() => expect(document.querySelector('.player .hp-band')).toBeNull());
  });

  // The GM takes them for Sam's character from the GM's view (R3, 66-E1): the same button and ask, the band in the
  // view's Vitals, the taking logged as the GM's.
  it('the GM takes them in the GM’s view, logged as his', async () => {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const sam = world.addPerson('sam@lantern.example', 'Sam');
    const brannoch = await addP1Character(world, { gm, sam, fenPack, head: 'bonushp' });
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: `View ${P1_CHARACTER}’s sheet` }));
    await screen.findByRole('region', { name: 'Vitals' });
    const entry = await openBark(user);
    await user.click(entry.getByRole('button', { name: 'Take temporary hit points' }));
    const ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    await user.click(ask.getByRole('button', { name: 'More Roll 2d4' }));
    await user.click(ask.getByRole('button', { name: 'Take 6 temporary hit points' }));
    await vi.waitFor(() => expect(actor(brannoch).bonus_hp).toBe(6));
    const taken = world.tables.events.filter((e) => e.type === 'character.grantBonusHp');
    expect(taken).toHaveLength(1);
    expect(taken[0]!.actor_user_id).toBe(gm);
    expect(await vitals().findByRole('img', { name: '6 temporary hit points from Bark hide, until you rest' })).toBeTruthy();
  });
});

describe('elsewhere (pp-33)', () => {
  // Purpose 8, as the clock moves while the screen is open: the clock the screen keeps is read as it changes.
  it('temporary hit points held go once the clock the screen keeps passes their end', () => {
    const kept = { bonus_hp: 4, bonus_hp_source: { name: 'Moss hide' }, bonus_hp_until_rest: false, bonus_hp_ends_at: 600 };
    const { result, rerender } = renderHook(({ now }: { now: number }) => useBonusHpHeld(world.db, 'c', kept, now), { initialProps: { now: 300 } });
    expect(result.current?.amount).toBe(4);
    rerender({ now: 600 });
    expect(result.current).toBeNull();
  });

  // Purpose 10: the character overview (a tap on a marching circle, #1128) says "+4 temporary" with the bar, and a grant's end from its length.
  it('the character overview says "+4 temporary" with the bar, and nothing with none held', () => {
    const { campaign, reed } = fenWorld();
    const user: CurrentUser = { id: actor(reed).owner_user_id as string, roles: { [campaign]: 'player' } };
    const character = { id: reed, campaignId: campaign, name: 'Reed', ownerUserId: user.id, level: 3, hpCurrent: 9, hpMax: 9, archived: false };
    const overview = (bonus: number) =>
      render(<CharacterOverview db={world.db} user={user} character={character} setting={null} settings={null} showHp refresh={0} bonus={bonus} onClose={() => undefined} />);
    overview(4);
    const card = screen.getByRole('dialog', { name: 'Reed' });
    expect(within(card).getByText('+4 temporary')).toBeTruthy();
    expect(card.querySelectorAll('.hp-bar__segment')).toHaveLength(9);
    cleanup();
    overview(0);
    expect(within(screen.getByRole('dialog', { name: 'Reed' })).queryByText(/temporary/)).toBeNull();
  });

  // A class ability's temporary hit points are M7's (pp-28): its entry carries no grant, so no button; a kindred's does.
  it('offers a kindred trait’s grant, never a class ability’s', () => {
    expect(traitEntry(traitsOf(null, { id: 'warden', name: 'Warden', abilities: [MOSS] })[0]!, '', countsContext([], 3)).grantsTempHp).toBeUndefined();
    expect(traitEntry(traitsOf({ id: 'bog-folk', name: 'Bog folk', abilities: [MOSS] }, null)[0]!, '', countsContext([], 3)).grantsTempHp).toEqual({ grant: MOSS.grantsTempHp, sourceId: 'kindred:0' });
  });

  it('reads how a grant ends from its length', () => {
    const units = { round: 10, turn: 600, hour: 3600, day: 86400 };
    expect(bonusEndOf('until rest', null, null)).toBe('rest');
    expect(bonusEndOf('rest', null, null)).toBe('rest');
    expect(bonusEndOf('6 turns', units, 100)).toEqual({ atClock: 3700 });
    expect(bonusEndOf('1 turn', units, 0)).toEqual({ atClock: 600 });
    expect(bonusEndOf('', units, 0)).toBeNull();
    expect(bonusEndOf('until dawn', units, 0)).toBeNull();
    expect(bonusEndOf('6 turns', null, 0)).toBeNull();
    // #573: the unit is read without regard to case; words stay words.
    expect(bonusEndOf('6 Turns', units, 100)).toEqual({ atClock: 3700 });
    expect(bonusEndOf('6 TURNS', units, 100)).toEqual({ atClock: 3700 });
    expect(bonusEndOf('Until dawn', units, 0)).toBeNull();
    expect(bonusEndOf('Until Rest', null, null)).toBe('rest');
  });
});
