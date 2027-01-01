// Who rests in a town, as the GM reads it in Lodgings and food (#2273; docs/specs/town.md, TWN11; mockups M129, approved
// 2026-12-27, and M145, approved 2026-12-28; twn-37, twn-52): a row for each, with the end of a full day in a button that
// changes it. A tap on the circle ends the rest. A sleep ends at the next dawn, so its end is plain words. A part only: the
// pop-up reads `loadGmTownRests` and hands it the data.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { readClock } from '../modules/expedition/clock.ts';
import { endRest, setRestEnd, type GmRest, type RestOutcome } from '../modules/requests/townRest.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { Stepper } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { someone } from './GmLeftItem.tsx';
import { circleInitials } from './partyCircles.ts';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import { endLabel, endWords, hourWords, REST_HERE_WORDS, type TownTime } from './townRestRead.ts';
import { useServiceActs } from './useServiceActs.tsx';
import './TownRest.css';

interface Shared {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  time: TownTime;
  /** What stood here may be old: read it again. */
  onRefused: () => void;
}

export function GmTownRests({ rests, party, ...shared }: Shared & { rests: readonly GmRest[]; party: readonly PartyMember[] }) {
  const { db, user, campaignId, time, onRefused } = shared;
  const { sheet, explain } = useBlockedSheet();
  const toast = useToast();
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: REST_HERE_WORDS.offlineEnd, onRefused });
  const [changing, setChanging] = useState<string | null>(null);
  if (rests.length === 0) return null;
  const initials = circleInitials(party);
  const open = rests.find((rest) => rest.id === changing);
  const end = (rest: GmRest, name: string) =>
    act<RestOutcome>(rest.id, endRest.name, () => runCommand(registry, db, user, endRest, { campaignId, restId: rest.id }), (done) => {
      if (done.done) return `${name} rests no longer`;
      // In the toast, for the row goes with what is read next.
      toast({ text: done.message, error: true });
      onRefused();
      return null;
    });
  return (
    <section className="town-rests">
      <h3 className="town-rests__title">{rests.every((rest) => rest.kind === 'day') ? 'Resting for a full day' : 'Resting'}</h3>
      <ul className="town-rests__rows">
        {rests.map((rest) => {
          const { name, portraitAssetId } = someone(party, rest.actorId);
          return (
            <li key={rest.id} className="town-rests__row">
              <button type="button" className="town-rests__circle" aria-label={`End the rest of ${name}`} aria-busy={busy === rest.id || undefined} onClick={() => void end(rest, name)}>
                <Portrait db={db} campaignId={campaignId} assetId={portraitAssetId} name={name} initials={initials.get(rest.actorId) ?? '?'} size="medium" />
              </button>
              {rest.kind === 'day' ? (
                <>
                  <span>Until</span>
                  <button type="button" className="button-secondary town-rests__until" aria-label={`${name} rests until ${endWords(rest.ends, time)}. Change it.`} aria-haspopup="dialog" onClick={() => setChanging(rest.id)}>
                    <Icon name="edit" size={20} />
                    {endLabel(rest.ends, time)}
                  </button>
                </>
              ) : (
                <span>Until {endWords(rest.ends, time)}</span>
              )}
            </li>
          );
        })}
      </ul>
      {open && <GmRestEnd {...shared} rest={open} name={someone(party, open.actorId).name} onClose={() => setChanging(null)} />}
      {sheet}
    </section>
  );
}

/** The last day that − and + reach. */
const LAST_DAY = 9999;

/** When one's full day of rest ends: the day, the hour, and Save. An end that is past is refused in a line by Save. */
function GmRestEnd({ db, user, campaignId, time, rest, name, onRefused, onClose }: Shared & { rest: GmRest; name: string; onClose: () => void }) {
  const { units } = time;
  const { sheet, explain } = useBlockedSheet();
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: REST_HERE_WORDS.offlineEnd, onRefused });
  const [ends, setEnds] = useState(rest.ends);
  const [why, setWhy] = useState<string | null>(null);
  const { day, hour } = readClock(ends, units);
  const move = (by: number) => {
    setWhy(null);
    setEnds((at) => Math.max(0, at + by));
  };
  const save = () =>
    ends === rest.ends
      ? onClose()
      : void act<RestOutcome>('save', setRestEnd.name, () => runCommand(registry, db, user, setRestEnd, { campaignId, restId: rest.id, ends }), (done) => {
          if (!done.done) {
            setWhy(done.message);
            onRefused();
            return null;
          }
          onClose();
          return `${name} rests until ${endWords(ends, time)}`;
        });
  return (
    <SheetScope.Provider value>
      <Dialog label={`${name} rests until`} onClose={onClose}>
        <div className="rest-end">
          <div className="rest-end__row">
            <span aria-hidden="true">Day</span>
            <LimitStepper label="day" value={day} min={1} max={LAST_DAY} atLeast={{ title: 'Day 1 is the first day.' }} atMost={{ title: `Day ${LAST_DAY} is the last.` }} onChange={(next) => move((next - day) * units.day!)} />
          </div>
          <div className="rest-end__row">
            <span aria-hidden="true">Hour</span>
            {/* Past midnight the day goes with it, so there is no limit to say. */}
            <Stepper label="hour" value={hour} min={-1} max={hour + 1} figure={hourWords(ends, units)} onLimit={() => undefined} onChange={(next) => move((next - hour) * units.hour!)} />
          </div>
        </div>
        {why && <ErrorLine>{why}</ErrorLine>}
        <div className="dialog__actions">
          <button type="button" className="button-primary" aria-busy={busy !== null || undefined} onClick={save}>
            <Icon name="check-mark" size={24} />
            Save
          </button>
        </div>
        <SheetScope.Provider value={false}>{sheet}</SheetScope.Provider>
      </Dialog>
    </SheetScope.Provider>
  );
}
