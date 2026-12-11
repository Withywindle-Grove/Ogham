// @vitest-environment jsdom
// The GM's side of training (the level-up loop, LU10, #832; Seam 3; page 75, frame 75-D4). Invented names only (hard
// rule 2). In plain words:
//   1. Waiting for you's training card: "Wren asks to train for level 4", with whom, how long and the cost from the
//      purse, then Not yet and Allow. Allow takes the cost; the toast's one Undo puts the training, the request and the
//      coin all back (Francis, 11 Dec).
//   2. Not yet answers No and leaves the purse.
//   3. The Mentors list: every pack's mentor and every person the GM marked, with where to find them and where they come
//      from; Show players shows one (a player then reads it), Shown hides it again; "Mark a person as a mentor…" stays
//      tappable and says why it waits.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { allowTraining } from '../modules/characters/levelUpData.ts';
import { loadShownMentors } from '../modules/characters/trainingData.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { toRequest } from '../modules/requests/requests.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { GmMentors } from './GmMentors.tsx';
import { LogView } from './LogView.tsx';
import { registry } from './services.ts';
import { TrainingRequestCard } from './TrainingRequestCard.tsx';

afterEach(cleanup);

function world() {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', wren);
  fake.tables.purses.push({ id: 'purse-wren', campaign_id: camp, actor_id: wren, location_id: null, coins: { heron: 840 }, version: 1 });
  fake.tables.requests.push({
    id: 'req-1', campaign_id: camp, expedition_id: null, group_number: null, requester_id: playerId, actor_id: wren, kind: 'training', direction: 'playerAsks', text: 'Wren asks to train for level 4', cost_text: '',
    prompt: { training: 'tr-1', level: 4, weeks: 3, cost: { heron: 600 }, mentor: 'm1', mentorName: 'Dame Orrin' }, entry: null, status: 'waiting', answer_kind: 'yesNo', answer: null, answered_at: null, reply: null, undone: false, version: 1, created_by: playerId, created_at: '2026-12-11T08:00:00Z',
  });
  fake.tables.trainings.push({ id: 'tr-1', campaign_id: camp, actor_id: wren, level: 4, mentor_id: 'm1', mentor_name: 'Dame Orrin', weeks: 3, cost: { heron: 600 }, started_clock: null, state: 'asked', request_id: 'req-1', undone: false, version: 1 });
  fake.signInAs(gmId);
  const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
  return { fake, db: fake.db as unknown as Db, camp, gm, playerId, gmId };
}

const herons = (w: ReturnType<typeof world>) => (w.fake.tables.purses[0]!.coins as Record<string, number>).heron;

function Card({ w }: { w: ReturnType<typeof world> }) {
  return (
    <ToastHost>
      <ul>
        <TrainingRequestCard db={w.db} user={w.gm} campaignId={w.camp} request={toRequest(w.fake.tables.requests[0]!)} who="Wren" coins={[{ key: 'heron', label: 'herons' }]} onChanged={() => {}} />
      </ul>
    </ToastHost>
  );
}

