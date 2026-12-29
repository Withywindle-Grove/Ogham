// @vitest-environment jsdom
// The GM's side of training (the level-up loop, LU10, #832; Seam 3; page 75, frame 75-D4). Invented names only (hard
// rule 2). In plain words:
//   1. The GM's training request card: "Wren asks to train for level 4", with whom, how long and the cost from the
//      purse, then Not yet and Allow. Allow takes the cost; the toast's one Undo puts the training, the request and the
//      coin all back (Francis, 11 Dec).
//   2. Not yet answers No and leaves the purse. Each answer keeps its toast with Undo (the card leaves); a refusal back
//      while the answer is still on screen, or a training that can't be read, is said from the tapped button (#1406).
//   3. The Mentors list: every pack's mentor and every person the GM marked, with where to find them and where they come
//      from; Show players shows one (a player then reads it), Shown hides it again, each with a glow and no toast, a
//      refusal and a tap while still saving said from the button (92-6, 92-8); "Mark a person as a mentor" stays
//      tappable and says why it waits. Where mentors come from, and an empty list's second sentence, open from an ⓘ
//      (#1133 rule 4).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { allowTraining } from '../modules/characters/levelUpData.ts';
import { loadShownMentors } from '../modules/characters/trainingData.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { toRequest } from '../modules/requests/requests.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { tipSays } from '../testing/buttonTip.ts';
import { ICON_SET } from '../ui/iconSet.ts';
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

function Card({ w, as, coins = [{ key: 'heron', label: 'herons' }] }: { w: ReturnType<typeof world>; as?: { id: string; roles: Record<string, 'gm' | 'player'> }; coins?: readonly Denomination[] }) {
  return (
    <ToastHost>
      <ul>
        <TrainingRequestCard db={w.db} user={as ?? w.gm} campaignId={w.camp} request={toRequest(w.fake.tables.requests[0]!)} who="Wren" coins={coins} onChanged={() => {}} />
      </ul>
    </ToastHost>
  );
}

