// #1133 group d's pictures (reviews of PR 1436; tests/layout/1133c-d.spec.ts): scenes on the layout page, in a file
// of their own so that layoutHarness.tsx gains only the call. Names and prices are invented (hard rule 2).
//   &townAsks=gm      Wren asks the GM to stay at the Eel and Lantern and for a night of carousing in town, both waiting
//                     (the stay and town activity cards, R3-48, R4-51); with ?as=gm&placePage=spot&session=running.
//   &townAsks=offer   the GM has offered Wren 4 herons for a dented lantern, waiting for her answer (R3-49); ?as=player.
//   &townAsks=sell, escape or secret   one request alone, waiting for the GM: a sale, an escape roll, a secret activity
//                     whose entry is gone; ?as=gm (#2461).
//   &townChecks=1     the expedition's mode gains "Street trouble", only while out and about by day, so the GM's town
//                     (?gmTown=between: no expedition under way) has its checks and the ⓘ beside Encounters (R4-48).
//   &partyless=1      Wren is in no party, and the Reed Lanterns have invited her: the player's Party page draws
//                     Accept and Decline (R3-6), and Ask to join for each party (R3-8); ?as=player.
//   &mentors=none     with ?p1=1&levelUp=downtime&training=gm: the training scene's three marked mentors taken away, so
//                     the GM's Mentors list is empty (R4-41).
import type { FakeWorld } from './fakeDb.ts';

/** The page's own people and campaign, as layoutHarness.tsx names them. */
export interface GroupDIds {
  campaign: string;
  gm: string;
  sam: string;
  wren: string;
}

/** One request alone, waiting for the GM (#2461): Wren sells a lantern, has rolled to escape, asks for a secret activity. */
const ONE_ASK: Record<string, Record<string, unknown>> = {
  sell: { kind: 'sell', text: 'A dented lantern', answer_kind: 'offer', prompt: { item: 'A dented lantern', lineId: 'line-dented-lantern', qty: 1, of: 1, buyer: 'The Tinker’s Stall' } },
  escape: { kind: 'escapeRoll', text: '', prompt: { roll: { check: 'Luck' }, modifiers: [], depth: 2, levelsDown: 1 }, entry: { roll: 14, on: [] } },
  secret: { kind: 'secretActivity', text: 'Listen at the well', prompt: {} },
};

/** True when the page asks for any of this file's scenes. */
export function wantsGroupD(query: URLSearchParams): boolean {
  return ['townAsks', 'townChecks', 'partyless', 'mentors'].some((flag) => query.has(flag));
}

/** Adds each scene the page asks for. Called after every other scene is set up. */
export function addGroupDScenes(world: FakeWorld, { campaign, gm, sam, wren }: GroupDIds, query: URLSearchParams): void {
  const asks = query.get('townAsks');
  if (asks === 'gm' || asks === 'offer') {
    const ask = (id: string, kind: string, text: string, prompt: Record<string, unknown>, answer: Record<string, unknown> | null) =>
      world.tables.requests.push({
        id, campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, kind, direction: 'playerAsks',
        text, cost_text: '', prompt, entry: null, status: answer ? 'answered' : 'waiting', answer_kind: answer ? 'offer' : 'yesNo', answer,
        answered_at: answer ? '2026-11-14T11:20:00Z' : null, reply: null, undone: false, version: 1, created_by: sam, created_at: '2026-11-14T11:00:00Z',
      });
    if (asks === 'gm') {
      ask('group-d-stay', 'lodging', 'A bed at the Eel and Lantern', { name: 'The Eel and Lantern', town: 'Reedmouth', rate: '2 herons a night' }, null);
      ask('group-d-carousing', 'askGm', 'A night of carousing', { townActivity: 'carousing', name: 'A night of carousing' }, null);
    } else {
      ask('group-d-offer', 'sell', 'A dented lantern', { item: 'A dented lantern', lineId: 'line-dented-lantern', qty: 1, of: 1, buyer: 'The Tinker’s Stall' }, { kind: 'offer', price: '4 herons', note: '' });
    }
  }
  const one = asks === null ? undefined : ONE_ASK[asks];
  if (one)
    world.tables.requests.push({
      id: `group-d-${asks}`, campaign_id: campaign, expedition_id: null, group_number: null, requester_id: sam, actor_id: wren, direction: 'playerAsks',
      cost_text: '', entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null, undone: false, version: 1,
      created_by: sam, created_at: '2026-11-14T11:00:00Z', ...one,
    });
  if (query.get('townChecks') === '1') {
    const streetTrouble = { id: 'street-trouble', name: 'Street trouble', every: { value: 1, unit: 'day' }, chance: { die: 'd6', on: [1] }, onlyWhen: 'outDay' };
    world.tables.library_entries.push({
      id: 'entry-group-d-town-checks', pack_id: 'pack-river', kind: 'rulesSet', pack_entry_id: 'group-d-town-checks', name: 'Town checks',
      data: { id: 'group-d-town-checks', name: 'Town checks', exploration: { modes: [{ id: 'dungeon', name: 'Dungeon', step: { value: 1, unit: 'turn' }, procedure: [], checks: [streetTrouble] }] } },
    });
  }
  if (query.get('partyless') === '1') {
    const her = world.tables.actors.find((a) => a.id === wren);
    if (her) her.company_id = null;
    world.tables.companies.push({ id: 'company-group-d-lanterns', campaign_id: campaign, name: 'The Reed Lanterns', founder_ids: [] });
    world.tables.company_invitations.push({ id: 'invitation-group-d', campaign_id: campaign, company_id: 'company-group-d-lanterns', actor_id: wren, kind: 'invite', status: 'open', created_by: gm });
  }
  if (query.get('mentors') === 'none') {
    const marked = new Set(['mentor-orrin', 'mentor-bartholomew', 'mentor-fenn']);
    for (let i = world.tables.mentors.length - 1; i >= 0; i--) if (marked.has(String(world.tables.mentors[i]!.id))) world.tables.mentors.splice(i, 1);
  }
}
