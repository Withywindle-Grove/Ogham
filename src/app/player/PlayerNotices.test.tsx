// @vitest-environment jsdom
// Row C1 of plans/test-feedback-2026-11-19.md (tfn-1, tfn-2; mockup page M1, frames M1a to M1e, approved 2026-11-19
// with fixes): the Player tab's notices box and its sheet. Invented names only. Purposes:
//   The box gives its count in words ("No notices", "1 notice", "3 notices", "99+ notices"), never a badge.
//   What asks for an act comes first; the rest keep their order.
//   "No light" with something to light carries its one-tap light as the sheet's accent; with nothing, its words alone.
//   The sheet shows one notice at a time: "1 of 3" over it, Next and Back at its foot; one notice has neither; the last
//   has no Next and the first no Back; a notice with no button of its own has only the ✕. Back and Next together are
//   one button group (la-4; #1121), Back with its arrow; a tap on Next that brings Back in leaves the focus on Next.
//   The box with nothing is quiet (no glow) and still opens, on "Nothing new."; with something it glows (and its words
//   say how many, so the glow is never the only sign).
//   With its open state held above it, the box drawn afresh (a turned tablet moves its place) keeps its sheet open.
//   When the last notice is dealt with, the sheet closes by itself and the box goes quiet.
//   On the new Player tab (#1833; 99-Q2) the banner stands for the box, on a phone too: a change waiting for the GM is
//   behind it, not in the columns; Take back takes it out.
//   Hidden data stays hidden: another player's waiting change is never counted or shown behind this player's banner.
//   "Opening…" and the offline line stay on the tab and are never in the banner or its sheet.
//   The To finish card's steps, read once for the card and the box (`finishSteps`): none, a put-off step, never a patron.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import type { CurrentUser } from '../../core/commands.ts';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { Icon } from '../../ui/icons.tsx';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { finishSteps } from '../FinishCreation.tsx';
import { LEVEL_NOTICE_KEY, NoticesSheet, type Notice } from './NoticesSheet.tsx';
import { lightQuickWords } from '../../modules/expedition/darkness.ts';
import { noLightNotice, NoticeStrip, noticesBoxOf, noticesWords, orderNotices, PlayerNotices, quickNotices, type NoticesHeld } from './PlayerNotices.tsx';

const offline = vi.hoisted(() => ({ asOf: null as string | null }));
vi.mock('../campaignSetting.ts', async () => {
  const actual = await vi.importActual<typeof import('../campaignSetting.ts')>('../campaignSetting.ts');
  return {
    ...actual,
    loadCampaignSetting: async (...args: Parameters<typeof actual.loadCampaignSetting>) => {
      const found = await actual.loadCampaignSetting(...args);
      return found && offline.asOf ? { ...found, asOf: offline.asOf } : found;
    },
  };
});

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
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
  offline.asOf = null;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
const note = (key: string, more: Partial<Notice> = {}): Notice => ({ key, title: `Notice ${key}`, ...more });

describe("the notices box's words and order", () => {
  it('says the count in words, past 99 as "99+ notices"', () => {
    expect([0, 1, 3, 99, 100, 999].map(noticesWords)).toEqual(['No notices', '1 notice', '3 notices', '99 notices', '99+ notices', '99+ notices']);
  });

  it('puts what asks for an act first and keeps the rest in their order', () => {
    const order = orderNotices([note('a'), note('b', { act: true }), note('c'), note('d', { act: true })]).map((n) => n.key);
    expect(order).toEqual(['b', 'd', 'a', 'c']);
  });

  it('"No light" carries its light as the accent; with nothing to light, its words alone', () => {
    const lit = noLightNotice({ option: { id: 'rush' } as never, words: 'Light a rushlight (4 left)', lightIt: () => undefined });
    expect(lit).toMatchObject({ title: 'No light', act: true, sign: 'warning' });
    render(<>{lit.action}</>);
    expect(screen.getByRole('button', { name: 'Light a rushlight (4 left)' }).className).toBe('button-primary');
    expect(noLightNotice({ option: null, words: null, lightIt: () => undefined })).toEqual({ key: 'no-light', sign: 'warning', title: 'No light', body: 'Nothing to light in your pack.' });
  });
});

