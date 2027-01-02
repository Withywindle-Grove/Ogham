// @vitest-environment jsdom
// The Gear step on the creation step shell (M5b step 0c, slice 5; cr-14; mockup creation/06), on the invented fixture
// pack scripts/fixtures/m5b-creation.fixture.json. Every name and number is invented.
//   A kit and a shop buy add up: Gold to spend and the hint follow both, and the record keeps both.
//   Overspending is explained by Next (and by Add, which never greys), and the step stays.
//   The load tier follows the campaign's encumbrance rule: the coin tiers in coin mode, the slot tiers in slot mode,
//   nothing when the load isn't tracked.
//   Back keeps the money typed; Decide later puts Gear on the To finish list.
//   A tap on the burden opens Load to read (#1885) in a pop-up, as on the Player tab (d5-19, 2026-11-20): nothing
//   opens in place under the bar, and closing it returns focus to the burden.
//   Starting coin (cw-11) starts at the pack's usual; untouched, Next keeps it as "the usual, not rolled" and records no
//   roll; stepped or typed, it was rolled and the roll is recorded; cleared, the purse starts at 0 (ruled 2026-11-02).
//   A kit's rolls (cw-11, Design's answer 3) come one at a time in a Roll sequence; closing midway keeps nothing;
//   Done takes the kit and shows what it gave; Change the rolls runs them again from the earlier taps; Take it off
//   removes exactly what the kit gave.
//   With the fixture's market option off (follow-up A, cf-4: `startingGear.shop` false and `startingEquipment` through
//   `byOption`): no Browse the shop, and a Given group (Yours already, folded since cw-11), ticked, never put back, in the pack and so in the
//   load tier, given once (reopened from the review, it isn't given twice).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { forgetFileLinks } from '../core/files.ts';
import { undoChange } from '../core/undo.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { newToasts, toastWords } from '../testing/toasts.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
type User = ReturnType<typeof userEvent.setup>;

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

const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean };

/** The fixture's setting on a campaign whose load is tracked as `load` (the campaign's encumbrance rule). */
function fenWorld({ load = 'coin', options = {} }: { load?: 'coin' | 'slot' | 'none'; options?: Record<string, string> } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: load } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r);
  for (const c of pack.classes!) entry('class', c);
  for (const i of pack.items!) entry('item', i);
  for (const k of pack.startingKits!) entry('startingKit', k);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: options, overrides: {}, priority: 1 });
  // The layout's fields without the ones other steps own (this test is about gear).
  const layout = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => !['background', 'languages', 'hp', 'alignment'].includes(f.key));
  layout.forEach((f, order) =>
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, created_at: '2026-10-18T12:00:00Z' }),
  );
  world.signInAs(me);
  return { gm, me, campaign };
}

function openApp(): User {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  return user;
}

const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
/** A row's Pick, whose name ends with the price where the pick has one: "Pick Warden's kit, 22 gp" (106-4a). */
const pickOf = (name: string) => screen.getByRole('checkbox', { name: (said) => said === `Pick ${name}` || said.startsWith(`Pick ${name}, `) });
const pick = (user: User, name: string) => user.click(pickOf(name));
const hint = () => screen.getByRole('status', { name: 'Step status' }).textContent ?? '';
const heading = () => screen.getByRole('heading', { level: 1 }).textContent ?? '';
const tam = () => world.tables.actors.find((a) => a.name === 'Tam')!;

/** Scores, Kindred, the warden, Adjust scores and Who they are (named Tam), to Gear. */
async function toGear(user: User) {
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await screen.findByRole('heading', { name: /^Scores/ });
  await next(user);
  // The pick moves on to Class (ct-1); a Next there would only say "Pick a class first." from the button.
  await pick(user, 'Bog folk');
  await pick(user, 'Lantern Warden');
  await next(user);
  if (heading() === 'Adjust scores') await next(user);
  await screen.findByRole('heading', { name: 'Who they are' });
  await user.type(screen.getByLabelText('Name'), 'Tam');
  await next(user);
  await screen.findByRole('heading', { name: 'Gear' });
}

async function typeMoney(user: User, value: string) {
  const field = screen.getByRole('textbox', { name: 'Starting coin' });
  await user.clear(field);
  await user.type(field, value);
}

