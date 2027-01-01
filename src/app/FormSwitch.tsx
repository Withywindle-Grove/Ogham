// The class form switch on the sheet's Combat section (07 `classes[].forms`; eq-8, ruled 2026-11-04,
// docs/design/rulings/m5b-pack-review-area-3-2026-11-04.md): one chip per form, the current one pressed. A tap
// switches at once (logged); gear the new form can't use comes off in the same change, carried, and a warning toast
// says what and why, with Undo, which switches back and puts the same gear on again, in one change (page 92 part 2,
// 92-9: the gear's change is out of sight). A switch that takes nothing off shows in its chips, no toast (92-7): a tap
// on the old form switches back. Someone who may not switch (another player) still taps and is told why from the chip
// (the pop-up from the button, 92-8): never a greyed button.
import { useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { setForm } from '../modules/characters/playState.ts';
import { carriesUnreadWords } from '../modules/expedition/personHolds.ts';
import { currentForm, equipBlocks, formsOf, type ClassForm } from '../modules/inventory/equipWarnings.ts';
import { loadInventory } from '../modules/inventory/inventory.ts';
import type { Value } from '../modules/library/expression.ts';
import { Chip } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { asItem } from './equipAsItem.ts';
import { loadEquipContext } from './EquipWarning.tsx';
import { registry } from './services.ts';
import { listWords, possessive } from '../core/nameWords.ts';
import { onScreen } from '../ui/onScreen.ts';

/** What the switch to a form takes off: each worn or held line the form can't use, with the reason; null when the pack couldn't be read. */
export async function gearOffIn(db: Db, user: CurrentUser, character: { id: string; campaignId: string }, formId: string): Promise<{ id: string; name: string; version: number; why: string }[] | null> {
  const [context, inventory] = await Promise.all([loadEquipContext(db, user.id, character.campaignId, character.id), loadInventory(db, character.campaignId)]);
  if (!context || !inventory) return null;
  const inForm = { ...(context.character as Record<string, Value>), formId };
  return inventory.lines
    .filter((l) => l.actorId === character.id && l.equipped)
    .flatMap((l) => {
      const why = equipBlocks(inForm, asItem(l, context), context.weaponRules ?? null)[0];
      return why ? [{ id: l.id, name: l.name, version: l.version, why }] : [];
    });
}

export function FormSwitch({
  db,
  user,
  character,
  klass,
  formId,
  canSwitch,
  onSwitched,
}: {
  db: Db;
  user: CurrentUser;
  character: { id: string; campaignId: string; ownerUserId: string | null; name: string };
  /** The class entry as the setting gives it; without forms the switch shows nothing. */
  klass: Value;
  /** The form kept with the character; null reads as the first form. */
  formId: string | null;
  /** Whether this person may switch (the owner or the GM, the character not archived). */
  canSwitch: boolean;
  /** After a switch or its Undo: the sheet and the Pack reload. */
  onSwitched: () => void;
}) {
  const toast = useToast();
  const blocked = useBlockedSheet();
  // The chips, so a refusal points at the one tapped (`Chip` hands its tap no event).
  const chips = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const forms = formsOf(klass);
  const current = currentForm(klass, formId);
  if (forms.length === 0 || !current) return null;

  /** Refused while the chip is still on screen: from the chip; the sheet gone since, the error toast. */
  function refused(message: string, chip: Element | null) {
    if (onScreen(chip)) blocked.explain(message, '', chip);
    else toast({ text: message, error: true });
  }

  async function switchTo(form: ClassForm, index: number) {
    const chip = chips.current?.children[index] ?? null;
    if (form.id === current!.id) return blocked.explain(`${character.name} is already in ${form.name}.`, '', chip);
    if (!canSwitch) return blocked.explain(`Only ${possessive(character.name)} player or the GM can switch the form.`, '', chip);
    if (busy) return;
    setBusy(true);
    try {
      const off = await gearOffIn(db, user, character, form.id);
      // What is worn isn't known: the form would change with gear left on that it can't use (#1990).
      if (!off) return refused(carriesUnreadWords(character.name), chip);
      const result = await runCommand(registry, db, user, setForm, { character, form: { id: form.id, name: form.name }, takeOff: off.map((l) => ({ id: l.id, version: l.version })) });
      if (!result.ok) {
        refused(result.message, chip);
        // Some of the gear may be off already: drawn as it is now.
        if (off.length > 0) onSwitched();
        return;
      }
      onSwitched();
      // Nothing came off: the chips show the new form (92-7); a tap on the old one switches back.
      if (off.length === 0) return;
      const cameOff = `${listWords(off.map((l) => l.name))} came off and ${off.length === 1 ? 'is' : 'are'} carried: ${off[0]!.why}`;
      // Undo is the switch back, putting the same gear on again in the same change (the log's Undo can't revert a
      // play-state row the switch made; this reads the same either way).
      const before = formId ? { id: current!.id, name: current!.name } : null;
      toast({
        text: `${character.name} is now in ${form.name}.`,
        warning: cameOff,
        onUndo: () =>
          void (async () => {
            const undone = await runCommand(registry, db, user, setForm, { character, form: before, putOn: off.map((l) => ({ id: l.id })) });
            if (!undone.ok) toast({ text: undone.message, error: true });
            // Drawn as it is now after a failure too: the form may be back with part of the gear still off.
            onSwitched();
          })(),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sheet__forms" role="group" aria-label="Form">
      <span className="sheet__forms-label">Form</span>
      <div ref={chips} className="sheet__forms-chips">
        {forms.map((form, index) => (
          <Chip key={form.id} pressed={form.id === current.id} onClick={() => void switchTo(form, index)}>
            {form.id === current.id ? `${form.name} ✓` : form.name}
          </Chip>
        ))}
      </div>
      {current.note && <p className="sheet__forms-note">{current.note}</p>}
      {blocked.sheet}
    </div>
  );
}
