// The place's card and the encounters over it (scene-build SB7, "The panel"; page 97, 97-G13, 97-G83 and the approved
// wireframe; #1679). While an encounter waits, its panel (drawn by its source, the same one as in the Urgent pop-up) is
// over the place's card, glowing, and the place's card is shrunk under it. A tap on the shrunk card brings the place
// back whole, and the encounter becomes a bar; a tap on the bar swaps them again. A new encounter comes on top. Another
// one waiting stays a bar too, oldest first.
// It stays behind the "!": one panel in one place (nfg-b1), so while the Urgent pop-up is open it holds the panel and the
// place's card is whole. With nothing waiting there is only the place (92-14). A split party's second place page has no
// encounters (the one page that hosts, as the panel did).
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { urgencyOf } from '../modules/expedition/waitingModel.ts';
import { useAccentLook } from './accentTurn.tsx';
import { Icon } from '../ui/icons.tsx';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { CardHost, useWaitingPanel } from './sceneWaiting.tsx';
import './WaitingForYou.css';
import './EncounterStage.css';

/** The live encounters waiting (no stub), oldest first: the sources list their cards newest first. */
export const encountersWaiting = <T extends { id: string; kind: string; stub?: boolean }>(all: readonly T[]): T[] => all.filter((i) => i.kind === 'encounter' && !i.stub).reverse();

/** `place`: the place's card. `name`: what the shrunk card opens, for its spoken name. */
export function EncounterStage({ place, name }: { place: ReactNode; name: string }) {
  const panel = useWaitingPanel();
  const waiting = panel?.hosting ? encountersWaiting(panel.all) : [];
  const ids = waiting.map((w) => w.id).join(' ');
  // What is in front: an encounter, or the place (null). Set while rendering, as React's docs adjust state when other
  // state changes: a new encounter comes to the front; when the one in front ends, the place is back.
  const [seen, setSeen] = useState('');
  const [front, setFront] = useState<string | null>(null);
  if (ids !== seen) {
    const known = seen.split(' ');
    const fresh = waiting.filter((w) => !known.includes(w.id)).at(-1);
    setSeen(ids);
    if (fresh) setFront(fresh.id);
    else if (front !== null && !waiting.some((w) => w.id === front)) setFront(null);
  }
  // A swap takes away the button tapped, so the focus goes to what came to the front.
  const panelRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [swaps, setSwaps] = useState(0);
  const swap = (to: string | null) => {
    setFront(to);
    setSwaps((n) => n + 1);
  };
  useEffect(() => {
    if (swaps > 0) (panelRef.current ?? cardRef.current)?.focus({ preventScroll: true });
  }, [swaps]);
  const inPopUp = panel?.popup === urgencyOf('encounter');
  const open = inPopUp ? undefined : waiting.find((w) => w.id === front);
  const bars = inPopUp ? [] : waiting.filter((w) => w !== open);
  // An encounter that arrives takes the focus only from the place's card, which it makes inert (a Danger box tapped there).
  const openId = open?.id;
  useLayoutEffect(() => {
    if (openId !== undefined && cardRef.current?.contains(document.activeElement)) panelRef.current?.focus({ preventScroll: true });
  }, [openId]);
  // The panel that came to the front, or left it, asks for the main color, or no longer does (std-26).
  const lookAtAccent = useAccentLook();
  useLayoutEffect(() => lookAtAccent?.(), [openId, inPopUp, lookAtAccent]);
  // The place's card keeps its place in the page's tree, so a swap never loses what is open on it.
  return (
    <>
      {open && (
        <div ref={panelRef} className="encounter-stage__panel" tabIndex={-1}>
          <CardHost key={open.id} id={open.id} />
        </div>
      )}
      <div className={open ? 'encounter-stage__place encounter-stage__place--shrunk' : 'encounter-stage__place'}>
        <div ref={cardRef} className="encounter-stage__card" tabIndex={-1} inert={open !== undefined}>
          {place}
        </div>
        {open && <button type="button" className="encounter-stage__open" aria-label={`Open ${name}`} onClick={() => swap(null)} />}
      </div>
      {bars.length > 0 && (
        <div className={!open && bars.length <= 2 ? 'encounter-stage__bars encounter-stage__bars--held' : 'encounter-stage__bars'}>
          {bars.map((w) => (
            <button key={w.id} type="button" className="encounter-stage__bar" aria-label={`Open the encounter: ${w.title}`} onClick={() => swap(w.id)}>
              <Icon name={ENCOUNTER_MARK} size={32} />
              <span>{w.title}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
