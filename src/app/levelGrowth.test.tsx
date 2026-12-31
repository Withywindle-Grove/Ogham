// @vitest-environment jsdom
// A kindred's growth, one roll at each level (#2569, part 2; sheets approved 2026-12-30). Invented kindred, class and
// growths only (hard rule 2). In plain words:
//   1. The level-up page asks for it after the other choices, whatever the class, and Confirm keeps it with the others.
//   2. "From earlier levels" in the Experience pop-up: one row a kind, the lowest level first; a miss counts; Undo asks
//      again; a refusal keeps the pop-up open and says why.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import { DETAILS_KEY } from '../modules/characters/kindredTables.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LevelUpPreview, type LevelUpCharacter } from './LevelUpPreview.tsx';
import { picksOfRecord } from './levelUpConfirm.ts';
import { EarlierRolls } from './playerPage/EarlierRolls.tsx';
import { ExperienceSheet } from './playerPage/ExperienceSheet.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });
const GROWTHS = ['A beard of grey lichen', 'Duckweed under the nails', 'Small white flowers', 'Reeds behind the ears'];
const GROWTH_TABLE = { id: 'moss-growth', name: 'Moss growth', die: 'd4', rows: GROWTHS.map((result, i) => ({ min: i + 1, max: i + 1, result })) };
const WARDEN = { id: 'lantern-warden', name: 'Lantern Warden', hitDie: 'd6', progression: [{ level: 1, hitDice: '1d6' }], spellcasting: { listId: 'fen-signs', runeRoll: 'new-sign' } };
const WALKER = { id: 'reed-walker', name: 'Reed Walker', hitDie: 'd6', progression: [{ level: 1, hitDice: '1d6' }] };
const SIGNS = {
  id: 'new-sign', name: 'A new sign', die: '2d4',
  rows: [{ roll: '2-3', result: 'The lamps stay dark: no sign' }, { roll: '4-8', result: 'Marsh Door', spells: ['marsh-door'] }],
};

function settingWith({ tables = [GROWTH_TABLE, SIGNS] as Record<string, unknown>[] } = {}): CampaignSetting {
  return {
    all: [
      entry('class', WARDEN),
      entry('class', WALKER),
      entry('race', { id: 'moss-kin', name: 'Moss kin', blurb: 'They grow what they sleep in.', tables: { growth: 'moss-growth' } }),
      entry('race', { id: 'stone-kin', name: 'Stone kin' }),
      entry('spellList', { id: 'fen-signs', name: 'Fen signs', levels: [{ level: 1, spells: ['marsh-door'] }] }),
      entry('spell', { id: 'marsh-door', name: 'Marsh Door', blurb: 'Drawn in wet ash.' }),
      ...tables.map((t) => entry('table', t)),
    ],
    rulesSets: [{ id: 'fen-rules' }],
    packs: [{ packId: 'fen', shortName: 'Fen Almanac', name: 'Fen Almanac' }],
    items: [], ruleGroups: [], patches: [], choices: {},
  } as unknown as CampaignSetting;
}

const details = (...growth: string[]) => ({ [DETAILS_KEY]: { tables: { looks: 'Damp' }, growth } });
const wren = (over: Partial<LevelUpCharacter> = {}): LevelUpCharacter => ({ name: 'Wren', level: 3, hpMax: 12, fields: details('Duckweed under the nails'), creation: {}, classRef: 'reed-walker', raceRef: 'moss-kin', spellBook: [], ...over });

/** Wren in the stand-in database at level 3, signed in as the player. */
function world(over: Partial<LevelUpCharacter> = {}) {
  const fake = createFakeDb();
  const gm = fake.addPerson('gm@example.test');
  const player = fake.addPerson('player@example.test');
  const campaign = fake.addCampaign('The Reed Marches', gm);
  const actor = fake.addCharacter(campaign, 'Wren', { ownerId: player });
  fake.addMember(campaign, player, 'player', actor);
  const character = wren(over);
  const row = fake.tables.actors.find((a) => a.id === actor)!;
  Object.assign(row, { approval: 'approved', status: 'active', level: character.level, classes: [{ classRef: character.classRef, level: character.level, xp: 0 }], hp_max: 12, hp_current: 12, fields: character.fields, spell_book: [] });
  fake.signInAs(player);
  return { fake, row, character: { ...character, id: actor, campaignId: campaign, ownerUserId: player }, db: fake.db as unknown as Db, user: { id: player, roles: { [campaign]: 'player' as const } } };
}

