// @vitest-environment jsdom
// A link to an item the party has not identified (#2071's second review; hard rule 5; 07 Links). The database sends a
// player such an item under its own id, but as its face: its look for a name, and none of its name, words or powers
// (private.item_face_data). A link that opened it would say which strange thing the named one is. So the link is its
// label, on every screen that opens links. Invented setting only (hard rule 2).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { linkParts, linksIn, plainLinks } from '../modules/library/linkMarks.ts';
import { LinkedNote } from './LinkedNote.tsx';
import { linkDetailsOf } from './placeLinesAtHand.ts';
import { RulesBrowser } from './RulesBrowser.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => cleanup());

const FEN: CampaignPack = { id: 'link-fen', campaignId: 'c', packId: 'fen', name: 'Fen rules', shortName: 'Fen', version: '1', kind: 'setting', optionChoices: {}, priority: 0, overrides: {}, campaignHomebrew: false };
const item = (packEntryId: string, name: string, data: Record<string, unknown>): CampaignEntry => ({ kind: 'item', packId: 'fen', packEntryId, name, data: { id: packEntryId, ...data } });

const candle = item('fen-candle', 'Fen candle', { name: 'Fen candle', category: 'light' });
/** The blade as the GM reads it, and a player once it is identified. */
const blade = item('heron-blade', 'Heron Blade', { name: 'Heron Blade', category: 'blade', weapon: { damage: 'd8', magicBonus: 1 }, description: 'Hums near herons.' });
/** The blade as a player reads it before that: with a look of its own, and with its category's word alone. */
const greyEdge = item('heron-blade', 'Grey edge', { category: 'blade', weapon: { damage: 'd8' }, appearsAs: 'Grey edge', noticed: 'Cold to the touch.' });
const plainFace = item('heron-blade', 'Blade', { category: 'blade', weapon: { damage: 'd8' } });

const NOTE = 'The wardens lost the [[item:heron-blade|Heron Blade]] and a [[item:fen-candle|fen candle]].';
const linksOver = (...entries: CampaignEntry[]) => linkDetailsOf({ packs: [FEN], entries });
const linkNames = () => screen.queryAllByRole('link').map((l) => l.textContent);

describe('a link to an item', () => {
  // Purpose: the fault itself, in a note. The unidentified blade is words, whichever face it has; the candle beside it still opens.
  it('is its label while the item is unidentified, and opens once it is not', () => {
    for (const face of [greyEdge, plainFace]) {
      render(<LinkedNote text={NOTE} home="fen" links={linksOver(candle, face)} />);
      expect(document.body.textContent).toContain('The wardens lost the Heron Blade and a fen candle.');
      expect(linkNames()).toEqual(['fen candle']);
      cleanup();
    }
    render(<LinkedNote text={NOTE} home="fen" links={linksOver(candle, blade)} />);
    expect(linkNames()).toEqual(['Heron Blade', 'fen candle']);
  });

  // Purpose: a link that names its pack takes the same way.
  it('is its label too when it names its pack', () => {
    const link = { kind: 'item', packId: 'fen', id: 'heron-blade', label: 'Heron Blade' };
    expect(linksOver(blade)(link, null)?.name).toBe('Heron Blade');
    expect(linksOver(greyEdge)(link, null)).toBeNull();
  });

  // Purpose: the same on the screen the review named: a player reads the candle's notes in the rules browser.
  it('is its label in a player’s rules browser', () => {
    const told = item('fen-candle', 'Fen candle', { name: 'Fen candle', category: 'light', notes: 'Burned beside the [[item:heron-blade|Heron Blade]], as the [[item:fen-lamp|fen lamp]] was.' });
    const lamp = item('fen-lamp', 'Fen lamp', { name: 'Fen lamp', category: 'light' });
    render(<RulesBrowser gm={false} entries={[told, lamp, greyEdge]} stack={[FEN]} />);
    fireEvent.click(screen.getByRole('button', { name: /^Fen candle/ }));
    expect(screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Burned beside the Heron Blade, as the fen lamp was.')).toBeTruthy();
    expect(linkNames()).toEqual(['fen lamp']);
  });
});

describe('a link mark inside another one’s label', () => {
  // Purpose: neither id shows: the inner mark is its label, inside the outer link's own.
  it('is its label there', () => {
    const nested = 'Ask [[npc:old-tom|the man of the [[place:black-weir|weir]] house]] first.';
    expect(plainLinks(nested)).toBe('Ask the man of the weir house first.');
    expect(linksIn(nested)).toEqual([{ kind: 'npc', packId: '', id: 'old-tom', label: 'the man of the weir house' }]);
    expect(linkParts(nested).map((p) => p.text)).toEqual(['Ask ', 'the man of the weir house', ' first.']);
  });

  // Purpose: a mark the pack never closed takes in no later one: the good links after it stay links.
  it('is a link of its own when the outer mark never closes', () => {
    const unclosed = 'See [[rule:tides|the tides. Then [[item:reed-lamp|a lamp]] and [[place:black-weir|the weir]].';
    expect(linksIn(unclosed).map((l) => l.label)).toEqual(['a lamp', 'the weir']);
    expect(plainLinks(unclosed)).toBe('See [[rule:tides|the tides. Then a lamp and the weir.');
  });
});
