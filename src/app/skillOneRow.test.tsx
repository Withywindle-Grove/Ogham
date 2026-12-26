// @vitest-environment jsdom
// One row for a skill that is two (ticket #250, piece A of docs/specs/player-feedback.md; plf-1 to plf-3, plf-12,
// pfb-1, pfb-4; frame 53-4, approved 2026-11-29). On the invented fixture pack (Fen sample), its rules set given
// everyone's Listening (1-in-6, `fill.best` naming the class's Keen ear) and the Mire Stalker given Keen ear and Work
// locks. Purposes:
//   Listening shows alone with the better chance and Keen ear has no row, in the Player tab's Skills book (99-P8), as a
//   percent, and on the full sheet; the class's other skill keeps its row.
//   Listening's page in the book says "From your class" and "Keen ear, 3-in-6." when the class's chance is the one used, after
//   the setting's words and before the source; the class skill's own words are shown nowhere.
//   A GM-rolled class skill makes Listening a GM roll.
//   With the class's value in words that can't be compared, both rows show, as before (plf-2).
//   With Expertise points in force, Listening's page carries Keen ear's Expertise line after "From your class"; on a
//   tie it stands alone; the GM's Move points opens the step, which lists Keen ear; the player sees no Move points.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import type { CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { CharacterSheet } from './CharacterSheet.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const LISTENING_WORDS = 'Stop, keep still and listen at a door or a wall.';
const KEEN_EAR_WORDS = 'Ears like a heron at dusk.';
const GM_ROLLS = 'Your GM rolls this one secretly and tells you what happens.';

interface Stalker {
  /** Keen ear at level 1, as the class writes it. */
  ear: number | string;
  /** The class's die for its own skills. */
  die?: string;
  gmRolls?: string[];
  /** Expertise points in force for the class, and those spent. */
  points?: Record<string, number>;
}

/** The fixture on a campaign, with Listening and the Mire Stalker's skills as asked; Wren, a level 1 Mire Stalker, for Sam. */
function oneRowWorld(stalker: Stalker) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  const listening = { id: 'listen', name: 'Listening', die: 'd6', default: 1, fill: { best: ['base', { classSkill: 'EAR' }] }, notes: LISTENING_WORDS };
  const skills = {
    names: { EAR: 'Keen ear', WL: 'Work locks' },
    die: stalker.die ?? 'd6',
    notes: { EAR: KEEN_EAR_WORDS },
    byLevel: [{ level: 1, EAR: stalker.ear, WL: 2 }],
    ...(stalker.gmRolls ? { gmRolls: stalker.gmRolls } : {}),
    ...(stalker.points ? { points: { atStart: 2, perLevel: 1, base: 1, best: 4, name: 'Expertise' } } : {}),
  };
  const lists: [string, string][] = [['rulesSets', 'rulesSet'], ['races', 'race'], ['classes', 'class'], ['hooks', 'hook'], ['items', 'item'], ['traitLists', 'traitList'], ['fieldTemplates', 'fieldTemplate']];
  for (const [list, kind] of lists)
    for (const data of fenPack[list] ?? [])
      entry(kind, kind === 'rulesSet' ? { ...data, skills: [listening] } : kind === 'class' && data.id === 'mire-stalker' ? { ...data, skills } : data);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const layout = (fenPack.fieldTemplates![0]!.fields as { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; from?: string }[]).filter((f) => f.key !== 'omen' && f.key !== 'hp' && !f.from);
  layout.forEach((f, order) =>
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type === 'list' && !f.choices?.length ? 'text' : f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, from_list: null, created_at: '2026-10-18T12:00:00Z' }),
  );
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, {
    level: 1,
    hp_current: 6,
    hp_max: 9,
    race_ref: 'bog-folk',
    fields: { MUS: 13, NIM: 12, GRT: 11, WIT: 14, LORE: 9, CHARM: 10 },
    classes: [{ classRef: 'mire-stalker', level: 1, xp: 0 }],
    ...(stalker.points ? { expertise: stalker.points } : {}),
  });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(sam);
  return { gm, campaign, wren };
}

/** The full sheet's Skills list's rows: each row's name and figure, as a screen reader hears the row's button. */
function skillRows() {
  const region = screen.getByRole('region', { name: 'Skills' });
  return within(region)
    .getAllByRole('button')
    .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '')
    .filter((name) => /: where it comes from$/.test(name))
    .map((name) => name.replace(/: where it comes from$/, ''));
}

