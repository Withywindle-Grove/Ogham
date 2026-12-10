// @vitest-environment jsdom
// "Not in this campaign" in a campaign's Setting rules (ticket #447, sp-12; mockup december/60, frame 60-5, approved
// 2026-12-03). The Reed Zine's toolkit article Marsh creatures is not allowed; Fen herbs is. Invented entries only.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CampaignPack } from '../modules/library/campaignPacks.ts';
import type { EntryKind } from '../modules/library/packFile.ts';
import type { Db } from '../core/supabase.ts';
import type { OpenCampaign } from './Campaigns.tsx';
import { CampaignRules, RulesBrowser } from './RulesBrowser.tsx';

// The rows a campaign loads, handed in by the db the test passes (ap4-1): the screen's own load is stood in for, and
// what it does with the rows is the screen's.
vi.mock('./campaignSetting.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./campaignSetting.ts')>();
  return {
    ...actual,
    loadCampaignPacksAndEntries: (db: Db, ...rest: [string | null, string]) =>
      'rows' in (db as object) ? Promise.resolve((db as unknown as { rows: unknown }).rows) : actual.loadCampaignPacksAndEntries(db, ...rest),
  };
});

afterEach(cleanup);

const link = { campaignId: 'camp', version: '1', optionChoices: {}, campaignHomebrew: false, overrides: {} };
const fen: CampaignPack = { ...link, id: 'link-fen', packId: 'fen', name: 'Fen Rules', shortName: 'Fen Rules', kind: 'setting', priority: 1 };
const zine: CampaignPack = {
  ...link,
  id: 'link-zine',
  packId: 'zine',
  name: 'The Reed Zine',
  shortName: 'Reed Zine',
  kind: 'homebrew',
  priority: 2,
  optionChoices: { '$part:herbs': 'on' },
  parts: [
    { id: 'marsh', name: 'Marsh creatures', kind: 'toolkit' },
    { id: 'herbs', name: 'Fen herbs', kind: 'toolkit' },
  ],
  groups: [{ id: 'kin', name: 'Kin-classes', mode: 'pickMany', of: 'classes' }],
};
const stack = [zine, fen];
const entry = (packId: string, kind: EntryKind, packEntryId: string, name: string, data: Record<string, unknown> = {}) => ({ packId, kind, packEntryId, name, data: { id: packEntryId, name, ...data } });
const entries = [
  entry('fen', 'spell', 'glimmer', 'Glimmer', { learnedWith: 'mire-call' }),
  entry('zine', 'spell', 'mire-call', 'Mire call', { part: 'marsh' }),
  entry('zine', 'spell', 'herb-ward', 'Herb ward', { part: 'herbs' }),
  entry('zine', 'item', 'bog-hook', 'Bog hook', { part: 'marsh' }),
  entry('zine', 'class', 'mire-dancer', 'Mire-dancer', { group: 'kin' }),
];
const rows = () => [...document.querySelectorAll('.rules-browser__entry')].map((r) => [...r.querySelectorAll('span')].map((s) => s.textContent).join(' / '));
const groups = () => [...document.querySelectorAll('summary')].map((s) => s.textContent);

