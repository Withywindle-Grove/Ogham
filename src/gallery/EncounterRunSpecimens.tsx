// The encounter run on the layout page (`layout.html?encounterRun=…`, src/testing/layoutHarness.tsx; the encounter
// loop, EN3a and EN3b; page 65, frames 65-3 to 65-6, 65-10, 65-12 A to D, 65-13 A). No screen opens the run until EN4
// puts Start encounter on the card, so the page opens it by itself over a plain page, against the stand-in database,
// as a GM. An invented setting ("Fen Rules"), its words and its names; nothing here is any book's.
//   ?encounterRun=1      the four steps, the other side "Lurkers"; Wren the caller (+1), Ash the party's highest (+2) (65-4 A, 65-6 A)
//   ?encounterRun=long   the same, with no short name and a 45-letter name: the answers stand one under another; and
//                        no encounter rules in the setting, so "Encounter" in the counter is plain words (78-5 A)
// Every other state has the setting's encounter rules (encounter steps, ET3; 78-1, 78-3): "Encounter" opens them.
//   ?encounterRun=yards  Distance outdoors, in yards, opening at 65 (65-4 B)
//   ?encounterRun=surprised  Distance in yards with a surprised roll averaging 30 (ET4; es-1; 78-2, 78-P2): after
//                        Party, Lurkers or Both it opens at 30; after Neither at 65
//   ?encounterRun=b      no caller, Ash and Moss sharing the highest, a three-row reaction table (65-6 B)
//   ?encounterRun=wordy  Actions with long words, so a phone's sheet scrolls under its pinned foot (65-12 D)
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { Filled } from '../modules/library/fills.ts';
import type { EncounterStep, ReactionRow } from '../modules/expedition/encounterSequence.ts';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';
import { encounterRulesOf } from '../app/encounterRulesOf.ts';
import { EncounterRun, type EncounterRunProps } from '../app/EncounterRun.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';

/** The waiting encounter the page's run answers (the harness adds it to the campaign). */
export const LAYOUT_RUN_ENCOUNTER = 'waiting-layout-run';

/** The setting's one pack (invented): its rules set holds the encounter procedure and the free-form encounter section. */
const FEN_PACK: CampaignPack = {
  id: 'link-layout-fen',
  campaignId: 'layout-run',
  packId: 'row-layout-fen',
  metaId: 'layout-fen',
  refId: 'layout-fen',
  name: 'Fen Almanac', // words: names
  shortName: 'Fen Almanac', // words: names
  version: '1',
  kind: 'setting',
  optionChoices: {},
  priority: 1,
  overrides: {},
  campaignHomebrew: false,
};
const FEN_RULES: CampaignEntry = {
  packId: FEN_PACK.packId,
  kind: 'rulesSet',
  packEntryId: 'fen-core',
  name: 'Fen core',
  data: {
    id: 'fen-core',
    name: 'Fen core',
    procedures: {
      encounter: {
        blocks: [
          { p: 'An encounter begins when the party and others first notice each other. Play it in this order.' },
          { h: 'The order of an encounter' },
          { list: ['Surprise. Each side rolls to see if it is caught unawares.', 'Distance. How far apart the sides are.', 'Initiative. Each side rolls; the higher acts first.', 'Reaction. The GM rolls for the others’ mood.'] },
          { h: 'Light and surprise' },
          { p: 'A party that carries a light can never surprise anyone in the dark.' },
          { h: 'What the others do' },
          { p: 'Roll two dice and read the mood: low is hostile, high is friendly. A party that offers food or coin adds 1.' },
          { h: 'Moving off' },
          { p: 'A side that is not surprised may slip away before the first round, if it is not seen.' },
          { source: 'p. 40' },
        ],
      },
    },
    encounter: { blocks: [{ h: 'Ending an encounter' }, { p: 'An encounter ends when either side leaves, flees or falls.' }, { source: 'p. 41' }] },
  },
};

/** The setting's encounter rules, drawn through the run's own reader: two pages on a phone (78-3, 78-P3). */
const RULES = encounterRulesOf(settingInPlay([FEN_PACK], [FEN_RULES], null));

/** A 45-letter name with no short name (65-5 B, 65-13 A). */
export const LONG_OTHER_NAME = 'The Old Ferrywarden of the Nine Drowned Tides'; // words: names

// words: names
const ROWS: ReactionRow[] = [
  { range: '2–4', result: 'Hostile', meaning: 'Attacks, or drives the party off' },
  { range: '5–7', result: 'Wary', meaning: 'Keeps its distance; may talk' },
  { range: '8–10', result: 'Neutral', meaning: 'Waits to see what the party does' },
  { range: '11–13', result: 'Curious', meaning: 'Comes closer; will trade words' },
  { range: '14–16', result: 'Friendly', meaning: 'Offers help or company' },
];

