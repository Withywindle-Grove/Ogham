// The encounter run on the layout page (`layout.html?encounterRun=…`, src/testing/layoutHarness.tsx; the encounter
// loop, EN3a; page 65, frames 65-3, 65-5, 65-10, 65-12 A and C, 65-13 A). No screen opens the run until EN4 puts Start
// encounter on the card, so the page opens it by itself over a plain page, against the stand-in database, as a GM.
// An invented setting ("Fen Rules"), its words and its names; nothing here is any book's.
//   ?encounterRun=1     the four steps, the other side "Lurkers" (Distance and Actions as steps of words until EN3b)
//   ?encounterRun=long  the same, with no short name and a 44-letter name: the answers stand one under another
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { EncounterStep } from '../modules/expedition/encounterSequence.ts';
import { EncounterRun } from '../app/EncounterRun.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';

/** The waiting encounter the page's run answers (the harness adds it to the campaign). */
export const LAYOUT_RUN_ENCOUNTER = 'waiting-layout-run';

/** A 44-letter name with no short name (65-5 B, 65-13 A). */
export const LONG_OTHER_NAME = 'The Old Ferrywarden of the Nine Drowned Tides'; // words: names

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
    text: 'The side that won acts first: each of its members may move, fight, talk, cast or flee. Then the other side.',
    source: 'Fen Rules, p. 42', // words: names
    reaction: null,
    modifierColumn: null,
  },
];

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
            steps={STEPS}
            otherName={state === 'long' ? LONG_OTHER_NAME : 'Lurkers'}
            onEnd={() => setOpen(false)}
          />
        ) : (
          <p role="status">The run ended.</p>
        )}
      </main>
    </ToastHost>
  );
}
