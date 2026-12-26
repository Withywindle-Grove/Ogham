// @vitest-environment jsdom
// The item's pop-up (FX2-8, #749; fx2-6, fx2-7; frames 72-B4, B5, B5b, B5c): the Pack's pop-up (ItemSheet) and the
// item's entry (ItemEntry: Add item, the stock table, the weapon skills step) draw the same fields from the one reader,
// a kind each; an unidentified line tells no more than its face.
// Invented content only.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { ItemSheet, useItemSheetState } from './ItemSheet.tsx';
import { ItemEntry } from './ItemEntry.tsx';
import { combineEncumbrance } from '../modules/inventory/encumbrance.ts';
import type { InventoryLine, NamedCarrier } from '../modules/inventory/inventory.ts';
import { plainPart, plainPlace, plainWeapon } from '../testing/itemPopUpParts.tsx';

afterEach(cleanup);

const RULES = combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 500, tiers: [{ label: 'Fleet', max: 500 }] } }]);
const RULES_SETS = [
  {
    id: 'fen-rules',
    currency: [{ key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons', valueInBase: 1 }],
    encumbrance: { treasureWeights: { jewellery: null } },
    itemCategories: [{ id: 'light', name: 'Lights', singular: 'Light' }, { id: 'jewellery', name: 'Jewellery' }, { id: 'magic-ring', name: 'Magic rings', singular: 'Ring' }],
    itemQualities: [
      { name: 'Missile', text: 'Thrown or shot; uses sling stones.' },
      { name: 'Blunt', text: 'Strikes without an edge.' },
      { name: 'Floats', text: 'Worn in water, it keeps its wearer up.' },
    ],
  },
];
const WREN = { actorId: 'wren', locationId: null, name: 'Wren', ownerUserId: 'sam' } as NamedCarrier;
const USER: CurrentUser = { id: 'sam', roles: { fen: 'player' } };
const CAMPAIGN = { id: 'fen', name: 'The Reed Marches' } as unknown as OpenCampaign;

const line = (name: string, category: string, details: Record<string, unknown>, more: Partial<InventoryLine> = {}): InventoryLine =>
  ({
    id: `line-${name}`,
    actorId: 'wren',
    locationId: null,
    name,
    category,
    slots: null,
    stack: 1,
    qty: 1,
    containerLineId: null,
    equipped: false,
    approval: 'approved',
    details,
    weightCoin: typeof details.weightCoin === 'number' ? details.weightCoin : null,
    perUnits: 1,
    pinned: false,
    atHandHidden: false,
    chargesLeft: null,
    chargesHidden: false,
    chargesUsed: 0,
    spentShown: false,
    notes: '',
    libraryEntryId: null,
    sourcePackId: null,
    sourceEntryId: null,
    version: 1,
    ...more,
  }) as InventoryLine;

function Sheet({ item }: { item: InventoryLine }) {
  const state = useItemSheetState(item);
  return (
    <ItemSheet
      page={item.category === 'weapon' ? { ...plainPart, weapon: plainWeapon } : plainPart}
      place={plainPlace}
      onClose={() => undefined}
      state={state}
      db={null as unknown as Db}
      user={USER}
      campaign={CAMPAIGN}
      line={item}
      carrier={WREN}
      lines={[item]}
      mode="coin"
      rules={RULES}
      others={[]}
      may
      busy={false}
      run={async () => false}
      entry={null}
      chargeRules={{ hidden: false, dice: {}, rechargeable: false }}
      rechargeDefault={false}
      secret={null}
      packShortName={null}
      problem={null}
      blockedEquip={null}
      rulesSets={RULES_SETS}
    />
  );
}

const fieldLines = (root: ParentNode) => [...root.querySelectorAll('.item-fields .book-line, .item-fields .book-subhead')].map((l) => l.textContent);
const popUpLines = (root: ParentNode) => [...root.querySelectorAll('.book-line.item-popup__line, .item-popup__qualities li')].map((l) => l.textContent);

const SLING = { category: 'weapon', slot: 'hand', blurb: 'A twisted cord.', description: 'A cord of twisted reed and a leather cup.', weapon: { damage: '1d3', qualities: ['Missile (30/60/90)', 'Blunt'] }, weaponTags: ['Missile', 'Blunt'], value: { heron: 3 }, weightCoin: 15 };
const COAT = { category: 'armour', slot: 'armour', armour: { aac: 13, type: 'light' }, qualities: ['Floats'], value: { heron: 30 }, weightCoin: 150 };
const LANTERN = { category: 'light', description: 'Shuttered on three sides.', fields: { Burns: '4 turns a refill of oil' }, value: { heron: 10 }, weightCoin: 30 };
const BROOCH = { category: 'jewellery', description: 'A heron in flight.', value: { heron: 40 }, weightCoin: 1 };

describe("the item's pop-up and the item's entry read alike (FX2-8)", () => {
  // Purpose: a player reads the same lines for a weapon, armour, gear and treasure in the Pack's pop-up as in Add item's,
  // the stock table's and the weapon skills step's entry, with no raw field. The pop-up leaves out what it says elsewhere:
  // the type (its icon), a weapon's die (its rolls) and the weight (beside the count).
  it.each([
    ['Reed sling', SLING, ['Cost 3 herons', 'Missile. 30/60/90. Thrown or shot; uses sling stones.', 'Blunt. Strikes without an edge.'], ['Weapon Reed sling', 'Damage 1d3', 'Qualities', 'Missile 30/60/90. Thrown or shot; uses sling stones.', 'Blunt Strikes without an edge.', 'Cost 3 herons', 'Weight 15 coins']],
    ['Reed-plate coat', COAT, ['Armour Light', 'Armour class 13', 'Cost 30 herons', 'Floats. Worn in water, it keeps its wearer up.'], ['Armour Light', 'Armour class 13', 'Qualities', 'Floats Worn in water, it keeps its wearer up.', 'Cost 30 herons', 'Weight 150 coins']],
    ['Storm lantern', LANTERN, ['Burns 4 turns a refill of oil', 'Cost 10 herons'], ['Gear Light', 'Burns 4 turns a refill of oil', 'Cost 10 herons', 'Weight 30 coins']],
    ['Silver heron brooch', BROOCH, ['Value 40 herons'], ['Treasure Jewellery', 'Value 40 herons', 'Weight 1 coin']],
  ])('%s reads its kind’s lines in both', (name, data, inPopUp, expected) => {
    const { unmount } = render(<Sheet item={line(name, String(data.category), data)} />);
    const sheet = screen.getByRole('dialog', { name });
    expect(popUpLines(sheet)).toEqual(inPopUp);
    for (const raw of ['Category', 'Slot', 'Blurb', 'Weapon tags', 'Weight (coins)']) expect(sheet.textContent).not.toContain(raw);
    unmount();
    render(<ItemEntry item={{ packEntryId: name, name, data }} rulesSets={RULES_SETS} onClose={() => undefined} />);
    expect(fieldLines(screen.getByRole('dialog', { name }))).toEqual(expected);
  });

  // Purpose: an unidentified line tells only its face: its look and what the copy holds, no bonus, no value.
  it('tells an unidentified line nothing its face does not hold', () => {
    const face = line('Old bronze sword', 'weapon', { category: 'weapon', looks: 'Green with age.', weapon: { damage: '1d8', magicBonus: 1 } }, { identified: false });
    render(<Sheet item={face} />);
    const sheet = screen.getByRole('dialog', { name: 'Old bronze sword' });
    // No line of its own: a weapon's die is in the pop-up's rolls, which the row gives.
    expect(popUpLines(sheet)).toEqual([]);
    expect(sheet.textContent).toContain('Green with age.');
    expect(sheet.textContent).not.toMatch(/Bonus|\+1|Value|Cost/);
  });});
