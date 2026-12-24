// A door's pop-up on the GM's dungeon map (06, Components, Door pop-up; SB21; pts-32, pts-33; 97-G63 and 97-G101, approved
// 2026-12-22; on a phone 97-H24 and 97-H51, Claude's; #1793). Pure; the wiring is src/app/useGmDoor.tsx. No title: the
// door's state with its icon, the book icon and the ✕ on one line; a locked door's key; then only the actions that fit.
// It stands at the foot, and the map over it stays bright, with a ring round the door.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { DoorChange, DoorIs } from '../modules/expedition/doors.ts';
import { ButtonGroup } from './ButtonGroup.tsx';
import { Dialog, SheetScope } from './Dialog.tsx';
import { Icon, StepIcon, type IconName } from './icons.tsx';
import { KeyLine } from './MoveOnParts.tsx';
import './DoorPopUp.css';

export type DoorShown = DoorIs | 'secret';
export type DoorAct = DoorChange['id'] | 'reveal';

export const DOOR_STATE_WORDS: Record<DoorShown, string> = { open: 'Open', locked: 'Locked', stuck: 'Stuck', secret: 'Secret', blocked: 'Blocked', broken: 'Broken' };
/** `icon`: null for the plain door, which is the step icons'. */
const ACTS: Record<DoorAct, { word: string; icon: IconName | null }> = {
  lock: { word: 'Lock', icon: 'door-locked' },
  stick: { word: 'Stuck', icon: 'door-stuck' },
  block: { word: 'Block', icon: 'door-blocked' },
  force: { word: 'Force open', icon: 'door-force' },
  unlock: { word: 'Unlock', icon: 'door-unlock' },
  break: { word: 'Break', icon: 'door-broken' },
  unblock: { word: 'Unblock', icon: null },
  reveal: { word: 'Reveal', icon: 'eye' },
};

export function DoorPopUp({ state, lockKey = null, rules, acts, onAct, onClose, onTop, preview = false }: {
  state: DoorShown;
  /** A locked door's key and who carries it ("Wren carries it."); null: the pack names none, or it is not read. */
  lockKey?: { name: string; carriers: string } | null;
  /** The book icon; nothing where no pack has a rule on doors. */
  rules?: ReactNode;
  acts: readonly DoorAct[];
  onAct: (act: DoorAct, button: Element) => void;
  onClose: () => void;
  /** Its top edge on the screen, once drawn and each time it changes size: the map keeps the door over it. */
  onTop?: (top: number) => void;
  preview?: boolean;
}) {
  // Focus starts on the pop-up itself: an Enter held from the map's door would tap its first button. Runs after the Dialog's.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!preview) body.current?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
  }, [preview]);
  useLayoutEffect(() => {
    const card = body.current?.closest<HTMLElement>('[role="dialog"]');
    if (!card || !onTop) return;
    // `offsetTop`, not its box: on a phone it is still sliding up.
    const tell = () => onTop(card.offsetTop);
    tell();
    const watch = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(tell) : null;
    watch?.observe(card);
    return () => watch?.disconnect();
  }, [onTop]);
  return (
    <SheetScope.Provider value>
      <Dialog
        label={`Door, ${DOOR_STATE_WORDS[state].toLowerCase()}`}
        wide
        foot
        preview={preview}
        onClose={onClose}
        headAction={rules}
        firstRow={
          <p className="door-pop__state">
            <Icon name={`door-${state}`} size={32} />
            {DOOR_STATE_WORDS[state]}
          </p>
        }
      >
        <div ref={body} className="door-pop">
          {state === 'locked' && lockKey && <KeyLine keyName={lockKey.name} carriers={lockKey.carriers} />}
          <div className="door-pop__acts" role="group" aria-label="The door">
            <ButtonGroup>
              {acts.map((act) => {
                const { word, icon } = ACTS[act];
                return (
                  <button key={act} type="button" className="button-secondary" onClick={(event) => onAct(act, event.currentTarget)}>
                    {icon ? <Icon name={icon} size={24} /> : <StepIcon name="door" size={24} />}
                    {word}
                  </button>
                );
              })}
            </ButtonGroup>
          </div>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
