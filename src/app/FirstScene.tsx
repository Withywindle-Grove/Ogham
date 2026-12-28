// A new campaign's first Scene (#2381; Francis's drawing first-scene-drawing.png, approved 2026-12-28): until the party
// has set out once, one card asks where and when the campaign starts, in the place of the mentors, the steps of play and
// the table library. Start then puts the party at the place picked (`beginSession`, SceneTime.tsx); with none picked it
// starts the session alone, and the card stays.
import { useCallback, useImperativeHandle, useState, type Ref } from 'react';
import type { Db } from '../core/supabase.ts';
import type { Mode } from '../modules/expedition/modes.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { Icon } from '../ui/icons.tsx';
import { SectionHeading } from '../ui/SectionHeading.tsx';
import { PlacePicker } from './PlacePicker.tsx';
import { PlacesNotRead, useStartWhere, WhereBox, type StartPick } from './StartExpedition.tsx';
import './FirstScene.css';

const STORAGE_KEY = 'grimoire.firstPlace';
type Kept = Record<string, StartPick['place']>;

function readKept(): Kept {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return saved && typeof saved === 'object' ? (saved as Kept) : {};
  } catch {
    return {};
  }
}

/** The place picked before the first Start, kept on this device: players never read it. Without storage it holds until the page is left. */
function useFirstPlace(campaignId: string): [StartPick['place'] | null, (place: StartPick['place'] | null) => void] {
  const [place, setPlace] = useState(() => readKept()[campaignId] ?? null);
  const keep = useCallback(
    (next: StartPick['place'] | null) => {
      setPlace(next);
      const kept = readKept();
      if (next) kept[campaignId] = next;
      else delete kept[campaignId];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(kept));
      } catch {
        // Not kept: it holds until the page is left.
      }
    },
    [campaignId],
  );
  return [place, keep];
}

/** What Start asks of the card. */
export interface FirstStart {
  /** What to start; why it can't start yet; null with no place picked. */
  pick: () => StartPick | { why: string } | null;
  /** The party is there: the place is forgotten. */
  done: () => void;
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
  const [place, setPlace] = useFirstPlace(campaignId);
  const [picking, setPicking] = useState(false);
  const { from, shown, failed, again, pick } = useStartWhere({ db, campaignId, modes, place, tapped: null, onReadRules });
  useImperativeHandle(start, () => ({ pick, done: () => setPlace(null) }));
  return (
    <section className="first-scene" aria-label="Start the campaign">
      <SectionHeading level={2}>Where does the campaign start?</SectionHeading>
      <WhereBox shown={shown} hint="From your packs, or a name of your own" pin onOpen={onSetOut ?? (() => setPicking(true))} />
      {failed && <PlacesNotRead onAgain={again} />}
      <SectionHeading level={2}>When?</SectionHeading>
      <button type="button" className="start-expedition__where tile-surface" aria-label={`When: ${when.name}. ${when.hint}`} onClick={when.onSet}>
        <Icon name="sunrise" size={24} />
        <span className="start-expedition__words">
          <span className="start-expedition__name">{when.name}</span>
          <span className="start-expedition__area">{when.hint}</span>
        </span>
        <Icon name="chevron" size={20} />
      </button>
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
            if (picked.kind !== 'unnamed') setPlace(picked);
          }}
        />
      )}
    </section>
  );
}