describe('the growth at a level (#2569)', () => {
  const open = (character = wren(), setting = settingWith()) => {
    render(
      <ToastHost>
        <LevelUpPreview setting={setting} character={character} levels={[4]} onClose={() => {}} />
      </ToastHost>,
    );
    return screen.getByRole('dialog', { name: 'Wren reaches level 4' });
  };

  // Purpose: the row's words, the pop-up with "Already yours" under a held row, the kindred's page behind the open book,
  // and the made row with no line under it.
  it('rolls on the kindred’s table and says what grew', async () => {
    const user = userEvent.setup();
    const sheet = open();
    expect(within(sheet).getByText('A roll, as at every level')).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Moss growth, roll' }));
    const pop = screen.getByRole('dialog', { name: 'Moss growth at level 4' });
    expect(within(pop).getByText('Roll d4')).toBeTruthy();
    expect(within(pop).getAllByText('Already yours')).toHaveLength(1);
    expect(within(pop).getByRole('radio', { name: /Duckweed.*Already yours/ })).toBeTruthy();
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    expect(await tipSays('Roll d4')).toBeTruthy();
    await closeTip(user);
    await user.click(within(pop).getByRole('button', { name: 'Your kindred’s rules' }));
    const book = screen.getByRole('dialog', { name: 'Moss kin' });
    await user.click(within(book).getByRole('button', { name: /^Close/ }));
    await user.click(within(pop).getByRole('radio', { name: /Reeds behind the ears/ }));
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    expect(within(sheet).getByText('Moss growth: Reeds behind the ears')).toBeTruthy();
    expect(within(sheet).queryByText('A roll, as at every level')).toBeNull();
    // Change opens it on the row that was taken.
    await user.click(within(sheet).getByRole('button', { name: 'Moss growth: Reeds behind the ears, change' }));
    expect(within(screen.getByRole('dialog', { name: 'Moss growth at level 4' })).getByRole('radio', { checked: true }).textContent).toContain('Reeds behind the ears');
  });

  // Purpose: it is the kindred's, so it stands last, beside the class's own roll, and another kindred has none.
  it('stands after the class’s choices, and only for its kindred', () => {
    const sheet = open(wren({ classRef: 'lantern-warden' }));
    expect(within(sheet).getAllByRole('button', { name: /, roll$/ }).map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Fen signs, roll', 'Moss growth, roll']);
    cleanup();
    expect(within(open(wren({ raceRef: 'stone-kin' }))).getByText('Nothing to choose at level 4.')).toBeTruthy();
  });

  // Purpose: a table this device lacks keeps the choice waiting and says who to ask.
  it('says to ask the GM when the table can’t be read', async () => {
    const user = userEvent.setup();
    const sheet = open(wren(), settingWith({ tables: [] }));
    await user.click(within(sheet).getByRole('button', { name: 'Growth, roll' }));
    expect(screen.getByRole('dialog', { name: 'Growth' }).textContent).toContain('Ask your GM.');
    expect(within(sheet).getByText('0 of 1 made')).toBeTruthy();
  });

  // Purpose: Confirm keeps the growth after those the character has, a repeat too, with the other details as they were,
  // and the level's record names it.
  it('is kept with the others when the level is taken', async () => {
    const user = userEvent.setup();
    const w = world();
    render(
      <ToastHost>
        <LevelUpPreview setting={settingWith()} character={w.character} levels={[4]} onClose={() => {}} taking={{ db: w.db, user: w.user, who: w.character, needsMet: true, fieldDefs: [] }} />
      </ToastHost>,
    );
    const sheet = await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(sheet).getByRole('button', { name: 'Raise Hit points rolled' }));
    await user.click(within(sheet).getByRole('button', { name: 'Moss growth, roll' }));
    const pop = screen.getByRole('dialog', { name: 'Moss growth at level 4' });
    await user.click(within(pop).getByRole('radio', { name: /Duckweed/ }));
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(w.fake.tables.level_ups).toHaveLength(1));
    expect(w.fake.tables.level_ups[0]!.picks).toMatchObject({ growth: ['Duckweed under the nails'], words: ['Moss growth: Duckweed under the nails'] });
    expect(w.row.fields).toEqual({ [DETAILS_KEY]: { tables: { looks: 'Damp' }, growth: ['Duckweed under the nails', 'Duckweed under the nails'] } });
  });

  // Purpose: an undone level opens again with its growth, and not where the kindred gives none any more.
  it('comes back from an undone level’s record', () => {
    const picks = { growth: ['Reeds behind the ears'] };
    const at = (choices: unknown[]) => picksOfRecord({ picks } as never, { hp: { kind: 'none' }, choices } as never, { spells: [], cantrips: [] });
    expect(at([{ kind: 'growth' }]).growth).toBe('Reeds behind the ears');
    expect(at([])).not.toHaveProperty('growth');
  });
});

