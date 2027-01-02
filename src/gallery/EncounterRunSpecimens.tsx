// The encounter run on the layout page (`layout.html?encounterRun=…`, src/testing/layoutHarness.tsx; the encounter
// loop, EN3a and EN3b; redrawn for the new Scene, #1678: page 97, frames 97-G14 to 97-G18). The page opens the run by
// itself over a plain page, against the stand-in database, as a GM. An invented setting ("Fen Rules"), its words and
// its names; nothing here is any book's.
//   ?encounterRun=1      the four steps; Wren the caller (+1), Ash the party's highest (+2)
//   ?encounterRun=yards  Distance outdoors, in yards, opening at 65
//   ?encounterRun=surprised  Distance in yards with a surprised roll averaging 30 (es-1): after Party, Foes or Both it
//                        opens at 30; after Neither at 65
//   ?encounterRun=noroll Distance with no roll the app reads: the pack's own words, the field empty
//   ?encounterRun=b      no caller, two sharing the highest with long names, a three-row reaction table
//   ?encounterRun=bonuses  what kindreds and classes change (#2599), as drawn: a box on Surprise, Initiative and Reaction
//   ?encounterRun=bonusesmessy  the same with long words, several who share a line, and a setting that rolls for each character
//   ?encounterRun=unread  the characters can't be read: the error line with Try again, which reads them
//   ?encounterRun=wordy  Reaction with long words, so its modifiers' pop-up scrolls on a phone
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Bonus } from '../modules/characters/bonusList.ts';
import type { Filled } from '../modules/library/fills.ts';
import type { EncounterStep, ReactionRow } from '../modules/expedition/encounterSequence.ts';
import { EncounterRun, type EncounterRunProps } from '../app/EncounterRun.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';

/** The waiting encounter the page's run answers (the harness adds it to the campaign). */
export const LAYOUT_RUN_ENCOUNTER = 'waiting-layout-run';

// words: names
const ROWS: ReactionRow[] = [
  { range: '2–4', result: 'Hostile', meaning: 'Attacks, or drives the party off' },
  { range: '5–7', result: 'Wary', meaning: 'Keeps its distance; may talk' },
  { range: '8–10', result: 'Neutral', meaning: 'Waits to see what the party does' },
  { range: '11–13', result: 'Curious', meaning: 'Comes closer; will trade words' },
  { range: '14–16', result: 'Friendly', meaning: 'Offers help or company' },
];

const ACTIONS_WORDS = [
  { kind: 'p' as const, text: 'Roll 2d8 for how they take to you.' },
  { kind: 'p' as const, text: 'The one with the most Charm speaks for the party. Add their modifier to the roll.' },
  { kind: 'lead' as const, lead: 'Other.', text: 'A gift offered: +1. Weapons drawn: −1.' },
];

/** Long words for Reaction (`wordy`): its modifiers' pop-up scrolls them. */
const WORDY = [
  ...ACTIONS_WORDS,
  { kind: 'p' as const, text: 'A side that is fleeing may not fight in the same round. A side that is talking may still be attacked, and answers in kind if it is.' },
  { kind: 'p' as const, text: 'If the other side cannot understand the party, the reaction is rolled all the same, but talk counts for nothing until a common tongue is found.' },
  { kind: 'p' as const, text: 'A gift offered with the first words adds to the roll as the GM judges; a threat may take from it, or turn a wary side hostile.' },
];

const score = (charm: number): { filled: Filled; bonuses: Bonus[] } => ({ filled: { 'abilityModifiers.CHARM': { parley: charm } }, bonuses: [] });
const bonus = (source: string, when: string | null, change: Partial<Bonus>): Bonus => ({ source, from: 'kindred', when, with: null, ...change });

/** The column's table and the ability's name, as the setting has them. */
const WORDS = {
  tables: [{ ability: 'CHARM', rows: [{ range: '3–5', words: '−1' }, { range: '6–12', words: '0' }, { range: '13–16', words: '+1' }, { range: '17–18', words: '+2' }] }],
  abilityName: () => 'Charm',
  initiativeForEach: false,
};

const PARTY_A: NonNullable<EncounterRunProps['party']> = {
  characters: [
    { id: 'wren', name: 'Wren', ...score(1) },
    { id: 'ash', name: 'Ash', ...score(2) },
    { id: 'moss', name: 'Moss', ...score(0) },
  ],
  caller: 'wren',
  ...WORDS,
};
const PARTY_B: NonNullable<EncounterRunProps['party']> = {
  characters: [
    { id: 'wren', name: 'Wren', ...score(1) },
    { id: 'bart', name: 'Bartholomew of the long reeds', ...score(2) }, // words: names
    { id: 'moss', name: 'Moss', ...score(2) },
  ],
  caller: null,
  ...WORDS,
};

