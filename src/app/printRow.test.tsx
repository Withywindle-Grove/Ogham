// @vitest-environment jsdom
// Print in the three ⋯ menus (PRS6 of docs/specs/print-sheets.md, #1980; the GM's Players page, #2578), on the stand-in
// database and the invented Low Marsh sheet, from the tap to the words on the paper. The drawing itself is left out (a
// canvas is the browser's: tests/layout/printRow.spec.ts): what a page would say is what the drawing was handed.
//   Purpose:
//   1. On the GM's Players page, Print stands after Edit in the ⋯ of each approved character's row, the GM's own too; a
//      player with no character, and one whose character was sent back, have none.
//   2. A player's own ⋯ ends with Print, under Edit and Your characters. In the GM's view of a character it is the last of
//      the screen's own rows, over the campaign's.
//   3. No sheet in the campaign's packs, no row, in any of the three.
//   4. The paper the GM prints, from either menu, has word for word what the player's own print has, and no trait that
//      the pack keeps for the GM (hard rule 5). The pop-up names the player to the GM; for the GM's own character, and for
//      the player, it names nobody.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilledPage } from '../modules/characters/filledPages.ts';
import { openTab } from '../testing/playerTabs.ts';
import { brannoch } from '../testing/printSheet/brannoch.ts';
import { GM_TRAIT as SECRET, lowMarshWorld, type LowMarshWorld } from '../testing/printSheet/lowMarshWorld.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { asItsPlayerReads, loadPrintReads } from './printedCharacter.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

/** The words of each page handed to the drawing since the last look. */
let drawn: string[][];
vi.mock('./drawFilledPages.ts', () => ({
  loadPrintedLetters: async () => {},
  letterMeasure: () => (text: string, size: number) => text.length * size * 0.5,
  drawFilledPage: async (page: FilledPage) => {
    drawn.push(page.words.map(({ text }) => text));
    return { jpeg: new Uint8Array([255, 216]), width: 10, height: 14, paper: page.paper };
  },
}));

const NAME = brannoch.name;

let low: LowMarshWorld;

beforeEach(async () => {
  drawn = [];
  forgetCampaignSetting();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  // The empty pages and the portrait, as a browser opens them.
  vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 14, close: () => undefined }));
  URL.createObjectURL = () => 'blob:page';
  URL.revokeObjectURL = () => undefined;
  low = await lowMarshWorld(brannoch, { 'low-marsh-front': new Blob(['front']), 'low-marsh-back': new Blob(['back']) });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type User = ReturnType<typeof userEvent.setup>;

/** The campaign's packs without a printed sheet. */
function withoutSheet() {
  for (const entry of low.world.tables.library_entries) {
    if (entry.kind !== 'fieldTemplate') continue;
    const data = { ...(entry.data as Record<string, unknown>) };
    delete data.printed;
    entry.data = data;
  }
}

/** The GM, on the Players page. */
async function asGm(): Promise<User> {
  low.world.signInAs(low.gm);
  const user = userEvent.setup();
  render(<Root db={low.world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Low Marsh/ }));
  await openTab(user, /^Players/);
  await screen.findByRole('button', { name: `More for ${NAME}` });
  return user;
}

/** Sam, on the Player tab. */
async function asSam(): Promise<User> {
  low.world.signInAs(low.sam);
  const user = userEvent.setup();
  render(<Root db={low.world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Low Marsh/ }));
  await screen.findByRole('button', { name: 'Character options' });
  return user;
}

const rows = () => within(document.querySelector<HTMLElement>('.more-menu__panel') ?? screen.getByRole('dialog')).getAllByRole('button').map((b) => b.textContent);
/** Opens this ⋯ and gives its rows' words; the campaign's rules have been read once they hold `until`. */
async function menu(user: User, name: string, until?: string) {
  await user.click(await screen.findByRole('button', { name }));
  if (until) await screen.findByRole('button', { name: until });
  return rows();
}

