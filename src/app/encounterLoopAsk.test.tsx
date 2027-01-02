// @vitest-environment jsdom
// The run asked for over a new card (EN5, Start encounter on a place; runAsk.tsx), against the stand-in database. In
// plain words: when the card is drawn before its loop is read (who they meet not yet known), the ask is kept, and the
// first sheet opens once the loop is read (review of #647, finding 4); and Resolve encounter closes with its card.
import { cleanup, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { MetCard } from '../modules/expedition/encounterPlay.ts';
import type { EncounterPiece } from '../modules/expedition/encounterSequence.ts';
import { FALLBACK_MODES, pointToPoint, readExploration, type Mode } from '../modules/expedition/modes.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { EncounterLoop } from './EncounterCardRun.tsx';
import { RunAskProvider, useAskRun } from './runAsk.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

// Where the party stands (EB3): the place chain the GM's device reads, set per test.
const where = vi.hoisted(() => ({ chain: [] as { packId: string; entryId: string; name: string; data: Record<string, unknown> }[] }));
vi.mock('../modules/expedition/placeRules.ts', async (actual) => ({
  ...(await actual<typeof import('../modules/expedition/placeRules.ts')>()),
  readPlaceRulesNow: () => Promise.resolve({ chain: where.chain, switches: [] }),
}));

let world: FakeWorld;
let campaign: string;
let user: CurrentUser;
beforeEach(() => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaign]: 'gm' } };
});
afterEach(() => cleanup());

const CARD: MetCard = {
  encounter: { id: 'waiting-shed', campaignId: 'c', expeditionId: null, checkResultId: null, placeId: 'place-shed', pieces: [{ npcId: 'mother-sedge' }], groupNumber: null, watch: null, state: 'waiting', createdAt: '2026-12-05T10:00:00Z', version: 1 },
  hit: null,
  placeName: '3. The Customs Shed',
};
const SEDGE: EncounterPiece = { kind: 'npc', id: 'mother-sedge', name: 'Mother Sedge', data: { shortName: 'Sedge' } };

/** The place page's ask, made once on mount, as Start encounter makes it. */
function Ask() {
  const ask = useAskRun();
  useEffect(() => ask(CARD.encounter.id), [ask]);
  return null;
}

function Loop({ pieces, card = CARD, gone = false, setting = null, mode = FALLBACK_MODES[0]!, refresh = 0, party = [] }: { pieces: EncounterPiece[]; card?: MetCard; gone?: boolean; setting?: CampaignSetting | null; mode?: Mode; refresh?: number; party?: string[] }) {
  return (
    <EncounterLoop
      db={world.db}
      user={user}
      campaignId={campaign}
      cards={gone ? [] : [card]}
      tables={new Map()}
      statBlock={() => null}
      setting={setting}
      mode={mode}
      settings={null}
      partyOf={() => party}
      metPieces={() => pieces}
      placeOf={() => null}
      onAddXp={async () => true}
      onEnd={async () => true}
      refresh={refresh}
    >
      {({ loopFor }) => (
        <button type="button" onClick={() => loopFor(card)?.onResolve()}>
          Resolve
        </button>
      )}
    </EncounterLoop>
  );
}

const page = (pieces: EncounterPiece[]) => (
  <ToastHost>
    <RunAskProvider>
      <Ask />
      <Loop pieces={pieces} />
    </RunAskProvider>
  </ToastHost>
);

describe('A run asked for over a new card', () => {
  // Purpose (finding 4): the card is drawn before who they meet is read; the ask waits, and the first sheet opens
  // once it is read, instead of the ask being dropped with no sheet and no word.
  it('keeps the ask until the loop is read, then opens the first sheet', async () => {
    const { rerender } = render(page([]));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(page([SEDGE]));
    expect(await screen.findByRole('dialog', { name: 'Surprise' })).toBeTruthy();
  });
});

describe("A step's source line (#935; frames 78-1 and 78-2)", () => {
  // Purpose: a pack that writes only the page of a step has its book named on the sheet, from the pack to the screen.
  it('names the book of a pack that writes a bare page', async () => {
    const setting = settingOfEntries([entryOf('rulesSet', { id: 'moor-rules', encounterSequence: [{ id: 's', kind: 'surprise', name: 'Surprise', text: 'Each side rolls.', source: 'p. 41' }] })], { packName: 'Fen Almanac' });
    render(
      <ToastHost>
        <RunAskProvider>
          <Ask />
          <Loop pieces={[SEDGE]} setting={setting} />
        </RunAskProvider>
      </ToastHost>,
    );
    const sheet = await screen.findByRole('dialog', { name: 'Surprise' });
    expect(within(sheet).getByText('From your setting’s rules: Fen Almanac, p. 41.')).toBeTruthy();
  });
});

