// A class's forms (07 `classes[].forms`, eq-8) and the weapon and armour limits in play for the form a character is in.
// Read by the equip check (equipWarnings.ts). Pure.
import type { Value } from '../library/expression.ts';
import { plainTrimmed } from '../library/linkMarks.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const noteOf = (value: unknown) => plainTrimmed(value);

/** One of a class's forms (07 `classes[].forms`, eq-8): its own weapon and armour limits, or the class's where it has none. */
export interface ClassForm {
  id: string;
  name: string;
  weaponsAllowed: Value | null;
  armourAllowed: Value | null;
  note: string;
}

/** A class's forms as the app reads them: each with an id and a name; anything else is left out. */
export function formsOf(cls: Value): ClassForm[] {
  if (!isRecord(cls) || !Array.isArray(cls.forms)) return [];
  return cls.forms.flatMap((f) => {
    if (!isRecord(f) || typeof f.id !== 'string' || !f.id.trim()) return [];
    return [
      {
        id: f.id.trim(),
        name: noteOf(f.name) || f.id.trim(),
        weaponsAllowed: isRecord(f.weaponsAllowed) ? (f.weaponsAllowed as Value) : null,
        armourAllowed: isRecord(f.armourAllowed) ? (f.armourAllowed as Value) : null,
        note: noteOf(f.note),
      },
    ];
  });
}

/**
 * The form a character is in (eq-8): the one kept with the character when the class still has it, else the first the
 * class lists (a character who never switched is in the first form); null for a class without forms.
 */
export function currentForm(cls: Value, formId: Value): ClassForm | null {
  const forms = formsOf(cls);
  if (forms.length === 0) return null;
  return forms.find((f) => f.id === formId) ?? forms[0]!;
}

/** The limits the equip check reads: the current form's own, or the class's where the form has none. */
export function limitsInPlay(cls: Value, formId: Value): { weaponsAllowed: Value; armourAllowed: Value; form: ClassForm | null } {
  const form = currentForm(cls, formId);
  const own = isRecord(cls) ? cls : {};
  return {
    weaponsAllowed: form?.weaponsAllowed ?? (own.weaponsAllowed as Value) ?? null,
    armourAllowed: form?.armourAllowed ?? (own.armourAllowed as Value) ?? null,
    form,
  };
}
