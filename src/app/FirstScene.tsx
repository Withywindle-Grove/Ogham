// A new campaign's first Scene (#2381; Francis's picture first-scene-standard-look-2.png, approved 2026-12-28, 23:46 UTC):
// until the party has set out once, two questions, where and when the campaign starts, each over one raised tile, stand in
// the place of the mentors, the steps of play and the table library. Start then puts the party at the place picked
// (`beginSession`, SceneTime.tsx); with none picked it starts the session alone, and the questions stay.
import { useImperativeHandle, useState, type Ref } from 'react';
import type { Db } from '../core/supabase.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { Icon } from '../ui/icons.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { firstPlaceOf, keepFirstPlace } from './firstPlace.ts';
import { PlacePicker } from './PlacePicker.tsx';
import { AskTile, PlacesNotRead, useStartWhere, WhereBox, type StartPick } from './StartExpedition.tsx';
import './FirstScene.css';

/** What Start asks of the card. */
export interface FirstStart {
  /** What to start; why it can't start yet; null with no place picked. */
  pick: () => StartPick | { why: string } | null;
}

export interface FirstSceneProps {
  db: Db;
  campaignId: string;
  modes: readonly Mode[] | null;
  recent: readonly Place[];
  onReadRules: () => void;
  /** The day the campaign starts on, in words, with a quiet line under it; a tap sets it. */
  when: { name: string; hint: string; onSet: () => void };
  /** A session runs, so Start has gone: Where opens Start expedition's own sheet. */
  onSetOut: (() => void) | null;
  start: Ref<FirstStart>;
}

export function FirstScene({ db, campaignId, modes, recent, onReadRules, when, onSetOut, start }: FirstSceneProps) {
  const [place, setPlace] = useState(() => firstPlaceOf(campaignId));
  const [picking, setPicking] = useState(false);
  const { from, shown, failed, again, pick } = useStartWhere({ db, campaignId, modes, place, tapped: null, onReadRules });
  useImperativeHandle(start, () => ({ pick }));
  return (
    <section className="first-scene" aria-label="Start the campaign">
      <SectionHeading level={2}>Where does the campaign start?</SectionHeading>
      <WhereBox shown={shown} hint="From your packs, or a name of your own" pin onOpen={onSetOut ?? (() => setPicking(true))} />
      {failed && <PlacesNotRead onAgain={again} />}
      <SectionHeading level={2}>When?</SectionHeading>
      <AskTile mark={<Icon name="sunrise" size={24} />} time said={`When: ${when.name}. ${when.hint}`} name={when.name} under={when.hint} onOpen={when.onSet} />
      {/* Once a session runs, Where opens the sheet that sets out: a picker left open goes. */}
      {picking && !onSetOut && (
        <PlacePicker
          db={db}
          campaignId={campaignId}
          title="Where?"
          locations
          picked={from ?? null}
          recent={recent}
          current={null}
          onClose={() => setPicking(false)}
          onPick={(picked) => {
            setPicking(false);
            if (picked.kind === 'unnamed') return;
            setPlace(picked);
            keepFirstPlace(campaignId, picked);
          }}
        />
      )}
    </section>
  );
}
