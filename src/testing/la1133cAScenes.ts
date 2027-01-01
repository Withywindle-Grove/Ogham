// The layout page's data for #1133 part C, group a (`?la1133cA=<scene>`): the states
// its rules screens need that the page's own data never reaches, so their icons and ⓘ can be pictured for Francis
// (tests/layout/gmRules1133c.spec.ts). Invented names only.
//   empty     no pack in the library or in any campaign: the Rules library's empty face (R4-10)
//   homebrew  The Drowned Marches has its own homebrew, with its own Rope, 50 ft, and River Rules a sheet layout:
//             What's in it, Edit character fields, Use this sheet layout and its offer (R3-30, R3-32); in the rules
//             browser the homebrew's Edit, Delete from homebrew and its confirm, and the other version's (R3-33, R3-35)
//   options   River Rules' preset Lamplit river changes a rule, so its pop-up offers Use and Not now (R3-24); The Reed
//             Almanac, in the library only, has an optional rule, so adding it asks first (R3-29)
//   rival     The Marsh Ledger, in the library only, answers River Rules' Armour class rule another way: adding it
//             offers Setting rules' "New choice" card, its ⓘ beside the rule's words (R4-30)
//   edit      an empty homebrew under the library's The Reed Zine, which has Rope, 50 ft, and an exception that uses
//             River Rules' rope: an edit of the rope asks "Make your edit count?" both ways (R3-25, R3-26)
//   load      The Reed Almanac, in the library only, counts load in slots, and the campaign in coins: adding it asks
//             "Change how load counts?" (#2100; its own rule "Carrying" also offers coins)
//   loadUnmet the same almanac, in the campaign already, its rule with no choice for coins: the rule's row chooses
//             none and says how the campaign counts load (#2100); loadUnmetPair, the same with a two-state rule, and
//             loadUnmetList with four choices behind one button
//   loadTopic the almanac, deciding, and The Marsh Ledger answer one topic for load, and the campaign counts slots: a
//             tap on the ledger's choice on the topic's card moves the pick and the load method (#2100);
//             loadTopicUnmet, the same in a campaign that counts coins, for which the almanac has no choice
//   adventure an adventure, The Gull Stair, in the campaign: its row in the list (#2510)
//   unread    the campaign's packs cannot be read, as on a dropped link: the list's error line (#2510)
import type { FakeWorld } from './fakeDb.ts';

const HOME = 'pack-la1133ca-home';
const ZINE = 'pack-la1133ca-zine';
const ALMANAC = 'pack-la1133ca-almanac';
const LEDGER = 'pack-la1133ca-ledger';

const pack = (gm: string, id: string, name: string, campaignId: string | null) => ({
  id,
  owner_user_id: gm,
  campaign_id: campaignId,
  name,
  version: campaignId ? '' : '0.1',
  kind: 'homebrew',
  format_version: 4,
  source: '',
  notes: '',
  extra_meta: {},
  updated_at: '2026-12-19T12:00:00Z',
});

const link = (campaignId: string, packId: string, name: string, priority: number) => ({
  id: `campaign-${packId}`,
  campaign_id: campaignId,
  pack_id: packId,
  pack_name: name,
  option_choices: {},
  overrides: {},
  priority,
});

const rope = (packId: string, weightCoin: number) => ({
  id: `entry-${packId}-rope`,
  pack_id: packId,
  kind: 'item',
  pack_entry_id: 'rope-50ft',
  name: 'Rope, 50 ft',
  data: { id: 'rope-50ft', name: 'Rope, 50 ft', weightCoin },
});