// FX2-4 (#745; fx2-9, B4, B14; page 72, frames 72-A1, A3, A3b, P1, approved 2026-12-07). Seam 1, the box's choice.
describe("the notices box's choice (fx2-9)", () => {
  const torch = { words: 'Light a torch', heard: 'Light a torch, 3 left', run: () => undefined };

  it('with no notice, says "No notices", and is heard saying there is nothing new', () => {
    expect(noticesBoxOf([])).toEqual({ kind: 'none', words: 'No notices', heard: 'No notices, nothing new' });
  });

  it('with one notice that has an action, says the notice and its action, "No light, Light a torch", and is heard with the count', () => {
    const box = noticesBoxOf([note('no-light', { title: 'No light', quick: torch })]);
    expect(box).toMatchObject({ kind: 'do', words: 'No light', action: 'Light a torch', heard: 'No light. Light a torch, 3 left' });
    expect(box.kind === 'do' && box.run).toBe(torch.run);
  });

  it("with one notice that has no action, says the notice's own words, and a tap opens the sheet (B4)", () => {
    expect(noticesBoxOf([note('weather', { title: 'Weather: no season set yet.' })])).toEqual({
      kind: 'say',
      words: 'Weather: no season set yet.',
      heard: 'Weather: no season set yet., open it',
    });
    // A notice drawn with a picture in its title says its plain words, where it gives them; else the count, as built.
    expect(noticesBoxOf([note('w', { title: <b>Weather due</b>, said: 'Weather due: roll d6' })])).toMatchObject({ kind: 'say', words: 'Weather due: roll d6' });
    expect(noticesBoxOf([note('w', { title: <b>Weather due</b> })])).toMatchObject({ kind: 'say', words: '1 notice' });
  });

  it('with two or more, says the count, and a tap opens the sheet, even when one of them has an action', () => {
    expect(noticesBoxOf([note('a', { quick: torch }), note('b')])).toEqual({ kind: 'count', words: '2 notices', heard: '2 notices, open them' });
  });

  it('"No light" with something to light carries the one-tap light the box does; with nothing to light, none', () => {
    const lightIt = vi.fn();
    const lit = noLightNotice({ option: { id: 'torch' } as never, words: 'Light a torch (3 left)', quick: { words: 'Light a torch', heard: 'Light a torch, 3 left' }, lightIt });
    expect(lit.quick).toMatchObject({ words: 'Light a torch', heard: 'Light a torch, 3 left' });
    lit.quick!.run();
    expect(lightIt).toHaveBeenCalledOnce();
    expect(noLightNotice({ option: null, words: null, lightIt }).quick).toBeUndefined();
  });

  it("the light's words for the box: its name with its article, and the count heard", () => {
    const option = { line: { name: 'Pine torch', qty: 3 }, type: { name: 'Torch' } } as never;
    expect(lightQuickWords(option)).toEqual({ words: 'Light a torch', heard: 'Light a torch, 3 left' });
    expect(lightQuickWords(null)).toBeNull();
  });
});

describe('the box does what it says (fx2-9, B4, B14)', () => {
  const user: CurrentUser = { id: 'person-1', roles: {} };

  it('with one notice that has an action: one tap runs it, and no sheet opens', async () => {
    const tap = userEvent.setup();
    const run = vi.fn();
    render(<PlayerNotices db={world.db} user={user} notices={[note('no-light', { title: 'No light', sign: 'warning', act: true, quick: { words: 'Light a torch', heard: 'Light a torch, 3 left', run } })]} sheetNotices={[]} characterId="actor-1" campaignId="campaign-1" />);
    const box = screen.getByRole('button', { name: 'No light. Light a torch, 3 left' });
    expect(box.textContent).toBe('No light, Light a torch');
    expect(box.className).toMatch(/notices-box--lit/);
    expect(box.getAttribute('aria-haspopup')).toBeNull();
    await tap.click(box);
    expect(run).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog', { name: 'Notices' })).toBeNull();
  });

  it("with one notice that has no action: the box says its words, and a tap opens the sheet on it (B4)", async () => {
    const tap = userEvent.setup();
    render(<PlayerNotices db={world.db} user={user} notices={[note('a', { title: 'Weather: no season set yet.' })]} sheetNotices={[]} characterId="actor-1" campaignId="campaign-1" />);
    const box = screen.getByRole('button', { name: 'Weather: no season set yet., open it' });
    expect(box.textContent).toBe('Weather: no season set yet.');
    await tap.click(box);
    expect(within(screen.getByRole('dialog', { name: 'Notices' })).getByText('Weather: no season set yet.')).toBeTruthy();
  });
});