describe('the training request in Waiting for you (75-D4)', () => {
  // Purpose (story 49; lu-17; Francis, 11 Dec): the card's words; Allow takes the cost, and the toast's one Undo
  // puts the training, the request and the coin all back.
  it('allows: the cost leaves the purse, and one Undo returns it all', async () => {
    const w = world();
    const user = userEvent.setup();
    render(<Card w={w} />);
    expect(screen.getByText('Wren asks to train for level 4')).toBeTruthy();
    expect(screen.getByText('With Dame Orrin, 3 weeks, 600 herons from Wren’s purse')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    await waitFor(() => expect(herons(w)).toBe(240));
    expect(w.fake.tables.trainings[0]!.state).toBe('allowed');
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(herons(w)).toBe(840));
    expect(w.fake.tables.trainings[0]!.state).toBe('asked');
    expect(w.fake.tables.requests[0]!.status).toBe('waiting');
  });

  // Purpose (Francis, 11 Dec; both doors): the log's Undo of the Allow returns the coin too, leaving the same state
  // as the toast's.
  it('the log’s Undo of the Allow returns the coin too', async () => {
    const w = world();
    const user = userEvent.setup();
    const allowed = await runCommand(registry, w.db, w.gm, allowTraining, { training: { id: 'tr-1', campaignId: w.camp, version: 1 } });
    expect(allowed.ok).toBe(true);
    expect(herons(w)).toBe(240);
    render(<LogView db={w.db} user={w.gm} campaignId={w.camp} />);
    // The log's words for these lines are LU12's: until then each says "You changed something." The newest, first, is
    // the Allow's (the coin's own line is written just before it).
    const lines = await screen.findAllByRole('button', { name: /You changed something/ });
    await user.click(lines[0]!);
    await user.click(await screen.findByRole('button', { name: /^Undo: / }));
    await vi.waitFor(() => expect(herons(w)).toBe(840));
    expect(w.fake.tables.trainings[0]!.state).toBe('asked');
    expect(w.fake.tables.requests[0]!.status).toBe('waiting');
  });

  // Purpose (lu-17): Not yet answers No and leaves the purse.
  it('says Not yet, leaving the purse', async () => {
    const w = world();
    const user = userEvent.setup();
    render(<Card w={w} />);
    await user.click(screen.getByRole('button', { name: 'Not yet' }));
    await waitFor(() => expect(w.fake.tables.requests[0]!.status).toBe('answered'));
    expect((w.fake.tables.requests[0]!.answer as { yes: boolean }).yes).toBe(false);
    expect(herons(w)).toBe(840);
  });
});

describe('the GM’s Mentors list (75-D4)', () => {
  const setting = {
    packs: [{ packId: 'pack-fen', shortName: 'Fen Almanac' }],
    all: [
      { kind: 'npc', packId: 'pack-fen', packEntryId: 'orrin', name: 'Dame Orrin', data: { mentor: { classes: ['lantern-warden'], level: 7, placeId: 'keep' } } },
      { kind: 'location', packId: 'pack-fen', packEntryId: 'keep', name: 'The Fenwatch keep', data: {} },
      { kind: 'class', packId: 'pack-fen', packEntryId: 'lantern-warden', name: 'Lantern Warden', data: {} },
    ],
  } as unknown as CampaignSetting;

  // Purpose (stories 50 to 52; hard rule 5): the pack's mentor and a person the GM marked, each with where they come
  // from; Show players shows one to players, Shown hides it again.
  it('lists the packs’ mentors and those marked, and shows or hides each', async () => {
    const w = world();
    w.fake.tables.mentors.push({ id: 'm9', campaign_id: w.camp, actor_id: 'someone', pack_id: null, entry_id: null, from_pack: false, marked: true, shown: true, name: 'Brother Fenn', classes: 'any', level: 5, trains_to: null, place: 'The Mill House', undone: false, version: 1 });
    const user = userEvent.setup();
    render(
      <ToastHost>
        <GmMentors db={w.db} user={w.gm} campaignId={w.camp} setting={setting} />
      </ToastHost>,
    );
    const list = await screen.findByRole('region', { name: 'Mentors' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    expect(within(list).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      'DDame OrrinLantern Warden, level 7. The Fenwatch keep. Fen AlmanacShow players',
      'BBrother FennAny class, level 5. The Mill House. You marked themShown',
    ]);
    await user.click(within(list).getByRole('button', { name: 'Show players: Dame Orrin' }));
    await waitFor(() => expect(within(list).getByRole('button', { name: /^Shown: Dame Orrin/ }).getAttribute('aria-pressed')).toBe('true'));
    w.fake.signInAs(w.playerId);
    expect(((await loadShownMentors(w.db, w.camp)) ?? []).map((m) => m.name).sort()).toEqual(['Brother Fenn', 'Dame Orrin']);
    w.fake.signInAs(w.gmId);
    await user.click(within(list).getByRole('button', { name: /^Shown: Brother Fenn/ }));
    await waitFor(() => expect(within(list).getByRole('button', { name: 'Show players: Brother Fenn' })).toBeTruthy());
    await user.click(within(list).getByRole('button', { name: 'Mark a person as a mentor…' }));
    expect(await screen.findByText('Mark a person as a mentor', { selector: 'h2, h3, [role=dialog] *' })).toBeTruthy();
  });
});