// words: names
const WITH_BONUSES: NonNullable<EncounterRunProps['party']> = {
  characters: [
    { id: 'wren', name: 'Wren', ...score(1), bonuses: [bonus('Bog folk', 'with herons', { reaction: 1 }), bonus('Bog folk', null, { initiative: 'winsTies' })] },
    { id: 'ash', name: 'Ash', ...score(2), bonuses: [bonus('Reed folk', 'with eels', { reaction: 1 }), bonus('Reed folk', null, { surprisedOn: 1 })] },
    { id: 'moss', name: 'Moss', ...score(0) },
  ],
  caller: 'wren',
  ...WORDS,
};
const MARSH = 'Wandering folk of the Outer Saltmarshes';
const marsh = [
  bonus(MARSH, 'with anyone who has lived on the salt marsh or traded along its banks', { reaction: -1 }),
  bonus(MARSH, 'in fog, rain or the dark of the moon', { surprisedOn: 4 }),
  bonus(MARSH, null, { initiative: 2 }),
  bonus(MARSH, null, { surprisedOn: 2 }),
];
const WITH_BONUSES_MESSY: NonNullable<EncounterRunProps['party']> = {
  characters: [
    ...['Wren', 'Bartholomew of the long reeds', 'Ash', 'Moss', 'Wilhelmina', 'Tam', 'Sedge', 'Briar'].map((name) => ({ id: name, name, ...score(1), bonuses: marsh })),
    { id: 'odd', name: 'Oddny', ...score(2), bonuses: [bonus('Lantern folk', null, { reaction: 1, initiative: 'winsTies', surprisedOn: 0 })] },
  ],
  caller: 'Wren',
  ...WORDS,
  initiativeForEach: true,
};

const INITIATIVE_WORDS = {
  blocks: [
    { kind: 'p' as const, text: 'Roll 1d8 for each side.' },
    { kind: 'lead' as const, lead: 'Higher.', text: 'That side acts first.' },
    { kind: 'lead' as const, lead: 'Tie.', text: 'Both sides act at once.' },
  ],
};

const STEPS: EncounterStep[] = [
  {
    id: 'fen-surprise',
    kind: 'surprise',
    heading: 'Surprise',
    text: {
      blocks: [
        { kind: 'p', text: 'Roll 1d10 for each side.' },
        { kind: 'p', text: 'On 1 to 3 that side is surprised, and may not act for one round.' },
      ],
    },
    source: 'Fen Rules, p. 41', // words: names
  },
  {
    id: 'fen-distance',
    kind: 'distance',
    heading: 'Encounter distance',
    text: 'In a dungeon: d8 × 10 feet. Outdoors and on water: d12 × 10 yards. If both sides are surprised, halve it.',
    source: 'Fen Rules, p. 41', // words: names
    distance: { unit: 'feet', average: 45, step: 10 },
    rolls: { roll: '1d8 × 10', whenSurprised: null },
  },
  { id: 'fen-initiative', kind: 'initiative', heading: 'Initiative', text: INITIATIVE_WORDS, source: 'Fen Rules, p. 42' }, // words: names
  {
    id: 'fen-actions',
    kind: 'actions',
    heading: 'Reaction',
    text: { blocks: ACTIONS_WORDS },
    source: 'Fen Rules, p. 42', // words: names
    reaction: { table: { id: 'fen-reaction', name: 'Reaction' }, rows: ROWS },
    modifierColumn: 'parley',
  },
];

/** The page's steps for a state: Distance in yards (`yards`), with a surprised roll (`surprised`) or no roll (`noroll`), three rows (`b`), long words (`wordy`). */
function stepsOf(state: string): EncounterStep[] {
  return STEPS.map((step) => {
    if (step.kind === 'distance' && state === 'yards') return { ...step, distance: { unit: 'yards', average: 65, step: 10 }, rolls: { roll: '1d12 × 10', whenSurprised: null } };
    if (step.kind === 'distance' && state === 'surprised') return { ...step, distance: { unit: 'yards', average: 65, step: 10, whenSurprised: { average: 30, step: 10 } }, rolls: { roll: '1d12 × 10', whenSurprised: '1d6 × 10' } };
    if (step.kind === 'distance' && state === 'noroll') return { ...step, distance: { unit: 'yards', average: null, step: 1 }, rolls: { roll: null, whenSurprised: null } };
    if (step.kind === 'actions' && step.reaction && state === 'b') return { ...step, reaction: { ...step.reaction, rows: ROWS.filter((_, i) => i % 2 === 0) } };
    if (step.kind === 'actions' && state === 'wordy') return { ...step, text: { blocks: WORDY } };
    return step;
  });
}

const PARTIES: Record<string, EncounterRunProps['party']> = { b: PARTY_B, bonuses: WITH_BONUSES, bonusesmessy: WITH_BONUSES_MESSY };

export function EncounterRunLayoutPage({ state, db, gm, campaignId }: { state: string; db: Db; gm: string; campaignId: string }) {
  const user: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
  const [open, setOpen] = useState(true);
  const [unread, setUnread] = useState(state === 'unread');
  return (
    <ToastHost>
      <main className="gallery">
        <h1>The Jetty</h1>
        {open ? (
          <EncounterRun
            db={db}
            user={user}
            campaignId={campaignId}
            encounterId={LAYOUT_RUN_ENCOUNTER}
            run={1}
            steps={stepsOf(state)}
            otherName="Lurkers"
            party={unread ? 'unread' : (PARTIES[state] ?? PARTY_A)}
            onReadParty={() => setUnread(false)}
            onEnd={() => setOpen(false)}
          />
        ) : (
          <p role="status">The run ended.</p>
        )}
      </main>
    </ToastHost>
  );
}