const ACTIONS_WORDS = [
  { kind: 'p' as const, text: 'The side that won acts first: each of its members may move, fight, talk, cast or flee. Then the other side.' },
  { kind: 'lead' as const, lead: 'Reaction roll.', text: 'When the party tries to talk, or you do not know what the others will do, roll 2d8 and add the speaker’s Charm modifier.' },
];

/** Long words for Actions (`wordy`): a phone's sheet scrolls them under its pinned foot. */
const WORDY = [
  ...ACTIONS_WORDS,
  { kind: 'p' as const, text: 'A side that is fleeing may not fight in the same round. A side that is talking may still be attacked, and answers in kind if it is.' },
  { kind: 'p' as const, text: 'If the other side cannot understand the party, the reaction is rolled all the same, but talk counts for nothing until a common tongue is found.' },
  { kind: 'p' as const, text: 'A gift offered with the first words adds to the roll as the GM judges; a threat may take from it, or turn a wary side hostile.' },
];

const score = (charm: number): Filled => ({ 'abilityModifiers.CHARM': { parley: charm } });

const PARTY_A: NonNullable<EncounterRunProps['party']> = {
  characters: [
    { id: 'wren', name: 'Wren', filled: score(1) },
    { id: 'ash', name: 'Ash', filled: score(2) },
    { id: 'moss', name: 'Moss', filled: score(0) },
  ],
  caller: 'wren',
};
const PARTY_B: NonNullable<EncounterRunProps['party']> = {
  characters: [
    { id: 'wren', name: 'Wren', filled: score(1) },
    { id: 'ash', name: 'Ash', filled: score(2) },
    { id: 'moss', name: 'Moss', filled: score(2) },
  ],
  caller: null,
};

const STEPS: EncounterStep[] = [
  {
    id: 'fen-surprise',
    kind: 'surprise',
    heading: 'Surprise',
    text: {
      blocks: [
        { kind: 'p', text: 'When the party and another group come upon each other, each side that was not expecting the other rolls a d10. On 1 to 3 that side is surprised.' },
        { kind: 'lead', lead: 'Effects of surprise.', text: 'A surprised side stands gaping for one round: it may not move or act. If both sides are surprised, the round is lost to both.' },
        { kind: 'lead', lead: 'Lights.', text: 'A side carrying a lit lantern surprises no one in the dark.' },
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
  },
  { id: 'fen-initiative', kind: 'initiative', heading: 'Initiative', text: 'Each side rolls a d8. The higher roll acts first this round. On a tie, both sides act at once.', source: 'Fen Rules, p. 42' }, // words: names
  {
    id: 'fen-actions',
    kind: 'actions',
    heading: 'Actions',
    text: { blocks: ACTIONS_WORDS },
    source: 'Fen Rules, p. 42', // words: names
    reaction: { table: { id: 'fen-reaction', name: 'Reaction' }, rows: ROWS },
    modifierColumn: 'parley',
  },
];

/** The page's steps for a state: Distance in yards (`yards`), with a surprised roll (`surprised`), three rows (`b`), long words (`wordy`). */
function stepsOf(state: string): EncounterStep[] {
  return STEPS.map((step) => {
    if (step.kind === 'distance' && state === 'yards') return { ...step, distance: { unit: 'yards', average: 65, step: 10 } };
    if (step.kind === 'distance' && state === 'surprised') return { ...step, distance: { unit: 'yards', average: 65, step: 10, whenSurprised: { average: 30, step: 10 } } };
    if (step.kind === 'actions' && step.reaction && state === 'b') return { ...step, reaction: { ...step.reaction, rows: ROWS.filter((_, i) => i % 2 === 0) } };
    if (step.kind === 'actions' && state === 'wordy') return { ...step, text: { blocks: WORDY } };
    return step;
  });
}

export function EncounterRunLayoutPage({ state, db, gm, campaignId }: { state: string; db: Db; gm: string; campaignId: string }) {
  const user: CurrentUser = { id: gm, roles: { [campaignId]: 'gm' } };
  const [open, setOpen] = useState(true);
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
            otherName={state === 'long' ? LONG_OTHER_NAME : 'Lurkers'}
            party={state === 'b' ? PARTY_B : PARTY_A}
            rules={state === 'long' ? null : RULES}
            onEnd={() => setOpen(false)}
          />
        ) : (
          <p role="status">The run ended.</p>
        )}
      </main>
    </ToastHost>
  );
}
