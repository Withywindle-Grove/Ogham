// The GM's Player Actions (DT2, #948; frames 82-1 and 82-11 of december/82, approved 2026-12-10), on the layout page
// (`layout.html?gmTurn=tile`, `sheet`, `ready`, `setfor`, `messy`; src/testing/layoutHarness.tsx). An invented party of
// six, places and actions; nothing is sent (Set and Next turn close the pop-ups here only). Not in the gallery: the
// gallery's pictures are unchanged.
//   tile    82-1 as 92-1 left it: the Player Actions tile across, "5 of 6 ready ›" and "Orrin is choosing." (no Waiting
//           for you beside it: notices-for-the-gm, #1334)
//   sheet   82-11 (right): "5 of 6 ready", Orrin choosing with "Set for Orrin", chances with die glyphs and no roll
//   ready   82-11 (left): "Everyone is ready"
//   setfor  Set for Orrin open over the sheet (a card, the pop-up opened from inside a sheet)
//   messy   long names, a long place, Something else's long words, turn 999, three still choosing
import { useState, type ReactNode } from 'react';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { choosingLine, gmTurnRows, liveTurnLines, readyTitle, turnChoices, turnReadiness, type TurnCharacter } from '../modules/expedition/turnActions.ts';
import { TileGrid } from '../ui/TileGrid.tsx';
import { GM_TURN_WORDS, GmTurnSheet, GmTurnTileView, SetForCard } from '../app/GmPlayerActions.tsx';

/** The layout page's states this file draws. */
export const GM_TURN_STATES_DRAWN: readonly string[] = ['tile', 'sheet', 'ready', 'setfor', 'messy'];

const action = (id: string, name: string, chance: PlayerAction['chance'] = null): PlayerAction => ({ id, name, group: 'Other', text: '', blocks: null, source: null, chance });
const SETTING = [action('search', 'Search', { die: 'd8', on: [1, 2] }), action('listen', 'Listen', { die: 'd6', on: [1] }), action('find-traps', 'Find traps', { die: 'd6', on: [1] }), action('door', 'Door…')];
const CHOICES = turnChoices(SETTING, [action('ring-bell', 'Ring the drowned bell')]);
const PLACES: Record<string, string> = { gate: '1. Gate hall', corridor: 'the corridor', long: '12. The Hall of the Drowned Bell-Ringers beneath the old sea wall' };
const placeName = (id: string) => PLACES[id] ?? null;

const SIX: TurnCharacter[] = ['Wenna', 'Tamsin', 'Orrin', 'Pell', 'Ash', 'Bryn'].map((name) => ({ id: name.toLowerCase(), name, group: 1 }));
const MESSY: TurnCharacter[] = [
  { id: 'bart', name: 'Bartholomew of the long drowned marsh road', group: 1 },
  { id: 'wenna', name: 'Wenna', group: 1 },
  { id: 'orrin', name: 'Orrin', group: 1 },
  { id: 'pell', name: 'Pell', group: 1 },
  { id: 'ash', name: 'Ash', group: 1 },
  { id: 'bryn', name: 'Bryn', group: 1 },
];

const row = (actor: string, action_id: string, action_name: string, place_id: string | null, words: string | null = null) => ({ id: `line-${actor}`, actor_id: actor, group_number: 1, clock_seconds: 0, place_id, action_id, action_name, words, closed: null, undone: false, created_by: null });
const LINES = liveTurnLines([
  row('wenna', 'search', 'Search', 'gate'),
  row('tamsin', 'listen', 'Listen', 'gate'),
  row('pell', 'find-traps', 'Find traps', 'corridor'),
  row('ash', 'talk', 'Talk and plan', 'gate'),
  row('bryn', 'ring-bell', 'Ring the drowned bell', 'gate'),
]);
const ALL = liveTurnLines([...LINES.map((l) => ({ ...row(l.actorId, l.actionId, l.actionName, l.placeId) })), row('orrin', 'door', 'Door…', 'gate')]);
const MESSY_LINES = liveTurnLines([
  row('bart', 'other', 'Something else', 'long', 'Pry the loose stone by the hearth and look beneath it for the warden’s key'),
  row('wenna', 'search', 'Search', 'long'),
  row('pell', 'listen', 'Listen', null),
]);

function Sheet({ characters, lines, step, setFor = false }: { characters: TurnCharacter[]; lines: ReturnType<typeof liveTurnLines>; step: string; setFor?: boolean }) {
  const [open, setOpen] = useState(true);
  const [picking, setPicking] = useState<string | null>(setFor ? 'orrin' : null);
  const count = turnReadiness(lines, characters, 1);
  if (!open) return null;
  const who = characters.find((c) => c.id === picking);
  return (
    <>
      <GmTurnSheet counter={`${GM_TURN_WORDS.tile}, ${step}`} title={readyTitle(count)} rows={gmTurnRows(lines, characters, 1, CHOICES, placeName)} onSetFor={setPicking} onNextTurn={() => setOpen(false)} onClose={() => setOpen(false)} />
      {who && <SetForCard actor={who} step={step} choices={CHOICES} onSet={() => setPicking(null)} onClose={() => setPicking(null)} />}
    </>
  );
}

export function GmTurnLayoutPage({ state }: { state: string }) {
  // The page behind the pop-up holds a heading, so the layout page is never empty under a portal's card.
  const behind = (sheet: ReactNode) => (
    <main className="gallery__move-page">
      <h1>Ground floor</h1>
      {sheet}
    </main>
  );
  if (state === 'sheet' || state === 'setfor') return behind(<Sheet characters={SIX} lines={LINES} step="turn 14" setFor={state === 'setfor'} />);
  if (state === 'ready') return behind(<Sheet characters={SIX} lines={ALL} step="turn 14" />);
  if (state === 'messy') return behind(<Sheet characters={MESSY} lines={MESSY_LINES} step="turn 999" />);
  const count = turnReadiness(LINES, SIX, 1);
  return <TilePage title={readyTitle(count)} line={choosingLine(count.choosing)} />;
}

function TilePage({ title, line }: { title: string; line: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <main className="gallery__move-page">
      <h1>Ground floor</h1>
      <TileGrid label="The turn">
        <GmTurnTileView title={title} line={line} onOpen={() => setOpen(true)} cols={4} />
      </TileGrid>
      {open && <Sheet characters={SIX} lines={LINES} step="turn 14" />}
    </main>
  );
}