describe('What the kindreds and classes of the encounter change (#2599)', () => {
  // Purpose: from the pack to the sheet: a kindred's and a class's bonuses, at the character's level, stand on the first
  // sheet; the number on initiative shows only in a setting that rolls for each character; one not in the encounter is not read.
  it.each([
    ['individual', ['Surprised on a 1 only, from Bog folk'], ['+2 from Lantern Warden']],
    ['side', ['Surprised on a 1 only, from Bog folk'], []],
  ])('reads them from the pack, in a setting that rolls initiative by %s', async (mode, onSurprise, onInitiative) => {
    const setting = settingOfEntries([
      entryOf('rulesSet', { id: 'moor-rules', initiative: { mode }, encounterSequence: [{ id: 's', kind: 'surprise', name: 'Surprise' }, { id: 'i', kind: 'initiative', name: 'Initiative' }] }),
      entryOf('race', { id: 'bog-folk', name: 'Bog folk', bonuses: [{ surprisedOn: 1 }] }),
      entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden', bonuses: [{ initiative: { byLevel: [{ level: 1, value: 1 }, { level: 3, value: 2 }] } }] }),
    ]);
    const [wren] = ['Wren', 'Ash'].map((name) => {
      const id = world.addCharacter(campaign, name);
      Object.assign(world.tables.actors.find((a) => a.id === id)!, { level: 3, race_ref: 'bog-folk', classes: [{ classRef: 'lantern-warden', level: 3 }] });
      return id;
    });
    world.tables.waiting_encounters.push({
      id: CARD.encounter.id, campaign_id: campaign, expedition_id: null, check_result_id: null, watch: null, state: 'waiting', started_at: null,
      dismissed_at: null, created_by: user.id, undone: false, version: 1, created_at: CARD.encounter.createdAt,
    });
    render(
      <ToastHost>
        <RunAskProvider>
          <Ask />
          <Loop pieces={[SEDGE]} setting={setting} party={[wren!]} />
        </RunAskProvider>
      </ToastHost>,
    );
    const said = (name: string) => [...screen.getByRole('dialog', { name }).querySelectorAll('.encounter-run__who')].map((line) => line.textContent);
    await screen.findByText('Modifier (Kindred or class)');
    expect(said('Surprise')).toEqual(onSurprise.map((words) => `WWren: ${words}`));
    screen.getByRole('button', { name: 'Party' }).click();
    await screen.findByRole('dialog', { name: 'Initiative' });
    expect(said('Initiative')).toEqual(onInitiative.map((words) => `WWren: ${words}`));
  });
});

