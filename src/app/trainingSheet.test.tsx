// @vitest-environment jsdom
// The training sheet and the mentors pop-up (the level-up loop, LU10, #832; Seam 3; page 75, frames 75-D1, D2, D3).
// Invented names and packs only (hard rule 2). In plain words:
//   1. Stage 1 (75-D1): who trains, nothing chosen, the hint, no accent.
//   2. With a mentor opens the mentors (75-D2): only those who can train the class to that level, with where to find
//      them and Pick; one of another class named, not listed. Pick brings the sheet back with the mentor (75-D3).
//   3. The weeks as dice entry A open on the average and say so; the cost is worked out (weeks × present level × rate)
//      against the purse; a typed roll changes both.
//   4. A cost above the purse says how short, and Ask the GM stays tappable (critique finding 4).
//   5. Alone doubles the weeks where the pack says so; where the pack asks for a mentor, Alone says why from itself;
//      − at one week says from itself that training takes a week or more (#1406, 92-8).
//   6. Ask the GM (through the host) asks the GM: the request waits in Waiting for you, the purse untouched.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { RequirementGate } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { tipSays } from '../testing/buttonTip.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ICON_SET } from '../ui/iconSet.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { TrainingPlanHost } from './TrainingPlan.tsx';
import { TrainingSheet, type TrainingPlan } from './TrainingSheet.tsx';

afterEach(cleanup);

const RULE: RequirementGate = {
  kind: 'requirement',
  option: null,
  note: 'A week or more under a mentor of the warden’s own calling and a higher level; or alone, twice as long.',
  source: 'p. 44',
  id: 'training',
  name: 'Training',
  weeks: { roll: '1d4' },
  cost: { coin: 50, perWeek: true, timesLevel: true },
  by: { sameClass: true, levelAbove: true },
  alone: { weeksTimes: 2, costTimes: 1 },
  xpWhile: 'lost',
  inDowntime: true,
};

const PLAN: TrainingPlan = {
  rule: RULE,
  level: 4,
  name: 'Wren',
  classId: 'lantern-warden',
  className: 'Lantern Warden',
  classNames: new Map([
    ['lantern-warden', 'Lantern Warden'],
    ['hedge-caster', 'Hedge caster'],
  ]),
  mentors: [
    { id: 'm1', name: 'Dame Orrin', classes: ['lantern-warden'], level: 7, trainsTo: 6, place: 'The Fenwatch keep' },
    { id: 'm2', name: 'Gaffer Sedge', classes: ['lantern-warden'], level: 5, trainsTo: 4, place: 'The Mill House, Brindle' },
    { id: 'm3', name: 'Young Pell', classes: ['lantern-warden'], level: 3, trainsTo: null, place: 'Brindle' },
    { id: 'm4', name: 'Brother Fenn', classes: ['hedge-caster'], level: 5, trainsTo: null, place: 'The Mill House' },
  ],
  coin: { key: 'heron', label: 'herons' },
  purse: 840,
  source: 'Fen Almanac, p. 44',
};

