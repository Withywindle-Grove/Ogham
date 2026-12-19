// The layout page's data for #1133 part C, group a (`?la1133cA=<scene>`; the review of PR 1435, finding 1): the states
// its rules screens need that the page's own data never reaches, so their icons and ⓘ can be pictured for Francis
// (tests/layout/gmRules1133c.spec.ts). Invented names only.
//   empty     no pack in the library or in any campaign: the Rules library's empty face (R4-10)
//   homebrew  The Drowned Marches has its own homebrew, with its own Rope, 50 ft, and River Rules a sheet layout:
//             What's in it, Edit character fields, Use this sheet layout and its offer (R3-30, R3-32); in the rules
//             browser the homebrew's Edit, Delete from homebrew and its confirm, and the other version's (R3-33, R3-35)
//   edit      an empty homebrew under the library's The Reed Zine, which has Rope, 50 ft, and an exception that uses
//             River Rules' rope: an edit of the rope asks "Make your edit count?" both ways (R3-25, R3-26)
import type { FakeWorld } from './fakeDb.ts';

const HOME = 'pack-la1133ca-home';
const ZINE = 'pack-la1133ca-zine';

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
  if (scene === 'edit') {
    tables.packs.push(pack(gm, HOME, homeName, campaign), pack(gm, ZINE, 'The Reed Zine', null));
    tables.campaign_packs.push(link(campaign, HOME, homeName, 3), link(campaign, ZINE, 'The Reed Zine', 4));
    tables.library_entries.push(rope(ZINE, 30));
    tables.campaign_pack_secrets.push({ id: 'campaign-pack-river', campaign_id: campaign, overrides: { 'item:rope-50ft': 'River Rules' } });
  }
}