/** Taps Print in the open ⋯: the pop-up's line for the GM, and the words of the pages. */
async function print(user: User): Promise<{ line: string | null; pages: string[][] }> {
  drawn = [];
  await user.click(await screen.findByRole('button', { name: 'Print' }));
  const popUp = await screen.findByRole('dialog', { name: 'Print' });
  await waitFor(() => expect(within(popUp).getAllByRole('img').length).toBeGreaterThan(1));
  const line = within(popUp).queryByText(/^The sheet shows/)?.textContent ?? null;
  await user.click(within(popUp).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Print' })).toBeNull());
  return { line, pages: drawn };
}

describe('Print in the ⋯ menus', () => {
  it('stands after Edit in the row of each approved character on the Players page, and in no other row', async () => {
    const { campaignId } = low.character;
    const robin = low.world.addPerson('robin@lantern.example', 'Robin');
    low.world.addMember(campaignId, robin, 'player');
    low.world.addCharacter(campaignId, 'Moss', { ownerId: robin, approval: 'rejected' });
    low.world.addCharacter(campaignId, 'Ash');
    const user = await asGm();
    expect(await menu(user, `More for ${NAME}`, 'Print')).toEqual(['Edit', 'Print', 'Give to a player', 'Remove character', 'Remove player']);
    await user.keyboard('{Escape}');
    expect(await menu(user, 'More for Ash')).toEqual(['Edit', 'Print', 'Give to a player', 'Remove character']);
    await user.keyboard('{Escape}');
    expect(await menu(user, 'More for Jo')).toEqual(['Remove player']);
    await user.keyboard('{Escape}');
    expect(await menu(user, 'More for Moss')).toEqual(['Remove player']);
  });

  it('ends a player’s own ⋯, and the screen’s own rows of ⋯ in the GM’s view of a character', async () => {
    expect(await menu(await asSam(), 'Character options', 'Print')).toEqual(['Edit', 'Your characters', 'Print']);
    cleanup();
    const user = await asGm();
    await user.click(screen.getByRole('button', { name: `View ${NAME}’s sheet` }));
    const inView = await menu(user, 'Character options', 'Print');
    // The campaign's rows, which every screen has, come after it.
    expect(inView.slice(inView.indexOf('Print') - 1, inView.indexOf('Print') + 2)).toEqual(['Messages', 'Print', 'Parties']);
  });

  it('is in none of them when no pack of the campaign has a sheet', async () => {
    withoutSheet();
    // The scores show once the setting is read, as Print would.
    const sam = await asSam();
    await screen.findByRole('region', { name: 'Scores' });
    expect(await menu(sam, 'Character options')).toEqual(['Edit', 'Your characters']);
    cleanup();
    const user = await asGm();
    await user.click(screen.getByRole('button', { name: `View ${NAME}’s sheet` }));
    await screen.findByRole('region', { name: 'Scores' });
    expect(await menu(user, 'Character options')).not.toContain('Print');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: '‹ Players' }));
    expect(await menu(user, `More for ${NAME}`)).toEqual(['Edit', 'Give to a player', 'Remove character', 'Remove player']);
  });

  it('prints for the GM, from either menu, what the character’s player prints, and nothing the pack keeps for the GM', async () => {
    const sam = await asSam();
    await menu(sam, 'Character options', 'Print');
    const players = await print(sam);
    expect(players.line).toBeNull();
    expect(players.pages.flat().join(' ')).toContain(NAME);
    cleanup();
    forgetCampaignSetting();

    const gm = await asGm();
    // The GM's own read holds the secret trait, so the pages are equal because it is left out, not because it is not there.
    const reads = (await loadPrintReads(low.world.db, low.gm, low.character.id))!;
    expect(JSON.stringify(reads.rules.entries)).toContain(SECRET);
    expect(JSON.stringify(asItsPlayerReads(reads))).not.toContain(SECRET);
    await menu(gm, `More for ${NAME}`, 'Print');
    const fromRow = await print(gm);
    await gm.click(screen.getByRole('button', { name: `View ${NAME}’s sheet` }));
    await menu(gm, 'Character options', 'Print');
    const fromView = await print(gm);
    for (const { line, pages } of [fromRow, fromView]) {
      expect(line).toBe('The sheet shows what Sam knows.');
      expect(pages).toEqual(players.pages);
    }
    expect(players.pages.flat().join(' ')).not.toContain(SECRET);
  });

  it('names no player over the GM’s own character', async () => {
    low.world.addCharacter(low.character.campaignId, 'Ash');
    const user = await asGm();
    await menu(user, 'More for Ash', 'Print');
    expect((await print(user)).line).toBeNull();
  });
});
