// The GM's eye rows on an item's sheet (MG-5, #1035; spec 10b, "The GM's reveal", pt-30, B3, B5, B6; frame 85-F2,
// approved 2026-12-10): one row a fact the item hides (revealRows), each with the app's Eye toggle (06, ds-2): open,
// the players are shown it; shut, hidden. "It is magic" ("Players see the spark"), "Truly: <true name>" with its own
// words under it, then each other fact (its bonus, each power, a curse, the count, a hidden field). A tap opens the eye
// at once (inventory.tell) or shuts it again (inventory.untell); no toast, the eye glows once and a second tap undoes,
// the log keeps the Undo (page 92, 92-6, 92-7; table 92-T). A count never set stays a tap that says why (hard rule 10).
// A tap while the last one is still saving says "Still saving…" from the tapped eye (92-8).
import { gmChargeUnitOf } from '../core/chargeUnit.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { revealRows, type RevealRow } from '../modules/inventory/hiddenFacts.ts';
import { tellItem, untellItem, type InventoryLine, type NamedCarrier } from '../modules/inventory/inventory.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { EyeToggle, ListRow } from '../ui/parts.tsx';
import type { Run } from './packHelpers.ts';
import { countNotSet, notSetTitle, notSetWhy } from './RevealPopup.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import { plainTrimmed } from '../modules/library/linkMarks.ts';
import './RevealEyeRows.css';

/** The words of one eye row (85-F2): its title, and the quiet line under it. */
export function eyeRowWords(row: RevealRow, line: Pick<InventoryLine, 'chargesLeft' | 'chargesUsed'>, whole: Record<string, unknown> | null, secret: { total: number | null } | null): { title: string; sub: string } {
  const { fact, shown } = row;
  if (fact.id === 'magic') return { title: 'It is magic', sub: 'Players see the spark' };
  if (fact.id === 'name') {
    const words = plainTrimmed(whole?.description);
    return { title: fact.detail ? `Truly: ${fact.detail}` : fact.label, sub: words };
  }
  if (fact.id === 'charges') {
    const total = secret?.total ?? null;
    if (total === null) return { title: fact.label, sub: shown ? '' : 'Not set yet' };
    const left = shown && line.chargesLeft !== null ? line.chargesLeft : Math.max(0, total - line.chargesUsed);
    return { title: fact.label, sub: `${left} of ${total} left` };
  }
  return { title: fact.label, sub: fact.detail };
}

export function RevealEyeRows({
  line,
  entry,
  secret,
  carrier,
  db,
  user,
  run,
  busy,
}: {
  line: InventoryLine;
  entry: ResolvedEntry | null;
  secret: { total: number | null } | null;
  carrier: NamedCarrier;
  db: Db;
  user: CurrentUser;
  run: Run;
  busy: boolean;
}) {
  const blocked = useBlockedSheet();
  const { glow, glowClass } = useTapGlow();
  const whole = entry?.data ?? null;
  const rows = revealRows(
    { identified: line.identified !== false, revealedFields: line.revealedFields ?? [], details: line.details, chargesHidden: line.chargesHidden, category: line.category },
    whole,
    entry?.name ?? '',
  );
  const unit = gmChargeUnitOf(whole, line.details);
  const who = carrier.locationId !== null ? 'the party' : carrier.name;

  function tap(row: RevealRow) {
    if (busy) return blocked.explain('Still saving…', '', tappedButton());
    if (!row.shown && countNotSet(row.fact, secret)) return blocked.explain(notSetTitle(unit), notSetWhy(unit), tappedButton());
    const ref = { id: line.id, carrier, version: line.version };
    void run(async () => {
      const done = row.shown ? await runCommand(registry, db, user, untellItem, { line: ref, fact: row.fact.id }) : await runCommand(registry, db, user, tellItem, { line: ref, fact: row.fact.id });
      // No answer came back (offline, a network error): the sheet's problem line says so in words, not a blank.
      if (!done.ok && !done.message) return { ...done, message: row.shown ? 'Couldn’t hide it again. Try again.' : `Couldn’t tell ${who}. Try again.` };
      return done;
    }).then((ok) => {
      if (ok) glow(row.fact.id);
    });
  }

  return (
    <>
      {blocked.sheet}
      {rows.map((row) => {
        const { title, sub } = eyeRowWords(row, line, whole, secret);
        return (
          <ListRow
            key={row.fact.id}
            label
            title={title}
            sub={sub || undefined}
            control={
              <span className={glowClass('reveal-eye-rows__eye', row.fact.id)}>
                <EyeToggle label={`Shown to players: ${title}`} shown={row.shown} onChange={() => tap(row)} />
              </span>
            }
          />
        );
      })}
    </>
  );
}