/** What is left, as Gear's coin line says it (cs-22: "100 rolled, 22 gp spent: 78 gp left") and as the shop's top does ("78 gp to spend"). */
const coin = () => document.querySelector('.gear-coin .average-stepper__line')?.textContent ?? '';
const shopLeft = () => document.querySelector('.gear-tally__money')?.textContent ?? '';
/** Long enough after a Buy that the next one is no double tap (#1986). */
const notTwice = () => new Promise((done) => setTimeout(done, 420));
const mineNames = () => world.tables.inventory_lines.filter((l) => l.actor_id === tam().id).map((l) => l.name);
const KIT = ['Reed basket', 'Reed spear', 'Waxed coat', 'Storm lantern', 'Dry rations'];
/** Everything saved and in the pack: the record owes it nothing. */
const allDone = () => waitFor(() => expect((tam().creation as { gearOwed?: unknown }).gearOwed).toBeUndefined());
describe('Gear (cr-14)', () => {
  it('a kit and a shop buy add up: Gold to spend and the hint follow both, and the record keeps both', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    // The money roll from the pack, typed; the class's kit as a row with its contents, cost and weight.
    // Purpose (Design's gallery review of #555): the coin is a Roll row with the pack's dice and multiplier and the die's
    // glyph, and the step never says "usual".
    const coinRoll = screen.getByText('Roll 3d6 × 10, then enter it.').closest('.roll-row');
    expect(coinRoll).not.toBeNull();
    expect(coinRoll!.querySelector('svg')).not.toBeNull();
    // The untouched coin has no word under it (std-25, std-30); a screen reader still hears where it starts.
    expect(document.querySelector('.gear-coin .average-stepper__line')).toBeNull();
    expect(screen.getByText('Starts at the average.').className).toContain('visually-hidden');
    expect(document.body.textContent).not.toMatch(/usual/i);
    // How many kits may be taken (creation.kits.pick): the fixture doesn't say, so 1.
    expect(screen.getByRole('group', { name: 'To choose (pick 1)' })).toBeTruthy();
    await typeMoney(user, '100');
    await waitFor(() => expect(coin()).toBe('100 rolled'));
    const row = screen.getByRole('button', { name: /^Warden's kit/ }).closest('.pick-row') as HTMLElement;
    expect(row.textContent).toContain('Spear, coat, lantern and food for a dive.');
    expect(row.textContent).toContain('22 gp');
    expect(row.textContent).toContain('300 coins');
    expect(row.textContent).toContain('Fen sample, p. 31');
    expect(hint()).toBe('No kit yet, nothing bought');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    // Purpose (Francis, 2026-11-24): after a kit is taken the line beside Undo last reads "Last taken", not "Last bought";
    // a purchase after it reads "Last bought" again.
    expect(document.querySelector('.gear-tally__last')?.textContent).toBe("Last taken: Warden's kit");
    // The shop: categories from the pack, each row with its price and Add.
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await waitFor(() => expect(shopLeft()).toBe('78 gp to spend'));
    await user.click(screen.getByRole('button', { name: /Adventuring gear/ }));
    // R3-10, std-18: the row's text opens the item's full entry; the button at its foot shows the shop's price in place of
    // "Pick", adding it as the row's does, and the price stands nowhere else.
    await user.click(screen.getByRole('button', { name: /^Storm lantern$/ }));
    const lantern = await screen.findByRole('dialog', { name: 'Storm lantern' });
    expect(within(lantern).queryByText('Cost')).toBeNull();
    expect(within(lantern).getByText('Weight')).toBeTruthy();
    const buy = within(lantern).getByRole('button', { name: 'Pick Storm lantern, 8 gp' });
    expect(buy.textContent).toBe('8 gp');
    expect(lantern.textContent!.match(/8 gp/g)).toHaveLength(1);
    await user.click(buy);
    await waitFor(() => expect(shopLeft()).toBe('70 gp to spend'));
    // A stackable item asks how many (the existing prompt), then comes off at once.
    await user.click(screen.getByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    await user.click(await screen.findByRole('button', { name: 'More how many'}));
    await user.click(screen.getByRole('button', { name: 'Buy 2 Dry rations, 2 gp' }));
    await waitFor(() => expect(shopLeft()).toBe('68 gp to spend'));
    // The buy's toast Undo puts the rations back (cs-21: the shop's top says only the coin to spend).
    // The front toast is the newest; older ones stand behind it (std-49).
    await user.click(within(document.querySelector<HTMLElement>('.toast')!).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(shopLeft()).toBe('70 gp to spend'));
    await user.click(screen.getByRole('button', { name: 'Done shopping' }));
    expect(hint()).toBe('1 kit, 1 thing bought');
    expect(document.querySelector('.gear-tally__last')?.textContent).toBe('Last bought: Storm lantern');
    await next(user);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect(tam().creation).toMatchObject({ startingMoney: 100, spentBase: 300, gearDone: true, bought: [{ label: "Warden's kit", price: 220, kitId: 'warden-kit' }, { label: 'Storm lantern', price: 80 }] });
    expect(world.tables.inventory_lines.filter((l) => l.actor_id === tam().id).map((l) => l.name)).toEqual(['Reed basket', 'Reed spear', 'Waxed coat', 'Storm lantern', 'Dry rations', 'Storm lantern']);
    expect(world.tables.rolls.map((r) => [r.expression, r.result, r.purpose])).toContainEqual(['3d6 × 10 gp', 100, 'money']);
  });

  // Purpose (cs-22; pictures creation/final 21-F1, 21-F2): the coin under its own sub-heading, its Roll row only the act;
  // the sum under the stepper is the step's one place for what is left; no boxed tally of the money on the step; the
  // shop a row with Open and no second line. 106-4a: a kit's price is on its button beside the two coins, in place of
  // the word "Pick", and nowhere else in its row; the button is still said as "Pick" with the kit and the price.
  it("Gear swept: the coin and its sum, a kit's price on its button alone, the shop row", async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    const coinGroup = screen.getByRole('group', { name: 'Starting coin' });
    expect(within(coinGroup).getByText('Roll 3d6 × 10, then enter it.')).toBeTruthy();
    expect(coin()).toBe('');
    expect(screen.queryByRole('status', { name: /to spend$/ })).toBeNull();
    const row = screen.getByRole('button', { name: /^Warden's kit/ }).closest('.pick-row') as HTMLElement;
    const button = screen.getByRole('checkbox', { name: "Pick Warden's kit, 22 gp" });
    expect(button.textContent).toBe('22 gp');
    expect(button.querySelector('svg')).not.toBeNull();
    expect(row.textContent!.split('22 gp')).toHaveLength(2);
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('22 gp spent: 78 gp left'));
    // Taken, the button says so; what it cost is still in its spoken name, and the coin still starts at the average.
    expect(pickOf("Warden's kit").textContent).toBe('Picked ✓');
    expect(pickOf("Warden's kit").getAttribute('aria-label')).toBe("Pick Warden's kit, 22 gp");
    expect(document.body.textContent).not.toMatch(/Average/);
    expect(screen.getByText('Starts at the average.')).toBeTruthy();
    const shop = screen.getByRole('button', { name: 'Open The shop' });
    expect(shop.closest('.detail-row')?.querySelector('.detail-row__note')).toBeNull();
  });

  // Purpose (cs-20, cs-21, cs-37; picture creation/final 21-F5): the shop's top says only the coin to spend (no load);
  // its search shows a placeholder, its label for a screen reader; categories fold with their counts and the chevron;
  // a row's button buys at once, and a thing that stacks opens the count screen. 106-4b: its one button shows the price of
  // all of them beside the two coins, following − and +, with no other line for the cost; it is said as "Buy", how many,
  // the thing and that price. The bar's Back goes from the count to the list, and from the list to Gear.
  it("the shop: the coin to spend, the search, the folds, the count screen's price that follows − and +, and Back", async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    expect(screen.getByRole('heading', { name: 'Shop' })).toBeTruthy();
    expect(shopLeft()).toBe('100 gp to spend');
    expect(screen.queryByText(/of 1,200 coins/)).toBeNull();
    const search = screen.getByLabelText('Search items') as HTMLInputElement;
    expect(search.placeholder).toBe('Search items');
    expect(document.querySelector(`label[for="${search.id}"]`)?.className).toBe('visually-hidden');
    const fold = screen.getByRole('button', { name: /^Adventuring gear: \d+$/ });
    expect(fold.querySelector('.creation-fold__mark')).not.toBeNull();
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    await user.click(fold);
    expect(fold.getAttribute('aria-expanded')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    await user.click(await screen.findByRole('button', { name: 'More how many'}));
    const buy = screen.getByRole('button', { name: 'Buy 2 Dry rations, 2 gp' });
    expect(buy.textContent).toBe('2 gp');
    expect(buy.querySelector('svg')).not.toBeNull();
    expect(screen.getAllByText('2 gp')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'More how many'}));
    expect(screen.getByRole('button', { name: 'Buy 3 Dry rations, 3 gp' }).textContent).toBe('3 gp');
    await user.click(screen.getByRole('button', { name: 'Less how many'}));
    await user.click(screen.getByRole('button', { name: 'Buy 2 Dry rations, 2 gp' }));
    await waitFor(() => expect(shopLeft()).toBe('98 gp to spend'));
    // Back: the count to the list, buying nothing; the list to Gear.
    await notTwice();
    await user.click(screen.getByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    await user.click(await screen.findByRole('button', { name: 'Back to the list' }));
    expect(screen.getByLabelText('Search items')).toBeTruthy();
    expect(shopLeft()).toBe('98 gp to spend');
    await user.click(screen.getByRole('button', { name: 'Back to Gear' }));
    expect(await screen.findByRole('heading', { name: 'Gear' })).toBeTruthy();
  });

  // Purpose (#1016; sc-3, sc-4): the count screen's In hand follows the two-hands rule: a third weapon bought into the
  // hands asks which of the two goes before anything is bought (#1876), only that one is put away, the toast says so, and
  // each way back (the toast's Undo, Undo last, the log's Undo of the put-on) brings back what was in hand. A second
  // weapon that fits puts nothing away.
  it.each(['the toast’s Undo', 'Undo last', 'the log’s Undo'] as const)('a third weapon bought In hand replaces the one picked, and %s brings it back', async (door) => {
    const { campaign, me } = fenWorld();
    for (const [id, name] of [['bog-dart', 'Bog dart'], ['eel-dart', 'Eel dart']] as const)
      world.tables.library_entries.push({ id: `entry-item-${id}`, pack_id: 'pack-fen', kind: 'item', pack_entry_id: id, name, data: { id, name, category: 'weapon', slot: 'hand', stack: 5, value: { gp: 1 }, weightCoin: 5, slots: 1, weapon: { damage: '1d4' } } });
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    const inHand = () => world.tables.inventory_lines.filter((l) => l.actor_id === tam().id && l.equipped && (l.item_data as { slot?: string }).slot === 'hand').map((l) => l.name);
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.type(screen.getByLabelText('Search items'), 'dart');
    const buyInHand = async (name: string) => {
      await user.click(await screen.findByRole('button', { name: `Buy ${name}, 1 gp` }));
      await user.click(await screen.findByRole('radio', { name: 'In hand' }));
      await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
    };
    await buyInHand('Bog dart');
    await waitFor(() => expect(shopLeft()).toBe('77 gp to spend'));
    await waitFor(() => expect(inHand()).toEqual(['Reed spear', 'Bog dart']));
    expect(screen.queryByText(/put away/)).toBeNull();
    await buyInHand('Eel dart');
    const question = await screen.findByRole('dialog', { name: 'Both hands full. Which do you replace?' });
    expect(shopLeft()).toBe('77 gp to spend');
    await user.click(within(question).getByRole('button', { name: 'Reed spear' }));
    await waitFor(() => expect(shopLeft()).toBe('76 gp to spend'));
    await waitFor(() => expect(inHand()).toEqual(['Bog dart', 'Eel dart']));
    const said = await screen.findByText('Bought Eel dart for 1 gp. Eel dart in hand; Reed spear put away');
    if (door === 'the toast’s Undo') await user.click(within(said.closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' }));
    else if (door === 'Undo last') {
      await user.click(screen.getByRole('button', { name: 'Done shopping' }));
      await user.click(await screen.findByRole('button', { name: 'Undo last' }));
    } else {
      const dart = world.tables.inventory_lines.find((l) => l.name === 'Eel dart')!;
      const event = world.tables.events.find((e) => e.type === 'inventory.equip' && e.target_id === dart.id)!;
      const sam: CurrentUser = { id: me, roles: { [campaign]: 'player' } };
      expect(await runCommand(createAppRegistry(), world.db, sam, undoChange, { campaignId: campaign, eventId: event.id as string, authorUserId: me })).toMatchObject({ ok: true });
    }
    await waitFor(() => expect(inHand()).toEqual(['Reed spear', 'Bog dart']));
    // The purchase's two doors take the dart back out of the pack; the log's Undo of the put-on leaves it carried.
    await waitFor(() => expect(world.tables.inventory_lines.some((l) => l.name === 'Eel dart')).toBe(door === 'the log’s Undo'));
  });

  // Purpose (#2651): the shop counts the hands that the kindred needs, in its question and in what it then does: a maul of
  // two hands, held in one by this kindred, asks which of two things goes, and only that one is put away.
  it('a two-handed weapon that the kindred holds in one hand asks which of two goes', async () => {
    fenWorld();
    const folk = world.tables.library_entries.find((e) => e.kind === 'race' && e.pack_entry_id === 'bog-folk')!;
    folk.data = { ...(folk.data as object), handsAllowed: [{ items: ['great-maul'], hands: 1 }] };
    for (const [id, name, hands] of [['bog-dart', 'Bog dart', 1], ['great-maul', 'Great maul', 2]] as const)
      world.tables.library_entries.push({ id: `entry-item-${id}`, pack_id: 'pack-fen', kind: 'item', pack_entry_id: id, name, data: { id, name, category: 'weapon', slot: 'hand', hands, stack: 5, value: { gp: 1 }, weightCoin: 5, slots: 1, weapon: { damage: '1d4' } } });
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    const inHand = () => world.tables.inventory_lines.filter((l) => l.actor_id === tam().id && l.equipped && (l.item_data as { slot?: string }).slot === 'hand').map((l) => l.name);
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    for (const name of ['Bog dart', 'Great maul']) {
      await user.clear(screen.getByLabelText('Search items'));
      await user.type(screen.getByLabelText('Search items'), name);
      await user.click(await screen.findByRole('button', { name: `Buy ${name}, 1 gp` }));
      await user.click(await screen.findByRole('radio', { name: 'In hand' }));
      await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
      if (name === 'Bog dart') await waitFor(() => expect(inHand()).toEqual(['Reed spear', 'Bog dart']));
    }
    const question = await screen.findByRole('dialog', { name: 'Both hands full. Which do you replace?' });
    await user.click(within(question).getByRole('button', { name: 'Reed spear' }));
    await screen.findByText('Bought Great maul for 1 gp. Great maul in hand; Reed spear put away');
    await waitFor(() => expect(inHand()).toEqual(['Bog dart', 'Great maul']));
  });

  // Purpose (#2686): one shield at most: a second shield bought In hand takes the first one's place without a question, the
  // toast names it and its Undo gives it back; a kit taken while a shield is in hand puts its own shield in the bag, and
  // its spear in the free hand.
  it('a second shield bought In hand replaces the first, and a kit’s shield is stowed beside it', async () => {
    fenWorld();
    // `stack`: the shop's count screen, which offers In hand, opens only for a thing that stacks.
    for (const [id, name] of [['reed-shield', 'Reed shield'], ['bog-shield', 'Bog shield'], ['oak-shield', 'Oak shield']] as const)
      world.tables.library_entries.push({ id: `entry-item-${id}`, pack_id: 'pack-fen', kind: 'item', pack_entry_id: id, name, data: { id, name, category: 'armour', slot: 'shield', stack: 2, value: { gp: 1 }, weightCoin: 5, slots: 1 } });
    const kit = world.tables.library_entries.find((e) => e.pack_entry_id === 'warden-kit')!;
    const data = kit.data as { items: unknown[] };
    kit.data = { ...data, items: [...data.items, { itemId: 'oak-shield', qty: 1 }] };
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    const inHand = () => world.tables.inventory_lines.filter((l) => l.actor_id === tam().id && l.equipped && ['hand', 'shield'].includes(String((l.item_data as { slot?: string }).slot))).map((l) => l.name);
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.type(screen.getByLabelText('Search items'), 'shield');
    const buyInHand = async (name: string) => {
      await user.click(await screen.findByRole('button', { name: `Buy ${name}, 1 gp` }));
      await user.click(await screen.findByRole('radio', { name: 'In hand' }));
      await user.click(screen.getByRole('button', { name: `Buy 1 ${name}, 1 gp` }));
    };
    await buyInHand('Reed shield');
    await waitFor(() => expect(inHand()).toEqual(['Reed shield']));
    await buyInHand('Bog shield');
    const said = await screen.findByText('Bought Bog shield for 1 gp. Bog shield in hand; Reed shield put away');
    await waitFor(() => expect(inHand()).toEqual(['Bog shield']));
    await user.click(within(said.closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(inHand()).toEqual(['Reed shield']));
    await user.click(screen.getByRole('button', { name: 'Done shopping' }));
    await pick(user, "Warden's kit");
    await waitFor(() => expect(mineNames()).toContain('Oak shield'));
    await waitFor(() => expect(inHand()).toEqual(['Reed shield', 'Reed spear']));
  });

  // Purpose (#1016; review of PR 1711, nit 1): a weapon bought into full hands whose put-on fails is still bought, carried;
  // what was in hand stays there, and the front toast says why, with the purchase's own behind it (std-49).
  it('a buy In hand whose put-on fails keeps the weapon carried and says so last', async () => {
    fenWorld();
    world.tables.library_entries.push({ id: 'entry-item-eel-dart', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'eel-dart', name: 'Eel dart', data: { id: 'eel-dart', name: 'Eel dart', category: 'weapon', slot: 'hand', hands: 2, stack: 5, value: { gp: 1 }, weightCoin: 5, slots: 1, weapon: { damage: '1d4' } } });
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.type(screen.getByLabelText('Search items'), 'dart');
    await user.click(await screen.findByRole('button', { name: 'Buy Eel dart, 1 gp' }));
    await user.click(await screen.findByRole('radio', { name: 'In hand' }));
    // Only the write that puts a line in hand fails.
    type Writes = { update: (values: Record<string, unknown>) => { failing: (error: { message: string }) => unknown } };
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as Writes;
      const update = query.update.bind(query);
      if (table === 'inventory_lines') query.update = (values) => (values.equipped === true ? (update(values).failing({ message: 'The connection dropped.' }) as ReturnType<Writes['update']>) : update(values));
      return query;
    }) as never);
    await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
    await waitFor(() => expect(shopLeft()).toBe('77 gp to spend'));
    // The purchase is saved first (#1715), so its own toast has come before the words are looked for.
    await waitFor(() => expect((tam().creation as { bought?: { label: string }[] }).bought?.map((p) => p.label)).toContain('Eel dart'));
    expect(await screen.findByText('The connection dropped.')).toBeTruthy();
    expect(toastWords()[0]).toBe('The connection dropped.');
    const held = (name: string) => world.tables.inventory_lines.find((l) => l.actor_id === tam().id && l.name === name)!.equipped;
    expect({ dart: held('Eel dart'), spear: held('Reed spear') }).toEqual({ dart: false, spear: true });
  });

  // Purpose (plan dec-15 row 2; caf-1 to caf-3, caf-10; frames 41-2-gear-merged, 41-2-fix-gear-undo-last): same-name purchases show as one row with their count and summed price, one button a row
  // ("Put back one", or "Put back" on a row of one), which puts back the last one bought: the row's count, the coin and
  // the pack each move by one. A purchase of several at once joins its row and goes back one at a time. The line beside
  // Undo last names the last purchase, with its count, follows each buy and put-back, and is gone with nothing to undo;
  // Undo last still takes back the whole last purchase.
  it('same-name purchases as one row: Put back one takes one, and Last bought names what Undo last takes', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    const rows = () => [...document.querySelectorAll('.starting-gear__line > span')].map((s) => s.textContent);
    const last = () => document.querySelector('.gear-tally__last')?.textContent ?? null;
    // A character awaiting approval keeps its lines apart (public.join_added_line), so each buy is a line of its own.
    const rations = () => world.tables.inventory_lines.filter((l) => l.actor_id === tam().id && l.name === 'Dry rations').reduce((n, l) => n + Number(l.qty), 0);
    const lanterns = () => world.tables.inventory_lines.filter((l) => l.actor_id === tam().id && l.name === 'Storm lantern');
    expect(last()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.click(screen.getByRole('button', { name: /Adventuring gear/ }));
    // Two lanterns, one ration, then three rations at once.
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    await waitFor(() => expect(shopLeft()).toBe('92 gp to spend'));
    await user.click(screen.getByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    await user.click(await screen.findByRole('button', { name: /^Buy 1 / }));
    await waitFor(() => expect(shopLeft()).toBe('91 gp to spend'));
    await notTwice();
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    await waitFor(() => expect(shopLeft()).toBe('83 gp to spend'));
    await user.click(screen.getByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    await user.click(await screen.findByRole('button', { name: 'More how many'}));
    await user.click(screen.getByRole('button', { name: 'More how many'}));
    await user.click(screen.getByRole('button', { name: 'Buy 3 Dry rations, 3 gp' }));
    await waitFor(() => expect(shopLeft()).toBe('80 gp to spend'));
    await user.click(screen.getByRole('button', { name: 'Done shopping' }));
    await waitFor(() => expect(rows()).toEqual(['Storm lantern ×2, 16 gp', 'Dry rations ×4, 4 gp']));
    await allDone();
    expect(rations()).toBe(4);
    expect(lanterns()).toHaveLength(2);
    expect(last()).toBe('Last bought: Dry rations ×3');
    expect(hint()).toBe('No kit yet, 4 things bought');
    // The record keeps what each buy added.
    expect((tam().creation as { bought: unknown[] }).bought).toEqual([
      expect.objectContaining({ label: 'Storm lantern', price: 80 }),
      expect.objectContaining({ label: 'Dry rations', price: 10, lines: [expect.objectContaining({ qty: 1 })] }),
      expect.objectContaining({ label: 'Storm lantern', price: 80 }),
      expect.objectContaining({ label: 'Dry rations ×3', price: 30, lines: [expect.objectContaining({ qty: 3 })] }),
    ]);
    // One of the three bought at once goes back: the row reads ×3, the coin gains 1 gp, the pack loses one.
    await user.click(screen.getByRole('button', { name: 'Put back one Dry rations, 1 gp back' }));
    await waitFor(() => expect(rows()).toEqual(['Storm lantern ×2, 16 gp', 'Dry rations ×3, 3 gp']));
    expect(coin()).toBe('100 rolled, 19 gp spent: 81 gp left');
    await waitFor(() => expect(rations()).toBe(3));
    expect(last()).toBe('Last bought: Dry rations ×2');
    // A lantern goes back: one row of one, its button "Put back".
    await user.click(screen.getByRole('button', { name: 'Put back one Storm lantern, 8 gp back' }));
    await waitFor(() => expect(rows()).toEqual(['Storm lantern, 8 gp', 'Dry rations ×3, 3 gp']));
    await waitFor(() => expect(lanterns()).toHaveLength(1));
    expect(screen.getByRole('button', { name: 'Put back Storm lantern, 8 gp back' }).textContent).toBe('Put back');
    // Undo last, unchanged: the whole last purchase (the two left of the three bought at once).
    await user.click(screen.getByRole('button', { name: 'Undo last' }));
    await waitFor(() => expect(rows()).toEqual(['Storm lantern, 8 gp', 'Dry rations, 1 gp']));
    await waitFor(() => expect(rations()).toBe(1));
    expect(last()).toBe('Last bought: Dry rations');
    // Putting the last of a row back removes the row; with nothing to undo, no line.
    await user.click(screen.getByRole('button', { name: 'Put back Dry rations, 1 gp back' }));
    await user.click(await screen.findByRole('button', { name: 'Put back Storm lantern, 8 gp back' }));
    await waitFor(() => expect(rows()).toEqual([]));
    expect(coin()).toBe('100 rolled');
    expect(last()).toBeNull();
    await waitFor(() => expect(rations()).toBe(0));
  });

  // Purpose (page 92 part 2, 92-T, 92-8; review Important 5, #1357): Buy answers what can't be afforded in the pop-up
  // from its button, not a toast; Next says how much is short from the button and stays.
  it('overspending is explained: Buy answers in the pop-up from its button instead of buying, and Next says how much is short from the button and stays', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '25');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('25 rolled, 22 gp spent: 3 gp left'));
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.click(screen.getByRole('button', { name: /Adventuring gear/ }));
    // The kit's toast may still stand (std-49); the refusal adds none.
    const before = toastWords();
    await user.click(screen.getByRole('button', { name: 'Buy Whisper book, 15 gp' }));
    expect(await screen.findByText('12 gp short.', { selector: '.button-tip strong' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: '12 gp short.' })).toBeNull();
    expect(newToasts(before)).toEqual([]);
    // A tap on empty space closes it, and does nothing else.
    await user.click(document.body);
    await waitFor(() => expect(shopLeft()).toBe('3 gp to spend'));
    await user.click(screen.getByRole('button', { name: 'Done shopping' }));
    await typeMoney(user, '20');
    // cs-44: exactly the coin is "0 gp left"; over it, "N over." (never "0 left", never a negative), in the warning's
    // colour as the foot's line is.
    await typeMoney(user, '22');
    await waitFor(() => expect(coin()).toBe('22 rolled, 22 gp spent: 0 gp left'));
    expect(document.querySelector('.gear-coin--over')).toBeNull();
    await typeMoney(user, '20');
    await waitFor(() => expect(coin()).toBe('20 rolled, 22 gp spent: 2 gp over.'));
    expect(document.querySelector('.gear-coin--over')).not.toBeNull();
    expect(hint()).toBe('2 gp over: take something off, or raise your coin');
    expect(screen.getByRole('status', { name: 'Step status' }).querySelector('.warning-sign')).not.toBeNull();
    await next(user);
    expect(await tipSays('2 gp short: put something back, or Decide later.')).toBeTruthy();
    expect(heading()).toBe('Gear');
    // Putting the kit back fixes it (Escape closes the pop-up first).
    await closeTip(user);
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('20 rolled'));
    await next(user);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect(tam().creation).toMatchObject({ startingMoney: 20, spentBase: 0 });
  });

  it("the load tier follows the campaign's encumbrance rule: coin tiers, slot tiers, or nothing when not tracked", async () => {
    for (const [load, tier, amount] of [
      ['coin', 'Light, speed 125', '300 of 1,200 coins'],
      ['slot', 'Burdened, speed 50', '6 of 10 slots'],
      ['none', null, null],
    ] as const) {
      cleanup();
      world = createFakeDb();
      forgetCampaignSetting();
      window.history.replaceState(null, '', '/');
      fenWorld({ load });
      const user = openApp();
      await toGear(user);
      await typeMoney(user, '100');
      await pick(user, "Warden's kit");
      await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
      if (tier === null) {
        await waitFor(() => expect(screen.queryByRole('button', { name: /Light|Nimble|Burdened|Laden/ })).toBeNull());
        expect(screen.queryByText(/of 1,200 coins/)).toBeNull();
        continue;
      }
      // The whole tile is the button, named by the heading, its level and its figures (FX2-5).
      expect(await screen.findByRole('button', { name: `Encumbrance: ${tier}, ${amount.replace(/coins$/, 'coins’ weight')}. Open the levels` })).toBeTruthy();
      expect(screen.getByText(new RegExp(amount))).toBeTruthy();
    }
  });

  // Purpose: in the Gear step a tap on the burden opens Load to read (#1885), with no minus, not in place (d5-19), and
  // closing it returns focus to the burden.
  it('a tap on the burden opens Load to read in a pop-up, nothing in place (d5-19)', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    const tier = await screen.findByRole('button', { name: /^Encumbrance: Light, speed 125,/ });
    expect(tier.getAttribute('aria-haspopup')).toBe('dialog');
    await user.click(tier);
    const dialog = screen.getByRole('dialog', { name: 'Load' });
    expect(within(dialog).getByRole('list', { name: 'Levels' })).toBeTruthy();
    expect(within(within(dialog).getByRole('list', { name: 'What you carry, heaviest first' })).queryAllByRole('button')).toEqual([]);
    expect(document.querySelector('.pack__explain')).toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Load' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Gear' })).toBeTruthy();
    expect(document.activeElement).toBe(tier);
  });

  // Purpose: the coin a player never touches is the setting's usual, kept and said as not rolled (cw-11), and the GM's
  // roll log gets no roll that never happened.
  it('starting coin starts at the usual 100; untouched, Next keeps it as the average (not rolled) and records no roll', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    expect((screen.getByRole('textbox', { name: 'Starting coin' }) as HTMLInputElement).value).toBe('100');
    await waitFor(() => expect(coin()).toBe(''));
    await next(user);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect(tam().creation).toMatchObject({ startingMoney: 100, moneyTouched: false, gearDone: true });
    expect(world.tables.rolls.filter((r) => r.purpose === 'money')).toEqual([]);
  });

  // Purpose: a step on the coin counts as rolling it (cw-11): the step is the roll's "× 10", the record says rolled, and
  // the roll is recorded; at 0 the − explains in the pop-up from the button (92-8) instead of going below.
  it('a step on the coin moves it by the roll’s × 10 and makes it rolled; at 0 the − explains from the button', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await user.click(screen.getByRole('button', { name: 'Raise Starting coin' }));
    expect((screen.getByRole('textbox', { name: 'Starting coin' }) as HTMLInputElement).value).toBe('110');
    await typeMoney(user, '0');
    await user.click(screen.getByRole('button', { name: 'Lower Starting coin' }));
    expect(await tipSays('Starting coin can’t go below 0.')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Starting coin' }) as HTMLInputElement).value).toBe('0');
    await closeTip(user);
    await user.click(screen.getByRole('button', { name: 'Raise Starting coin' }));
    await next(user);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect(tam().creation).toMatchObject({ startingMoney: 10, moneyTouched: true });
    expect(world.tables.rolls.filter((r) => r.purpose === 'money').map((r) => r.result)).toEqual([10]);
  });

  // Purpose (final drafts D, Francis 2026-11-06 "I put 19 gold when the max is 18"): a coin the dice can't give is
  // warned about with the sign and the limit, never clamped and never blocking; Next is plain, explains and goes on,
  // and the record carries the exception for the GM's card. Back inside the range, the warning and the exception go.
  it('190 on 3d6 × 10 warns with the limit, keeps 190, and Next goes on with the exception on the record', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '190');
    // 23-H4: what is wrong and the two ways on, once, under the stepper; the foot doesn't repeat it.
    expect(screen.getByText('190 is above what 3d6 × 10 can roll. Roll again, or send it and the GM decides.')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Starting coin' }) as HTMLInputElement).value).toBe('190');
    expect(hint()).not.toMatch(/dice/);
    expect(screen.getByRole('button', { name: 'Next' }).className).not.toContain('button-primary');
    await next(user);
    expect((await screen.findAllByText('190 is above what 3d6 × 10 can roll. Your GM sees it when you send.')).length).toBeGreaterThan(0);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect(tam().creation).toMatchObject({ startingMoney: 190, specialApprovals: [{ step: 'gear', entryId: 'starting-coin', name: 'Starting coin 190', requirement: '3d6 × 10 gives 30 to 180' }] });
  });

  // Purpose (Design, 2026-11-07, creation.kits.pick): a kit past the limit is still takeable; the footer carries the
  // sign and the count against the limit, Next explains and goes on, and the record carries the exception for the
  // review's exceptions card and the GM's card, on the same flagged path as the coin.
  it('a second kit past the limit of 1 is taken; the footer says so with the sign, Next explains, the exception is on the record', async () => {
    fenWorld();
    world.tables.library_entries.push({
      id: 'entry-startingKit-mud',
      pack_id: 'pack-fen',
      kind: 'startingKit',
      pack_entry_id: 'mud-kit',
      name: 'Mud kit',
      data: { id: 'mud-kit', name: 'Mud kit', classIds: ['lantern-warden'], blurb: 'Rope for the flats.', items: [{ itemId: 'rope-reed', qty: 1 }], source: 'p. 34' },
    });
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    await pick(user, 'Mud kit');
    await waitFor(() => expect(hint()).toContain('2 kits, 1 allowed'));
    expect(screen.getByRole('status', { name: 'Step status' }).querySelector('.warning-sign')).not.toBeNull();
    expect(pickOf('Mud kit').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('button', { name: 'Next' }).className).not.toContain('button-primary');
    await next(user);
    expect((await screen.findAllByText('2 kits, 1 allowed. Your GM sees it when you send.')).length).toBeGreaterThan(0);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect((tam().creation as { specialApprovals?: unknown[] }).specialApprovals).toContainEqual({ step: 'gear', entryId: 'kits-over', name: '2 kits', requirement: 'Your setting allows 1' });
    expect(screen.getByRole('region', { name: "1 thing needs the GM's special approval" }).textContent).toContain('2 kits');
  });

  it('Next goes on with the coin cleared: no starting money on the record (the purse starts at 0), no money roll recorded', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await user.clear(screen.getByRole('textbox', { name: 'Starting coin' }));
    expect(coin()).toBe('Type what you rolled.');
    await next(user);
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Starting coin' })).toBeNull());
    expect(tam().creation).toMatchObject({ gearDone: true });
    expect((tam().creation as Record<string, unknown>).startingMoney).toBeUndefined();
    expect(world.tables.rolls.filter((r) => r.purpose === 'money')).toEqual([]);
  });

  it('Back keeps the money typed; Decide later puts Gear on the To finish list', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '60');
    // Back from the first step after Who they are opens it again on the draft (ct3-5); Next comes back with the money kept.
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    await screen.findByRole('heading', { name: 'Who they are' });
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Tam');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { name: 'Gear' });
    expect((screen.getByRole('textbox', { name: 'Starting coin' }) as HTMLInputElement).value).toBe('60');
    await user.click(screen.getByRole('button', { name: 'Decide later' }));
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect((tam().creation as { toFinish?: string[] }).toFinish).toEqual(['gear']);
    expect(tam().creation).toMatchObject({ startingMoney: 60, gearDone: true });
    // The review shows the To finish box with Gear in it.
    expect(within(screen.getByRole('region', { name: 'Tam' })).getAllByText(/Gear/).length).toBeGreaterThan(0);
  });

  it('with the market off: no shop, and the given gear is ticked at the top, in the pack and counted in the load', async () => {
    fenWorld({ options: { 'fen-market': 'off' } });
    const user = openApp();
    await toGear(user);
    const given = within(screen.getByRole('group', { name: 'Yours already' }));
    // Marked Given with no Pick (final drafts D), and a tap says why it stays (never put back here).
    expect(given.queryByRole('checkbox', { name: 'Pick Reed rope' })).toBeNull();
    expect(given.getByText('Reed rope').closest('.pick-row')?.className).toContain('pick-row--given');
    expect(given.getByText('Storm lantern').closest('.pick-row')?.className).toContain('pick-row--given');
    await user.click(given.getByText('Reed rope'));
    expect((await screen.findAllByText('Reed rope is given to everyone in your setting: it stays in the pack.')).length).toBeGreaterThan(0);
    // No shop row when the setting rolls its gear.
    expect(screen.queryByRole('button', { name: /^Open The shop/ })).toBeNull();
    // In the pack, so in the load: 50 + 40 coins, then the kit's 300 on top.
    await waitFor(() => expect(world.tables.inventory_lines.filter((l) => l.actor_id === tam().id).map((l) => l.name)).toEqual(['Reed rope', 'Storm lantern']));
    expect(await screen.findByText(/90 of 1,200 coins/)).toBeTruthy();
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    expect(await screen.findByText(/390 of 1,200 coins/)).toBeTruthy();
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    // Given once: reopened from the review (Change Gear), the step doesn't add it a second time.
    await next(user);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    await user.click(screen.getByRole('button', { name: 'Change Gear' }));
    await screen.findByRole('heading', { name: 'Gear' });
    expect(within(screen.getByRole('group', { name: 'Yours already' })).getByText('Reed rope').closest('.pick-row')?.className).toContain('pick-row--given');
    // Nothing changed since it opened from the review: one foot button, Back to review, and "Nothing changed" (22-G4: two
    // buttons with one meaning became one).
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Back to review' })).toHaveLength(1);
    expect(screen.getByRole('status', { name: 'Step status' }).textContent).toBe('Nothing changed');
    // A change (the coin) and Next reads Done again; changed back, Back to review again.
    await typeMoney(user, '110');
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
    await typeMoney(user, '100');
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
    await typeMoney(user, '110');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    const names = world.tables.inventory_lines.filter((l) => l.actor_id === tam().id).map((l) => l.name);
    expect(names.filter((n) => n === 'Reed rope')).toHaveLength(1);
    expect((tam().creation as { givenGear?: unknown[] }).givenGear).toHaveLength(2);
  });

  // Gate walk 2026-11-06 (kit twice): Back from Gear to Who they are, then Next, must not put the given gear in the pack
  // a second time (the walk back carried the record from before the gear was given).
  it('back to Who they are and forward again: the given gear is still given only once', async () => {
    fenWorld({ options: { 'fen-market': 'off' } });
    const user = openApp();
    await toGear(user);
    await waitFor(() => expect((tam().creation as { givenGear?: unknown[] }).givenGear).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    await screen.findByRole('heading', { name: 'Who they are' });
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    await screen.findByRole('group', { name: 'Yours already' });
    // Long enough for a second giving to have landed, were there one.
    await new Promise((r) => setTimeout(r, 50));
    const names = world.tables.inventory_lines.filter((l) => l.actor_id === tam().id).map((l) => l.name);
    expect(names).toEqual(['Reed rope', 'Storm lantern']);
    expect((tam().creation as { givenGear?: unknown[] }).givenGear).toHaveLength(2);
  });

  type Failing = { failing: (error: { message: string }) => unknown };
  /**
   * From now on the writes `refuse` names fail with "The connection dropped.", changing nothing: a thing put in the pack
   * (`add`, with its name and how many were put in before it), one taken out (`out`), or the character's record (`save`).
   */
  function failWrites(refuse: (write: 'add' | 'out' | 'save', name: string, before: number) => boolean) {
    type Query = { insert: (v: Record<string, unknown>) => Failing; update: (v: Record<string, unknown>) => Failing; delete: () => Failing };
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    let before = 0;
    const said = { message: 'The connection dropped.' };
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as Query;
      const { insert, update } = { insert: query.insert.bind(query), update: query.update.bind(query) };
      const take = query.delete?.bind(query);
      if (table === 'inventory_lines') {
        query.insert = (v) => (refuse('add', String(v.name), before) ? insert(v).failing(said) : (before++, insert(v))) as Failing;
        query.delete = () => (refuse('out', '', before) ? take().failing(said) : take()) as Failing;
      }
      if (table === 'actors') query.update = (v) => ('creation' in v && refuse('save', '', before) ? update(v).failing(said) : update(v)) as Failing;
      return query;
    }) as never);
  }

  /** Taps until `done`: a tap while the step still puts things back does nothing. */
  const tapUntil = (tap: () => Promise<void>, done: () => boolean) =>
    waitFor(async () => {
      if (!done()) await tap();
      expect(done()).toBe(true);
    });

  // Purpose (#1986): a kit whose coat doesn't go in stays taken and paid for, and what was missing goes in once, each thing
  // once, as the step is left.
  it.each(['Next', 'Decide later'])('a kit that stopped half way is finished by %s', async (button) => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    let broken = false;
    failWrites((write, name) => (broken ||= write === 'add' && name === 'Waxed coat'));
    await pick(user, "Warden's kit");
    await waitFor(() => expect(mineNames()).toEqual(['Reed basket', 'Reed spear']));
    expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left');
    vi.mocked(world.db.from).mockRestore();
    await tapUntil(() => user.click(screen.getByRole('button', { name: button })), () => heading() !== 'Gear');
    expect([...mineNames()].sort()).toEqual([...KIT].sort());
    expect(tam().creation).toMatchObject({ spentBase: 220, bought: [{ kitId: 'warden-kit' }] });
    await allDone();
  });

  // Purpose (#1986): Back holds no one on the step: what was missing goes in when Gear opens again, once.
  it('a kit that stopped half way before Back is finished when the step opens again', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    let broken = false;
    failWrites((write, name) => (broken ||= write === 'add' && name === 'Waxed coat'));
    await pick(user, "Warden's kit");
    await waitFor(() => expect(mineNames()).toEqual(['Reed basket', 'Reed spear']));
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    await screen.findByRole('heading', { name: 'Who they are' });
    vi.mocked(world.db.from).mockRestore();
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    await waitFor(() => expect([...mineNames()].sort()).toEqual([...KIT].sort()));
    expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left');
    await allDone();
  });

  // Purpose (#1986, case 11): what can't go in is said at Next, from its button, and the next tap goes on without it: no one
  // is held on the step, and the record keeps that it is owed.
  it('a thing that never goes in is said by Next, and the next tap goes on', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    failWrites((write, name) => write === 'add' && name === 'Waxed coat');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(mineNames()).toHaveLength(4));
    await next(user);
    expect(await screen.findByText('The connection dropped.')).toBeTruthy();
    expect(heading()).toBe('Gear');
    await tapUntil(() => next(user), () => screen.queryAllByRole('button', { name: 'Send to the GM' }).length > 0);
    expect((tam().creation as { gearOwed?: unknown[] }).gearOwed).toHaveLength(1);
    expect(tam().creation).toMatchObject({ spentBase: 220, gearDone: true });
  });

  // Purpose (#1986): Send puts in first what the Gear step still owes the pack. When that fails, the first tap
  // sends nothing and opens "Not sent", whose Try again sends; when the line is back, one tap puts it in, once, and sends.
  it.each(['still broken', 'back'] as const)('Send with a thing not in the pack yet, the line %s', async (line) => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    let broken = true;
    failWrites((write, name) => broken && write === 'add' && name === 'Waxed coat');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(mineNames()).toHaveLength(4));
    await tapUntil(() => next(user), () => screen.queryAllByRole('button', { name: 'Send to the GM' }).length > 0);
    broken = line === 'still broken';
    await user.click(screen.getAllByRole('button', { name: 'Send to the GM' })[0]!);
    if (broken) {
      const notSent = await screen.findByRole('dialog', { name: 'Not sent' });
      expect(tam().approval).toBe('draft');
      await user.click(within(notSent).getByRole('button', { name: 'Try again' }));
    }
    await waitFor(() => expect(tam().approval).toBe('pending'));
    expect(mineNames().filter((name) => name === 'Waxed coat')).toHaveLength(broken ? 0 : 1);
  });

  // Purpose (#1986): a second Send that fails for another reason than the first is not sent either: that reason was not
  // told yet. The third, for the same reason, sends.
  it('Send stops again for a new reason', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    let why = 'The connection dropped.';
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { insert: (v: Record<string, unknown>) => Failing };
      const insert = query.insert.bind(query);
      if (table === 'inventory_lines') query.insert = (v) => (v.name === 'Waxed coat' ? insert(v).failing({ message: why }) : insert(v)) as Failing;
      return query;
    }) as never);
    await pick(user, "Warden's kit");
    await waitFor(() => expect(mineNames()).toHaveLength(4));
    await tapUntil(() => next(user), () => screen.queryAllByRole('button', { name: 'Send to the GM' }).length > 0);
    await user.click(screen.getAllByRole('button', { name: 'Send to the GM' })[0]!);
    why = 'The pack is full.';
    await user.click(within(await screen.findByRole('dialog', { name: 'Not sent' })).getByRole('button', { name: 'Try again' }));
    const again = await screen.findByRole('dialog', { name: 'Not sent' });
    expect(tam().approval).toBe('draft');
    await user.click(within(again).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(tam().approval).toBe('pending'));
  });

  // Purpose (#1986, case 7): the starting coin another device changed is the one this device shows and counts with, once a
  // save here has met the newer record, as long as the coin was not changed here.
  it('the starting coin follows the other device when it was not changed here', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await tapUntil(() => next(user), () => screen.queryAllByRole('button', { name: 'Send to the GM' }).length > 0);
    await user.click(screen.getByRole('button', { name: 'Change Gear' }));
    await screen.findByRole('heading', { name: 'Gear' });
    expect(coin()).toBe('100 rolled');
    Object.assign(tam(), { creation: { ...(tam().creation as object), startingMoney: 60, moneyRecorded: 60 }, updated_at: '2026-12-24T01:00:00.000001+00:00' });
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('60 rolled, 22 gp spent: 38 gp left'));
    await allDone();
    expect(tam().creation).toMatchObject({ startingMoney: 60, spentBase: 220 });
  });

  // Purpose (#1986; approved 2026-12-24, frame 92-10): a kit whose purchase isn't saved leaves the list, its price is back,
  // nothing is in the pack, and one error toast says so in place of "Took …".
  it('a kit whose purchase is not saved leaves the list, and the words say what is back', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    failWrites((write) => write === 'save');
    await pick(user, "Warden's kit");
    expect(await screen.findByText("Couldn't buy Warden's kit. Your 22 gp is back. Try again.")).toBeTruthy();
    expect(mineNames()).toEqual([]);
    expect(coin()).toBe('100 rolled');
    expect(screen.queryByText(/^Took Warden's kit/)).toBeNull();
    expect(pickOf("Warden's kit").getAttribute('aria-checked')).not.toBe('true');
  });

  // Purpose (#1986, case 8): two things bought while the line was dead are told in one message with what is back in all.
  it('two buys that are not saved are told in one message', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.click(screen.getByRole('button', { name: /Adventuring gear/ }));
    // Each save fails, the first only once both were tapped.
    const go = hold('save', true);
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    await user.click(screen.getByRole('button', { name: 'Buy Reed rope, 1 gp' }));
    expect(shopLeft()).toBe('91 gp to spend');
    go();
    expect(await screen.findByText("Couldn't buy 2 things: Storm lantern, Reed rope. Your 9 gp is back. Try again.")).toBeTruthy();
    expect(screen.queryByText(/^Bought /)).toBeNull();
    expect(shopLeft()).toBe('100 gp to spend');
    expect(mineNames()).toEqual([]);
  });

  // Purpose (#1986, case 7): the player's other device spent the gold meanwhile: the buy leaves the list, and the words
  // say how much there is now.
  it('a buy the gold no longer covers says what is left', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '10');
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.click(screen.getByRole('button', { name: /Adventuring gear/ }));
    Object.assign(tam(), { creation: { ...(tam().creation as object), startingMoney: 10, spentBase: 95, bought: [{ label: 'Bog lamp', price: 95, lines: [{ id: 'elsewhere', qty: 1 }] }] }, updated_at: '2026-12-24T01:00:00.000001+00:00' });
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    expect(await screen.findByText("Couldn't buy Storm lantern. Your gold changed: 5 sp left.")).toBeTruthy();
    expect(shopLeft()).toBe('5 sp to spend');
    expect(tam().creation).toMatchObject({ spentBase: 95, bought: [{ label: 'Bog lamp' }] });
  });

  // Purpose (#1986): given gear that wasn't saved is not marked given, puts nothing in the pack and is tried again at Next;
  // gear that was, with a thing still missing, is finished there. Either way each thing is there once.
  it.each([
    ['an add fails', (write: string, name: string) => write === 'add' && name === 'Storm lantern', ['Reed rope']],
    ['the save fails', (write: string) => write === 'save', []],
  ] as const)('given gear when %s: Next gives it, once', async (_when, refuse, there) => {
    fenWorld({ options: { 'fen-market': 'off' } });
    let broken = true;
    failWrites((write, name) => broken && !!tam() && refuse(write, name));
    const user = openApp();
    await toGear(user);
    if (there.length === 0) expect((await screen.findAllByText('The connection dropped.')).length).toBeGreaterThan(0);
    await waitFor(() => expect(mineNames()).toEqual(there));
    if (there.length === 0) expect((tam().creation as { givenGear?: unknown[] }).givenGear).toBeUndefined();
    broken = false;
    await waitFor(async () => {
      if (heading() === 'Gear') await next(user);
      expect(heading()).not.toBe('Gear');
    });
    expect(mineNames()).toEqual(['Reed rope', 'Storm lantern']);
    expect((tam().creation as { givenGear?: unknown[] }).givenGear).toHaveLength(2);
  });

  /** From now on the pack's reads (`read`), every read (`any read`), or the saves of the character's record (`save`), wait until the function given back is called. */
  function hold(what: 'read' | 'any read' | 'save', fails = false): () => void {
    let go: () => void = () => undefined;
    const held = new Promise<void>((done) => (go = done));
    type Query = { select: (columns: string) => unknown; update: (v: Record<string, unknown>) => unknown; then: (done: never, fail: never) => unknown };
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as Query;
      const { select, update, then } = { select: query.select.bind(query), update: query.update.bind(query), then: query.then.bind(query) };
      const wait = () => (query.then = (done, fail) => held.then(() => then(done, fail)));
      let writes = false;
      query.update = (v) => {
        writes = true;
        if (what !== 'save' || table !== 'actors' || !('creation' in v)) return update(v);
        wait();
        return fails ? (update(v) as Failing).failing({ message: 'The connection dropped.' }) : update(v);
      };
      query.select = (columns) => {
        if ((what === 'any read' || (what === 'read' && table === 'inventory_lines')) && !writes && !!tam()) wait();
        return select(columns);
      };
      return query;
    }) as never);
    return go;
  }

  // Purpose (#1986): given gear whose save is refused at Next too keeps the step: the words say why, and only the next tap
  // goes on without it.
  it('Next stays once when the given gear is not saved', async () => {
    fenWorld({ options: { 'fen-market': 'off' } });
    // Only a save with the given gear in it is refused; the step's own save goes through.
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as { update: (v: { creation?: { givenGear?: unknown } }) => Failing };
      const update = query.update.bind(query);
      if (table === 'actors') query.update = (v) => (v.creation?.givenGear ? update(v).failing({ message: 'The record is full.' }) : update(v)) as Failing;
      return query;
    }) as never);
    const user = openApp();
    await toGear(user);
    expect((await screen.findAllByText('The record is full.')).length).toBeGreaterThan(0);
    await next(user);
    await new Promise((done) => setTimeout(done, 100));
    expect(heading()).toBe('Gear');
    expect(tam().creation).not.toHaveProperty('gearDone');
    await tapUntil(() => next(user), () => screen.queryAllByRole('button', { name: 'Send to the GM' }).length > 0);
    expect(mineNames()).toEqual([]);
  });

  // Purpose (#1986, its last review): Next tapped before the pack has been read waits for that read, so the step is never
  // left without the given gear.
  it('Next tapped before the pack is read still gives the given gear', async () => {
    fenWorld({ options: { 'fen-market': 'off' } });
    const user = openApp();
    const go = hold('read');
    await toGear(user);
    await next(user);
    await new Promise((done) => setTimeout(done, 50));
    expect(heading()).toBe('Gear');
    go();
    await waitFor(() => expect(heading()).not.toBe('Gear'));
    expect(mineNames()).toEqual(['Reed rope', 'Storm lantern']);
    expect((tam().creation as { givenGear?: unknown[] }).givenGear).toHaveLength(2);
  });

  // Purpose (#1986, its last review): with that read still on its way, Back leaves at once and nothing is given.
  it('Back leaves while Next waits for the pack', async () => {
    fenWorld({ options: { 'fen-market': 'off' } });
    const user = openApp();
    hold('read');
    await toGear(user);
    await next(user);
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    await screen.findByRole('heading', { name: 'Who they are' });
    expect(mineNames()).toEqual([]);
  });

  // Purpose (#1986): Back tapped while a kit is being saved leaves at once and loses nothing: the step opened again has the
  // kit, taken and paid once.
  it('Back during a take leaves at once: the kit is there and paid when the step opens again', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    const go = hold('save');
    await pick(user, "Warden's kit");
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    await screen.findByRole('heading', { name: 'Who they are' });
    go();
    // The kit's toast went with the step: its Undo there would change a record the walk no longer holds.
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    expect(pickOf("Warden's kit").getAttribute('aria-checked')).toBe('true');
    await allDone();
    expect(mineNames()).toEqual(KIT);
  });

  // Purpose (#1986): Back tapped while the shop's Buy is still being saved loses nothing either: the thing is listed and
  // paid for when the step opens again.
  it('Back during a buy in the shop: the thing is listed and paid when the step opens again', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.click(screen.getByRole('button', { name: /Adventuring gear/ }));
    const go = hold('save');
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    await user.click(screen.getByRole('button', { name: 'Done shopping' }));
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    go();
    await screen.findByRole('heading', { name: 'Who they are' });
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    await waitFor(() => expect(coin()).toBe('100 rolled, 8 gp spent: 92 gp left'));
    await allDone();
    expect(mineNames()).toEqual(['Storm lantern']);
  });

  // Purpose (#1986): a buy in the hands is checked with what the step has read, so it shows at once on a slow line too, and
  // Back right after it loses nothing.
  it('a buy In hand on a slow line shows at once, and Back right after it loses nothing', async () => {
    fenWorld();
    world.tables.library_entries.push({ id: 'entry-item-eel-dart', pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'eel-dart', name: 'Eel dart', data: { id: 'eel-dart', name: 'Eel dart', category: 'weapon', slot: 'hand', stack: 5, value: { gp: 1 }, weightCoin: 5, slots: 1, weapon: { damage: '1d4' } } });
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.type(screen.getByLabelText('Search items'), 'dart');
    await user.click(await screen.findByRole('button', { name: 'Buy Eel dart, 1 gp' }));
    await user.click(await screen.findByRole('radio', { name: 'In hand' }));
    const go = hold('any read');
    await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
    expect(shopLeft()).toBe('99 gp to spend');
    await user.click(screen.getByRole('button', { name: 'Back to Gear'}));
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    await screen.findByRole('heading', { name: 'Who they are' });
    go();
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    await waitFor(() => expect(coin()).toBe('100 rolled, 1 gp spent: 99 gp left'));
    await allDone();
    expect(mineNames()).toEqual(['Eel dart']);
  });

  /** The shop's count screen of a thing for the hand that the setting warns about (or not), with In hand picked. */
  async function toWarnedDart(user: User, warns = true) {
    const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
    entry('item', 'eel-dart', 'Eel dart', { category: 'weapon', slot: 'hand', stack: 5, value: { gp: 1 }, weightCoin: 5, slots: 1, weapon: { damage: '1d4' } });
    if (warns) entry('hook', 'warn-hand', 'warn-hand', { kind: 'warn', when: 'equip', test: 'item.slot == "hand"', message: '{item.name} is slippery.' });
    await toGear(user);
    await typeMoney(user, '100');
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.type(screen.getByLabelText('Search items'), 'dart');
    await user.click(await screen.findByRole('button', { name: 'Buy Eel dart, 1 gp' }));
    await user.click(await screen.findByRole('radio', { name: 'In hand' }));
  }

  // Purpose (#1986, its last review): the warning of a buy In hand belongs to that buy: "Do it anyway" buys as many as
  // were asked for when Buy was tapped, whatever the count says by then.
  it('"Do it anyway" buys the count that was tapped', async () => {
    fenWorld();
    const user = openApp();
    await toWarnedDart(user);
    const go = hold('any read');
    await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
    await user.click(screen.getByRole('button', { name: 'More how many'}));
    go();
    await user.click(within(await screen.findByRole('dialog', { name: 'Put on Eel dart?' })).getByRole('button', { name: 'Do it anyway' }));
    await waitFor(() => expect(tam().creation).toMatchObject({ spentBase: 10, bought: [{ label: 'Eel dart' }] }));
    expect(world.tables.inventory_lines.filter((l) => l.actor_id === tam().id).map((l) => [l.name, l.qty, l.equipped])).toEqual([['Eel dart', 1, true]]);
  });

  // Purpose (#1986, its last review): a warning that comes after another thing's card was opened never shows on that
  // card, where its "Do it anyway" gave the first thing at the second one's price.
  it("a warning never lands on another thing's card", async () => {
    fenWorld();
    const user = openApp();
    await toWarnedDart(user);
    const go = hold('any read');
    await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
    await user.click(screen.getByRole('button', { name: 'Back to the list'}));
    await user.clear(screen.getByLabelText('Search items'));
    await user.type(screen.getByLabelText('Search items'), 'rations');
    await user.click(await screen.findByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    expect(screen.getByRole('button', { name: /^Buy 1 / })).toBeTruthy();
    go();
    await new Promise((done) => setTimeout(done, 100));
    expect(screen.queryByRole('dialog', { name: 'Put on Eel dart?' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
    await waitFor(() => expect(mineNames()).toEqual(['Dry rations']));
  });

  // Purpose (#2111): a buy In hand whose card was closed before its check answered is not made, and the app says so: with
  // why when it needed a choice, without when it needed none.
  it.each([
    ['the setting warns about', true, "Eel dart wasn't bought: it needs a choice first."],
    ['nothing stands in the way of', false, "Eel dart wasn't bought."],
  ])('says that a thing %s was not bought when its card was closed first', async (_what, warns, said) => {
    fenWorld();
    // Held from the character's first save on, so the step has not read what the check needs when Buy is tapped.
    const go = hold('any read');
    const user = openApp();
    await toWarnedDart(user, warns);
    await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
    await user.click(screen.getByRole('button', { name: 'Back to the list' }));
    go();
    expect(await screen.findByText(said)).toBeTruthy();
    expect(mineNames()).toEqual([]);
    expect(shopLeft()).toBe('100 gp to spend');
  });

  // Purpose (#1986, its last review): the coins a trait pick adds count for a kit as they do in the sum on the step.
  it('a kit that the coin of a trait pick covers is taken', async () => {
    fenWorld();
    let user = openApp();
    await toGear(user);
    await typeMoney(user, '20');
    await next(user);
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    Object.assign(tam().creation as object, { traitMoney: { 'fen-backgrounds': 5 } });
    cleanup();
    user = openApp();
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await user.click((await screen.findAllByRole('button', { name: /Tam/ }))[0]!);
    await user.click(await screen.findByRole('button', { name: 'Change Gear' }));
    await screen.findByText('Your picks add 5 gp.');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('20 rolled, 22 gp spent: 3 gp left'));
  });

  // Purpose (#1986): a tap on Buy after the first shows as bought is never dropped, though the save is still on its way: the
  // same thing once more, and another thing, are bought too. Two taps in a moment on one Buy are one buy.
  it('a tap on Buy while the first is saved is bought, and a double tap buys once', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.click(screen.getByRole('button', { name: /Adventuring gear/ }));
    const go = hold('save');
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    await waitFor(() => expect(shopLeft()).toBe('92 gp to spend'));
    await notTwice();
    // Two more taps on the lantern: the second is the same buy tapped twice. The clock stands still, so that a slow machine
    // doesn't make them two.
    const clock = vi.spyOn(performance, 'now').mockReturnValue(performance.now());
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    await user.click(screen.getByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    await user.click(await screen.findByRole('button', { name: /^Buy 1 / }));
    expect(shopLeft()).toBe('83 gp to spend');
    // The second tap of a double tap on the card lands on the list under it: it buys nothing.
    await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
    clock.mockRestore();
    go();
    const labels = () => (tam().creation as { bought?: { label: string }[] }).bought?.map((p) => p.label);
    await waitFor(() => expect(labels()).toEqual(['Storm lantern', 'Storm lantern', 'Dry rations']));
    await new Promise((done) => setTimeout(done, 50));
    expect(labels()).toHaveLength(3);
    expect(shopLeft()).toBe('83 gp to spend');
  });

  // Purpose (#1986): the coin left counts every tap so far, saved or not, so a slow line never sells past it.
  it('a buy past the coin left is refused at once while the ones before it are still saved', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '25');
    hold('save');
    await pick(user, "Warden's kit");
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.click(await screen.findByRole('button', { name: /Adventuring gear/ }));
    await user.click(screen.getByRole('button', { name: 'Buy Whisper book, 15 gp' }));
    expect(await screen.findByText('12 gp short.')).toBeTruthy();
    expect(shopLeft()).toBe('3 gp to spend');
  });

  // Purpose (#1986, review 13): the end of a buy closes only its own card, never one opened while it was saved.
  it('a card opened while a buy is saved stays open with its count, then buys', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.click(await screen.findByRole('button', { name: /Adventuring gear/ }));
    const go = hold('save');
    await user.click(screen.getByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    await user.click(await screen.findByRole('button', { name: 'More how many'}));
    await user.click(screen.getByRole('button', { name: 'Buy 2 Dry rations, 2 gp' }));
    await user.click(screen.getByRole('button', { name: 'Buy Dry rations, 1 gp' }));
    await user.click(screen.getByRole('button', { name: 'More how many'}));
    await user.click(screen.getByRole('button', { name: 'More how many'}));
    go();
    await allDone();
    await user.click(await screen.findByRole('button', { name: 'Buy 3 Dry rations, 3 gp' }));
    const labels = () => (tam().creation as { bought?: { label: string }[] }).bought?.map((p) => p.label);
    await waitFor(() => expect(labels()).toEqual(['Dry rations ×2', 'Dry rations ×3']));
  });

  /** A kit of five things whose put-back, begun by `tap`, stops with two of them out; from then on nothing is saved. */
  async function stopHalfWay(tap: () => Promise<void>) {
    let out = 0;
    let dead = false;
    failWrites((write) => dead || (write === 'out' && ++out > 2 && (dead = true)));
    await tap();
  }

  // Purpose (#1986, its last review): a put-back that stopped with some of the kit out is finished before the step is
  // left, so no one pays for a kit that is only partly there; also after one more try that failed, and after another
  // purchase was put back meanwhile.
  it.each(['at once', 'after a try that failed', 'after another purchase was put back'])('a put-back that stopped half way is finished by Next, %s', async (when) => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    const another = when === 'after another purchase was put back';
    if (another) {
      await user.click(screen.getByRole('button', { name: 'Open The shop' }));
      await user.click(screen.getByRole('button', { name: /Adventuring gear/ }));
      await user.click(screen.getByRole('button', { name: 'Buy Storm lantern, 8 gp' }));
      await waitFor(() => expect(shopLeft()).toBe('70 gp to spend'));
      await user.click(screen.getByRole('button', { name: 'Done shopping' }));
    }
    await stopHalfWay(() =>(another ? pick(user, "Warden's kit") : user.click(screen.getByRole('button', { name: 'Undo last' }))));
    await waitFor(() => expect(mineNames()).toHaveLength(another ? 4 : 3));
    if (when === 'after a try that failed') {
      await next(user);
      await new Promise((done) => setTimeout(done, 50));
      expect(heading()).toBe('Gear');
    }
    vi.mocked(world.db.from).mockRestore();
    // Put back, so its price is back, whatever is still to come out of the pack.
    if (another) {
      expect(coin()).toBe('100 rolled, 8 gp spent: 92 gp left');
      await user.click(screen.getByRole('button', { name: 'Undo last' }));
    }
    expect(coin()).toBe('100 rolled');
    await tapUntil(() => next(user), () => screen.queryAllByRole('button', { name: 'Send to the GM' }).length > 0);
    expect(mineNames()).toEqual([]);
    expect(tam().creation).toMatchObject({ spentBase: 0, bought: [] });
  });

  // Purpose (#1986): Back holds no one on the step: it leaves with that put-back not finished, and the step opened again
  // finishes it.
  it('a put-back that stopped half way before Back is finished when the step opens again', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    await stopHalfWay(() => user.click(screen.getByRole('button', { name: 'Undo last' })));
    await waitFor(() => expect(mineNames()).toHaveLength(3));
    await user.click(screen.getByRole('button', { name: 'Back to the step before' }));
    await screen.findByRole('heading', { name: 'Who they are' });
    vi.mocked(world.db.from).mockRestore();
    await next(user);
    await screen.findByRole('heading', { name: 'Gear' });
    expect(coin()).toBe('100 rolled');
    await waitFor(() => expect(mineNames()).toEqual([]));
    await allDone();
    expect(tam().creation).toMatchObject({ spentBase: 0, bought: [] });
  });

  // Purpose (#1986, its last review): a put-back that isn't saved changes nothing: the kit stays in the pack, paid for.
  it.each(['Undo last', 'the toast’s Undo'])('a put-back by %s whose save fails leaves the kit in the pack and paid for', async (door) => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    failWrites((write) => write === 'save');
    await user.click(await screen.findByRole('button', { name: door === 'Undo last' ? 'Undo last' : 'Undo' }));
    expect(await screen.findByText('The connection dropped.')).toBeTruthy();
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    expect(mineNames()).toHaveLength(5);
    expect(tam().creation).toMatchObject({ spentBase: 220, bought: [{ kitId: 'warden-kit' }] });
  });

  // Purpose (#1986, its last review): the toast's Undo tapped while Next is still saving is not dropped: it runs after that
  // save, and Next doesn't go on, so the walk never holds a record from before the put-back.
  it('the toast’s Undo during Next puts the kit back, and the step stays', async () => {
    fenWorld();
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    const undo = await screen.findByRole('button', { name: 'Undo' });
    const go = hold('save');
    // From the keyboard: a tap on Next closes the toast.
    screen.getByRole('button', { name: 'Next' }).focus();
    await user.keyboard('{Enter}');
    await user.click(undo);
    go();
    await waitFor(() => expect(mineNames()).toEqual([]));
    expect(tam().creation).toMatchObject({ spentBase: 0, bought: [] });
    expect(heading()).toBe('Gear');
    await waitFor(() => expect(coin()).toBe('100 rolled'));
    await tapUntil(() => next(user), () => screen.queryAllByRole('button', { name: 'Send to the GM' }).length > 0);
    expect(tam().creation).toMatchObject({ spentBase: 0, bought: [] });
  });

  // Purpose (#1715, #1986): the pack's second read, after the put-on is undone, fails: the put-back stops, instead of
  // sending the version it read before, and Next finishes it. Only that thing comes out.
  it('a put-back whose second read fails is finished by Next', async () => {
    fenWorld();
    for (const [id, name] of [['bog-dart', 'Bog dart'], ['eel-dart', 'Eel dart']] as const)
      world.tables.library_entries.push({ id: `entry-item-${id}`, pack_id: 'pack-fen', kind: 'item', pack_entry_id: id, name, data: { id, name, category: 'weapon', slot: 'hand', hands: 2, stack: 5, value: { gp: 1 }, weightCoin: 5, slots: 1, weapon: { damage: '1d4' } } });
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    await waitFor(() => expect(coin()).toBe('100 rolled, 22 gp spent: 78 gp left'));
    await user.click(screen.getByRole('button', { name: 'Open The shop' }));
    await user.type(screen.getByLabelText('Search items'), 'eel dart');
    await user.click(await screen.findByRole('button', { name: 'Buy Eel dart, 1 gp' }));
    await user.click(await screen.findByRole('radio', { name: 'In hand' }));
    await user.click(screen.getByRole('button', { name: /^Buy 1 / }));
    await waitFor(() => expect(shopLeft()).toBe('77 gp to spend'));
    await user.click(screen.getByRole('button', { name: 'Done shopping' }));
    // Only the reads of the pack made once the dart is out of the hand fail.
    const dart = () => world.tables.inventory_lines.find((l) => l.name === 'Eel dart');
    await waitFor(() => expect(dart()!.equipped).toBe(true));
    const from = world.db.from.bind(world.db) as (table: string) => unknown as (table: string) => { select: (columns: string) => Failing };
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table);
      const select = query.select.bind(query);
      if (table === 'inventory_lines' && dart()?.equipped === false) query.select = (columns) => select(columns).failing({ message: 'The connection dropped.' }) as Failing;
      return query;
    }) as never);
    await user.click(await screen.findByRole('button', { name: 'Undo last' }));
    await waitFor(() => expect(dart()?.equipped).toBe(false));
    await waitFor(() => expect(tam().creation).toMatchObject({ spentBase: 220, bought: [{ kitId: 'warden-kit' }] }));
    expect(document.querySelector('.gear-tally__last')?.textContent).toBe("Last taken: Warden's kit");
    vi.mocked(world.db.from).mockRestore();
    await tapUntil(() => next(user), () => screen.queryAllByRole('button', { name: 'Send to the GM' }).length > 0);
    expect(mineNames()).toEqual(KIT);
    await allDone();
  });

  /** A test-only kit for the warden with two rolls (the second rolled twice, two different ones) and a choice. */
  function dredgerKit({ distinct = true }: { distinct?: boolean } = {}) {
    world.tables.library_entries.push({
      id: 'entry-startingKit-dredger',
      pack_id: 'pack-fen',
      kind: 'startingKit',
      pack_entry_id: 'dredger-kit',
      name: "Dredger's kit",
      data: {
        id: 'dredger-kit',
        name: "Dredger's kit",
        classIds: ['lantern-warden'],
        blurb: 'Given, not bought: roll for a coat and two tools.',
        items: [{ itemId: 'rope-reed', qty: 1 }, { itemId: 'reed-whistle', oneOf: ['reed-whistle', 'eel-hooks'], qty: 1 }],
        rolls: [
          { name: 'Armour', die: 'd6', rows: [{ min: 1, max: 3, items: [] }, { min: 4, max: 6, items: [{ itemId: 'waxed-coat', qty: 1 }] }] },
          {
            name: 'Tools',
            die: 'd4',
            times: 2,
            ...(distinct ? { distinct: true } : {}),
            rows: [{ min: 1, max: 2, items: [{ itemId: 'eel-knife', qty: 1 }] }, { min: 3, max: 3, items: [{ itemId: 'bog-sling', qty: 1 }] }, { min: 4, max: 4, items: [{ itemId: 'reed-spear', qty: 1 }] }],
          },
        ],
        source: 'p. 33',
      },
    });
  }
  const dialog = () => within(screen.getByRole('dialog', { name: "Dredger's kit" }));
  const line = () => document.querySelector('.roll-sequence__line')?.textContent ?? '';
  const rollStatus = () => dialog().getByRole('status', { name: 'Roll status' }).textContent ?? '';

  // Purpose: the kit's line names how many rolls it has (cw-11: the blurb, then "· 3 rolls").
  it('a kit with rolls reads its blurb, then how many rolls and choices', async () => {
    fenWorld();
    dredgerKit();
    const user = openApp();
    await toGear(user);
    expect(screen.getByRole('button', { name: /^Dredger's kit/ }).closest('.pick-row')!.textContent).toContain('Given, not bought: roll for a coat and two tools. 3 rolls, 1 to choose');
  });

  // Purpose: a kit's rolls come one at a time (Design's answer 3), in the kit's order; a roll made twice is ONE step with
  // two taps (ct3-6; Francis, retest 2), a taken row of a distinct roll saying "Already rolled" (no sign); the choice
  // last; Next with a tap missing explains and stays.
  it('Pick opens the Roll sequence: a roll made twice is one step with two taps, Already rolled on a distinct roll, then the kit is taken', async () => {
    fenWorld();
    dredgerKit();
    const user = openApp();
    await toGear(user);
    await pick(user, "Dredger's kit");
    expect(line()).toBe('Roll 1 of 3');
    // The die in its own Roll row under the line (creation follow-up, 2026-11-07).
    expect(dialog().getByText('Roll d6, then tap what you rolled.').closest('.roll-row')).not.toBeNull();
    expect(rollStatus()).toBe('Tap what you rolled');
    // Purpose: a roll step's rows are compact, the whole row the target, with no Pick button (Design, 2026-11-06).
    expect(dialog().queryAllByRole('checkbox')).toHaveLength(0);
    expect(dialog().getAllByRole('radio').map((r) => r.textContent)).toContain('4–6 Waxed coat');
    // Nothing tapped: Next explains and stays.
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    expect(rollStatus()).toBe('Roll d6 at the table, then tap what you rolled.');
    expect(line()).toContain('Roll 1 of 3');
    await user.click(dialog().getByRole('radio', { name: /^4–6 Waxed coat/ }));
    expect(rollStatus()).toBe('Waxed coat');
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    // One step for both rolls of Tools, its Roll row saying so.
    expect(line()).toBe('Roll 2 of 3');
    expect(dialog().getByText('Roll d4 twice, then tap each result.').closest('.roll-row')).not.toBeNull();
    await user.click(dialog().getByRole('radio', { name: /^3 Bog sling/ }));
    // Taken on a distinct roll: picked (✓), with "Already rolled" in plain words: information, so no warning sign
    // (06 rule 12; Design's gallery review of #555).
    const sling = () => dialog().getByRole('radio', { name: /^3 Bog sling/ });
    expect(sling().getAttribute('aria-checked')).toBe('true');
    expect(sling().textContent).toContain('Already rolled');
    expect(sling().textContent).toContain('✓');
    expect(sling().textContent).not.toContain('⚠');
    expect(sling().querySelector('.warning-sign')).toBeNull();
    expect(rollStatus()).toBe('Bog sling: 1 of 2 tapped');
    // One tap missing: Next explains and stays.
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    expect(rollStatus()).toBe('Roll d4 again at the table, then tap what you rolled: 1 of 2 tapped.');
    expect(line()).toBe('Roll 2 of 3');
    await user.click(dialog().getByRole('radio', { name: /^4 Reed spear/ }));
    expect(rollStatus()).toBe('Bog sling, Reed spear');
    // Both tapped: a third row says how to change one.
    await user.click(dialog().getByRole('radio', { name: /^1–2 Eel knife/ }));
    expect(rollStatus()).toBe('Both tapped: tap one to take it off first.');
    // A taken row tapped again comes off.
    await user.click(sling());
    expect(sling().getAttribute('aria-checked')).toBe('false');
    expect(rollStatus()).toBe('Reed spear: 1 of 2 tapped');
    await user.click(sling());
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    expect(line()).toBe('3 of 3: choose one');
    // Back goes a step back with the taps kept.
    await user.click(dialog().getByRole('button', { name: 'Back' }));
    expect(sling().getAttribute('aria-checked')).toBe('true');
    expect(dialog().getByRole('radio', { name: /^4 Reed spear/ }).getAttribute('aria-checked')).toBe('true');
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    // The choice starts on the pack's default; Done on the last step.
    expect(dialog().getByRole('checkbox', { name: 'Pick Reed whistle' }).getAttribute('aria-checked')).toBe('true');
    await user.click(dialog().getByRole('checkbox', { name: 'Pick Eel hooks' }));
    await user.click(dialog().getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: "Dredger's kit" })).toBeNull());
    await waitFor(() => expect(pickOf("Dredger's kit").getAttribute('aria-checked')).toBe('true'));
    // What it gave, the rolled parts marked (final drafts D), and one Change.
    expect(screen.getByRole('button', { name: /^Dredger's kit/ }).closest('.pick-row')!.textContent).toContain('5 items: Reed rope, Waxed coat (rolled), Bog sling (rolled), Reed spear (rolled), Eel hooks (rolled)');
    expect(screen.getByRole('button', { name: "Change Dredger's kit" })).toBeTruthy();
    await waitFor(() => expect(mineNames()).toEqual(['Reed rope', 'Waxed coat', 'Bog sling', 'Reed spear', 'Eel hooks']));
  });

  // Purpose (retest 4 T3, R3-8; phone test 2026-11-09): on a roll made twice, the same row rolled twice shows two ✓
  // (✓✓) and no count in words, with a − square that puts one back; the foot keeps its list; the kit then gives two.
  it('a row rolled twice shows ✓✓ with no "twice", − puts one back, and the kit gives two', async () => {
    fenWorld();
    dredgerKit({ distinct: false });
    const user = openApp();
    await toGear(user);
    await pick(user, "Dredger's kit");
    await user.click(dialog().getByRole('radio', { name: /^4–6 Waxed coat/ }));
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    const sling = () => dialog().getByRole('radio', { name: /^3 Bog sling/ });
    const marks = () => (sling().textContent ?? '').split('✓').length - 1;
    await user.click(sling());
    expect(marks()).toBe(1);
    expect(dialog().queryByRole('button', { name: 'Put back one 3: Bog sling' })).toBeNull();
    await user.click(sling());
    expect(marks()).toBe(2);
    expect(sling().textContent).not.toMatch(/twice|Picked ×/);
    expect(sling().getAttribute('aria-checked')).toBe('true');
    expect(rollStatus()).toBe('Bog sling, Bog sling');
    await user.click(dialog().getByRole('button', { name: 'Put back one 3: Bog sling' }));
    expect(marks()).toBe(1);
    expect(rollStatus()).toBe('Bog sling: 1 of 2 tapped');
    await user.click(sling());
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    await user.click(dialog().getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(mineNames().filter((n) => n === 'Bog sling').length).toBeGreaterThan(0));
    const slings = world.tables.inventory_lines.filter((l) => l.actor_id === tam().id && l.name === 'Bog sling');
    expect(slings.reduce((n, l) => n + Number(l.qty ?? 1), 0)).toBe(2);
  });

  // Purpose: closing midway keeps nothing (Design's answer 3): no item in the pack, the kit not picked, and the toast
  // reads "<kit> put back" (Francis, retest 2), its Undo opening the sequence again where it was.
  it('✕ midway keeps nothing and says the kit was put back; Undo opens the sequence where it was', async () => {
    fenWorld();
    dredgerKit();
    const user = openApp();
    await toGear(user);
    await pick(user, "Dredger's kit");
    await user.click(dialog().getByRole('radio', { name: /^4–6 Waxed coat/ }));
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    await user.click(dialog().getByRole('button', { name: 'Close' }));
    expect((await screen.findAllByText("Dredger's kit put back")).length).toBeGreaterThan(0);
    expect(screen.queryByText(/not taken/)).toBeNull();
    expect(pickOf("Dredger's kit").getAttribute('aria-checked')).toBe('false');
    expect(mineNames()).toEqual([]);
    await user.click(screen.getAllByRole('button', { name: 'Undo' }).at(-1)!);
    expect(line()).toBe('Roll 2 of 3');
    await user.click(dialog().getByRole('button', { name: 'Back' }));
    expect(dialog().getByRole('radio', { name: /^4–6 Waxed coat/ }).getAttribute('aria-checked')).toBe('true');
    await user.click(dialog().getByRole('button', { name: 'Close' }));
    // Opened again, it starts from nothing tapped.
    await pick(user, "Dredger's kit");
    expect(rollStatus()).toBe('Tap what you rolled');
  });

  // Purpose (#2111): a roll of a taken kit made again when the coin no longer covers the kit: the kit is out of the pack,
  // and the app says so, whether this device knew it before the save or another device spent the coin meanwhile.
  it.each([
    ['the coin was lowered here', false, '10 gp short. The kit was put back. Pick it again.'],
    ['another device spent it', true, "Couldn't buy Dredger's kit. Your gold changed: 15 gp left. The kit was put back. Pick it again."],
  ])('a kit rolled again after %s says that it was put back', async (_when, elsewhere, said) => {
    fenWorld();
    dredgerKit();
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === 'dredger-kit')!.data as object, { costGp: 20 });
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Dredger's kit");
    await user.click(dialog().getByRole('radio', { name: /^1–3 nothing/ }));
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    await user.click(dialog().getByRole('radio', { name: /^1–2 Eel knife/ }));
    await user.click(dialog().getByRole('radio', { name: /^4 Reed spear/ }));
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    await user.click(dialog().getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(mineNames()).toHaveLength(4));
    await allDone();
    if (elsewhere) {
      const creation = tam().creation as { bought: unknown[]; spentBase: number };
      Object.assign(tam(), { creation: { ...creation, spentBase: creation.spentBase + 850, bought: [...creation.bought, { label: 'Bog lamp', price: 850, lines: [{ id: 'elsewhere', qty: 1 }] }] }, updated_at: '2026-12-31T23:00:00.000001+00:00' });
    } else await typeMoney(user, '10');
    await user.click(screen.getByRole('button', { name: "Change Dredger's kit" }));
    await user.click(screen.getByRole('button', { name: 'Change Armour' }));
    await user.click(dialog().getByRole('radio', { name: /^4–6 Waxed coat/ }));
    await user.click(dialog().getByRole('button', { name: 'Done' }));
    expect(await screen.findByText(said)).toBeTruthy();
    await waitFor(() => expect(mineNames()).toEqual([]));
    expect((tam().creation as { bought: { label: string }[] }).bought.map((p) => p.label)).toEqual(elsewhere ? ['Bog lamp'] : []);
  });

  // Purpose (#2111): on a broken line, a kit rolled again whose save landed after the player was told it wasn't bought goes
  // back out, its old one gone with that save: the app says so, and the coin and the pack are as before any kit.
  it('a kit rolled again that shows late, after it was told as not bought, says that it was put back', async () => {
    fenWorld();
    dredgerKit();
    Object.assign(world.tables.library_entries.find((e) => e.pack_entry_id === 'dredger-kit')!.data as object, { costGp: 20 });
    const user = openApp();
    await toGear(user);
    await typeMoney(user, '100');
    await pick(user, "Dredger's kit");
    await user.click(dialog().getByRole('radio', { name: /^1–3 nothing/ }));
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    await user.click(dialog().getByRole('radio', { name: /^1–2 Eel knife/ }));
    await user.click(dialog().getByRole('radio', { name: /^4 Reed spear/ }));
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    await user.click(dialog().getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(mineNames()).toHaveLength(4));
    await allDone();
    // The next save of the record lands and its answer is lost; the read after it fails too.
    let [saves, reads] = [1, 1];
    type Query = { select: (columns: string) => unknown; update: (v: Record<string, unknown>) => unknown; then: (done: (end: unknown) => unknown, fail: unknown) => unknown };
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table) as Query;
      const { select, update, then } = { select: query.select.bind(query), update: query.update.bind(query), then: query.then.bind(query) };
      if (table !== 'actors') return query;
      query.update = (v) => {
        if ('creation' in v && saves-- > 0) query.then = (done, fail) => then(() => done({ data: null, error: { message: 'The connection dropped.' } }), fail);
        return update(v);
      };
      query.select = (columns) => (saves <= 0 && columns.startsWith('creation, fields') && reads-- > 0 ? (select(columns) as Failing).failing({ message: 'The connection dropped.' }) : select(columns));
      return query;
    }) as never);
    await user.click(screen.getByRole('button', { name: "Change Dredger's kit" }));
    await user.click(screen.getByRole('button', { name: 'Change Armour' }));
    await user.click(dialog().getByRole('radio', { name: /^4–6 Waxed coat/ }));
    await user.click(dialog().getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('The kit was put back. Pick it again.')).toBeTruthy();
    await allDone();
    await waitFor(() => expect(mineNames()).toEqual([]));
    expect(tam().creation).toMatchObject({ bought: [], spentBase: 0 });
  });

  // Purpose (Francis, retest 2): a kit's rolled picks are reviewable and changeable one at a time. The row's Change opens
  // the kit's entry, where "Rolled at the table" lists each roll with its result and its own Change; that Change reopens
  // the sequence at that roll only, Done swaps exactly what changed; Take it off removes exactly what the kit gave.
  it('the entry lists each roll with its result and its own Change, which reopens that roll alone; Take it off removes what the kit gave', async () => {
    fenWorld();
    dredgerKit();
    const user = openApp();
    await toGear(user);
    await pick(user, "Dredger's kit");
    await user.click(dialog().getByRole('radio', { name: /^1–3 nothing/ }));
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    await user.click(dialog().getByRole('radio', { name: /^1–2 Eel knife/ }));
    await user.click(dialog().getByRole('radio', { name: /^4 Reed spear/ }));
    await user.click(dialog().getByRole('button', { name: 'Next' }));
    await user.click(dialog().getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(mineNames()).toEqual(['Reed rope', 'Eel knife', 'Reed spear', 'Reed whistle']));
    // The row's Change opens the kit's entry, not the sequence from its start.
    await user.click(screen.getByRole('button', { name: "Change Dredger's kit" }));
    expect(document.querySelector('.roll-sequence__line')).toBeNull();
    const group = () => dialog().getByRole('group', { name: 'Rolled at the table' });
    const rowsText = [...group().querySelectorAll('.rolled-picks__row')].map((r) => r.textContent);
    expect(rowsText).toEqual(['Armour: d6nothingChange', 'Tools: d4, twiceEel knife, Reed spearChange', 'You choose: Reed whistle or Eel hooksReed whistleChange']);
    // Each roll's Roll row carries its die's glyph; the choice has none.
    expect(within(group()).getByText('Armour: d6').closest('.roll-row')?.querySelector('svg')).not.toBeNull();
    // Change on Tools reopens that roll alone: no step count, Done at once, the other taps kept.
    await user.click(within(group()).getByRole('button', { name: 'Change Tools' }));
    expect(line()).toBe('Tools, twice');
    expect(dialog().getByRole('radio', { name: /^4 Reed spear/ }).getAttribute('aria-checked')).toBe('true');
    await user.click(dialog().getByRole('radio', { name: /^4 Reed spear/ }));
    await user.click(dialog().getByRole('radio', { name: /^3 Bog sling/ }));
    await user.click(dialog().getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(mineNames()).toEqual(['Reed rope', 'Eel knife', 'Bog sling', 'Reed whistle']));
    // Back on the kit's entry, the new result listed.
    await waitFor(() => expect(group().textContent).toContain('Eel knife, Bog sling'));
    // ✕ on one roll's change leaves the kit as it was and comes back to the entry.
    await user.click(within(group()).getByRole('button', { name: 'Change Armour' }));
    await user.click(dialog().getByRole('button', { name: 'Close' }));
    expect(group()).toBeTruthy();
    await user.click(dialog().getByRole('button', { name: 'Close' }));
    expect(pickOf("Dredger's kit").getAttribute('aria-checked')).toBe('true');
    // Picked ✓ takes it off (the kit's Pick still puts it back).
    await user.click(pickOf("Dredger's kit"));
    await waitFor(() => expect(mineNames()).toEqual([]));
    expect(pickOf("Dredger's kit").getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('button', { name: "Change Dredger's kit" })).toBeNull();
  });

  it('with the market on (the default), the shop is there and nothing is given', async () => {
    fenWorld({ options: { 'fen-market': 'on' } });
    const user = openApp();
    await toGear(user);
    expect(screen.getByRole('button', { name: 'Open The shop' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Yours already' })).toBeNull();
  });
});

/** A window `width` px wide for the test inside (jsdom has no layout): min-width and max-width queries answered. */
async function atWidth(width: number, run: () => Promise<void>) {
  const had = window.matchMedia;
  const matches = (query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    return (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
  };
  window.matchMedia = ((query: string) => ({ matches: matches(query), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  try {
    await run();
  } finally {
    window.matchMedia = had;
  }
}

const side = () => document.querySelector('.creation-step__side') as HTMLElement | null;

describe('Gear on a tablet (final draft 5, creation follow-up)', () => {
  // Purpose (retest 2, 2026-11-07): Gear is one column at every width: at 820 and 1180 there is no second column,
  // the tally (coin left, the load) sits under the step, and an opened kit is a sheet.
  it('at 820 and 1180, one column: the tally under the step, and a kit opens as a sheet', async () => {
    for (const width of [820, 1180]) {
      await atWidth(width, async () => {
        fenWorld({ options: { 'fen-market': 'off' } });
        const user = openApp();
        await toGear(user);
        expect(side()).toBeNull();
        expect(screen.queryByRole('group', { name: 'Yours so far' })).toBeNull();
        expect(screen.getByRole('textbox', { name: 'Starting coin' }).closest('.creation-step__content')).not.toBeNull();
        expect(screen.getByRole('group', { name: 'Yours already' })).toBeTruthy();
        await user.click(screen.getByRole('button', { name: /^Warden's kit/ }));
        expect(screen.getByRole('dialog', { name: "Warden's kit" }).classList.contains('dialog--sheet')).toBe(true);
      });
      cleanup();
      world = createFakeDb();
      forgetCampaignSetting();
    }
  });
});


// Purposes (spec carrier-load, ca-1, frames 59-1 and 59-2; seam 3), in plain words:
//   In armour mode, when the GM has set the character's Carrying treasure switch, the tally counts it as the Pack tab
//   does: on with no treasure moves at the slower row, off with treasure at the faster one, and it says why ("the GM's
//   call", then "The rules suggest …").
//   With no switch set, the tally reads as it did: the pack's own move, no "the GM's call", no why at all.
describe("Gear's tally and the GM's Carrying treasure switch (ca-1)", () => {
  /** Invented armour rows: the Waxed coat (light) worn moves 5 paces without treasure, 3 with; a gem is treasure. */
  function armourWorld() {
    const made = fenWorld();
    Object.assign(world.tables.campaigns.find((c) => c.id === made.campaign)!, { settings: { encumbrance: { mode: 'armour' } } });
    for (const found of world.tables.library_entries.filter((e) => e.kind === 'rulesSet')) {
      const data = found.data as Record<string, unknown>;
      const armour = { maxLoadCoin: 999, movement: [{ armour: 'none', withoutTreasure: '7 paces', withTreasure: '5 paces' }, { armour: 'light', withoutTreasure: '5 paces', withTreasure: '3 paces' }], armourTypes: { light: 'light', heavy: 'heavy' } };
      found.data = { ...data, encumbrance: { ...(data.encumbrance as Record<string, unknown>), armour, treasureWeights: { gem: 1 } } };
    }
    return made;
  }
  /** At Gear, Tam's switch as the GM set it, and (optionally) 999 coins' weight of pearls already in the pack. */
  function atGear(campaign: string, gmSwitch: boolean | null, treasure = false) {
    Object.assign(tam(), { carrying_treasure: gmSwitch });
    if (treasure)
      world.tables.inventory_lines.push({
        id: 'line-pearls', campaign_id: campaign, actor_id: tam().id, location_id: null, library_entry_id: null, name: 'Moon pearls', category: 'gem', weight_coin: 1, slots: null, stack: 1, qty: 999,
        container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false,
        charges_used: 0, spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-12-02T10:00:00Z',
      });
  }
  const tally = () => document.querySelector('.gear-tally__load')?.textContent ?? '';

  it("switched on with no treasure: the slower move, Carrying treasure, the GM's call, and what the rules suggest", async () => {
    const { campaign } = armourWorld();
    const user = openApp();
    await toGear(user);
    atGear(campaign, true);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    expect(await screen.findByRole('button', { name: /^Encumbrance: Move 3 paces,/ })).toBeTruthy();
    expect(tally()).toContain("Carrying treasure, the GM's call");
    expect(tally()).toContain('Treasure 0 of 999 coins’ weight. The rules suggest not carrying treasure');
  });

  it("switched off with treasure: the faster move, Not carrying treasure, the GM's call, and what the rules suggest", async () => {
    const { campaign } = armourWorld();
    const user = openApp();
    await toGear(user);
    atGear(campaign, false, true);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    expect(await screen.findByRole('button', { name: /^Encumbrance: Move 5 paces,/ })).toBeTruthy();
    expect(tally()).toContain("Not carrying treasure, the GM's call");
    expect(tally()).toContain('Treasure 999 of 999 coins’ weight. The rules suggest carrying treasure');
  });

  it('with no switch set, the tally is as it was: the pack decides, and no why is said', async () => {
    const { campaign } = armourWorld();
    const user = openApp();
    await toGear(user);
    atGear(campaign, null, true);
    await typeMoney(user, '100');
    await pick(user, "Warden's kit");
    expect(await screen.findByRole('button', { name: /^Encumbrance: Move 3 paces,/ })).toBeTruthy();
    expect(tally()).toContain('Carrying treasure');
    expect(tally()).toContain('Treasure 999 of 999 coins’ weight');
    expect(tally()).not.toMatch(/the GM's call|The rules suggest|treasure in the pack|nothing counts as treasure/);
  });
});