describe('Characters that can’t be read (#2599, cs-55)', () => {
  // Purpose: a failed read of the characters is said on the sheet, never drawn as "no one has a bonus"; Try again reads
  // them, and the box stands in the error's place.
  it('says so, and Try again reads them', async () => {
    const setting = settingOfEntries([entryOf('race', { id: 'bog-folk', name: 'Bog folk', bonuses: [{ surprisedOn: 1 }] }), entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden' })]);
    const wren = world.addCharacter(campaign, 'Wren');
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { race_ref: 'bog-folk', classes: [{ classRef: 'lantern-warden', level: 1 }] });
    world.failTable('actors', 'Failed to fetch');
    render(
      <ToastHost>
        <RunAskProvider>
          <Ask />
          <Loop pieces={[SEDGE]} setting={setting} party={[wren]} />
        </RunAskProvider>
      </ToastHost>,
    );
    expect((await screen.findByRole('alert')).textContent).toMatch(/^Couldn't read the characters/);
    world.failTable('actors', null);
    screen.getByRole('button', { name: 'Try again' }).click();
    expect((await screen.findByText('Modifier (Kindred or class)')).parentElement!.textContent).toContain('Surprised on a 1 only, from Bog folk');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Resolve encounter over a card that goes away', () => {
  // Purpose (#1679): the encounter ended on another device closes Resolve here, and an Undo that brings the encounter
  // back does not open Resolve again by itself.
  it('closes with its card, and stays closed when the card comes back', async () => {
    const loop = (gone: boolean) => (
      <ToastHost>
        <Loop pieces={[SEDGE]} gone={gone} />
      </ToastHost>
    );
    const { rerender } = render(loop(false));
    screen.getByRole('button', { name: 'Resolve' }).click();
    expect(await screen.findByRole('dialog', { name: 'Resolve encounter' })).toBeTruthy();
    rerender(loop(true));
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(loop(false));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // Purpose: a later read of the XP already given that fails keeps what the first read found, so Resolve still offers Add.
  it('keeps the XP it read when a later read fails', async () => {
    const crab: EncounterPiece = { kind: 'creature', id: 'tide-crab', name: 'Tide crab', data: { xp: 35 } };
    const loop = (refresh: number) => (
      <ToastHost>
        <Loop pieces={[crab]} refresh={refresh} />
      </ToastHost>
    );
    const { rerender } = render(loop(0));
    screen.getByRole('button', { name: 'Resolve' }).click();
    const sheet = within(await screen.findByRole('dialog', { name: 'Resolve encounter' }));
    expect(await sheet.findByRole('button', { name: /^Add/ })).toBeTruthy();
    world.failTable('party_xp_lines', 'Failed to fetch');
    rerender(loop(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(sheet.queryByText(/^Couldn't load/)).toBeNull();
    expect(sheet.getByRole('button', { name: /^Add/ })).toBeTruthy();
  });
});

describe("The Distance sheet's unit from the way of exploring (SB1, EB3)", () => {
  // An invented setting: a turn-by-turn way in feet and a day-by-day way in yards, and one encounter step, the distance.
  const rules = {
    id: 'moor-rules',
    encounterSequence: [{ id: 'how-far', kind: 'distance', name: 'How far' }],
    exploration: {
      modes: [
        { id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, distanceUnit: 'feet', distanceRoll: '1d8 * 10' },
        { id: 'trudge', name: 'Trudging', step: { value: 1, unit: 'day' }, distanceUnit: 'yards', distanceRoll: '2d6 * 10' },
      ],
    },
  };
  const setting = settingOfEntries([entryOf('rulesSet', rules)]);
  const modes = readExploration([rules]).modes;
  const onTrip: MetCard = { ...CARD, encounter: { ...CARD.encounter, expeditionId: 'trip-1' } };
  const inArea = (mode: string) => [
    { packId: 'pack-moor', entryId: 'shed', name: 'The Customs Shed', data: { type: 'location', parentId: 'the-area' } },
    { packId: 'pack-moor', entryId: 'the-area', name: 'The Grey Moor', data: { type: 'area', mode } },
  ];
  const open = (mode: Mode = pointToPoint(modes), played = setting) =>
    render(
      <ToastHost>
        <RunAskProvider>
          <Ask />
          <Loop pieces={[SEDGE]} card={onTrip} setting={played} mode={mode} />
        </RunAskProvider>
      </ToastHost>,
    );

  // Purpose: a cellar (a `dungeon` Area) played point to point reads feet, its roll's average in the field; no new control.
  it('reads feet in a dungeon Area', async () => {
    where.chain = inArea('dungeon');
    open();
    const sheet = await screen.findByRole('dialog', { name: 'How far' });
    expect((within(sheet).getByRole('textbox', { name: 'Distance in feet' }) as HTMLInputElement).value).toBe('45');
    expect(within(sheet).queryByRole('radio')).toBeNull();
    expect(within(sheet).queryByRole('switch')).toBeNull();
  });

  // Purpose: a moor (any other Area) played point to point reads yards, the longer way's roll in the field.
  it('reads yards in any other Area', async () => {
    where.chain = inArea('pointToPoint');
    open();
    const sheet = await screen.findByRole('dialog', { name: 'How far' });
    expect((within(sheet).getByRole('textbox', { name: 'Distance in yards' }) as HTMLInputElement).value).toBe('70');
  });

  // Purpose: the place decides in a setting's own mode too (SB1): played by turns, a place the pack marks a dungeon reads
  // feet, and the same place without the mark, in a point-to-point Area, reads yards.
  it("follows the place's mark in a setting's own mode", async () => {
    where.chain = inArea('pointToPoint');
    where.chain[0]!.data.exploration = 'dungeon';
    open(modes[0]);
    const marked = await screen.findByRole('dialog', { name: 'How far' });
    expect(within(marked).getByRole('textbox', { name: 'Distance in feet' })).toBeTruthy();
    cleanup();
    where.chain = inArea('pointToPoint');
    open(modes[0]);
    const plain = await screen.findByRole('dialog', { name: 'How far' });
    expect(within(plain).getByRole('textbox', { name: 'Distance in yards' })).toBeTruthy();
  });

  // Purpose (#2049; Francis, 2026-12-23): a street of a settlement opens at the town way's distance, and a cellar there
  // that the pack marks a dungeon at the dungeon's.
  it('reads the town way in a settlement, and feet in a cellar there', async () => {
    const town = { id: 'town', name: 'About town', step: { value: 1, unit: 'partOfDay' }, distanceUnit: 'paces', distanceRoll: '1d4 * 5' };
    const withTown = settingOfEntries([entryOf('rulesSet', { ...rules, exploration: { modes: [...rules.exploration.modes, town] } })]);
    where.chain = inArea('settlement');
    open(undefined, withTown);
    const street = await screen.findByRole('dialog', { name: 'How far' });
    expect((within(street).getByRole('textbox', { name: 'Distance in paces' }) as HTMLInputElement).value).toBe('12');
    cleanup();
    where.chain = inArea('settlement');
    where.chain[0]!.data.exploration = 'dungeon';
    open(undefined, withTown);
    const cellar = await screen.findByRole('dialog', { name: 'How far' });
    expect((within(cellar).getByRole('textbox', { name: 'Distance in feet' }) as HTMLInputElement).value).toBe('45');
  });
});
