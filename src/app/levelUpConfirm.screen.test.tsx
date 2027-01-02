// @vitest-environment jsdom
// Confirm on the level-up preview, its toast and the two Undo doors (the level-up loop, LU12b, #834; Seams 2 and 3;
// lu-25, lu-26, lu-31, lu-32; frames 75-F1, 75-F2), against the stand-in database. Invented names only (hard rule 2).
// In plain words:
//   1. Confirm with everything made takes the level in one request (the level, the hit points, the record with the
//      picks, the training done); the sheet closes and the toast says the level, the hit points and the gains (75-F1).
//   2. The toast's Undo and the GM's log Undo each take everything back and leave the same state: level 3, the hit
//      points as before, the record marked undone, the training still done (lu-31).
//   3. A refusal keeps the sheet open and says the database's reason in the pop-up from Confirm, with no toast (#1406).
//   4. A level undone opens again with its earlier picks (lu-31): the roll as typed and the knack chosen.
//   5. A player is refused on another player's character.
//   6. A trait-list pick goes into the sheet field that keeps its list, after what it holds; Undo takes it off (#1352).
//   7. A garb tier the level reaches is sent by its library entry ids and goes into the pack (#1329).
//      Where the database refuses a renamed item, the level is taken without it (review of PR 1893).
//   8. The preview closes when the character's level moves while it is open.
//   9. The GM taking a level names its garb by patron and tier in the record and the toast, never by the item, as
//      "The Heron Mother’s tier 2 garb" (#1378); a patron whose name holds ": " keeps its whole name in both.
//  10. With the gate's needs unmet, Confirm is refused from itself and nothing is taken.
//  11. A class with minor spells only picks its next one on the preview; Confirm adds it to the ones it has and Undo
//      takes it out (#688).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runCommand } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { confirmLevel } from '../modules/characters/levelUpData.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { createFakeDb } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { LevelUpPreview, type LevelUpCharacter } from './LevelUpPreview.tsx';
import { LogView } from './LogView.tsx';
import { registry } from './services.ts';

afterEach(cleanup);

const entry = (kind: string, data: Record<string, unknown>) => ({ kind, packId: 'fen', packEntryId: String(data.id), name: String(data.name ?? data.id), data });

const WARDEN = {
  id: 'lantern-warden',
  name: 'Lantern Warden',
  hitDie: 'd6',
  progression: [
    { level: 3, hitDice: '3d6', attack: 2 },
    { level: 4, hitDice: '4d6', attack: 3 },
  ],
  abilities: [{ name: 'Beacon call', fromLevel: 4, notes: 'Your lantern’s light reaches twice as far for a turn.' }],
};

const setting = {
  all: [
    entry('class', WARDEN),
    entry('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack'] }),
    entry('traitList', { id: 'fen-knack', name: 'Fen knack', atLevels: [1, 4], forClasses: ['lantern-warden'], entries: [{ id: 'reed-step', name: 'Reed-step' }, { id: 'eel-grip', name: 'Eel grip' }] }),
  ],
  rulesSets: [{ id: 'fen-rules' }],
  packs: [{ packId: 'fen', shortName: 'Fen Almanac', name: 'Fen Almanac' }],
  items: [],
  ruleGroups: [],
  patches: [],
  choices: {},
} as unknown as CampaignSetting;

// The library entry ids of the patron and its garb item (uuids, as the database's).
const HERON_ID = '0d5e0c1a-4b7e-4c3a-9a51-5f0e6a2b7c10';
const MANTLE_ID = '0d5e0c1a-4b7e-4c3a-9a51-5f0e6a2b7c11';

// A patron whose second garb tier comes with second-level spells, which the Lantern Warden casts from level 4 here.
const HERON = { id: 'heron-mother', name: 'The Heron Mother', holyGarb: [{ atSpellLevel: 2, text: 'A reed mantle', itemIds: ['reed-mantle'] }] };
const GARB_SETTING = {
  ...setting,
  all: [
    entry('class', { ...WARDEN, progression: [{ ...WARDEN.progression[0], spellSlots: [1] }, { ...WARDEN.progression[1], spellSlots: [1, 1] }] }),
    entry('hook', { id: 'fill-level', kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] }),
    ...setting.all.slice(2),
    entry('patron', HERON),
  ],
  items: [{ ...entry('item', { id: 'reed-mantle', name: 'Reed mantle', category: 'clothing' }), entryId: MANTLE_ID }],
} as unknown as CampaignSetting;

