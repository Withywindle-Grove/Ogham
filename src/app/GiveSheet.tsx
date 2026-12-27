// The one Give sheet (srp-8; docs/specs/scene-build.md, SB9; page 97, 97-G27, approved 2026-12-21; #1672): who gets it,
// for a thing in a pack, treasure at a place and what a person there carries. The party, hirelings, animal companions
// and "Someone else" as rows with circles; Send to party stash; Give. A stack of two or more has its count in the title,
// all of it unless changed (pk-5, Francis, 2026-12-22). The sheet only asks: each caller runs its own command and shows
// its own toast.
import { createContext, useId, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { living, type InventoryLine, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { readTake } from '../modules/inventory/stashTake.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { aboveStackedFoot, ActionBar, TypedStepper } from '../ui/parts.tsx';
import { PersonRow, PersonRows } from '../ui/PersonRows.tsx';
import { rememberPlace, rememberedPlace } from './lastPlace.ts';
import { circleInitials } from './partyCircles.ts';
import { Portrait } from './Portrait.tsx';
import './GiveSheet.css';

const OTHER = '__other__';

/** A stack's title without its verb and its count, which the title's stepper shows: "storm flasks", "Reed arrows". */
const besideCount = (title: string) => {
  const said = title.replace(/^Give /, '');
  return / ×[\d,]+$/.test(said) ? said.replace(/ ×[\d,]+$/, '') : said.replace(/^[\d,]+ /, '');
};

/** The party first, then hirelings, animal companions and anything else that carries, each in the order given. */
const RANK: Record<string, number> = { pc: 0, hireling: 1, animal: 2 };
const rankOf = (c: NamedCarrier) => RANK[c.kind ?? 'pc'] ?? 3;

/** Who treasure at a place can go to: characters, hirelings and animal companions; coin to no animal, which has no purse; nothing to the dead. */
export const treasureTakers = (carriers: readonly NamedCarrier[], coin: boolean): NamedCarrier[] =>
  living(carriers).filter((c) => c.actorId !== null && rankOf(c) <= (coin ? 1 : 2));

/**
 * What the Pack knows of a receiver's load with this thing added: "Over the limit: 1,263 of 1,200.", or null within it.
 * Told in the give's toast, never a refusal. No provider: nothing is said.
 */
export const OverLimitScope = createContext<((to: NamedCarrier, line: InventoryLine, qty: number) => string | null) | null>(null);

export function GiveSheet({
  db,
  campaignId,
  titleOf,
  words,
  of = 1,
  remember,
  people,
  stashFirst = null,
  busy,
  onGive,
  onStash,
  onSomeoneElse,
  onClose,
}: {
  db: Db;
  campaignId: string;
  /** The title, naming what is given: "Give the silver ring", "Give 5 storm flasks", "Give Reed arrows ×18". */
  titleOf: (qty: number) => string;
  /** What goes, said once, where the title can't name it all (everything a person carries). */
  words?: string;
  /** How many there are; two or more have the count in the title, to step or type. */
  of?: number;
  /** The kind of thing, for who got the last one on this device: a line's is `keptKind`. */
  remember: string;
  people: readonly NamedCarrier[];
  /**
   * Variant "Stash first" (#1880; the Purse's Give, spec pack-tab PKT8): the Party Stash stands first among the rows, to
   * choose as a person is, and Give gives to it. With it, `onStash` is null: the stash is offered once.
   */
  stashFirst?: NamedCarrier | null;
  busy: boolean;
  onGive: (qty: number, to: NamedCarrier) => void;
  /** Send to party stash; null where the thing is in it already. */
  onStash: ((qty: number) => void) | null;
  /** Someone outside the party, by name; null where that can't be done. */
  onSomeoneElse: ((qty: number, name: string) => void) | null;
  onClose: () => void;
}) {
  const id = useId();
  // A heap may be 240 coins or 999 nails, so the count can be typed as well as stepped; null: all of it, however many that
  // now is (the stack may shrink on another device).
  const [typed, setTyped] = useState<string | null>(null);
  const qty = typed === null ? of : readTake(typed, of);
  const order = [...people].sort((a, b) => rankOf(a) - rankOf(b));
  const [picked, setPicked] = useState<string | null>(() => rememberedPlace('give', remember, [...(stashFirst ? [stashFirst.locationId!] : []), ...order.map((p) => p.actorId!)]));
  const [otherName, setOtherName] = useState('');
  const blocked = useBlockedSheet();
  const initials = circleInitials(order.map((p) => ({ id: p.actorId!, name: p.name })));

  /** Gives a good count, else says why not from the tapped button. */
  function withCount(button: Element | null, go: (count: number) => void) {
    if (busy) return;
    if (qty !== null) return go(qty);
    if (/^\d+$/.test((typed ?? '').trim()) && Number(typed) > of) return blocked.explain(`${of} at most.`, "That's the whole stack.", button);
    blocked.explain('Say how many: a whole number, 1 or more.', '', button);
  }

  function step(by: 1 | -1) {
    const next = (qty ?? (Number(typed) > of ? of : 0)) + by;
    if (next < 1) return blocked.explain('1 at least.', 'To keep them all, close this.', tappedButton());
    if (next > of) return blocked.explain(`${of} at most.`, "That's the whole stack.", tappedButton());
    setTyped(String(next));
  }

  const give = (button: Element) => withCount(button, (count) => {
    if (picked === OTHER && onSomeoneElse) {
      const name = otherName.trim();
      return name ? onSomeoneElse(count, name) : blocked.explain('Say who or what gets it.', '', button);
    }
    const to = stashFirst && picked === stashFirst.locationId ? stashFirst : order.find((p) => p.actorId === picked);
    if (!to) return blocked.explain('Choose who gets it.', '', button);
    rememberPlace('give', remember, picked!);
    onGive(count, to);
  });

  const title = titleOf(qty ?? of);
  const counted = (
    <div className="dialog__title dialog__title--large give-sheet__title">
      Give
      <TypedStepper id={`${id}-count`} label="How many" value={typed ?? String(of)} onChange={setTyped} onStep={step} wide={of > 999} />
      <span className="give-sheet__thing">{besideCount(title)}</span>
    </div>
  );

  return (
    <Dialog label={title} largeTitle firstRow={of > 1 ? counted : undefined} onClose={onClose}>
      {words && <p className="hoard-sheet__words">{words}</p>}
      {order.length === 0 && !stashFirst && !onSomeoneElse ? (
        // #1133 C-65 (Francis, 2026-12-19): the fact alone; Send to party stash says the rest.
        <p>No character can take it yet.</p>
      ) : (
        <PersonRows label="Who gets it">
          {stashFirst && <PersonRow name={stashFirst.name} dashed mark={<Icon name="locked-chest" size={24} />} checked={picked === stashFirst.locationId} onPick={() => setPicked(stashFirst.locationId)} />}
          {order.map((p) => (
            <PersonRow
              key={p.actorId}
              name={p.name}
              line={p.kind === 'hireling' ? 'Hireling' : undefined}
              dashed={rankOf(p) > 0}
              mark={
                p.kind === 'animal' && !p.portraitAssetId ? (
                  <Icon name="paw" size={24} />
                ) : p.portraitAssetId ? (
                  <Portrait db={db} campaignId={campaignId} assetId={p.portraitAssetId} name={p.name} initials={initials.get(p.actorId!)} />
                ) : (
                  initials.get(p.actorId!)
                )
              }
              checked={picked === p.actorId}
              onPick={() => setPicked(p.actorId)}
            />
          ))}
          {onSomeoneElse && <PersonRow name="Someone else" dashed mark={<Icon name="someone" size={24} />} checked={picked === OTHER} onPick={() => setPicked(OTHER)} />}
        </PersonRows>
      )}
      {picked === OTHER && onSomeoneElse && (
        <label className="field" htmlFor={`${id}-other`}>
          <span className="label">Who or what gets it</span>
          <input id={`${id}-other`} className="field__input" maxLength={100} value={otherName} onChange={(event) => setOtherName(event.target.value)} onFocus={(event) => aboveStackedFoot(event.currentTarget)} />
        </label>
      )}
      {blocked.sheet}
      <ActionBar pair>
        {onStash && (
          <button type="button" className="button-secondary" aria-busy={busy} onClick={(event) => withCount(event.currentTarget, onStash)}>
            <Icon name="locked-chest" size={24} />
            Send to party stash
          </button>
        )}
        <button type="button" className="button-primary" aria-busy={busy} onClick={(event) => give(event.currentTarget)}>
          <Icon name="open-palm" size={24} />
          Give
        </button>
      </ActionBar>
    </Dialog>
  );
}
