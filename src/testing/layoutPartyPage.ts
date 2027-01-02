// Your characters and the Party page on the layout page (#2518), with `?as=player&full=1`, on Tamsin of The Fen Ledger:
//   &cards=many      more cards: one waiting for the GM, one sent back, one not sent, one archived, one of a very long name;
//   &cards=figures   a save and the title on her card, as creation saved them at level 1 (#2801);
//   &cards=none      she is archived, so the list has no character in play;
//   (any of these)   `__partiesUnread()`: from now on they can't be read; `__charactersUnread()`: nor the characters;
//   &ownParty=one       Tamsin's own party, of one; &ownParty=ten: of ten, long names among them;
//   &ownParty=asks      her party, two who ask to join it, two to invite and one invited already;
//   &ownParty=others    no party: two invitations, two parties to join (one asked already) and three co-founders to pick.
// Every name is invented.
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Fenna of the Long Causeway below the Old Lantern';
const WORD = 'Watercraftmanshipreadingwarden';

export function addPartyPage(world: FakeWorld, { campaign, gm, player, character, cards, party }: { campaign: string; gm: string; player: string; character: string; cards: string | null; party: string | null }): void {
  const actor = (id: string) => world.tables.actors.find((a) => a.id === id)!;
  if (cards === 'many') {
    const add = (name: string, approval: 'approved' | 'pending' | 'rejected' | 'draft', more: Record<string, unknown> = {}) =>
      Object.assign(actor(world.addCharacter(campaign, name, { ownerId: player, approval })), { level: 1, hp_current: 6, hp_max: 9, ...more });
    add(LONG, 'approved', { level: 999, hp_max: 999 });
    add('Odo', 'pending');
    add(WORD, 'rejected');
    add('Rush', 'draft');
    add('Old Harrow', 'approved', { status: 'archived', backstory: 'Kept the sluice for twenty winters.' });
  }
  if (cards === 'figures') {
    const figures: Record<string, unknown> = { 'saves.mire': 12, title: 'Lamplighter' };
    for (const field of world.tables.field_definitions.filter((f) => f.campaign_id === campaign && String(f.fill) in figures)) {
      field.show_on_card = true;
      actor(character).fields = { ...(actor(character).fields as Record<string, unknown>), [String(field.key)]: figures[String(field.fill)] };
    }
  }
  if (cards === 'none') {
    actor(character).status = 'archived';
    const member = world.tables.members.find((m) => m.campaign_id === campaign && m.user_id === player);
    if (member) member.active_actor_id = null;
  }
  // The parties' read fails from the call on (the party's list on Your characters, and the Party page).
  Object.assign(window, { __partiesUnread: () => world.failTable('companies', 'Failed to fetch') });
  // Your characters' own read fails from the call on (it runs when the player's store has no answer: `&unread=scene_for_players`).
  Object.assign(window, { __charactersUnread: () => world.failTable('actors', 'Failed to fetch') });
  if (!party) return;
  const other = world.addPerson('party-page@lantern.example', 'Jo');
  world.addMember(campaign, other, 'player');
  const make = (id: string, name: string, founders: string[]) => world.tables.companies.push({ id, campaign_id: campaign, name, founder_ids: founders });
  const add = (name: string, company: string | null = null) => {
    const id = world.addCharacter(campaign, name, { ownerId: other, approval: 'approved' });
    actor(id).company_id = company;
    return id;
  };
  const wait = (company: string, who: string, kind: 'cofounder' | 'invite' | 'ask') =>
    world.tables.company_invitations.push({ id: `party-page-${kind}-${company}-${who}`, campaign_id: campaign, company_id: company, actor_id: who, kind, status: 'open', created_by: who === character ? (kind === 'ask' ? player : gm) : kind === 'ask' ? other : player });
  if (party === 'others') {
    make('party-wardens', 'The Lantern Wardens', []);
    make('party-long', 'The Honourable Company of Causeway Keepers and Bell Ringers', []);
    make('party-reeds', 'The Reed Lanterns', []);
    make('party-sluice', 'The Sluice Keepers', []);
    wait('party-wardens', character, 'invite');
    wait('party-long', character, 'cofounder');
    wait('party-reeds', character, 'ask');
    for (const name of ['Wren', LONG, WORD]) add(name);
    return;
  }
  make('party-own', party === 'ten' ? 'The Honourable Company of Causeway Keepers and Bell Ringers' : 'The Lantern Wardens', [character]);
  actor(character).company_id = 'party-own';
  if (party === 'ten') for (const name of ['Wren', LONG, WORD, 'Ash', 'Fern', 'Moss', 'Odo', 'Reed', 'Sedge']) add(name, 'party-own');
  if (party === 'asks') {
    wait('party-own', add('Wren'), 'ask');
    wait('party-own', add(LONG), 'ask');
    wait('party-own', add('Odo'), 'invite');
    add(WORD);
  }
}