describe('from earlier levels (#2569)', () => {
  function open(over: Partial<LevelUpCharacter> = {}, setting = settingWith(), before?: (w: ReturnType<typeof world>) => void) {
    const w = world(over);
    before?.(w);
    render(
      <ToastHost>
        <ExperienceSheet xp={3400} nextXp={6000} partyXp={null} lastShare={null} earlier={<EarlierRolls db={w.db} user={w.user} setting={setting} character={w.character} version={0} />} onClose={() => {}} />
      </ToastHost>,
    );
    return { ...w, sheet: screen.getByRole('dialog', { name: 'Experience' }) };
  }
  const rowsOf = (sheet: HTMLElement) => within(within(sheet).getByRole('region', { name: 'From earlier levels' })).getAllByRole('button').map((b) => b.textContent);

  // Purpose: both kinds, the class's first, each with its levels; a level done leaves its row, a miss as well as a result,
  // and the section goes with the last one.
  it('keeps each roll, a miss too, until none is left', async () => {
    const user = userEvent.setup();
    const w = open({ classRef: 'lantern-warden', level: 2, fields: details('Duckweed under the nails') });
    await waitFor(() => expect(rowsOf(w.sheet)).toEqual(['Fen signs1 roll, for level 2Roll', 'Moss growth1 roll, for level 2Roll']));
    await user.click(within(w.sheet).getByRole('button', { name: /Fen signs/ }));
    const signs = screen.getByRole('dialog', { name: 'Fen signs at level 2' });
    await user.click(within(signs).getByRole('radio', { name: /no sign/ }));
    await user.click(within(signs).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(rowsOf(w.sheet)).toEqual(['Moss growth1 roll, for level 2Roll']));
    expect(screen.queryByRole('dialog', { name: 'Fen signs at level 2' })).toBeNull();
    expect(w.fake.tables.earlier_rolls).toMatchObject([{ kind: 'roll', level: 2, picks: { roll: { steps: [{ table: 'new-sign', row: '2–3' }], added: [] }, spells: [], words: ['Fen signs: The lamps stay dark: no sign'] } }]);
    await user.click(within(w.sheet).getByRole('button', { name: /Moss growth/ }));
    const moss = screen.getByRole('dialog', { name: 'Moss growth at level 2' });
    await user.click(within(moss).getByRole('radio', { name: /Reeds/ }));
    await user.click(within(moss).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(within(w.sheet).queryByRole('region', { name: 'From earlier levels' })).toBeNull());
    expect(w.row.fields).toEqual({ [DETAILS_KEY]: { tables: { looks: 'Damp' }, growth: ['Duckweed under the nails', 'Reeds behind the ears'] } });
  });

  // Purpose: the record names the signs that the roll itself added, as a level's record does: First spells reads it, so a
  // sign the character had before is not among them.
  it.each([[[], ['marsh-door']], [['marsh-door'], []]])('keeps which signs the roll added, with %j in the book', async (spellBook, added) => {
    const user = userEvent.setup();
    const w = open({ classRef: 'lantern-warden', raceRef: 'stone-kin', level: 2 }, settingWith(), ({ row }) => Object.assign(row, { spell_book: spellBook }));
    await waitFor(() => expect(rowsOf(w.sheet)).toEqual(['Fen signs1 roll, for level 2Roll']));
    await user.click(within(w.sheet).getByRole('button', { name: /Fen signs/ }));
    const signs = screen.getByRole('dialog', { name: 'Fen signs at level 2' });
    await user.click(within(signs).getByRole('radio', { name: /Marsh Door/ }));
    await user.click(within(signs).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(w.fake.tables.earlier_rolls).toMatchObject([{ picks: { roll: { added }, spells: ['marsh-door'] } }]));
    expect(w.row.spell_book).toEqual(['marsh-door']);
  });

  // Purpose: several levels are rolled one after another, the lowest first, and the toast's Undo asks for the last again.
  it('takes the lowest level first, and Undo asks again', async () => {
    const user = userEvent.setup();
    const w = open({ level: 4 });
    await waitFor(() => expect(rowsOf(w.sheet)).toEqual(['Moss growth3 rolls, for levels 2, 3 and 4Roll']));
    await user.click(within(w.sheet).getByRole('button', { name: /Moss growth/ }));
    const pop = screen.getByRole('dialog', { name: 'Moss growth at level 2' });
    await user.click(within(pop).getByRole('radio', { name: /Reeds/ }));
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('Moss growth at level 2: Reeds behind the ears')).toBeTruthy();
    await waitFor(() => expect(rowsOf(w.sheet)).toEqual(['Moss growth2 rolls, for levels 3 and 4Roll']));
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(rowsOf(w.sheet)).toEqual(['Moss growth3 rolls, for levels 2, 3 and 4Roll']));
    expect(w.row.fields).toEqual(details('Duckweed under the nails'));
  });

  // Purpose: a level rolled meanwhile on another device is refused with the reason, its pop-up closes, and the rows are
  // read again.
  it('says why when another device was first', async () => {
    const user = userEvent.setup();
    const w = open({ level: 3 });
    await user.click(await within(w.sheet).findByRole('button', { name: /Moss growth/ }));
    w.fake.tables.earlier_rolls.push({ id: 'other', campaign_id: w.character.campaignId, actor_id: w.character.id, kind: 'growth', class_index: 0, level: 2, picks: {}, undone: false, version: 1 });
    w.row.fields = details('Duckweed under the nails', 'Small white flowers');
    const pop = screen.getByRole('dialog', { name: 'Moss growth at level 2' });
    await user.click(within(pop).getByRole('radio', { name: /Reeds/ }));
    await user.click(within(pop).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('No roll is left for that level.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Moss growth at level 2' })).toBeNull();
    await waitFor(() => expect(w.sheet.textContent).toContain('1 roll, for level 3'));
    expect(w.fake.tables.earlier_rolls).toHaveLength(1);
  });

  // Purpose: nothing shows for a character whose class and kindred have no such roll, for one with none left, and for one
  // not in play; none of them says so.
  it('shows nothing where nothing is left', async () => {
    const none = open({ raceRef: 'stone-kin' });
    expect(within(none.sheet).queryByRole('region')).toBeNull();
    cleanup();
    for (const before of [undefined, (w: ReturnType<typeof world>) => void Object.assign(w.row, { approval: 'pending', fields: {} })]) {
      const w = open({ level: 1 }, settingWith(), before);
      await new Promise((next) => setTimeout(next, 30));
      expect(within(w.sheet).queryByRole('region')).toBeNull();
      cleanup();
    }
  });

  // Purpose: a read that fails says so and what to do.
  it('says when it can’t be read', async () => {
    const w = open({}, settingWith(), ({ fake }) => fake.failTable('earlier_rolls', 'offline'));
    expect((await within(w.sheet).findByRole('alert')).textContent).toBe("Couldn't read the rolls from earlier levels. Check your connection, then open this again.");
  });
});
