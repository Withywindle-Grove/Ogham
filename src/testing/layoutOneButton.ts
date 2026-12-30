// The states where a card's or a pop-up's one end button stands in the main color (#2457; std-26), on the layout page:
//   &oneButton=camp    The Reed Camp: Reed carries firewood and food, and Moss alone has not eaten;
//   &oneButton=give    The Empty Ferry: a campaign with a character of the GM's and no player;
//   &oneButton=answer  the GM's Yes to Wren's player, waiting for Got it;
//   &oneButton=night   with &townSections=1&askShops=1: the morning after a night at a lodging in Reedmouth.
// Every name is invented.
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand } from '../core/commands.ts';
import { chooseStay } from '../modules/requests/townRequests.ts';
import type { FakeWorld } from './fakeDb.ts';

const HOUR = 3600;

interface Ids {
  gm: string;
  player: string;
  campaign: string;
  character: string;
  camp: { id: string; reed: string };
}

const carried = (world: FakeWorld, campaign: string, actor: string, id: string, name: string, qty: number, entry: string, food: string | null) =>
  world.tables.inventory_lines.push({
    id, campaign_id: campaign, actor_id: actor, location_id: null, library_entry_id: null, name, category: 'gear', weight_coin: 10, slots: null, stack: null, qty, container_line_id: null, equipped: false,
    how_got: 'found', cost: '', notes: '', item_data: food ? { food } : {}, source_pack_id: 'pack-fen-trek', source_entry_id: entry, charges_left: null, charges_hidden: false, charges_used: 0, spent_shown: false,
    pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, base_armour_id: null, needs_fuel: false, fuel_left_seconds: null, mode_id: null, identified: true, appears_as: '', noticed: '',
    revealed_fields: [], created_at: '2026-12-11T05:00:00Z',
  });

export async function addOneButton(world: FakeWorld, flag: string, { gm, player, campaign, character, camp }: Ids): Promise<void> {
  if (flag === 'camp') {
    carried(world, camp.id, camp.reed, 'line-one-reeds', 'Reed bundle', 3, 'reed-bundle', null);
    carried(world, camp.id, camp.reed, 'line-one-eel', 'Fresh eel', 2, 'fresh-eel', 'fresh');
  }
  if (flag === 'give') {
    const marrow = world.addCharacter(world.addCampaign('The Empty Ferry', gm), 'Old Marrow', { ownerId: gm });
    Object.assign(world.tables.actors.find((a) => a.id === marrow)!, { owner_type: 'gm', owner_user_id: null, approval: 'approved' });
  }
  if (flag === 'answer') {
    world.tables.requests.push({
      id: 'request-one-answer', campaign_id: campaign, expedition_id: null, group_number: null, requester_id: player, actor_id: character, kind: 'askGm', direction: 'playerAsks',
      text: 'Search the hold', cost_text: '', prompt: {}, entry: null, status: 'answered', answer_kind: 'yesNo', answer: { kind: 'yesNo', yes: true, turns: 0, note: 'Mind the third plank.' },
      answered_at: '2026-11-22T10:05:00Z', reply: null, created_at: '2026-11-22T10:00:00Z', version: 1, undone: false,
    });
  }
  if (flag === 'night') {
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const at = 22 * HOUR;
    clock.seconds = at;
    const town = world.tables.places.find((p) => p.campaign_id === campaign && p.name === 'Reedmouth' && !p.undone)!;
    town.town = { ...(town.town as object), 'lodging:the eel and lantern': { name: 'The Eel and Lantern', kind: 'lodging', shown: true, open: true } };
    world.signInAs(player);
    const stay = { listed: true, key: 'lodging:the eel and lantern', name: 'The Eel and Lantern', rate: '2 herons a night', at, town: 'Reedmouth' };
    const chosen = await runCommand(createAppRegistry(), world.db, { id: player, roles: { [campaign]: 'player' } }, chooseStay, { character: { id: character, campaignId: campaign, ownerUserId: player }, stay });
    if (!chosen.ok) throw new Error(`The layout page's stay was not kept: ${chosen.message}`);
    clock.seconds = 30 * HOUR;
  }
}