describe('the training sheet (75-D1 to D3)', () => {
  // Purpose (story 43; 75-D1 as redrawn 17 Dec, #1330): one thing at a time: who trains, nothing chosen, no accent
  // yet; Alone and With a mentor each with its icon (walk, three-friends) at the left of its word; the how-to and the
  // source line behind ⓘ, as their names, and a tap on the how-to's ⓘ shows it.
  it('opens on who trains, with nothing chosen, icons, the how-to behind ⓘ and no accent', async () => {
    render(<TrainingSheet plan={PLAN} onClose={() => {}} onAsk={async () => null} />);
    const sheet = screen.getByRole('dialog', { name: 'Training for level 4' });
    expect(within(sheet).getByText(RULE.note!)).toBeTruthy();
    const who = within(sheet).getByRole('group', { name: 'Who trains Wren' });
    expect(within(who).getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['Alone', 'false'],
      ['With a mentor', 'false'],
    ]);
    expect(within(who).getAllByRole('button').map((b) => b.firstElementChild!.querySelector('path')!.getAttribute('d'))).toEqual([ICON_SET.walk.d, ICON_SET['three-friends'].d]);
    const how = 'Alone: the weeks come next. With a mentor: pick one the GM has shown you.';
    expect(within(sheet).queryByText(how)).toBeNull();
    expect(within(sheet).queryByText('From your setting: Fen Almanac, p. 44')).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'From your setting: Fen Almanac, p. 44' }).className).toBe('info-button');
    expect(sheet.querySelectorAll('.button-primary')).toHaveLength(0);
    await userEvent.setup().click(within(sheet).getByRole('button', { name: how }));
    expect(within(screen.getByRole('dialog', { name: 'Who trains Wren' })).getByText(how)).toBeTruthy();
  });

  // Purpose (stories 44 to 47; 75-D2, D3): the mentors who qualify, Pick, then the weeks on their average and the cost
  // against the purse; a typed roll changes both. The cost is counted at the level the character has now, one below the
  // level trained for (#2642).
  it('picks a mentor from those who qualify, then works out the weeks and the cost', async () => {
    const user = userEvent.setup();
    render(<TrainingSheet plan={PLAN} onClose={() => {}} onAsk={async () => null} />);
    await user.click(screen.getByRole('button', { name: 'With a mentor' }));
    const mentors = screen.getByRole('dialog', { name: 'Mentors' });
    expect(within(mentors).getByText('The mentors your GM has shown you who can train a Lantern Warden to level 4.')).toBeTruthy();
    expect(within(mentors).getAllByRole('listitem').map((r) => r.textContent)).toEqual([
      'DDame OrrinLantern Warden, level 7. Trains to level 6. The Fenwatch keepPick',
      'GGaffer SedgeLantern Warden, level 5. Trains to level 4. The Mill House, BrindlePick',
    ]);
    expect(within(mentors).getByText('Brother Fenn is shown too, but trains Hedge caster only.')).toBeTruthy();
    await user.click(within(mentors).getByRole('button', { name: 'Pick Dame Orrin' }));
    expect(screen.queryByRole('dialog', { name: 'Mentors' })).toBeNull();
    const sheet = screen.getByRole('dialog', { name: 'Training for level 4' });
    expect(within(sheet).getByRole('button', { name: 'Mentor: Dame Orrin. Change' }).textContent).toContain('Lantern Warden, level 7. The Fenwatch keep');
    expect(within(sheet).getByText('Roll 1d4, then enter it.')).toBeTruthy();
    expect((within(sheet).getByLabelText('Weeks') as HTMLInputElement).value).toBe('2');
    // Only a screen reader hears that it is the average, until it is touched (std-25, #2457).
    expect(within(sheet).queryByText(/^Average|Type what you rolled/)).toBeNull();
    expect(within(sheet).getByText('Starts at the average.').id).toBe(within(sheet).getByLabelText('Weeks').getAttribute('aria-describedby'));
    expect(within(sheet).getByText('2 weeks at level 3 × 50 herons a week')).toBeTruthy();
    expect(within(sheet).getByText('300 herons')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Raise Weeks' }));
    expect(within(sheet).queryByText('Starts at the average.')).toBeNull();
    expect(within(sheet).getByText('3 weeks at level 3 × 50 herons a week')).toBeTruthy();
    expect(within(sheet).getByText('450 herons')).toBeTruthy();
    expect(within(sheet).getByText(/From Wren’s purse \(840 herons\), when the GM allows it\./)).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'Ask the GM' }).className).toContain('button-primary');
  });

  // Purpose (critique finding 4): a cost above the purse says how short, and Ask the GM stays tappable.
  it('says how short the purse is, and still asks', async () => {
    const user = userEvent.setup();
    const onAsk = vi.fn(async () => null);
    render(<TrainingSheet plan={{ ...PLAN, purse: 210 }} onClose={() => {}} onAsk={onAsk} start={{ mentorId: 'm1', weeks: '3' }} />);
    expect(screen.getByText(/Wren has 210 herons: 240 short\./)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Ask the GM' }));
    expect(onAsk).toHaveBeenCalledWith({ mentorId: 'm1', weeks: 3, cost: { heron: 450 }, text: 'Wren asks to train for level 4' });
  });

  // Purpose (story 43; the pack's alone factors; #2642, point 3): alone goes straight to the weeks, doubled, and says so
  // before the number is changed, with "Your roll" only after; with a mentor nothing stands under a number not changed
  // yet. The whole price is half of the price with a mentor.
  it('trains alone for twice the weeks and half the price', async () => {
    const user = userEvent.setup();
    const onAsk = vi.fn(async () => null);
    render(<TrainingSheet plan={{ ...PLAN, rule: { ...RULE, alone: { weeksTimes: 2, costTimes: 0.5 } } }} onClose={() => {}} onAsk={onAsk} />);
    await user.click(screen.getByRole('button', { name: 'Alone' }));
    expect(screen.queryByRole('dialog', { name: 'Mentors' })).toBeNull();
    expect(screen.getByText('× 2 alone: 4 weeks.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'With a mentor' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Mentors' })).getAllByRole('button', { name: /^Pick / })[0]!);
    expect(screen.queryByText(/Your roll|alone:/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Alone' }));
    await user.click(screen.getByRole('button', { name: 'Raise Weeks' }));
    expect(screen.getByText('Your roll, × 2 alone: 6 weeks.')).toBeTruthy();
    expect(screen.getByText('3 weeks at level 3 × 50 herons a week, × 0.5 alone')).toBeTruthy();
    expect(screen.getByText('225 herons')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Ask the GM' }));
    expect(onAsk).toHaveBeenCalledWith({ mentorId: null, weeks: 6, cost: { heron: 225 }, text: 'Wren asks to train for level 4' });
  });

  // Purpose (hard rule 10; #1406, 92-8): where the pack asks for a mentor, Alone stays tappable and says why in the
  // pop-up from Alone, not a centred pop-up.
  it('says why Alone can’t be chosen where the pack asks for a mentor, from Alone', async () => {
    const user = userEvent.setup();
    // Inside a ToastHost, so "no toast" can fail (review 2 of PR 1441, nit 3).
    render(
      <ToastHost>
        <TrainingSheet plan={{ ...PLAN, rule: { ...RULE, alone: null } }} onClose={() => {}} onAsk={async () => null} />
      </ToastHost>,
    );
    await user.click(screen.getByRole('button', { name: 'Alone' }));
    expect(await tipSays('Training alone')).toBeTruthy();
    expect(screen.getByText('Your setting asks for a mentor to train a Lantern Warden. Pick one the GM has shown you.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Training alone' })).toBeNull();
    expect(document.querySelector('.toast-host')).toBeNull();
  });

  // Purpose (#1406, 92-8): at one week, − says "Training takes a week or more." in the pop-up from −, not a centred
  // pop-up, and the weeks stay at 1.
  it('says from − that training takes a week or more', async () => {
    const user = userEvent.setup();
    render(
      <ToastHost>
        <TrainingSheet plan={PLAN} onClose={() => {}} onAsk={async () => null} start={{ mentorId: 'm1', weeks: '1' }} />
      </ToastHost>,
    );
    await user.click(screen.getByRole('button', { name: 'Lower Weeks' }));
    expect(await tipSays('How many weeks')).toBeTruthy();
    expect(screen.getByText('Training takes a week or more.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'How many weeks' })).toBeNull();
    expect(document.querySelector('.toast-host')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Weeks' })).toHaveProperty('value', '1');
  });

  // Purpose (75-D2's empty state): with no mentor who qualifies, the pop-up says so and how else to go on.
  it('says when no shown mentor can train the class', async () => {
    const user = userEvent.setup();
    render(<TrainingSheet plan={{ ...PLAN, mentors: [] }} onClose={() => {}} onAsk={async () => null} />);
    await user.click(screen.getByRole('button', { name: 'With a mentor' }));
    expect(within(screen.getByRole('dialog', { name: 'Mentors' })).getByText('No mentor your GM has shown you can train a Lantern Warden to level 4 yet. Ask your GM at the table, or train alone.')).toBeTruthy();
  });
});

describe('Ask the GM through the host (LU10)', () => {
  // Purpose (story 48): the ask reaches Waiting for you and nothing leaves the purse until the GM allows it.
  it('asks the GM with the mentor shown; the purse untouched', async () => {
    const fake = createFakeDb();
    const gmId = fake.addPerson('gm@example.test');
    const playerId = fake.addPerson('player@example.test');
    const camp = fake.addCampaign('The Reed Marches', gmId);
    const wren = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
    fake.addMember(camp, playerId, 'player', wren);
    fake.tables.purses.push({ id: 'purse-wren', campaign_id: camp, actor_id: wren, location_id: null, coins: { heron: 840 }, version: 1 });
    fake.tables.mentors.push(
      { id: 'm1', campaign_id: camp, actor_id: null, pack_id: 'p', entry_id: 'orrin', from_pack: true, marked: false, shown: true, name: 'Dame Orrin', classes: ['lantern-warden'], level: 7, trains_to: 6, place: 'The Fenwatch keep', undone: false, version: 1 },
      { id: 'm2', campaign_id: camp, actor_id: null, pack_id: 'p', entry_id: 'hidden', from_pack: true, marked: false, shown: false, name: 'Hidden Hand', classes: ['lantern-warden'], level: 9, trains_to: null, place: 'Nowhere', undone: false, version: 1 },
    );
    fake.signInAs(playerId);
    const setting = {
      rulesSets: [{ currency: [{ key: 'heron', label: 'herons', valueInBase: 1 }] }],
      all: [{ kind: 'class', packId: 'p', packEntryId: 'lantern-warden', name: 'Lantern Warden', data: {} }],
    } as unknown as CampaignSetting;
    const user = userEvent.setup();
    const done = vi.fn();
    render(
      <TrainingPlanHost
        db={fake.db as unknown as Db}
        user={{ id: playerId, roles: { [camp]: 'player' } }}
        character={{ id: wren, campaignId: camp, ownerUserId: playerId }}
        name="Wren"
        classRef="lantern-warden"
        setting={setting}
        rule={RULE}
        level={4}
        source={null}
        onBack={() => {}}
        onDone={done}
      />,
    );
    await user.click(await screen.findByRole('button', { name: 'With a mentor' }));
    const mentors = screen.getByRole('dialog', { name: 'Mentors' });
    // Hard rule 5: the hidden mentor never reaches the player.
    expect(within(mentors).queryByText('Hidden Hand')).toBeNull();
    await user.click(within(mentors).getByRole('button', { name: 'Pick Dame Orrin' }));
    await user.click(screen.getByRole('button', { name: 'Ask the GM' }));
    expect(done).toHaveBeenCalled();
    expect(fake.tables.requests.map((r) => [r.kind, r.status, (r.prompt as { mentorName: string }).mentorName])).toEqual([['training', 'waiting', 'Dame Orrin']]);
    expect(fake.tables.trainings.map((t) => [t.weeks, t.cost])).toEqual([[2, { heron: 300 }]]);
    expect(fake.tables.purses[0]!.coins).toEqual({ heron: 840 });
  });
});