/** Sets the scene's data on the layout page's world, before the app starts. An unknown scene changes nothing. */
export function addLa1133cAScene(world: FakeWorld, { gm, campaign }: { gm: string; campaign: string }, scene: string): void {
  const { tables } = world;
  if (scene === 'empty') {
    tables.campaign_packs.length = 0;
    tables.library_entries.length = 0;
    tables.packs.length = 0;
    return;
  }
  if (scene === 'unread') {
    world.failTable('campaign_packs', 'Failed to fetch');
    return;
  }
  if (scene === 'adventure') {
    const STAIR = 'pack-la2510-stair';
    tables.packs.push({ ...pack(gm, STAIR, 'The Gull Stair', null), kind: 'adventure' });
    tables.campaign_packs.push(link(campaign, STAIR, 'The Gull Stair', 3));
    tables.library_entries.push({ id: 'entry-la2510-landing', pack_id: STAIR, kind: 'location', pack_entry_id: 'landing', name: 'The landing', data: { id: 'landing', name: 'The landing' } });
    return;
  }
  const homeName = 'The Drowned Marches homebrew';
  if (scene === 'homebrew') {
    tables.packs.push(pack(gm, HOME, homeName, campaign));
    tables.campaign_packs.push(link(campaign, HOME, homeName, 3));
    tables.library_entries.push(rope(HOME, 40), {
      id: 'entry-la1133ca-river-sheet',
      pack_id: 'pack-river',
      kind: 'fieldTemplate',
      pack_entry_id: 'river-sheet',
      name: 'river-sheet',
      data: { id: 'river-sheet', appliesTo: 'pc', fields: [{ key: 'LUCK', label: 'Luck', type: 'number', group: 'Abilities' }] },
    });
    return;
  }
  if (scene === 'options') {
    // River Rules' preset Lamplit river turns Lanterns need oil back on (the campaign has it off).
    const rules = tables.library_entries.find((e) => e.id === 'entry-river-rules');
    if (rules) rules.data = { ...(rules.data as Record<string, unknown>), optionPresets: [{ id: 'la-lamplit', name: 'Lamplit river', notes: 'Every lantern burns oil.' }] };
    const oil = tables.library_entries.find((e) => e.id === 'entry-lantern-oil');
    if (oil) oil.data = { ...(oil.data as Record<string, unknown>), presets: { 'la-lamplit': 'on' } };
    // A setting pack in the library, in no campaign, with an optional rule: adding it asks for its choices first.
    tables.packs.push({ ...pack(gm, ALMANAC, 'The Reed Almanac', null), kind: 'setting' });
    tables.library_entries.push({
      id: 'entry-la1133ca-almanac-ferry',
      pack_id: ALMANAC,
      kind: 'option',
      pack_entry_id: 'night-ferries',
      name: 'Ferries run at night',
      data: { id: 'night-ferries', name: 'Ferries run at night', default: 'off', changeLater: 'allow', choices: [{ id: 'on', name: 'Yes' }, { id: 'off', name: 'No' }] },
    });
    return;
  }
  if (scene === 'load' || scene.startsWith('loadTopic') || scene.startsWith('loadUnmet')) {
    const topic = scene.startsWith('loadTopic');
    const unmet = scene.startsWith('loadUnmet') || scene === 'loadTopicUnmet';
    const none = { id: 'none', name: 'Not reckoned' };
    const choices =
      scene === 'loadUnmetPair'
        ? [{ id: 'slots', name: 'On' }, { id: 'none', name: 'Off' }]
        : scene === 'loadUnmetList'
          ? [{ id: 'slots', name: 'Slots' }, none, { id: 'eye', name: 'By eye, as the keeper judges' }, { id: 'beasts', name: 'Beasts only' }]
          : [{ id: 'slots', name: 'Slots' }, unmet ? none : { id: 'coins', name: 'Coin weight' }];
    if (unmet || topic) tables.campaign_packs.push(link(campaign, ALMANAC, 'The Reed Almanac', 5));
    tables.packs.push({ ...pack(gm, ALMANAC, 'The Reed Almanac', null), kind: 'setting' });
    if (topic) {
      const played = tables.campaigns.find((c) => c.id === campaign);
      if (played) played.settings = { ...(played.settings as Record<string, unknown>), encumbrance: { mode: unmet ? 'coin' : 'slot' } };
      tables.campaign_packs.push(link(campaign, LEDGER, 'The Marsh Ledger', 4));
      tables.packs.push({ ...pack(gm, LEDGER, 'The Marsh Ledger', null), kind: 'setting' });
      tables.library_entries.push(
        {
          id: 'entry-la1133ca-ledger-burden',
          pack_id: LEDGER,
          kind: 'option',
          pack_entry_id: 'burden',
          name: 'Burden',
          data: { id: 'burden', name: 'Burden', ruleKey: 'encumbrance', default: 'coins', changeLater: 'allow', choices: [{ id: 'coins', name: 'Coin weight' }, none] },
        },
        {
          id: 'entry-la1133ca-ledger-rules',
          pack_id: LEDGER,
          kind: 'rulesSet',
          pack_entry_id: 'ledger-rules',
          name: 'Ledger rules',
          data: { id: 'ledger-rules', name: 'Ledger rules', encumbrance: { coin: { maxLoadCoin: 500 }, byOption: { 'burden=coins': { mode: 'coin' }, 'burden=none': { mode: 'none' } } } },
        },
      );
    }
    tables.library_entries.push(
      {
        id: 'entry-la1133ca-almanac-carrying',
        pack_id: ALMANAC,
        kind: 'option',
        pack_entry_id: 'carrying',
        name: 'Carrying',
        data: {
          id: 'carrying',
          name: 'Carrying',
          notes: 'How the reed folk reckon a burden.',
          default: 'slots',
          changeLater: 'warn',
          ...(topic ? { ruleKey: 'encumbrance' } : {}),
          choices,
        },
      },
      {
        id: 'entry-la1133ca-almanac-rules',
        pack_id: ALMANAC,
        kind: 'rulesSet',
        pack_entry_id: 'almanac-rules',
        name: 'Almanac rules',
        data: {
          id: 'almanac-rules',
          name: 'Almanac rules',
          encumbrance: {
            slot: { baseSlots: 12, tiers: [{ label: 'Light', maxSlots: 6, effect: 'Full pace' }, { label: 'Laden', maxSlots: 12, effect: 'Slower' }] },
            byOption: { 'carrying=slots': { mode: 'slot' }, 'carrying=coins': { mode: 'coin' }, 'carrying=none': { mode: 'none' }, 'carrying=eye': { mode: 'none' }, 'carrying=beasts': { mode: 'none' } },
          },
        },
      },
    );
    return;
  }
  if (scene === 'rival') {
    // River Rules' Armour class and The Marsh Ledger's (library only) answer one rule: adding the ledger offers
    // "New choice for ac style" on Setting rules.
    const ac = tables.library_entries.find((e) => e.id === 'entry-ac-style');
    if (ac) ac.data = { ...(ac.data as Record<string, unknown>), ruleKey: 'ac-style' };
    tables.packs.push({ ...pack(gm, LEDGER, 'The Marsh Ledger', null), kind: 'setting' });
    tables.library_entries.push({
      id: 'entry-la1133ca-ledger-ac',
      pack_id: LEDGER,
      kind: 'option',
      pack_entry_id: 'ledger-ac',
      name: 'Armour class',
      data: { id: 'ledger-ac', name: 'Armour class', ruleKey: 'ac-style', default: 'up', changeLater: 'never', choices: [{ id: 'up', name: 'Upwards' }, { id: 'down', name: 'Downwards' }] },
    });
    return;
  }
  if (scene === 'edit') {
    tables.packs.push(pack(gm, HOME, homeName, campaign), pack(gm, ZINE, 'The Reed Zine', null));
    tables.campaign_packs.push(link(campaign, HOME, homeName, 3), link(campaign, ZINE, 'The Reed Zine', 4));
    tables.library_entries.push(rope(ZINE, 30));
    tables.campaign_pack_secrets.push({ id: 'campaign-pack-river', campaign_id: campaign, overrides: { 'item:rope-50ft': 'River Rules' } });
  }
}