describe('the notices sheet, one at a time', () => {
  it('with one notice: no count line, no Back and no Next; a notice with no button has only the ✕', () => {
    render(<NoticesSheet notices={[note('a', { body: 'Under it.' })]} onClose={() => undefined} />);
    const sheet = within(screen.getByRole('dialog', { name: 'Notices' }));
    expect(sheet.getByText('Notice a')).toBeTruthy();
    expect(sheet.getByText('Under it.')).toBeTruthy();
    expect(sheet.queryByText(/of 1/)).toBeNull();
    expect(sheet.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Close']);
  });

  it('with three: "1 of 3", Next to the second and third, Back again; the first has no Back, the last no Next', async () => {
    const user = userEvent.setup();
    render(<NoticesSheet notices={[note('a'), note('b'), note('c')]} onClose={() => undefined} />);
    const sheet = within(screen.getByRole('dialog', { name: 'Notices' }));
    expect(sheet.getByText('1 of 3')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Back' })).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Next' }));
    expect(sheet.getByText('2 of 3')).toBeTruthy();
    expect(sheet.getByText('Notice b')).toBeTruthy();
    // Back joining the group does not redraw Next: the focus stays on it, so a second tap needs no aiming (#1121).
    expect(document.activeElement).toBe(sheet.getByRole('button', { name: 'Next' }));
    // la-4 (79-4 G2; #1121): Back and Next are one button group inside the foot's own box, Back first, with its arrow.
    const group = sheet.getByRole('button', { name: 'Next' }).closest('.notices__foot > .button-group');
    expect([...(group?.querySelectorAll('button') ?? [])].map((b) => b.textContent)).toEqual(['Back', 'Next']);
    expect(sheet.getByRole('button', { name: 'Back' }).querySelector('svg')).toBeTruthy();
    // #1133 C-29 (Francis, 2026-12-19): Next carries the chevron at the left of its word.
    const chevron = render(<Icon name="chevron" size={20} />).container.querySelector('svg')!.innerHTML;
    expect(sheet.getByRole('button', { name: 'Next' }).firstElementChild!.innerHTML).toBe(chevron);
    await user.click(sheet.getByRole('button', { name: 'Next' }));
    expect(sheet.getByText('Notice c')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Next' })).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Back' }));
    expect(sheet.getByText('2 of 3')).toBeTruthy();
  });

  it('with nothing: "Nothing new."', () => {
    render(<NoticesSheet notices={[]} onClose={() => undefined} />);
    expect(within(screen.getByRole('dialog', { name: 'Notices' })).getByText('Nothing new.')).toBeTruthy();
  });

  it('closes by itself when the last notice is dealt with', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    function Holder() {
      const [notices, setNotices] = useState<Notice[]>([note('a', { action: <button onClick={() => setNotices([])}>Deal with it</button> })]);
      return <NoticesSheet notices={notices} onClose={onClose} />;
    }
    render(<Holder />);
    await user.click(screen.getByRole('button', { name: 'Deal with it' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the box', () => {
  const user: CurrentUser = { id: 'person-1', roles: {} };

  it('with nothing: quiet, "No notices", and a tap opens "Nothing new."', async () => {
    const tap = userEvent.setup();
    render(<PlayerNotices db={world.db} user={user} notices={[]} sheetNotices={[]} characterId="actor-1" campaignId="campaign-1" />);
    const box = screen.getByRole('button', { name: 'No notices, nothing new' });
    expect(box.textContent).toBe('No notices');
    expect(box.className).not.toMatch(/notices-box--lit/);
    await tap.click(box);
    expect(within(screen.getByRole('dialog', { name: 'Notices' })).getByText('Nothing new.')).toBeTruthy();
  });

  it('drawn afresh with its open state held above (a turned tablet), keeps its sheet open', async () => {
    const tap = userEvent.setup();
    let turn: () => void = () => undefined;
    function Holder() {
      const [open, setOpen] = useState(false);
      const [turned, setTurned] = useState(false);
      turn = () => setTurned(true);
      const held: NoticesHeld = { open, setOpen, roll: null, setRoll: () => undefined };
      return <PlayerNotices key={turned ? 'upright' : 'sideways'} db={world.db} user={user} notices={[note('a')]} sheetNotices={[]} characterId="actor-1" campaignId="campaign-1" held={held} />;
    }
    render(<Holder />);
    await tap.click(screen.getByRole('button', { name: 'Notice a, open it' }));
    expect(screen.getByRole('dialog', { name: 'Notices' })).toBeTruthy();
    act(() => turn());
    expect(within(screen.getByRole('dialog', { name: 'Notices' })).getByText('Notice a')).toBeTruthy();
  });

  it('with something: it glows, and its words say how many', () => {
    render(<PlayerNotices db={world.db} user={user} notices={[note('a')]} sheetNotices={[note('b'), note('c')]} characterId="actor-1" campaignId="campaign-1" />);
    const box = screen.getByRole('button', { name: '3 notices, open them' });
    expect(box.textContent).toBe('3 notices');
    expect(box.className).toMatch(/notices-box--lit/);
  });
});

/** Brannoch with a change to Muscle waiting for the GM (the layout page's ?p1=bare). */
async function brannoch({ another = false, whileOpening }: { another?: boolean; whileOpening?: () => void } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack, head: 'bare' });
  if (another) {
    // Another player's character in the same campaign, with a change of its own waiting and one refused.
    const ida = world.addPerson('ida@lantern.example', 'Ida');
    const campaign = world.tables.campaigns.find((c) => c.name === P1_CAMPAIGN)!.id as string;
    const reed = world.addCharacter(campaign, 'Reed', { ownerId: ida, approval: 'approved' });
    world.addMember(campaign, ida, 'player', reed);
    for (const [id, status] of [['change-reed-wits', 'waiting'], ['change-reed-lore', 'refused']] as const) {
      world.tables.sheet_changes.push({
        id, campaign_id: campaign, actor_id: reed, requester_id: ida, field: 'WIT', label: 'Wit', from_value: 10, to_value: 11,
        status, reason: status === 'refused' ? 'Not yet.' : null, answered_at: null, created_at: '2026-11-15T09:00:00Z', version: 1, undone: false,
      } as never);
    }
  }
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  // Watches the screen from the campaign's tap to the opened tab (the first open's "Opening…" comes and goes in it).
  const watch = whileOpening && new MutationObserver(whileOpening);
  watch?.observe(document.body, { childList: true, subtree: true, characterData: true });
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  watch?.disconnect();
  return { user };
}