type User = ReturnType<typeof userEvent.setup>;

/** The Player tab's Skills book, from the Character tile. */
async function openSkills() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Character' }));
  await user.click(screen.getByRole('button', { name: 'Skills' }));
  await screen.findByRole('dialog', { name: 'Skills' });
  return user;
}

const book = () => within(screen.getByRole('dialog', { name: 'Skills' }));
const page = () => document.querySelector<HTMLElement>('.open-book__page')!;

/** Each name in the book with the chance its page says, in the book's order; one page at a time, back to the names. */
async function bookRows(user: User) {
  const rows: string[] = [];
  for (const name of [...document.querySelectorAll('.open-book__entry')].map((e) => e.textContent)) {
    await user.click(book().getByRole('button', { name }));
    rows.push(`${name} ${page().querySelector('.book-page__chance')?.textContent}`);
    await user.click(book().getByRole('button', { name: 'Back to Skills' }));
  }
  return rows;
}

/** Listening's page in the book. */
async function openListening(user: User) {
  await user.click(book().getByRole('button', { name: 'Listening' }));
  return page();
}

/** The line of the page that `label` starts, whole. */
const lineOf = (at: HTMLElement, label: string) => within(at).queryByText(label, { selector: '.book-label' })?.closest('.book-line')?.textContent;

/** The page's words in order: the setting's words, each labelled line, the source (as the page reads, top to bottom). */
function pageOrder(at: HTMLElement) {
  const parts = [...at.querySelectorAll('p')].map((p) => p.textContent ?? '');
  const find = (pattern: RegExp) => parts.findIndex((t) => pattern.test(t));
  return { words: find(new RegExp(`^${LISTENING_WORDS}$`)), from: find(/^From your class /), expertise: find(/^Expertise /), source: find(/^Fen sample/) };
}

describe('one row for two skills that are one (plf-1, plf-12; frame 53-4)', () => {
  // Purpose: Listening shows at 3-in-6 (50% in the book) and Keen ear has no row, in the Skills book and on the full
  // sheet; Work locks keeps its own row.
  it('shows Listening at the better chance and no Keen ear row, in the book and on the full sheet', async () => {
    oneRowWorld({ ear: 3 });
    const user = await openSkills();
    expect(await bookRows(user)).toEqual(['Listening 50% or lower', 'Work locks 33% or lower']);
    await user.click(book().getByRole('button', { name: 'Close' }));
    await openFullSheetFromMenu(user);
    await screen.findByRole('region', { name: 'Level' });
    await waitFor(() => expect(skillRows()).toEqual(['Listening 3-in-6', 'Work locks 2-in-6']));
  });

  // Purpose: when the class's chance is the one used, the page says "From your class" and "Keen ear, 3-in-6." after
  // the setting's words and before the source; Keen ear's own words are not shown (plf-3).
  it('says "From your class: Keen ear, 3-in-6." on its page, between the words and the source', async () => {
    oneRowWorld({ ear: 3 });
    const user = await openSkills();
    const listening = await openListening(user);
    expect(lineOf(listening, 'From your class')).toBe('From your class Keen ear, 3-in-6.');
    const order = pageOrder(listening);
    expect(order.words).toBeGreaterThanOrEqual(0);
    expect(order.from).toBeGreaterThan(order.words);
    expect(order.source).toBeGreaterThan(order.from);
    expect(listening.textContent).not.toContain(KEEN_EAR_WORDS);
    expect(listening.textContent).not.toContain(GM_ROLLS);
  });

  // Purpose: with the class's chance equal to Listening's own, Listening shows its own chance and no line, and Keen ear
  // still has no row.
  it('on a tie, shows Listening’s own chance and no line', async () => {
    oneRowWorld({ ear: 1 });
    const user = await openSkills();
    expect(await bookRows(user)).toEqual(['Listening 17% or lower', 'Work locks 33% or lower']);
    expect((await openListening(user)).textContent).not.toContain('From your class');
  });

  // Purpose: a class value in words the app can't read as a chance can't be compared: both rows show, as before (plf-2).
  it('shows both rows when the class’s value cannot be compared', async () => {
    oneRowWorld({ ear: 'as keen as a heron' });
    const user = await openSkills();
    expect(await bookRows(user)).toEqual(['Listening 17% or lower', 'Keen ear as keen as a heron', 'Work locks 33% or lower']);
  });

  // Purpose: a class skill the GM rolls makes the kept row a GM roll (plf-3).
  it('makes Listening a GM roll when the class skill is one', async () => {
    oneRowWorld({ ear: 3, gmRolls: ['EAR'] });
    const user = await openSkills();
    expect((await openListening(user)).textContent).toContain(GM_ROLLS);
  });

  // Purpose: the chance in the line is in the class's own style, as its row read, even when Listening's is in another
  // (pfb-1): 50 on the class's percentage die is 3-in-6 on Listening's d6.
  it('writes the class skill’s chance in the class’s own style', async () => {
    oneRowWorld({ ear: 50, die: '%' });
    const user = await openSkills();
    expect(await bookRows(user)).toEqual(['Listening 50% or lower', 'Work locks 2% or lower']);
    expect(lineOf(await openListening(user), 'From your class')).toBe('From your class Keen ear, 50%.');
  });
});