/** The library rows the garb tests' stand-in holds: the patron and its garb item, attached to the campaign. */
function addGarb(w: ReturnType<typeof world>) {
  w.fake.tables.campaign_packs.push({ campaign_id: w.camp, pack_id: 'pack-fen', priority: 1 });
  w.fake.tables.library_entries.push(
    { id: HERON_ID, pack_id: 'pack-fen', kind: 'patron', pack_entry_id: 'heron-mother', name: 'The Heron Mother', data: HERON },
    { id: MANTLE_ID, pack_id: 'pack-fen', kind: 'item', pack_entry_id: 'reed-mantle', name: 'Reed mantle', data: { category: 'clothing' } },
  );
}

const wren: LevelUpCharacter ={ name: 'Wren', level: 3, hpMax: 22, fields: {}, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook: [] };

function world({ refuse = null as string | null } = {}) {
  const fake = createFakeDb();
  const gmId = fake.addPerson('gm@example.test');
  const playerId = fake.addPerson('player@example.test');
  const otherId = fake.addPerson('other@example.test');
  const camp = fake.addCampaign('The Reed Marches', gmId);
  const actor = fake.addCharacter(camp, 'Wren', { ownerId: playerId });
  fake.addMember(camp, playerId, 'player', actor);
  fake.addMember(camp, otherId, 'player');
  const hero = fake.tables.actors.find((a) => a.id === actor)!;
  Object.assign(hero, { level: 3, classes: [{ ref: 'lantern-warden', level: 3, xp: 6457 }], hp_max: 22, hp_current: 19 });
  fake.tables.trainings.push({ id: 'tr-1', campaign_id: camp, actor_id: actor, level: 4, mentor_id: 'm1', mentor_name: 'Dame Orrin', weeks: 3, cost: { heron: 600 }, started_clock: null, state: 'allowed', request_id: null, undone: false, version: 1 });
  fake.signInAs(playerId);
  const base = fake.db as unknown as Db;
  // A refusal the stand-in can't make (the database's own reason), for case 3 only.
  const db = refuse
    ? new Proxy(base, {
        get(target, property, receiver) {
          if (property === 'rpc') return (name: string, args: unknown) => (name === 'confirm_level' ? Promise.resolve({ data: null, error: { message: refuse } }) : (target.rpc as (...a: unknown[]) => unknown)(name, args));
          const found = Reflect.get(target, property, receiver) as unknown;
          return typeof found === 'function' ? (found as (...a: unknown[]) => unknown).bind(target) : found;
        },
      })
    : base;
  const user = { id: playerId, roles: { [camp]: 'player' as const } };
  const gm = { id: gmId, roles: { [camp]: 'gm' as const } };
  const who = { id: actor, campaignId: camp, ownerUserId: playerId };
  return { fake, db, user, gm, who, hero, camp, gmId, otherId };
}

/** The campaign's sheet field that keeps the Fen knack list (a list field fed by it). */
const KNACK_FIELD: FieldDefinition = { id: 'f-knack', campaignId: 'c', key: 'knack', label: 'Knacks', type: 'list', choices: [], group: 'Traits', order: 1, showOnCard: false, hidden: false, fill: null, required: false, from: 'fen-knack' };

function open(
  w: ReturnType<typeof world>,
  { fieldDefs, character = wren, inSetting = setting, asGm = false, needsMet = true }: { fieldDefs?: FieldDefinition[]; character?: LevelUpCharacter; inSetting?: CampaignSetting; asGm?: boolean; needsMet?: boolean } = {},
) {
  const onClose = vi.fn();
  if (asGm) w.fake.signInAs(w.gmId);
  const taking = { db: w.db, user: asGm ? w.gm : w.user, who: w.who, needsMet, ...(fieldDefs ? { fieldDefs } : {}) };
  const tree = (who: LevelUpCharacter) => (
    <ToastHost>
      <LevelUpPreview setting={inSetting} character={who} levels={[4]} taking={taking} onClose={onClose} />
    </ToastHost>
  );
  const { rerender } = render(tree(character));
  // The character as it reloads (its level moved elsewhere), with the preview still open.
  return { onClose, reload: (who: LevelUpCharacter) => rerender(tree(who)) };
}