describe('the GM’s training request card (75-D4)', () => {
  // Purpose (75-D4 as redrawn 17 Dec; la-4; #1330): Not yet · Allow are one button group, Not yet with the cancel icon
  // and Allow with the check-mark, both plain (a list of requests has no main button, #2461), each icon at the left of
  // its word.
  it('draws Not yet · Allow as one group with their icons', () => {
    render(<Card w={world()} />);
    const notYet = screen.getByRole('button', { name: 'Not yet' });
    const allow = screen.getByRole('button', { name: 'Allow' });
    expect(notYet.parentElement).toBe(allow.parentElement);
    expect(allow.parentElement!.className).toContain('button-group');
    expect(allow.className).toBe('button-secondary');
    expect(notYet.firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET.cancel.d);
    expect(allow.firstElementChild!.querySelector('path')!.getAttribute('d')).toBe(ICON_SET['check-mark'].d);
  });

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
    // The Allow's own line (#1353): "You allowed a training." (its line holds only what changed; the coin's own line is
    // written before it).
    await user.click(await screen.findByRole('button', { name: /You allowed a training\./ }));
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

  // Purpose (#1406; 92-T, 92-9): Not yet keeps its toast with Undo, since the card leaves the list (Allow's toast with
  // Undo is case 1's test). The stand-in card stays drawn (its onChanged does nothing); the toast is what is checked.
  it('keeps the toast with Undo after Not yet, as the card leaves', async () => {
    const w = world();
    const user = userEvent.setup();
    render(<Card w={w} />);
    await user.click(screen.getByRole('button', { name: 'Not yet' }));
    expect(await screen.findByText('Not yet, to Wren')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
  });

  // Purpose (#1406; 92-T, 92-8): a refusal back while the tapped answer is still on screen is said in the pop-up from
  // it, with no toast, and the card stays with the purse untouched.
  it('says a refused Allow from the tapped button, with no toast', async () => {
    const w = world();
    const user = userEvent.setup();
    render(<Card w={w} as={{ id: w.playerId, roles: { [w.camp]: 'player' } }} />);
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    expect(await tipSays("You don't have permission to do that.")).toBeTruthy();
    expect(document.querySelector('.toast-host')).toBeNull();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeTruthy();
    expect(herons(w)).toBe(840);
  });

  // Purpose (#1454; the purse's approved refusal, "<Name> has 30 herons."): an Allow the purse can't pay for names the
  // coin in the setting's words, never by its key, and nothing is taken or answered. A coin with a name for one and a
  // name for many takes the name for many, as in every purse refusal; one without them takes its label.
  it.each([
    ['its label', { key: 'heron', label: 'herons' }, 'Wren has 210 herons.'],
    ['its name for many', { key: 'heron', label: 'hn', unitName: 'silver heron', pluralName: 'silver herons' }, 'Wren has 210 silver herons.'],
  ])('says a short purse’s coin by %s when Allow is refused', async (_by, coin, words) => {
    const w = world();
    (w.fake.tables.purses[0]!.coins as Record<string, number>).heron = 210;
    const user = userEvent.setup();
    render(<Card w={w} coins={[coin]} />);
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    expect(await tipSays(words)).toBeTruthy();
    expect(herons(w)).toBe(210);
    expect(w.fake.tables.trainings[0]!.state).toBe('asked');
    expect(w.fake.tables.requests[0]!.status).toBe('waiting');
  });

  // Purpose (#1406; 92-8): a training that can't be read is said from the tapped Not yet, with no toast.
  it('says from Not yet when the training can’t be read, with no toast', async () => {
    const w = world();
    w.fake.tables.trainings.length = 0;
    const user = userEvent.setup();
    render(<Card w={w} />);
    await user.click(screen.getByRole('button', { name: 'Not yet' }));
    expect(await tipSays('Couldn’t read that training. Check your connection and try again.')).toBeTruthy();
    expect(document.querySelector('.toast-host')).toBeNull();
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
  // from; Show players shows one to players, Shown hides it again; "Mark a person as a mentor" has no "…" (#1330).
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
    // Its words with no "…" (06, words rule 20; #1330).
    await user.click(within(list).getByRole('button', { name: 'Mark a person as a mentor' }));
    expect(await screen.findByText('Mark a person as a mentor', { selector: 'h2, h3, [role=dialog] *' })).toBeTruthy();
  });

  // Purpose (review 4 of the level-up loop, Important 2; review 5, nit 5; 92-6): Show players and Shown are an on/off
  // control, so a tap either way shows no toast: the button glows once and its words change, and the second tap glows
  // again after the first glow has gone (review 6, nit 2).
  it('shows and hides a mentor with a glow on the button and no toast', async () => {
    const w = world();
    const user = userEvent.setup();
    render(
      <ToastHost>
        <GmMentors db={w.db} user={w.gm} campaignId={w.camp} setting={setting} />
      </ToastHost>,
    );
    const list = await screen.findByRole('region', { name: 'Mentors' });
    await user.click(await within(list).findByRole('button', { name: 'Show players: Dame Orrin' }));
    const shown = await within(list).findByRole('button', { name: /^Shown: Dame Orrin/ });
    expect(shown.className).toContain('reveal-glow');
    expect(document.querySelector('.toast-host')).toBeNull();
    // The first glow leaves before the second tap, so the glow after it is the second tap's own.
    await waitFor(() => expect(shown.className).not.toContain('reveal-glow'), { timeout: 3000 });
    await user.click(shown);
    const hidden = await within(list).findByRole('button', { name: 'Show players: Dame Orrin' });
    expect(hidden.className).toContain('reveal-glow');
    expect(document.querySelector('.toast-host')).toBeNull();
  });

  // Purpose (review 5 of the level-up loop, Important 3; hard rule 10; 92-8): a tap on another mentor's button while the
  // first is still saving is never silent: "Still saving…" in the pop-up from that button, the first mentor is shown,
  // and the second is left as it was. (A second tap on the busy button itself is the busy guard's, 06 Buttons.)
  it('says Still saving… from another mentor’s button while one saves, and changes only the first', async () => {
    const w = world();
    w.fake.tables.mentors.push({ id: 'm9', campaign_id: w.camp, actor_id: 'someone', pack_id: null, entry_id: null, from_pack: false, marked: true, shown: true, name: 'Brother Fenn', classes: 'any', level: 5, trains_to: null, place: 'The Mill House', undone: false, version: 1 });
    render(
      <ToastHost>
        <GmMentors db={w.db} user={w.gm} campaignId={w.camp} setting={setting} />
      </ToastHost>,
    );
    const list = await screen.findByRole('region', { name: 'Mentors' });
    const fenn = await within(list).findByRole('button', { name: /^Shown: Brother Fenn/ });
    fireEvent.click(within(list).getByRole('button', { name: 'Show players: Dame Orrin' }));
    fireEvent.click(fenn);
    expect(await tipSays('Still saving…')).toBeTruthy();
    await within(list).findByRole('button', { name: /^Shown: Dame Orrin/ });
    expect(within(list).getByRole('button', { name: /^Shown: Brother Fenn/ })).toBeTruthy();
    expect(w.fake.tables.events.filter((e) => e.type === 'mentor.hide')).toHaveLength(0);
    expect(document.querySelector('.toast-host')).toBeNull();
  });

  // Purpose (review 4 of the level-up loop, Important 2; 92-8): a refusal back from Show players is said in the pop-up
  // from that button, not in a toast.
  it('says a refused Show players from the tapped button, with no toast', async () => {
    const w = world();
    const user = userEvent.setup();
    const player = { id: w.playerId, roles: { [w.camp]: 'player' as const } };
    render(
      <ToastHost>
        <GmMentors db={w.db} user={player} campaignId={w.camp} setting={setting} />
      </ToastHost>,
    );
    const list = await screen.findByRole('region', { name: 'Mentors' });
    await user.click(await within(list).findByRole('button', { name: 'Show players: Dame Orrin' }));
    const words = await screen.findByText("You don't have permission to do that.", { selector: '.button-tip strong' });
    expect(words.closest('[role="status"]')).not.toBeNull();
    expect(document.querySelector('.toast-host')).toBeNull();
    expect(within(list).getByRole('button', { name: 'Show players: Dame Orrin' })).toBeTruthy();
  });

  // Purpose (#1133 rule 4, R4-40, R4-41): where the mentors come from is not a line beside the heading any more; it opens
  // from the ⓘ beside Mentors. A list with mentors has no "Who trains" ⓘ beside Mark a person as a mentor.
  it('keeps where mentors come from behind the ⓘ beside the heading, and no Who trains ⓘ on a full list', async () => {
    const w = world();
    const user = userEvent.setup();
    render(
      <ToastHost>
        <GmMentors db={w.db} user={w.gm} campaignId={w.camp} setting={setting} />
      </ToastHost>,
    );
    const list = await screen.findByRole('region', { name: 'Mentors' });
    expect(within(list).queryByText('From your packs and people you marked')).toBeNull();
    expect(await within(list).findByRole('button', { name: 'Show players: Dame Orrin' })).toBeTruthy();
    expect(within(list).queryByRole('button', { name: 'A pack names them where its people train others.' })).toBeNull();
    await user.click(within(list).getByRole('button', { name: 'From your packs and people you marked' }));
    const pop = screen.getByRole('dialog', { name: 'Where mentors come from' });
    expect(within(pop).getByText('From your packs and people you marked')).toBeTruthy();
  });

  // Purpose (#1133 rule 4, R4-41): an empty list says "No mentors yet." alone; who names mentors opens from the ⓘ beside
  // Mark a person as a mentor, and that ⓘ shows only while the list is empty.
  it('says No mentors yet, with who names them behind the ⓘ beside Mark a person as a mentor', async () => {
    const w = world();
    const user = userEvent.setup();
    render(
      <ToastHost>
        <GmMentors db={w.db} user={w.gm} campaignId={w.camp} setting={null} />
      </ToastHost>,
    );
    const list = await screen.findByRole('region', { name: 'Mentors' });
    expect(await within(list).findByText('No mentors yet.')).toBeTruthy();
    expect(within(list).queryByText(/A pack names them/)).toBeNull();
    const row = list.querySelector('.gm-mentors__mark-row') as HTMLElement;
    expect(within(row).getByRole('button', { name: 'Mark a person as a mentor' })).toBeTruthy();
    await user.click(within(row).getByRole('button', { name: 'A pack names them where its people train others.' }));
    expect(within(screen.getByRole('dialog', { name: 'Who trains' })).getByText('A pack names them where its people train others.')).toBeTruthy();
  });
});