/** A window this many pixels wide: matchMedia answers min-width and max-width queries for it. */
function windowOf(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = (!min || width >= Number(min[1])) && (!max || width <= Number(max[1])) && Boolean(min || max);
    return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
}

describe('the head’s strip (mpd-8)', () => {
  // Purpose: a notice with a one-tap action is a strip of its words and the action's, heard whole, and one tap runs it;
  // only such notices make strips.
  it('says the notice and its action, is heard with what is left, and runs the action on a tap', async () => {
    const run = vi.fn();
    const notice = note('no-light', { title: 'No light', sign: 'warning', quick: { words: 'Light a torch', heard: 'Light a torch, 3 left', run } });
    render(<NoticeStrip notice={notice as Parameters<typeof NoticeStrip>[0]['notice']} />);
    const strip = screen.getByRole('button', { name: 'No light. Light a torch, 3 left' });
    expect(strip.textContent).toBe('No light, Light a torch');
    await userEvent.setup().click(strip);
    expect(run).toHaveBeenCalledTimes(1);
    expect(quickNotices([notice, note('weather')]).map((n) => n.key)).toEqual(['no-light']);
  });
});

describe('the Menu bar’s Notices on a tablet (mpd-3)', () => {
  // Purpose: on a tablet there is no box; the bar's Notices counts the notices in words and opens the same sheet.
  it('counts a change waiting for the GM, opens the sheet, and counts nothing once it is taken back', async () => {
    const { user } = await brannoch();
    expect(document.querySelector('.notices-box')).toBeNull();
    const bar = within(document.querySelector('.top-row--menu-bar') as HTMLElement);
    await user.click(await bar.findByRole('button', { name: 'Notices, 1 new' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Notices' }));
    await user.click(sheet.getByRole('button', { name: 'Take back Muscle 15 → 16' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notices' })).toBeNull());
    expect(await bar.findByRole('button', { name: 'Notices' })).toBeTruthy();
  });

  // Purpose: when the kept Player tab lets its notices go (a tablet turned while Pack shows), the bar keeps the last
  // count it was told, so the badge does not vanish until Player opens again (PR 1182 delta review, nit).
  it('keeps the last count when the Player tab’s notices go away', () => {
    const onCount = vi.fn();
    const user: CurrentUser = { id: 'person-1', roles: {} };
    const { unmount } = render(
      <PlayerNotices db={world.db} user={user} notices={[note('a')]} sheetNotices={[note('b')]} characterId="actor-1" campaignId="campaign-1" bar={{ strip: null, onCount }} />,
    );
    expect(onCount).toHaveBeenLastCalledWith(2, 2);
    unmount();
    expect(onCount).toHaveBeenLastCalledWith(2, 2);
    expect(onCount).not.toHaveBeenCalledWith(0, 0);
  });

  // Purpose (#1689): the count for the Scene leaves the level's notice out, because the Scene has it as a tile; every
  // other notice stays in both counts.
  it('counts the notices besides the level’s apart, for the Scene', () => {
    const onCount = vi.fn();
    render(
      <PlayerNotices db={world.db} user={{ id: 'person-1', roles: {} }} notices={[note('a'), note(LEVEL_NOTICE_KEY)]} sheetNotices={[note('b')]} characterId="actor-1" campaignId="campaign-1" bar={{ strip: null, onCount }} />,
    );
    expect(onCount).toHaveBeenLastCalledWith(3, 2);
  });
});

// The new Player tab has the banner on a phone too (99-Q2), in place of the phone's box.
describe('the banner on the Player tab, on a phone', () => {
  beforeEach(() => windowOf(375));
  afterEach(() => {
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  /** The banner with one notice behind it; its name says how many. */
  const oneNew = () => screen.findByRole('button', { name: 'Notices, 1 new' });

  // Purpose: a waiting change is behind the banner, which counts it, and nowhere else on the page; Take back takes it out
  // and the banner counts nothing.
  it('holds a change waiting for the GM, not the columns; Take back takes it out and the banner goes quiet', async () => {
    const { user } = await brannoch();
    const banner = await oneNew();
    // Not in the columns (tfn-1), and there is no box.
    expect(screen.queryAllByText(/Waiting for your GM/)).toEqual([]);
    expect(document.querySelector('.notices-box')).toBeNull();
    await user.click(banner);
    const sheet = within(await screen.findByRole('dialog', { name: 'Notices' }));
    expect(sheet.getByText('Waiting for your GM: Muscle 15 → 16')).toBeTruthy();
    expect(sheet.getByText(/The sheet shows the old figure until it is approved\.$/)).toBeTruthy();
    await user.click(sheet.getByRole('button', { name: 'Take back Muscle 15 → 16' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notices' })).toBeNull());
    expect(await screen.findByRole('button', { name: 'Notices' })).toBeTruthy();
  });

  it("never shows another player's changes", async () => {
    const { user } = await brannoch({ another: true });
    // Reed's waiting and refused changes would make three: the banner counts Brannoch's one alone.
    await user.click(await oneNew());
    const sheet = within(await screen.findByRole('dialog', { name: 'Notices' }));
    expect(sheet.getByText('Waiting for your GM: Muscle 15 → 16')).toBeTruthy();
    // One notice, so no "1 of" line and no Next to step to another's.
    expect(sheet.queryByText(/^1 of/)).toBeNull();
    expect(sheet.queryByRole('button', { name: 'Next' })).toBeNull();
    expect(sheet.queryByText(/Wit 10 → 11/)).toBeNull();
    expect(sheet.queryByText(/Not yet\./)).toBeNull();
  });

  it('leaves "Opening…" and the offline line on the tab, never in the banner or its sheet', async () => {
    offline.asOf = '2026-11-16T10:00:00Z';
    // During the first open: every "Opening…" drawn, and any drawn inside the bar, which holds the banner.
    let opening = 0;
    let openingInBar = 0;
    const { user } = await brannoch({
      whileOpening: () => {
        const lines = screen.queryAllByText('Opening…');
        opening += lines.length;
        openingInBar += lines.filter((el) => el.closest('.top-row')).length;
      },
    });
    expect(opening).toBeGreaterThan(0);
    expect(openingInBar).toBe(0);
    const banner = await oneNew();
    expect(banner.closest('.top-row')).not.toBeNull();
    const words = `Setting rules as of ${new Date(offline.asOf).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, offline`;
    const line = screen.getByText(words);
    expect(line.closest('.top-row, [role="dialog"]')).toBeNull();
    await user.click(banner);
    const sheet = within(await screen.findByRole('dialog', { name: 'Notices' }));
    expect(sheet.queryByText(words)).toBeNull();
  });
});

describe("the To finish card's steps (finishSteps)", () => {
  const base = { classRef: null, raceRef: null, fieldDefs: [], setting: null, level: 1, weaponSkills: null };

  it('lists nothing when nothing is put off', () => {
    expect(finishSteps({ ...base, creation: null })).toEqual([]);
    expect(finishSteps({ ...base, creation: { toFinish: [] } })).toEqual([]);
  });

  it('lists a put-off step by its name, and never a patron', () => {
    expect(finishSteps({ ...base, creation: { toFinish: ['languages', 'patron'] } })).toEqual([{ id: 'languages', name: 'Languages' }]);
  });
});