async function makeEverything(user: ReturnType<typeof userEvent.setup>) {
  const sheet = await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
  await user.click(within(sheet).getByRole('button', { name: 'Raise Hit points rolled' }));
  await user.click(within(sheet).getByRole('button', { name: 'Fen knack, choose' }));
  await user.click(within(screen.getByRole('dialog', { name: 'Fen knack' })).getByRole('checkbox', { name: /Reed-step/ }));
  await user.click(within(screen.getByRole('dialog', { name: 'Fen knack' })).getByRole('button', { name: 'Done' }));
  return sheet;
}

/** What a level leaves on the stand-in: the character, the record and the training. */
const stateOf = (w: ReturnType<typeof world>) => ({
  level: w.hero.level,
  classLevel: (w.hero.classes as { level: number }[])[0]!.level,
  hp: [w.hero.hp_current, w.hero.hp_max],
  records: w.fake.tables.level_ups.map((r) => ({ level: r.level, undone: r.undone, picks: r.picks })),
  training: w.fake.tables.trainings[0]!.state,
});

const TAKEN_PICKS = { hp: '4', traits: { 'fen-knack': [{ entryId: 'reed-step' }] }, spells: [], cantrips: [], words: ['Beacon call', 'Fen knack: Reed-step'] };

describe('Confirm on the level-up preview (lu-26, 75-F1)', () => {
  // Purpose (stories 68, 71, 79, 82): Confirm takes the level in one request, and the toast's Undo takes it all back,
  // keeping the record (undone) and the training done.
  it('takes the level with one toast, and its Undo puts everything back but the training', async () => {
    const w = world();
    const user = userEvent.setup();
    const { onClose } = open(w);
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(stateOf(w)).toEqual({ level: 4, classLevel: 4, hp: [23, 26], records: [{ level: 4, undone: false, picks: TAKEN_PICKS }], training: 'done' });
    expect(await screen.findByText('Wren reached level 4. Hit points 22 → 26, Beacon call, Reed-step.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(w.hero.level).toBe(3));
    expect(stateOf(w)).toEqual({ level: 3, classLevel: 3, hp: [19, 22], records: [{ level: 4, undone: true, picks: TAKEN_PICKS }], training: 'done' });
  });

  // Purpose (story 80; an Undo has two doors): the GM's log Undo leaves the same state as the toast's.
  it('the GM’s log Undo leaves the same state as the toast’s', async () => {
    const w = world();
    const user = userEvent.setup();
    const { onClose } = open(w);
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    cleanup();
    w.fake.signInAs(w.gmId);
    render(<LogView db={w.db} user={w.gm} campaignId={w.camp} />);
    await user.click(await screen.findByRole('button', { name: /Wren reached level 4/ }));
    await user.click(await screen.findByRole('button', { name: /^Undo: Wren reached level 4/ }));
    await waitFor(() => expect(w.hero.level).toBe(3));
    expect(stateOf(w)).toEqual({ level: 3, classLevel: 3, hp: [19, 22], records: [{ level: 4, undone: true, picks: TAKEN_PICKS }], training: 'done' });
  });

  // Purpose (#688; pp-13, mg-3, mg-11): a class with minor spells only (`known`, no list of its own, no slots) picks its
  // next one from `known.listId` on the preview; Confirm puts it after the ones it has, and Undo takes it out.
  it('takes a minors-only class’s next minor spell, and its Undo takes it out', async () => {
    const charmed = { ...WARDEN, abilities: [], spellcasting: { known: { byLevel: [{ level: 1, count: 1 }, { level: 4, count: 2 }], listLevel: 0, listId: 'reed-charms' } } };
    const inSetting = {
      ...setting,
      all: [
        entry('class', charmed),
        setting.all[1],
        entry('spellList', { id: 'reed-charms', name: 'Reed charms', levels: [{ level: 0, spells: ['frog-chorus', 'dry-boots'] }] }),
        entry('spell', { id: 'frog-chorus', name: 'Frog chorus' }),
        entry('spell', { id: 'dry-boots', name: 'Dry boots' }),
      ],
    } as unknown as CampaignSetting;
    const w = world();
    w.hero.spell_book = ['frog-chorus'];
    const user = userEvent.setup();
    const { onClose } = open(w, { inSetting, character: { ...wren, spellBook: ['frog-chorus'] } });
    const sheet = await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(sheet).getByRole('button', { name: 'Raise Hit points rolled' }));
    await user.click(within(sheet).getByRole('button', { name: 'Reed charms, choose' }));
    const picker = screen.getByRole('dialog', { name: 'Reed charms' });
    expect(within(picker).queryByText('Frog chorus')).toBeNull();
    await user.click(within(picker).getByRole('checkbox', { name: /Dry boots/ }));
    await user.click(within(picker).getByRole('button', { name: 'Done' }));
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(w.hero.level).toBe(4);
    expect(w.hero.spell_book).toEqual(['frog-chorus', 'dry-boots']);
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(w.hero.level).toBe(3));
    expect(w.hero.spell_book).toEqual(['frog-chorus']);
  });

  // Purpose (#2404; 106-7; crs-15, tsr-48): a class that rolls its powers rolls the next one on the same table: the level
  // says Roll and nowhere Pick or Choose, one it has is refused, Done stands alone in the foot and a tap on it says what
  // is missing, the ⓘ only reads, and Confirm adds the one rolled to the ones it has.
  it('rolls the next power of a class with a roll table, on that table', async () => {
    const charmed = { ...WARDEN, abilities: [], spellcasting: { listId: 'reed-charms', known: { byLevel: [{ level: 4, count: 1 }], listLevel: 1 }, firstSpells: { rollTable: 'first-charm' } } };
    const charms = [['frog-chorus', 'Frog chorus'], ['dry-boots', 'Dry boots'], ['knot-charm', 'Knot charm']] as const;
    const inSetting = {
      ...setting,
      all: [
        entry('class', charmed),
        entry('spellList', { id: 'reed-charms', name: 'Reed charms', levels: [{ level: 1, spells: charms.map(([id]) => id) }] }),
        ...charms.map(([id, name]) => entry('spell', { id, name, blurb: `${name} of the fen.`, notes: 'Hum it low.' })),
        entry('table', { id: 'first-charm', name: 'First charm', die: 'd3', gmOnly: false, rows: charms.map(([id, name], i) => ({ min: i + 1, max: i + 1, result: name, spells: [id] })) }),
      ],
    } as unknown as CampaignSetting;
    const w = world();
    w.hero.spell_book = ['frog-chorus'];
    const user = userEvent.setup();
    const { onClose } = open(w, { inSetting, character: { ...wren, spellBook: ['frog-chorus'] } });
    const sheet = await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
    await user.click(within(sheet).getByRole('button', { name: 'Raise Hit points rolled' }));
    expect(sheet.textContent).not.toMatch(/\b(pick|choose)\b/i);
    await user.click(within(sheet).getByRole('button', { name: 'Reed charms, roll' }));
    const picker = screen.getByRole('dialog', { name: 'Reed charms: 1 more at level 4' });
    expect(picker.textContent).not.toMatch(/\b(pick|choose)/i);
    // The roll alone: "then tap the row" is creation's (#2457).
    expect(within(picker).getByText('Roll d3')).toBeTruthy();
    expect(picker.textContent).not.toContain('to go');
    await user.click(within(picker).getByRole('button', { name: 'Done' }));
    expect(await tipSays('Roll d3')).toBeTruthy();
    // Names only: the pack's short line stands nowhere in the rows.
    expect(picker.textContent).not.toContain('of the fen.');
    await closeTip(user);
    await user.click(within(picker).getByRole('radio', { name: '1 Frog chorus, Already yours: roll again' }));
    expect(await tipSays('Already yours: roll again.')).toBeTruthy();
    await closeTip(user);
    expect(within(picker).getByRole('radio', { name: /^1 Frog/ }).getAttribute('aria-checked')).toBe('false');
    await user.click(within(picker).getByRole('button', { name: 'Dry boots: read it' }));
    const read = screen.getByRole('dialog', { name: 'Dry boots' });
    expect(within(read).queryByRole('checkbox')).toBeNull();
    await user.click(within(read).getByRole('button', { name: 'Close' }));
    // The latest tap wins: one power is rolled.
    await user.click(within(picker).getByRole('radio', { name: /^3 Knot charm/ }));
    await user.click(within(picker).getByRole('radio', { name: /^2 Dry boots/ }));
    expect(within(picker).getByRole('radio', { name: /^2 Dry boots/ }).getAttribute('aria-checked')).toBe('true');
    expect(picker.querySelector('.level-up__foot-say')).toBeNull();
    await user.click(within(picker).getByRole('button', { name: 'Done' }));
    expect(within(sheet).getByRole('button', { name: 'Reed charms: Dry boots, change' })).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(w.hero.spell_book).toEqual(['frog-chorus', 'dry-boots']);
  });

  // Purpose (lu-25; hard rule 10; #1406, 92-8): a refusal keeps the sheet and says the reason in the pop-up from
  // Confirm, with no toast.
  it('keeps the sheet open with the reason from Confirm when refused, with no toast', async () => {
    const w = world({ refuse: 'A level is taken one at a time: the next is level 3.' });
    const user = userEvent.setup();
    const { onClose } = open(w);
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    expect(await tipSays('A level is taken one at a time: the next is level 3.')).toBeTruthy();
    expect(document.querySelector('.toast-host')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Wren reaches level 4' })).toBeTruthy();
  });

  // Purpose (story 81; lu-31): a level undone opens again with the picks made before.
  it('opens an undone level with its earlier picks', async () => {
    const w = world();
    w.fake.tables.level_ups.push({ id: 'lu-0', campaign_id: w.camp, actor_id: w.who.id, class_index: 0, level: 4, hp_gain: 2, picks: { hp: '2', traits: { 'fen-knack': [{ entryId: 'eel-grip' }] } }, undone: true, created_at: '2026-12-17T10:00:00Z' });
    open(w);
    const sheet = await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
    expect(within(sheet).getByRole('textbox', { name: 'Hit points rolled' })).toHaveProperty('value', '2');
    expect(within(sheet).getByRole('button', { name: 'Fen knack: Eel grip, change' })).toBeTruthy();
    expect(within(sheet).getByText('Ready')).toBeTruthy();
  });

  // Purpose (#1352): the knack picked at level 4 goes on the sheet, after the one picked at creation, as a list picked
  // more than once keeps them; the toast's Undo takes it off again, leaving the creation pick.
  it('writes a trait-list pick into its sheet field, and Undo takes it off', async () => {
    const w = world();
    Object.assign(w.hero, { fields: { knack: 'eel-grip' } });
    const user = userEvent.setup();
    const { onClose } = open(w, { fieldDefs: [KNACK_FIELD], character: { ...wren, fields: { knack: 'eel-grip' } } });
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(w.hero.fields).toEqual({ knack: 'eel-grip; reed-step' });
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(w.hero.level).toBe(3));
    expect(w.hero.fields).toEqual({ knack: 'eel-grip' });
  });

  // Purpose (#2675): on a list with no result twice, a knack the character has is refused at level 4 with the reason,
  // tapped or typed; one that may be taken again is picked, but not with the same kind of foe.
  it('refuses a knack the character has, but for one that may be taken again', async () => {
    const knacks = entry('traitList', { id: 'fen-knack', name: 'Fen knack', distinct: true, atLevels: [1, 4], forClasses: ['lantern-warden'], entries: [{ id: 'eel-grip', name: 'Eel grip', notes: 'What you hold does not slip.' }, { id: 'bane', name: 'Bane', repeats: true, choose: { label: 'Kind of foe', free: true } }] });
    const inSetting = { ...setting, all: setting.all.map((e) => (e.kind === 'traitList' ? knacks : e)) } as unknown as CampaignSetting;
    const user = userEvent.setup();
    open(world(), { inSetting, fieldDefs: [KNACK_FIELD], character: { ...wren, fields: { knack: 'eel-grip; bane (toads)' } } });
    await user.click(within(await screen.findByRole('dialog', { name: 'Wren reaches level 4' })).getByRole('button', { name: 'Fen knack, choose' }));
    const picker = screen.getByRole('dialog', { name: 'Fen knack' });
    await user.click(within(picker).getByRole('checkbox', { name: /Eel grip/ }));
    expect(await screen.findByText('Already yours: pick another.', { selector: '.button-tip strong' })).toBeTruthy();
    expect(within(picker).getByRole('checkbox', { name: /Eel grip/ }).getAttribute('aria-checked')).toBe('false');
    // A tap on empty space after a refusal only closes its words.
    await user.click(picker);
    // Its open entry refuses too, and stays, so the words have their button.
    await user.click(within(picker).getByText('Eel grip'));
    await user.click(within(screen.getByRole('dialog', { name: 'Eel grip' })).getByRole('button', { name: /^Pick/ }));
    expect(await screen.findByText('Already yours: pick another.', { selector: '.button-tip strong' })).toBeTruthy();
    await user.click(picker);
    await user.click(within(screen.getByRole('dialog', { name: 'Eel grip' })).getByRole('button', { name: /^Close/ }));
    // Typed under Other….
    await user.click(within(picker).getByRole('button', { name: /^Other/ }));
    await user.type(within(picker).getAllByRole('textbox')[0]!, 'eel grip');
    await user.click(within(picker).getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('eel grip is already yours.', { selector: '.button-tip strong' })).toBeTruthy();
    await user.click(picker);
    await user.click(within(picker).getByRole('checkbox', { name: /Bane/ }));
    await user.type(within(picker).getByRole('textbox', { name: /Kind of foe/ }), 'Toads');
    await user.click(within(picker).getByRole('button', { name: 'Done' }));
    expect(await screen.findByText('You have Toads already.', { selector: '.button-tip strong' })).toBeTruthy();
    await user.click(picker);
    await user.clear(within(picker).getByRole('textbox', { name: /Kind of foe/ }));
    await user.type(within(picker).getByRole('textbox', { name: /Kind of foe/ }), 'Herons');
    await user.click(within(picker).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Fen knack' })).toBeNull();
    expect(screen.getByRole('button', { name: /Fen knack: Bane.*Herons.*change/ })).toBeTruthy();
  });

  // Purpose (#1352): with no field keeping the list, the pick stays on the record alone and the sheet's fields are as
  // they were.
  it('leaves the sheet alone where no field keeps the list', async () => {
    const w = world();
    const user = userEvent.setup();
    const { onClose } = open(w, { fieldDefs: [] });
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(w.hero.fields ?? {}).toEqual({});
  });

  // Purpose (lu-27; #1329; review of #1049 delta, Important 1): with a patron and a garb tier reached at level 4,
  // Confirm sends the tier's items by their library entry ids, so the garb goes into the pack with the level.
  it('sends the garb a level reaches, and it goes in the pack', async () => {
    const w = world();
    addGarb(w);
    const user = userEvent.setup();
    const { onClose } = open(w, { inSetting: GARB_SETTING, character: { ...wren, creation: { patron: { id: 'heron-mother' } } } });
    const sheet = await makeEverything(user);
    expect(within(sheet).getByText(/Reed mantle/)).toBeTruthy();
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(w.fake.tables.level_ups[0]!.picks).toMatchObject({ garb: [MANTLE_ID] });
    expect(w.fake.tables.inventory_lines.filter((l) => l.actor_id === w.who.id).map((l) => [l.name, l.library_entry_id, l.how_got])).toEqual([['Reed mantle', MANTLE_ID, 'found']]);
  });

  // Purpose (review of PR 1893, finding 1): two items claim the old id the patron names, and this device was given only
  // one of them; the database refuses it, and Confirm still takes the level, with the garb it can settle, on one tap.
  it('takes the level without a renamed item the database refuses', async () => {
    const w = world();
    addGarb(w);
    const patron = { ...HERON, holyGarb: [{ atSpellLevel: 2, text: 'A reed mantle and a bell', itemIds: ['reed-mantle', 'old-bell'] }] };
    const bell = (n: number, id: string) => ({ id: `0d5e0c1a-4b7e-4c3a-9a51-5f0e6a2b7c2${n}`, pack_id: 'pack-fen', kind: 'item', pack_entry_id: id, name: id, data: { category: 'clothing', replaces: ['old-bell'] } });
    const tin = bell(1, 'tin-bell');
    w.fake.tables.library_entries.find((e) => e.id === HERON_ID)!.data = patron;
    w.fake.tables.library_entries.push(tin, bell(2, 'horn-bell'));
    const inSetting = {
      ...GARB_SETTING,
      all: GARB_SETTING.all.map((e) => (e.kind === 'patron' ? { ...e, data: patron } : e)),
      items: [...GARB_SETTING.items, { ...entry('item', { id: 'tin-bell', name: 'Tin bell', category: 'clothing', replaces: ['old-bell'] }), entryId: tin.id }],
    } as unknown as CampaignSetting;
    const user = userEvent.setup();
    const { onClose } = open(w, { inSetting, character: { ...wren, creation: { patron: { id: 'heron-mother' } } } });
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(w.hero.level).toBe(4);
    expect(w.fake.tables.level_ups).toHaveLength(1);
    expect(w.fake.tables.inventory_lines.filter((l) => l.actor_id === w.who.id).map((l) => l.name)).toEqual(['Reed mantle']);
  });

  // Purpose (hard rule 5; review of #1049 delta 2, Important 1): the GM takes a level for a player whose garb item the
  // player hasn't identified yet; the GM's device knows its true name, but the level's record (which the owner reads,
  // with its log line) and the toast name the garb by its patron and tier only, never by the item: "The Heron Mother’s
  // tier 2 garb", with no comma of its own (#1378).
  it('names a garb gain “The Heron Mother’s tier 2 garb” when the GM takes the level, never by the item', async () => {
    const w = world();
    addGarb(w);
    const user = userEvent.setup();
    const { onClose } = open(w, { inSetting: GARB_SETTING, character: { ...wren, creation: { patron: { id: 'heron-mother' } } }, asGm: true });
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const words = (w.fake.tables.level_ups[0]!.picks as { words: string[] }).words;
    expect(words).toEqual(['Beacon call', 'The Heron Mother’s tier 2 garb', 'Fen knack: Reed-step']);
    expect(JSON.stringify(words)).not.toContain('Reed mantle');
    expect(await screen.findByText('Wren reached level 4. Hit points 22 → 26, Beacon call, The Heron Mother’s tier 2 garb, Reed-step.')).toBeTruthy();
    expect(w.fake.tables.inventory_lines.filter((l) => l.actor_id === w.who.id).map((l) => l.library_entry_id)).toEqual([MANTLE_ID]);
  });

  // Purpose (#1378; level-up sitting C, 18 Dec 2026, question 6): a patron whose name holds ": " keeps its whole name in
  // the record's words and in the toast; the toast shortens only the choice made ("Fen knack: Reed-step" → "Reed-step").
  it('keeps a patron’s whole name when it holds “: ”, in the record and the toast', async () => {
    const w = world();
    addGarb(w);
    const named = 'The Heron: Mother of the Fen';
    const inSetting = { ...GARB_SETTING, all: GARB_SETTING.all.map((e) => (e.kind === 'patron' ? { ...e, name: named, data: { ...HERON, name: named } } : e)) } as CampaignSetting;
    const user = userEvent.setup();
    const { onClose } = open(w, { inSetting, character: { ...wren, creation: { patron: { id: 'heron-mother' } } }, asGm: true });
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((w.fake.tables.level_ups[0]!.picks as { words: string[] }).words).toEqual(['Beacon call', 'The Heron: Mother of the Fen’s tier 2 garb', 'Fen knack: Reed-step']);
    expect(await screen.findByText('Wren reached level 4. Hit points 22 → 26, Beacon call, The Heron: Mother of the Fen’s tier 2 garb, Reed-step.')).toBeTruthy();
  });

  // Purpose (lu-25; review of #1049 delta 2, nit 2): the gate's needs unmet, Confirm is refused with the foot's words,
  // the sheet stays open and no record is made (so a Confirm that stopped sending what is left fails here); the reason
  // is said from Confirm, with no toast (#1406, 92-8).
  it('refuses from Confirm while the gate’s needs are unmet, and takes nothing', async () => {
    const w = world();
    const user = userEvent.setup();
    const { onClose } = open(w, { needsMet: false });
    const sheet = await makeEverything(user);
    await user.click(within(sheet).getByRole('button', { name: 'Confirm level 4' }));
    expect(await tipSays("This level's needs aren't met yet.")).toBeTruthy();
    expect(document.querySelector('.toast-host')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(w.fake.tables.level_ups).toEqual([]);
    expect(w.hero.level).toBe(3);
  });

  // Purpose (review of #1049 delta, nit 1): the preview keeps the level it opened on; when the character's level moves
  // while it is open (taken on another device), it closes back to the notice instead of showing the next level.
  it('closes when the character’s level moves while it is open', async () => {
    const w = world();
    const { onClose, reload } = open(w);
    await screen.findByRole('dialog', { name: 'Wren reaches level 4' });
    reload({ ...wren, level: 4 });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(screen.queryByRole('dialog', { name: /Wren reaches level/ })).toBeNull();
  });

  // Purpose (hard rule 3; a player refused on another's character): can() refuses before anything is sent.
  it('refuses a player on another player’s character', async () => {
    const w = world();
    w.fake.signInAs(w.otherId);
    const other = { id: w.otherId, roles: { [w.camp]: 'player' as const } };
    const done = await runCommand(registry, w.db, other, confirmLevel, { character: w.who, classIndex: 0, level: 4, hpGain: 3 });
    expect(done.ok).toBe(false);
    expect(w.hero.level).toBe(3);
  });
});