describe('the hidden class skill’s Expertise on the kept row (pfb-4; page 29, frame X6)', () => {
  // Purpose: with the class's points in force and 2 points on Keen ear, Listening's page reads "From your class", then
  // the Expertise line, then the source; the player sees no Move points. The Expertise line ends with a full stop,
  // "…at best 4-in-6." (sitting C, C4).
  it('carries "From your class", then Keen ear’s Expertise line, then the source; no Move points for the player', async () => {
    oneRowWorld({ ear: 1, points: { EAR: 2 } });
    const user = await openSkills();
    expect(await bookRows(user)).toEqual(['Listening 50% or lower', 'Work locks 17% or lower']);
    const listening = await openListening(user);
    expect(lineOf(listening, 'From your class')).toBe('From your class Keen ear, 3-in-6.');
    expect(lineOf(listening, 'Expertise')).toBe('Expertise 2 points. Every skill starts at 1-in-6; at best 4-in-6.');
    const order = pageOrder(listening);
    expect(order.expertise).toBeGreaterThan(order.from);
    expect(order.source).toBeGreaterThan(order.expertise);
    expect(book().queryByRole('button', { name: 'Move points' })).toBeNull();
  });

  // Purpose: with no points on Keen ear (a tie with Listening's own), the Expertise line stands without "From your class".
  it('on a tie, has the Expertise line alone, "No points."', async () => {
    oneRowWorld({ ear: 1, points: { WL: 2 } });
    const user = await openSkills();
    const listening = await openListening(user);
    expect(listening.textContent).not.toContain('From your class');
    expect(lineOf(listening, 'Expertise')).toBe('Expertise No points. Every skill starts at 1-in-6; at best 4-in-6.');
  });

  // Purpose: without the class's points, the kept row's page has no Expertise line.
  it('has no Expertise line when the class has no points', async () => {
    oneRowWorld({ ear: 3 });
    const user = await openSkills();
    expect((await openListening(user)).textContent).not.toContain('Expertise');
  });

  // Purpose: the GM sees Move points at the foot on the kept row, and it opens the Expertise step, which lists Keen ear
  // by its own name.
  it('gives the GM Move points, opening the step that lists Keen ear', async () => {
    const { gm, campaign, wren } = oneRowWorld({ ear: 1, points: { EAR: 2 } });
    world.signInAs(gm);
    const asGm: CurrentUser = { id: gm, roles: { [campaign]: 'gm' } };
    render(<CharacterSheet db={world.db} user={asGm} characterId={wren} />);
    const user = userEvent.setup();
    const skills = await screen.findByRole('region', { name: 'Skills' }, { timeout: 4000 });
    await user.click(within(skills).getByRole('button', { name: /^Listening/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Listening' });
    const buttons = [...dialog.querySelectorAll('button')].map((b) => b.textContent);
    expect(buttons.at(-1)).toBe('Move points');
    await user.click(within(dialog).getByRole('button', { name: 'Move points' }));
    const step = await screen.findByRole('dialog', { name: 'Expertise' });
    expect(within(step).getByText('Keen ear')).toBeTruthy();
  });
});