describe('the GM', () => {
  // Purpose: only an entry of an article the campaign doesn't allow says so, after its source; one allowed, one in no
  // article and one a pick list leaves out read as before, and search finds the marked one.
  it('reads every entry, those of an article not allowed marked after their source', async () => {
    render(<RulesBrowser gm stack={stack} entries={entries} />);
    expect(rows()).toEqual([
      'Mire-dancer / From The Reed Zine',
      'Bog hook / From The Reed Zine. Not in this campaign',
      'Glimmer / From Fen Rules',
      'Herb ward / From The Reed Zine',
      'Mire call / From The Reed Zine. Not in this campaign',
    ]);
    await userEvent.type(screen.getByRole('searchbox'), 'mire call');
    expect(rows()).toHaveLength(1);
  });

  // Purpose: the marked entry's page says which article it comes with; an entry in play says nothing.
  it('is told on the entry which article it comes with', async () => {
    render(<RulesBrowser gm stack={stack} entries={entries} />);
    await userEvent.click(screen.getByRole('button', { name: /^Mire call/ }));
    expect(screen.getByText('Not in this campaign. It comes with Marsh creatures, which is not allowed.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '‹ Back to the list' }));
    await userEvent.click(screen.getByRole('button', { name: /^Herb ward/ }));
    expect(screen.queryByText(/Not in this campaign/)).toBeNull();
  });

  // Purpose: with one pack attached there is no source to say, so the row carries the mark alone.
  it('with one pack, reads the mark alone', () => {
    render(<RulesBrowser gm stack={[zine]} entries={entries.filter((e) => e.packId === 'zine')} />);
    expect(rows()).toContain('Bog hook / Not in this campaign');
  });

  // Purpose: a copy the campaign doesn't allow never shows as the one used while another pack's copy is in play, though
  // its pack is higher in the stack; it can still be read, marked, and "Use this version" says why it can't be used.
  it('sees the copy in play as the one used, and can still read the one not allowed', async () => {
    const onPrefer = vi.fn(() => Promise.resolve(null));
    render(<RulesBrowser gm stack={stack} entries={[...entries, entry('fen', 'item', 'bog-hook', 'Bog hook')]} onPrefer={onPrefer} />);
    expect(rows()).toContain('Bog hook / From Fen Rules');
    await userEvent.click(screen.getByRole('button', { name: /^Bog hook/ }));
    expect(screen.getByText('Also in The Reed Zine.')).toBeTruthy();
    expect(screen.queryByText(/Not in this campaign/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'See The Reed Zine version' }));
    expect(screen.getByText(/^Not in this campaign\. It comes with Marsh creatures/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Use this version' }));
    expect(within(screen.getByRole('dialog', { name: 'Not in this campaign' })).getByText('It comes with Marsh creatures, which is not allowed.')).toBeTruthy();
    expect(onPrefer).not.toHaveBeenCalled();
  });
});

describe('a player', () => {
  // Purpose: a player's list, counts and search have no entry of an article not allowed, and a kind left with none has
  // no group; another entry that names one still reads its name in words, not its id.
  it("doesn't have the entries of an article not allowed", async () => {
    render(<RulesBrowser gm={false} stack={stack} entries={entries} />);
    expect(groups()).toEqual(['Classes: 1', 'Spells: 2']);
    expect(rows().join()).not.toMatch(/Mire call|Bog hook|Not in this campaign/);
    await userEvent.type(screen.getByRole('searchbox'), 'mire call');
    expect(screen.getByText('Nothing called “mire call”.')).toBeTruthy();
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.click(screen.getByRole('button', { name: /^Glimmer/ }));
    expect(screen.getByRole('article', { name: 'Glimmer' }).textContent).toContain('Mire call');
    expect(screen.queryByRole('button', { name: /Mire call/ })).toBeNull();
  });

  // Purpose: where another pack's copy is in play, the player reads that copy, with no way to the one not allowed.
  it("reads another pack's copy in play, and no other version", async () => {
    render(<RulesBrowser gm={false} stack={stack} entries={[...entries, entry('fen', 'item', 'bog-hook', 'Bog hook')]} />);
    await userEvent.click(screen.getByRole('button', { name: /^Bog hook/ }));
    expect(screen.queryByRole('group', { name: 'Other versions' })).toBeNull();
  });

  // Purpose: with every entry left out, the screen says there is nothing to look through, as for an empty campaign.
  it('with nothing left, is told there is nothing to look through', () => {
    render(<RulesBrowser gm={false} stack={stack} entries={[entry('zine', 'item', 'bog-hook', 'Bog hook', { part: 'marsh' })]} />);
    expect(screen.getByText(/There's nothing to look through/)).toBeTruthy();
  });
});

describe('the rules browser in a campaign (ap4-1)', () => {
  // Purpose: a campaign's Setting rules list only what is in play, for the GM too: no entry from an article the
  // campaign doesn't allow (Mire call, Bog hook) and no pick-list member it didn't pick (Mire-dancer).
  it('lists no entry from a part the campaign switched off', async () => {
    const gm: OpenCampaign = { id: 'camp', name: 'The Ash Barrows', role: 'gm', line: null };
    const loaded = { packs: stack, entries };
    render(<CampaignRules db={{ rows: loaded } as unknown as Db} campaign={gm} backLabel="Back" onBack={() => undefined} />);
    await screen.findByRole('searchbox');
    expect(rows()).toEqual(['Glimmer / From Fen Rules', 'Herb ward / From The Reed Zine']);
    expect(document.body.textContent).not.toContain('Not in this campaign');
  });
});

// Purpose: the account's own library and set-up browse one pack with no campaign: nothing is marked or left out there.
it('marks nothing outside a campaign', () => {
  render(<RulesBrowser gm pack={{ name: 'The Reed Zine', extraMeta: {} }} entries={entries.filter((e) => e.packId === 'zine')} />);
  expect(rows()).toHaveLength(4);
  expect(document.body.textContent).not.toContain('Not in this campaign');
});
