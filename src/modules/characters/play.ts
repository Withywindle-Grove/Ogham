// The Player screen's figures (ruled 2026-10-26: the glance screen for play): the fields that read as AC and the
// attack figure, the hit-point bar's segments, the class's skills in the pack's own style with their odds both
// ways (CS-5a), and the saves with the pack's short names. Pure; every name and number comes from the pack.
import { conSaveBonus, saveKeyOf, type BestFill, type Filled } from '../library/fills.ts';
import { situationScale, targetAdds, type TargetAtTimes } from '../library/skillTargets.ts';
import { successChance, type SkillChance } from '../library/skillChance.ts';
import type { FieldDefinition } from './fields.ts';
import { AC_KEY, signed } from './explain.ts';
import { acBonusCounts, armourStateOf, type AcBonus, type ClassUnarmouredAc, type PickedBonuses } from './bonuses.ts';
import { saveBonusesOn, saveBonusLead } from './saveBonuses.ts';
import { ruleDieFor } from './weaponDamage.ts';
import { alwaysOn, atTimesOn, type BonusesOnWeapon, type RollAtTimes } from './attackBonuses.ts';
import { adjustDice } from '../library/patches.ts';
import { readWordsOrBlocks, type RuleTextBlocks } from '../library/ruleText.ts';
import { skillOdds } from './skillOdds.ts';
import { withTyped, type TypedFigures } from './typedFigures.ts';
import { isAmmunition } from '../../core/useWords.ts';
import type { WeaponSkillModifier } from './weaponSkills.ts';
import type { NamedEffects } from '../inventory/thingConditions.ts';
import { plainTrimmed as text } from '../library/linkMarks.ts';

/**
 * The character's weapon skill for a weapon (weaponPenalty): its modifiers, or one alone. Specialised in a weapon outside
 * the class brings two, "Specialised" and "Not your class’s weapon", netted in the line (as-7).
 */
export type SkillOption = WeaponSkillModifier | readonly WeaponSkillModifier[] | null | undefined;
const skillList = (skill: SkillOption): readonly WeaponSkillModifier[] => (!skill ? [] : Array.isArray(skill) ? skill : [skill as WeaponSkillModifier]);

/** A weapon skill's figures as parts (as-4, as-7): each modifier's to-hit row and damage row, each only when it isn't zero. */
const skillParts = (skill: SkillOption) => ({
  hit: skillList(skill).flatMap((s) => (s.attack !== 0 ? [{ label: s.label, value: s.attack }] : [])),
  damage: skillList(skill).flatMap((s) => (s.damage !== 0 ? [{ label: s.label, value: s.damage }] : [])),
});

/** What one condition does to the whole damage, in words; empty for nothing. */
const limitsOf = (c: NamedEffects, halved = 'halved') => [c.halfDamage ? halved : '', c.minDamage !== null ? `at least ${c.minDamage}` : ''].filter(Boolean).join(', ');

/**
 * The conditions on a weapon as parts of its rolls (PKT6, #1878; `effectsOnThing`): what each adds to hit and to damage;
 * then what is done to the damage once all is added: halved once, rounded up, however many halve it, and never under the
 * highest `minDamage`. `limits` says that in words ("halved, at least 1"; null for neither). `damageRows` is one row for
 * each condition with all it does to the damage ("Bent", "−1, halved"), short so that its name has room; `notes` says the
 * rounding under them. `limitRows` leaves out what it adds, for a list that runs a total.
 */
function conditionParts(conditions: readonly NamedEffects[] = []) {
  const least = conditions.reduce<number | null>((most, c) => (c.minDamage === null ? most : Math.max(most ?? 0, c.minDamage)), null);
  return {
    hit: conditions.flatMap((c) => (c.attack !== 0 ? [{ label: c.name, value: c.attack }] : [])),
    damage: conditions.flatMap((c) => (c.damage !== 0 ? [{ label: c.name, value: c.damage }] : [])),
    limits: [conditions.some((c) => c.halfDamage) ? 'halved' : '', least !== null ? `at least ${least}` : ''].filter(Boolean).join(', ') || null,
    limitRows: conditions.flatMap((c) => {
      const value = limitsOf(c, 'halved, rounded up');
      return value ? [{ label: c.name, value }] : [];
    }),
    notes: conditions.some((c) => c.halfDamage) ? ['Round the half up.'] : [],
    damageRows: conditions.flatMap((c) => {
      const value = [c.damage !== 0 ? signed(c.damage) : '', limitsOf(c)].filter(Boolean).join(', ');
      return value ? [{ label: c.name, value }] : [];
    }),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const isAcField = (f: FieldDefinition) => /^(ac|armou?r class)$/i.test(f.key) || /^(ac|armou?r class)$/i.test(f.label);
/** A field that reads as an attack figure: linked to the attack fill, or labelled as the attack, the attack bonus or a THAC0 (a note in brackets is allowed; "Attacks per round" is not an attack figure). */
const isAttackField = (f: FieldDefinition) => /^attack(\.|$)/.test(f.fill ?? '') || /^(attack( bonus)?|thac0)(\s*\[.*\])?$/i.test(f.label.trim());

/** The fields that read as AC and as the attack figure (a sheet layout's AC, or one linked to the attack fill). */
export function combatFields(fieldDefs: readonly FieldDefinition[]): { ac: FieldDefinition | undefined; attack: FieldDefinition | undefined } {
  const byLabel = (test: (f: FieldDefinition) => boolean) => fieldDefs.find((f) => !f.hidden && test(f));
  return { ac: byLabel(isAcField), attack: byLabel(isAttackField) };
}

/**
 * The keys of every field the Armour class and Attack boxes show, kept out of Details: the AC field and every attack
 * field, not only the first (a layout may carry a THAC0 and an attack bonus both; Francis, 29 Nov 2026: "Attack does not
 * belong on details").
 */
export function combatFieldKeys(fieldDefs: readonly FieldDefinition[]): Set<string> {
  const { ac } = combatFields(fieldDefs);
  return new Set([...(ac ? [ac.key] : []), ...fieldDefs.filter((f) => !f.hidden && isAttackField(f)).map((f) => f.key)]);
}

/** The most segments the hit-point bar draws; past it, one continuous bar. */
export const HP_SEGMENTS_MOST = 20;

/**
 * The hit-point bar (M6-3, ruled 2026-10-26): one segment per HP up to 12, one per 5 HP above; each segment's
 * fill from 0 to 1 (a part-lost segment fills partly). No segments without a maximum. Past 20 segments (a most
 * above 100) it is one continuous bar, filled to the part left (plan m5b-sheet-revised 13: the pips cap at 20).
 */
export function hpSegments(current: number | null, max: number | null): { per: number; fills: number[] } {
  if (max === null || max < 1) return { per: 1, fills: [] };
  const now = Math.max(0, Math.min(current ?? 0, max));
  if (Math.ceil(max / 5) > HP_SEGMENTS_MOST) return { per: max, fills: [now / max] };
  const per = max > 12 ? 5 : 1;
  const count = Math.ceil(max / per);
  return {
    per,
    fills: Array.from({ length: count }, (_, i) => {
      const size = Math.min(per, max - i * per);
      return Math.max(0, Math.min(1, (now - i * per) / size));
    }),
  };
}

/** The attack sub-line from the scores ("Melee +1 · Missile −1"; CS-8), empty when the setting gives none. */
export function attackLine(filled: Filled): string {
  const parts: string[] = [];
  for (const kind of ['melee', 'missile']) {
    for (const [name, row] of Object.entries(filled)) {
      if (!name.startsWith('abilityModifiers.') || !isRecord(row) || typeof row[kind] !== 'number') continue;
      parts.push(`${kind.charAt(0).toUpperCase()}${kind.slice(1)} ${signed(row[kind] as number)}`);
    }
  }
  return parts.join(', ');
}

/** The class's progression row at a level (the highest at or below it). */
function progressionRow(klass: Record<string, unknown> | null, level: number): Record<string, unknown> | null {
  const rows = (Array.isArray(klass?.progression) ? klass.progression : []).filter(isRecord);
  return rows.filter((r) => typeof r.level === 'number' && r.level <= level).sort((a, b) => (b.level as number) - (a.level as number))[0] ?? null;
}

/**
 * Whether the class's attack figure is a bonus added to the d20, as the weapon's roll lines read it (`weaponRolls`):
 * any AC style but descending, from a class row whose figure is a bonus (`attackBonus`, or `attack` with no `thac0`).
 * The Player screen's Attack tile signs the figure then ("+1", as frame P1 of december/14 reads "+2").
 */
export function attackIsBonus(klass: Record<string, unknown> | null, level: number, direction: AcDirection | null): boolean {
  if (direction === 'descending') return false;
  const row = progressionRow(klass, level);
  return typeof row?.attackBonus === 'number' || (typeof row?.attack === 'number' && row.thac0 === undefined);
}

/** A to-hit part from outside the weapon's own figure: a weapon mode's `toHit` (ah-1, G-211), named by the mode. */
export interface AttackPart {
  label: string;
  value: number;
}

/**
 * A weapon's magic in its figures (mw-1, mw-2, mw-3; rulings m6-weapon-magic-bonus-2026-11-05 and -2): the parts that
 * add to both rolls (the weapon's `magicBonus`, and the drawn ammunition's under `attack.ammunitionBonus: "add"`), and
 * the notes the app shows but never applies (each `bonusVs`: "+3 vs bog lurkers", "damage +4 vs bog lurkers").
 */
export interface WeaponMagic {
  parts: AttackPart[];
  hitNotes: string[];
  damageNotes: string[];
}

export const NO_MAGIC: WeaponMagic = { parts: [], hitNotes: [], damageNotes: [] };

/** The words a figure's part or note carries when only the GM sees it (`weaponMagic`, a worn item's magic). */
export const HIDDEN_FROM_PLAYER = ' (hidden from the player)';

const sumOf = (parts: readonly { value: number }[]) => parts.reduce((n, p) => n + p.value, 0);

/** What is done to the whole damage, in words: a bonus's "doubled", then the conditions' "halved, at least 1"; null for nothing. */
const limitsWith = (times: readonly { value: string }[], limits: string | null) => [...times.map((t) => t.value), limits].filter(Boolean).join(', ') || null;

/** The magic's notes for a line under At hand's figure (mw-1): each once, the GM's ammunition note not repeated. */
export const magicNoteLines = (magic: WeaponMagic): string[] => [...new Set([...magic.hitNotes, ...magic.damageNotes])];

/**
 * A weapon's magic as the viewer may see it (mw-1 point 4, the armour rule of 2026-10-24): a bonus on an unidentified or
 * cursed weapon (bonusHidden) is left out of the player's numbers and notes entirely; the GM (`seesHidden`) sees it,
 * marked "(hidden from the player)". The ammunition's bonus (`ammo`: the stack the mode draws, its item data), under the
 * same hidden rule: where a rules set says `attack.ammunitionBonus: "add"` both count (mw-3); with no rule, from a launcher
 * with no magic bonus of its own (none or 0) the ammunition's counts (mw-5, ruling
 * m5b-attack-sheet-skill-and-ammunition-2026-11-10), and from a launcher with one only the launcher's counts and the GM
 * sees the ammunition's as a note (mw-4). A launcher bonus the viewer can't see (unidentified, cursed, negative) counts as
 * none for them. A curse, a negative bonus on the weapon or its ammunition, always counts, whatever the launcher and the
 * rule (as-5, ruling m5b-evening-rulings-2026-11-10), still hidden from the player. The ammunition's own `bonusVs` are
 * notes that name it ("Ember arrows, +3 vs bog lurkers"), never added, shown to whoever may see the ammunition's bonus,
 * under mw-4 too (as-6). An unidentified item's figures stay hidden from the player until it's identified; seeing them
 * after one use in a fight is M6's (id-1, deferred on purpose).
 */
export function weaponMagic(
  weapon: { name: string; data: Record<string, unknown>; category?: string; told?: readonly string[] },
  rulesSets: readonly Record<string, unknown>[],
  seesHidden: boolean,
  ammo: { name: string; data: Record<string, unknown>; category?: string; told?: readonly string[] } | null = null,
): WeaponMagic {
  const magic: WeaponMagic = { parts: [], hitNotes: [], damageNotes: [] };
  const bonusOf = (data: Record<string, unknown>) => {
    const value = isRecord(data.weapon) ? data.weapon.magicBonus : undefined;
    return typeof value === 'number' && Number.isInteger(value) && value !== 0 ? value : null;
  };
  // K22a: a bonus the GM told (the line's revealed fields hold "bonus") is the player's, curse or not.
  const toldOf = (thing: { told?: readonly string[] }) => thing.told?.includes('bonus') === true;
  const hiddenOf = (thing: { data: Record<string, unknown>; category?: string; told?: readonly string[] }) =>
    bonusHidden(
      {
        name: '',
        slot: null,
        armour: null,
        category: thing.category ?? text(thing.data.category),
        cursed: thing.data.cursed === true,
        ...(typeof thing.data.startsUnidentified === 'boolean' ? { startsUnidentified: thing.data.startsUnidentified } : {}),
        told: thing.told,
      },
      rulesSets,
    );
  const marked = (hidden: boolean) => (hidden ? HIDDEN_FROM_PLAYER : '');
  // Each `bonusVs` entry as a note under the roll it changes (mw-2); `named` leads it with the thing's name (the ammunition's).
  const notesVs = (data: Record<string, unknown>, hidden: boolean, named: string) => {
    const vs = isRecord(data.weapon) && Array.isArray(data.weapon.bonusVs) ? data.weapon.bonusVs.filter(isRecord) : [];
    for (const v of vs) {
      const against = text(v.against);
      if (!against) continue;
      if (typeof v.bonus === 'number' && Number.isInteger(v.bonus)) magic.hitNotes.push(`${named}${signed(v.bonus)} vs ${against}${marked(hidden)}`);
      else if (typeof v.damage === 'number' && Number.isInteger(v.damage)) magic.damageNotes.push(`${named}damage ${signed(v.damage)} vs ${against}${marked(hidden)}`);
    }
  };
  const own = bonusOf(weapon.data);
  // A negative bonus is a curse: hidden from the player even where `cursed` is a GM-hidden field their copy lacks (#594 review).
  const ownHidden = !toldOf(weapon) && (hiddenOf(weapon) || (own !== null && own < 0));
  if (!ownHidden || seesHidden) {
    if (own !== null) magic.parts.push({ label: `${weapon.name}, magic${marked(ownHidden)}`, value: own });
    notesVs(weapon.data, ownHidden, '');
  }
  const attack = merged(rulesSets).attack;
  const bonus = ammo ? bonusOf(ammo.data) : null;
  const ammoHidden = ammo ? !toldOf(ammo) && (hiddenOf(ammo) || (bonus !== null && bonus < 0)) : false;
  // The ammunition counts under mw-3 (the rule adds both) or mw-5 (no rule, a launcher with no bonus of its own). A
  // launcher bonus this viewer can't see counts as none, so the missing row doesn't give the bow away (#606 review). A
  // curse (a negative bonus) always counts, whatever the launcher and the rule (as-5); it stays hidden from the player.
  // A cursed launcher isn't "a launcher with a bonus of its own" that silences the ammunition's (Design, 2026-11-10,
  // built not ruled: both count).
  const launcherHas = own !== null && own > 0 && (!ownHidden || seesHidden);
  const ammoCounts = (isRecord(attack) && attack.ammunitionBonus === 'add') || !launcherHas || (bonus !== null && bonus < 0);
  if (ammo && bonus !== null) {
    if (ammoCounts) {
      if (!ammoHidden || seesHidden) magic.parts.push({ label: `${ammo.name}, magic${marked(ammoHidden)}`, value: bonus });
    } else if (seesHidden) {
      // mw-4: with no rule, from a magic launcher, the app adds nothing and notes the ammunition's bonus for the GM.
      const note = `${ammo.name}, magic ${signed(bonus)}. Not added: the rules don’t say.`;
      magic.hitNotes.push(note);
      magic.damageNotes.push(note);
    }
  }
  // The ammunition's bonus against a kind of foe: a note naming it, never added, shown to whoever may see the
  // ammunition's bonus, also where its plain bonus is the GM's mw-4 note (as-6).
  if (ammo && (!ammoHidden || seesHidden)) notesVs(ammo.data, ammoHidden, `${ammo.name}, `);
  return magic;
}

/**
 * The die a rule sets for every weapon (of-8, ruleWeaponDamage) with the patches' deltas on `weapon.damage` after it
 * (`damageDelta`, lineInPlay: "d6" with Bone −1 → "d6−1"); null when no rule sets one. The one reading for the at-hand
 * figure, its breakdown and the mode sheet's rows.
 */
export function ruleDamage(rulesSets: readonly Record<string, unknown>[], damageDelta: number, item: unknown): string | null {
  const ruleDie = ruleDieFor(item, rulesSets);
  if (!ruleDie) return null;
  return damageDelta !== 0 ? (adjustDice(ruleDie, damageDelta) ?? ruleDie) : ruleDie;
}

/**
 * A weapon at hand's attack bonus and damage (M5 gate C3, ruled 2026-11-01; 05 At hand): "+2 · 1d8+1", or with a
 * weapon that is both "Melee +2 · 1d4+1 · Missile +0 · 1d4". The bonus is the class's attack bonus at this level (the
 * progression row's `attackBonus`, or its `attack` when the row has no `thac0`; 07 classes) plus the scores' melee
 * or missile modifier (the same rows as the Player screen's "Melee +1 · Missile −1"), by the weapon's Melee and
 * Missile tags. The damage is the pack's `weapon.damage` plus, when the rules set's `attack.damageScore` names a score
 * (C3's follow-up, ruled 2026-11-01; 07), that score's modifier for the weapon's kind (its melee or missile column, so
 * a score with only a melee modifier adds to melee damage alone). Without a class attack bonus, the damage shows
 * alone; without `damageScore`, the die alone; nothing at all for an item that isn't a weapon. With descending AC
 * (`options.direction`, the campaign's `ac-style`; A4, bq3-13) the figure is the class's target number at this level
 * (`thac0`) less the score's modifier, after the attack field's name ("THAC0 19 · 1d8"). A rules set's
 * `attack.weaponDamage` (of-8; weaponDamage.ts) replaces every weapon's own die, and `options.damageReason` (the
 * rule's reason, weaponDamageRule) follows the damage: "+2 · d6+1 · All weapons d6".
 */
export function weaponFigures(
  item: Record<string, unknown> | null | undefined,
  filled: Filled,
  klass: Record<string, unknown> | null,
  level: number,
  rulesSets: readonly Record<string, unknown>[] = [],
  options: { direction?: AcDirection; targetLabel?: string; damageReason?: string | null; damageDelta?: number; attack?: AttackPart | null; magic?: WeaponMagic; skill?: SkillOption; conditions?: readonly NamedEffects[] } & BonusesOnWeapon = {},
): string | null {
  const { damageReason = null, damageDelta = 0 } = options;
  // The weapon's magic (mw-1, mw-3) adds to both rolls; its notes (bonusVs) follow the figure, never applied.
  const magic = options.magic ?? NO_MAGIC;
  const magicSum = magic.parts.reduce((n, p) => n + p.value, 0);
  // A weapon skill's bonus or penalty (as-4) counts in both, as on the Attack sheet.
  const skillHit = skillList(options.skill).reduce((n, s) => n + s.attack, 0);
  const skillDamage = skillList(options.skill).reduce((n, s) => n + s.damage, 0);
  // The conditions on the weapon (PKT6): what they add, and what they do to the whole damage ("1d8−1 (halved)").
  const marked = conditionParts(options.conditions);
  const markedHit = marked.hit.reduce((n, p) => n + p.value, 0);
  const markedDamage = marked.damage.reduce((n, p) => n + p.value, 0);
  const delta = (options.attack?.value ?? 0) + skillHit + magicSum + markedHit;
  // Ammunition carries a `weapon` block only for its bonus (mw-3): it has no figure of its own.
  if (!item || !isRecord(item.weapon) || isAmmunition(item.category)) return null;
  // A rule that sets every weapon's die (of-8) wins over the weapon's own, then takes the patches' deltas
  // (`damageDelta`, lineInPlay: "d6" with Bone −1 → "d6−1"); the reason follows the damage when given.
  const ruleDie = ruleDieFor(item, rulesSets);
  const damage = ruleDamage(rulesSets, damageDelta, item) ?? text(item.weapon.damage);
  const row = progressionRow(klass, level);
  // With descending AC the figure is the target number (`thac0`), which a score's modifier lowers (A4, bq3-13).
  const descending = options.direction === 'descending';
  const target = typeof row?.thac0 === 'number' ? row.thac0 : typeof row?.attack === 'number' && row.attackBonus === undefined ? row.attack : null;
  const classBonus = descending ? target : typeof row?.attackBonus === 'number' ? row.attackBonus : typeof row?.attack === 'number' && row.thac0 === undefined ? row.attack : null;
  const tags = [...(Array.isArray(item.weaponTags) ? item.weaponTags : []), ...(Array.isArray(item.weapon.qualities) ? item.weapon.qualities : [])].map((t) => String(t).toLowerCase());
  const kinds = (['melee', 'missile'] as const).filter((k) => tags.includes(k));
  // The rule's reason goes with the rule's die: not beside a class's or a kindred's own dice (#2598).
  const reason = ruleDie && (kinds.length > 0 ? kinds : [null]).some((k) => !alwaysOn(options, k).dice) ? damageReason : null;
  const scoreBonus = (kind: 'melee' | 'missile' | null) =>
    sumOf(alwaysOn(options, kind).hit) +
    Object.entries(filled).reduce((sum, [name, value]) => (name.startsWith('abilityModifiers.') && kind !== null && isRecord(value) && typeof value[kind] === 'number' ? sum + (value[kind] as number) : sum), 0);
  const attack = merged(rulesSets).attack;
  const damageScore = isRecord(attack) ? text(attack.damageScore) : '';
  const damageRow = damageScore ? filled[`abilityModifiers.${damageScore}`] : undefined;
  const damageFor = (kind: 'melee' | 'missile' | null) => {
    const always = alwaysOn(options, kind);
    const mod = (kind && isRecord(damageRow) && typeof damageRow[kind] === 'number' ? (damageRow[kind] as number) : 0) + skillDamage + magicSum + markedDamage + sumOf(always.damage);
    const die = damage && always.dice ? always.dice.dice : damage;
    const sum = die && mod !== 0 ? `${die}${signed(mod)}` : die;
    const limits = limitsWith(always.times, marked.limits);
    return sum && limits ? `${sum} (${limits})` : sum;
  };
  const bonusFor = (kind: 'melee' | 'missile' | null) => (classBonus === null ? null : descending ? acNumber(classBonus - scoreBonus(kind) - delta) : signed(classBonus + scoreBonus(kind) + delta));
  if (kinds.length < 2) {
    const kind = kinds[0] ?? null;
    const bonus = bonusFor(kind);
    const parts = [bonus !== null && descending && options.targetLabel ? `${options.targetLabel} ${bonus}` : bonus, damageFor(kind), reason].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : null;
  }
  // Both kinds: each with its own bonus; the damage once when it's the same both ways, else beside each.
  const sameDamage = damageFor('melee') === damageFor('missile');
  const parts = kinds.flatMap((k) => {
    const name = k === 'melee' ? 'Melee' : 'Missile';
    const bonus = bonusFor(k);
    if (sameDamage) return bonus === null ? [] : [`${name} ${bonus}`];
    return [bonus === null ? `${name} ${damageFor(k)}` : `${name} ${bonus}`, ...(bonus === null ? [] : [damageFor(k)])];
  });
  const all = [...(sameDamage ? [...parts, damageFor('melee')] : parts), reason];
  const shown = all.filter(Boolean);
  return shown.length > 0 ? shown.join(', ') : null;
}

/**
 * A weapon at hand's breakdown (sq-4, 2026-11-04: its figure opens a breakdown like every other figure): one row per
 * part of the line weaponFigures shows, with the same numbers. The class's figure at this level ("Lantern Warden at
 * level 3 · +2"); then for each of the weapon's kinds the scores' modifier and the attack with it ("Melee · STR +1 ·
 * +3"); then the damage ("Damage · 1d8", or the rule's die named by its reason), and each kind's damage with the
 * `attack.damageScore` modifier ("Damage · MUS +1 · 1d8+1"). Empty for an item that isn't a weapon. A weapon's magic
 * (mw-1, mw-3; `options.magic`) adds a row to each, in the same running way ("Fenblade, magic +1 · +3"); its bonusVs
 * notes follow as rows of their own. A weapon skill's bonus or penalty (as-4; `options.skill`) adds the same way, before the
 * magic ("Specialised +1 · +4"), and a condition on the weapon after it (PKT6: "Bent −1 · +3").
 */
export function weaponBreakdown(
  item: Record<string, unknown> | null | undefined,
  filled: Filled,
  klass: Record<string, unknown> | null,
  level: number,
  rulesSets: readonly Record<string, unknown>[] = [],
  options: {
    direction?: AcDirection;
    damageReason?: string | null;
    damageDelta?: number;
    klassName?: string | null;
    shortName?: (ability: string) => string;
    /** A weapon mode's own to-hit (ah-1, G-211): its own row, named by the mode. */
    attack?: AttackPart | null;
    /** Where the damage die comes from when it isn't the weapon's own (a mode's die: "Damage, Ember arrows"). */
    damageSource?: string | null;
    /** The weapon's magic as the viewer may see it (weaponMagic). */
    magic?: WeaponMagic;
    /** The character's weapon skill for it (as-4, as-7; weaponPenalty): specialised, a penalty, or both. */
    skill?: SkillOption;
    /** What the conditions on it do (PKT6; `effectsOnThing`). */
    conditions?: readonly NamedEffects[];
  } & BonusesOnWeapon = {},
): { label: string; value: string }[] {
  const { damageReason = null, damageDelta = 0, shortName = (a: string) => a } = options;
  const magic = options.magic ?? NO_MAGIC;
  const marked = conditionParts(options.conditions);
  if (!item || !isRecord(item.weapon) || isAmmunition(item.category)) return [];
  const ruleDie = ruleDieFor(item, rulesSets);
  const row = progressionRow(klass, level);
  const descending = options.direction === 'descending';
  const target = typeof row?.thac0 === 'number' ? row.thac0 : typeof row?.attack === 'number' && row.attackBonus === undefined ? row.attack : null;
  const classBonus = descending ? target : typeof row?.attackBonus === 'number' ? row.attackBonus : typeof row?.attack === 'number' && row.thac0 === undefined ? row.attack : null;
  const tags = [...(Array.isArray(item.weaponTags) ? item.weaponTags : []), ...(Array.isArray(item.weapon.qualities) ? item.weapon.qualities : [])].map((t) => String(t).toLowerCase());
  const kinds = (['melee', 'missile'] as const).filter((k) => tags.includes(k));
  const mods = (kind: string) =>
    Object.entries(filled).flatMap(([name, value]) => (name.startsWith('abilityModifiers.') && isRecord(value) && typeof value[kind] === 'number' ? [{ ability: name.slice('abilityModifiers.'.length), value: value[kind] as number }] : []));
  const show = (n: number) => (descending ? acNumber(n) : signed(n));
  const kindName = (k: string) => `${k.charAt(0).toUpperCase()}${k.slice(1)}`;
  // What always holds (#2598): in the running rows of a weapon of one kind; by its own amount on one of two kinds.
  const two = kinds.length === 2;
  const always = alwaysOn(options, ...(kinds.length > 0 ? kinds : [null]));
  const ownDice = two ? null : always.dice;
  const damage = ownDice?.dice ?? ruleDamage(rulesSets, damageDelta, item) ?? text(item.weapon.damage);
  const rows: { label: string; value: string }[] = [];
  if (classBonus !== null) {
    rows.push({ label: options.klassName ? `${options.klassName} at level ${level}` : `Class at level ${level}`, value: show(classBonus) });
    for (const kind of kinds) {
      const each = mods(kind);
      if (each.length === 0) continue;
      const sum = each.reduce((n, m) => n + m.value, 0);
      rows.push({ label: [kindName(kind), ...each.map((m) => `${shortName(m.ability)} ${signed(m.value)}`)].join(', '), value: show(descending ? classBonus - sum : classBonus + sum) });
    }
    // A mode's own to-hit (ah-1): its row adds to the weapon's one kind (or to the class's figure without one).
    const part = options.attack;
    if (part && part.value !== 0) {
      const sum = kinds.length === 1 ? mods(kinds[0]!).reduce((n, m) => n + m.value, 0) : 0;
      rows.push({ label: `${part.label}, ${signed(part.value)}`, value: show(descending ? classBonus - sum - part.value : classBonus + sum + part.value) });
    }
    // The weapon skill (as-4), then the weapon's magic (mw-1, mw-3): each part adds on, as the figure's line counts it.
    let running = (kinds.length === 1 ? mods(kinds[0]!).reduce((n, m) => n + m.value, 0) : 0) + (part?.value ?? 0);
    for (const m of [...(two ? [] : always.hit), ...skillParts(options.skill).hit, ...magic.parts, ...marked.hit]) {
      running += m.value;
      rows.push({ label: `${m.label} ${signed(m.value)}`, value: show(descending ? classBonus - running : classBonus + running) });
    }
    if (two) for (const m of always.hit) rows.push({ label: m.label, value: signed(m.value) });
    for (const note of magic.hitNotes) rows.push({ label: note, value: 'not counted' });
  }
  if (damage) {
    rows.push({ label: ownDice ? `Damage, ${ownDice.label}` : ruleDie && damageReason ? `Damage, ${damageReason}` : !ruleDie && options.damageSource ? `Damage, ${options.damageSource}` : 'Damage', value: damage });
    const attack = merged(rulesSets).attack;
    const damageScore = isRecord(attack) ? text(attack.damageScore) : '';
    const damageRow = damageScore ? filled[`abilityModifiers.${damageScore}`] : undefined;
    for (const kind of kinds) {
      const mod = isRecord(damageRow) && typeof damageRow[kind] === 'number' ? (damageRow[kind] as number) : 0;
      if (mod === 0) continue;
      rows.push({ label: [kinds.length > 1 ? `${kindName(kind)} damage` : 'Damage', `${shortName(damageScore)} ${signed(mod)}`].join(', '), value: `${damage}${signed(mod)}` });
    }
    // The skill (as-4) and the magic (mw-1) add to the damage too, after the score's modifier for a weapon of one kind.
    let running = kinds.length === 1 && isRecord(damageRow) && typeof damageRow[kinds[0]!] === 'number' ? (damageRow[kinds[0]!] as number) : 0;
    for (const m of [...(two ? [] : always.damage), ...skillParts(options.skill).damage, ...magic.parts, ...marked.damage]) {
      running += m.value;
      rows.push({ label: `Damage, ${m.label} ${signed(m.value)}`, value: running === 0 ? damage : `${damage}${signed(running)}` });
    }
    if (two) for (const m of always.damage) rows.push({ label: `Damage, ${m.label}`, value: signed(m.value) });
    if (two && always.dice) rows.push({ label: `Damage, ${always.dice.label}`, value: always.dice.dice });
    rows.push(...always.times.map((t) => ({ ...t, label: `Damage, ${t.label}` })));
    rows.push(...marked.limitRows.map((r) => ({ ...r, label: `Damage, ${r.label}` })));
    for (const note of magic.damageNotes) rows.push({ label: note, value: 'not counted' });
  }
  return rows;
}

/** One part of a roll on the Attack sheet (as-1): its name and its own figure, never a running total. */
export interface RollPart {
  label: string;
  value: string;
}

/**
 * One roll on the Attack sheet (as-1, ruling m5b-attack-sheet-clarity-2026-11-10): the dice the player rolls, the plain
 * line ("Roll 1d20 + 1 to hit", "Roll 1d6 − 1 for damage"), a note under it in words where the roll is read some other
 * way, and its parts as rows, each with its own figure.
 */
export interface AttackRoll {
  roll: 'hit' | 'damage';
  /** The dice as written ("1d20", "1d6", a rule's "d6"): the glyph beside the line is the first die in it. */
  dice: string;
  line: string;
  /**
   * What the line adds to the dice, the sum of its rows' figures (0 when the line adds nothing). Worked out here, once:
   * the Player screen's weapon in hand (dec-13 C14) reads it rather than adding the parts again.
   */
  adds: number;
  /** Which of a weapon's two kinds this roll is for ("in melee", "as a missile"), when it has both and they differ; else null. */
  which: 'melee' | 'missile' | null;
  /**
   * A to-hit read against a target figure (descending AC): its line has no "to hit", and nothing that shows it may add
   * one (as-1: never roll-high-and-add). False for damage and for a to-hit that adds to a bonus.
   */
  againstTarget: boolean;
  /** The damage of a light's fuel is its fire's, once lit, not the flask's ("d8 fire damage, if lit"; Francis, 30 Dec 2026). */
  burning?: true;
  /** What a condition on the weapon does to the whole damage, in words ("halved, at least 1"; PKT6); null for nothing, and to hit. */
  limits: string | null;
  /**
   * A line in words just under the roll's line, for the Roll card; null. None is set today: the one there was, on who
   * reads a hit made against a target, went with tfw-2 (2026-11-19; voice rule 16).
   */
  lineNote: string | null;
  /** Lines in words under the parts, never added: a bonus against a kind of foe, the GM's ammunition note (mw-1, mw-4). */
  notes: string[];
  parts: RollPart[];
  /** The same roll in each situation that a bonus of the character names (#2598): in no figure above. */
  atTimes: RollAtTimes[];
}

/** What a roll's line adds: nothing for a zero (as-1: "Roll 1d20 to hit"), " + 2", or " − 1" for a negative. */
export const rollAdds = (n: number) => (n === 0 ? '' : n > 0 ? ` + ${n}` : ` − ${-n}`);

/**
 * A weapon's rolls for the Attack sheet (as-1, plan m5b-attack-sheet-clarity): the to-hit roll first, then the damage,
 * each a line carrying the sum and its parts as rows with their own figures (the class at its level, each score's
 * modifier by its full name and score, the mode's own to-hit, the weapon's die, the rules' change to it, the damage
 * score's modifier, or that it doesn't add in words). A weapon both melee and missile has a to-hit roll for each, and a
 * damage roll for each when they differ. With descending AC the class's figure is a target, never added: the line says
 * the die and what the scores add, with no "to hit" and no note under it (tfw-2, 2026-11-19), and the class's row says
 * the target ("hits armour 0 on 19"). No to-hit roll without the class's figure; no damage roll without a die; none for
 * a non-weapon.
 *
 * Each roll's figures are a list of parts summed for its line: a magic weapon's bonus (mw-1) and, where the setting
 * adds it, its ammunition's (mw-3) are parts of both rolls ("Fenblade, magic +1"); a bonus against a kind of foe is a
 * note under the roll it changes, never added (mw-1, mw-2). A weapon skill (as-4) is a part too, before the magic:
 * "Specialised" in both rolls, "Not a weapon skill of yours" or "Not your class’s weapon" to hit. A condition on the
 * weapon (PKT6) is a part after them, by its name ("Bent −1"); one that halves the damage or sets its least is a row in
 * words, and the line ends with it ("Roll 1d8 + 1 for damage, halved, at least 1").
 */
export function weaponRolls(
  item: Record<string, unknown> | null | undefined,
  filled: Filled,
  klass: Record<string, unknown> | null,
  level: number,
  rulesSets: readonly Record<string, unknown>[] = [],
  options: {
    direction?: AcDirection;
    damageReason?: string | null;
    damageDelta?: number;
    klassName?: string | null;
    /** A score's full name ("Nimbleness"). */
    longName?: (ability: string) => string;
    /** A score's value, shown after its name ("Nimbleness 13") when known. */
    scoreOf?: (ability: string) => number | null;
    /** A weapon mode's own to-hit (ah-1, G-211): its own row, named by the mode. */
    attack?: AttackPart | null;
    /** Where the die comes from when it isn't the weapon's own (a mode's die: "Ember arrows"). */
    damageSource?: string | null;
    /** It is what a light burns (`fuelIds`), so its damage is from the fire. */
    burning?: boolean;
    /** The weapon's magic as the viewer may see it (weaponMagic). */
    magic?: WeaponMagic;
    /** The character's weapon skill for it (as-4, as-7; weaponPenalty): a row "Specialised" in both rolls, a penalty to hit, or both. */
    skill?: SkillOption;
    /** What the conditions on it do (PKT6; `effectsOnThing`): each a row by its name ("Bent −1"). */
    conditions?: readonly NamedEffects[];
  } & BonusesOnWeapon = {},
): AttackRoll[] {
  const magic = options.magic ?? NO_MAGIC;
  const skill = skillParts(options.skill);
  const marked = conditionParts(options.conditions);
  const { damageReason = null, damageDelta = 0, longName = (a: string) => a } = options;
  if (!item || !isRecord(item.weapon) || isAmmunition(item.category)) return [];
  const ruleDie = ruleDieFor(item, rulesSets);
  const die = ruleDie ?? text(item.weapon.damage);
  const row = progressionRow(klass, level);
  const descending = options.direction === 'descending';
  const target = typeof row?.thac0 === 'number' ? row.thac0 : typeof row?.attack === 'number' && row.attackBonus === undefined ? row.attack : null;
  const classFigure = descending ? target : typeof row?.attackBonus === 'number' ? row.attackBonus : typeof row?.attack === 'number' && row.thac0 === undefined ? row.attack : null;
  const tags = [...(Array.isArray(item.weaponTags) ? item.weaponTags : []), ...(Array.isArray(item.weapon.qualities) ? item.weapon.qualities : [])].map((t) => String(t).toLowerCase());
  const kinds = (['melee', 'missile'] as const).filter((k) => tags.includes(k));
  const each: ('melee' | 'missile' | null)[] = kinds.length > 0 ? kinds : [null];
  const scoreName = (ability: string) => {
    const score = options.scoreOf?.(ability) ?? null;
    return score === null ? longName(ability) : `${longName(ability)} ${score}`;
  };
  const toHitMods = (kind: 'melee' | 'missile' | null) =>
    kind === null
      ? []
      : Object.entries(filled).flatMap(([name, value]) =>
          name.startsWith('abilityModifiers.') && isRecord(value) && typeof value[kind] === 'number' ? [{ label: scoreName(name.slice('abilityModifiers.'.length)), value: value[kind] as number }] : [],
        );
  const suffix = (kind: string | null) => (kinds.length < 2 ? '' : kind === 'melee' ? ', in melee' : ', as a missile');
  const rolls: AttackRoll[] = [];
  if (classFigure !== null) {
    const klassRow = options.klassName ? `${options.klassName}, level ${level}` : `Class, level ${level}`;
    for (const kind of each) {
      // The figures that add to the roll, each its own row; the line carries their sum.
      const adds: AttackPart[] = [...(descending ? [] : [{ label: klassRow, value: classFigure }]), ...toHitMods(kind), ...alwaysOn(options, kind).hit, ...(options.attack ? [options.attack] : []), ...skill.hit, ...magic.parts, ...marked.hit];
      const sum = adds.reduce((n, p) => n + p.value, 0);
      const parts: RollPart[] = [...(descending ? [{ label: klassRow, value: `hits armour 0 on ${acNumber(classFigure)}` }] : []), ...adds.map((p) => ({ label: p.label, value: signed(p.value) }))];
      rolls.push({
        roll: 'hit',
        dice: '1d20',
        line: descending ? `Roll 1d20${rollAdds(sum)}${suffix(kind)}` : `Roll 1d20${rollAdds(sum)} to hit${suffix(kind)}`,
        adds: sum,
        which: kinds.length < 2 ? null : kind,
        againstTarget: descending,
        limits: null,
        lineNote: null,
        notes: magic.hitNotes,
        parts,
        atTimes: atTimesOn(options, kind, { roll: 'hit', dice: '1d20', adds: sum, limits: null }),
      });
    }
  }
  if (die) {
    const attack = merged(rulesSets).attack;
    const damageScore = isRecord(attack) ? text(attack.damageScore) : '';
    const damageRow = damageScore ? filled[`abilityModifiers.${damageScore}`] : undefined;
    const dieRow = ruleDie ? (damageReason ?? 'Every weapon') : (options.damageSource ?? (options.burning ? 'Fire' : text(item.name) || 'Weapon'));
    const damage = kinds.length > 0 ? kinds : [null];
    const built = damage.map((kind): AttackRoll => {
      const always = alwaysOn(options, kind);
      const dice = always.dice?.dice ?? die;
      const limits = limitsWith(always.times, marked.limits);
      const adds: AttackPart[] = [];
      const parts: RollPart[] = [{ label: always.dice?.label ?? dieRow, value: dice }];
      const withDie = ruleDie && !always.dice ? damageDelta : 0;
      if (withDie !== 0) adds.push({ label: 'Changed by your rules', value: withDie });
      if (isRecord(damageRow)) {
        const mod = kind ? damageRow[kind] : undefined;
        if (typeof mod === 'number') adds.push({ label: scoreName(damageScore), value: mod });
        else if (kind && Object.values(damageRow).some((v) => typeof v === 'number')) parts.push({ label: longName(damageScore), value: kind === 'missile' ? 'not added to a missile' : 'not added in melee' });
      }
      adds.push(...always.damage, ...skill.damage, ...magic.parts);
      parts.push(...adds.map((p) => ({ label: p.label, value: signed(p.value) })), ...always.times, ...marked.damageRows);
      const sum = [...adds, ...marked.damage].reduce((n, p) => n + p.value, 0);
      return { roll: 'damage', dice, line: `Roll ${dice}${rollAdds(sum)} for ${options.burning ? 'fire damage, if lit' : 'damage'}${suffix(kind)}`, ...(options.burning ? { burning: true as const } : {}), adds: sum, which: kinds.length < 2 ? null : kind, againstTarget: false, limits, lineNote: null, notes: [...marked.notes, ...magic.damageNotes], parts, atTimes: atTimesOn(options, kind, { roll: 'damage', dice, adds: sum, withDie, limits }) };
    });
    // Both kinds alike: one damage roll, without "in melee" or "as a missile".
    const same = (of: (roll: AttackRoll) => unknown) => built.length === 2 && JSON.stringify(of(built[0]!)) === JSON.stringify(of(built[1]!));
    const alike = same((r) => r.parts) && same((r) => r.atTimes);
    const shown = alike ? [{ ...built[0]!, line: built[0]!.line.replace(/, in melee$/, ''), which: null }] : built;
    rolls.push(...shown.map((r) => (r.limits ? { ...r, line: `${r.line}, ${r.limits}` } : r)));
  }
  return rolls;
}

interface SkillRow {
  code: string;
  name: string;
  /** In the pack's own style: "2-in-6", "35%", or the value as the pack gives it. */
  shown: string;
  /** Both ways ("Succeeds on 1–2, 2 in 6"), when the style says how it's rolled. */
  odds: string | null;
  /** Its chance of success, to compare it with another skill (ex-3, ga-4; skillChance.ts); null when the notation doesn't say. */
  chance: SkillChance | null;
  /** The GM rolls it secretly (the class's gmRolls, or the rules set skill's). */
  gmRolls: boolean;
  /** Targets that hold only in a situation (#2532; fills.ts skillTargetsAtTimes), in the skill's own style: "5+", "foraging". */
  atTimes?: readonly { shown: string; when: string }[];
  /**
   * The picked traits that give it a chance (#2662), each by its name with the chance in the skill's own style: the one
   * its figure is, with no `when`, and those that hold only in a situation. Absent without.
   */
  fromTraits?: readonly { name: string; shown: string; when?: string }[];
  /** The race's number is the one that counts (sr-2: a kindred's change shows as a tag). */
  byRace?: boolean;
  /** Present when its figure is typed in Edit (#1846): the setting's own; null when it gives none. */
  given?: Pick<SkillRow, 'shown' | 'chance'> | null;
  /** Everyone's skill (the rules set's `skills`) or the class's own (sr-2). */
  group: 'everyone' | 'class';
  /**
   * What the skill does, in the pack's words (R3-13): the rules set skill's `notes`, else the class's `skills.notes`
   * entry for it (G-210). Absent when the pack says nothing; a class's `skills.notes` written as one string is the
   * class-wide line (`skills.note`), never one skill's text.
   */
  text?: string;
  /** Those words when the pack writes them in pf-18's blocks (99-P8): its page sets them out. Absent for plain words. */
  textBlocks?: RuleTextBlocks;
}

/**
 * A skill's row: on its own, or an everyone's skill standing for class skills (plf-1, ga-4). `fromClass` comes only
 * with `hides`: a row that stands for no class skill can't take its chance from one.
 */
export type Skill = SkillRow &
  (
    | { hides?: undefined; fromClass?: undefined }
    | {
        /**
         * The class's own skills it stands for: named in its `fill.best`, at this level, and comparable, so they have
         * no row of their own. Kept for what reads a character's skills beyond the list (an activity's skill;
         * `everySkill`) and for their Expertise line in this row's pop-up (pfb-4).
         */
        hides: Skill[];
        /** The class skill whose chance is the one used (plf-3, plf-12): its name and chance in the class's own style (pfb-1). */
        fromClass?: { name: string; shown: string };
      }
  );

/**
 * The skills with those the list folds into another's row (`Skill.hides`): what an activity reads of a character. A
 * class skill two everyone's skills stand for comes twice; its readers key it by code.
 */
export const everySkill = (skills: readonly Skill[]): Skill[] => skills.flatMap((s) => [s, ...(s.hides ?? [])]);

export { skillOdds };

/**
 * A character's skills at this level in two groups (sr-2): **everyone's** (the rules set's `skills`, in its order and
 * by its names) and then **the class's own** (the rest, in the order the class names them). Each in the pack's
 * notation (skillOdds) and named as the pack names it, capitals and all, the Player screen too; `targets` those that
 * hold only in a situation (one no better than the skill's own figure says nothing); `byRace` when the race's number is the one that counts.
 * `refs.traits` names the picked trait whose number a skill has (fills.ts skillTraits, #2662).
 * One row for two skills that are one (plf-1 to plf-3): a class skill an everyone's skill names in `fill.best`
 * (`refs.bests`, fills.ts skillBests) has no row while its value is comparable; the everyone's row carries it in
 * `hides`, is a GM roll when either is, and says `fromClass` when the class's chance is the one used. Otherwise both
 * rows show (plf-2). Every screen reads this list, so none filters a row by itself.
 * A figure typed in Edit (`refs.typed`, #1846) stands in place of the setting's, which the row keeps in `given`. A class
 * skill with one has a row of its own, or its figure would show nowhere; an everyone's skill with one takes no class's.
 */
export function skillsOf(
  filled: Filled,
  klass: Record<string, unknown> | null,
  targets: Readonly<Record<string, readonly TargetAtTimes[]>> = {},
  rulesSets: readonly Record<string, unknown>[] = [],
  refs: { race?: Record<string, unknown> | null; raceRef?: string | null; bests?: Readonly<Record<string, BestFill>>; typed?: TypedFigures; traits?: Readonly<Record<string, string>> } = {},
): Skill[] {
  const skills = klass && isRecord(klass.skills) ? klass.skills : {};
  const names = isRecord(skills.names) ? skills.names : {};
  const gm = Array.isArray(skills.gmRolls) ? skills.gmRolls.map(String) : [];
  const classWords = isRecord(skills.notes) ? skills.notes : {};
  const listed = merged(rulesSets).skills;
  const everyone = (Array.isArray(listed) ? listed : []).filter(isRecord).filter((d) => text(d.id) !== '');
  const ofEveryone = new Map(everyone.map((d) => [text(d.id), d]));
  const figures = withTyped(filled, refs.typed);
  const codes = Object.keys(figures).filter((k) => k.startsWith('skills.')).map((k) => k.slice('skills.'.length));
  const classOrder = [...Object.keys(names).filter((c) => codes.includes(c)), ...codes.filter((c) => !Object.hasOwn(names, c))].filter((c) => !ofEveryone.has(c));
  const raceTargets = isRecord(refs.race?.skillTargets) ? refs.race.skillTargets : {};
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  /** The setting's own figure under one typed over it; undefined with nothing typed, or the same figure. */
  const givenOf = (code: string, scale: { die?: unknown; rollMode?: unknown }, shown: string): SkillRow['given'] => {
    if (refs.typed?.[`skills.${code}`] === undefined) return undefined;
    const value = filled[`skills.${code}`];
    if (value === undefined) return null;
    const given = { shown: skillOdds(value, scale.die, scale.rollMode).shown, chance: successChance(value, scale) };
    return given.shown === shown ? undefined : given;
  };
  const one = (code: string, group: Skill['group']): Skill => {
    const def = ofEveryone.get(code);
    const value = figures[`skills.${code}`]!;
    // Everyone's skill reads its own die and roll; the class's own, the class's (or its own die in `skills.dice`, F11).
    const scale = situationScale(rulesSets, klass)(code);
    const { shown, odds } = skillOdds(value, scale.die, scale.rollMode);
    const given = givenOf(code, scale, shown);
    const atTimes = (Object.hasOwn(targets, code) ? targets[code]! : []).filter((t) => targetAdds(t, value, scale)).map((t) => ({ shown: skillOdds(t.value, scale.die, scale.rollMode).shown, when: t.when, trait: t.trait })).filter((t) => t.shown !== shown);
    const trait = given === undefined && refs.traits && Object.hasOwn(refs.traits, code) ? refs.traits[code] : undefined;
    const fromTraits = [...(trait !== undefined ? [{ name: trait, shown }] : []), ...atTimes.flatMap((t) => (t.trait !== undefined ? [{ name: t.trait, shown: t.shown, when: t.when }] : []))];
    const fill = def && isRecord(def.fill) ? def.fill : {};
    const raceValue = num(raceTargets[code]) ?? (isRecord(fill.races) && refs.raceRef ? num(fill.races[refs.raceRef]) : null);
    const byRace = def !== undefined && given === undefined && raceValue !== null && raceValue === num(value) && raceValue !== num(def.default);
    const own = readWordsOrBlocks(def?.notes);
    const { words, blocks } = own.words ? own : readWordsOrBlocks(classWords[code]);
    return {
      code,
      name: (def ? text(def.name) : '') || text(names[code]) || code,
      shown,
      odds,
      chance: successChance(value, scale),
      gmRolls: gm.includes(code) || def?.gmRolls === true,
      group,
      ...(given === undefined ? {} : { given }),
      ...(atTimes.length > 0 ? { atTimes: atTimes.map((t) => ({ shown: t.shown, when: t.when })) } : {}),
      ...(fromTraits.length > 0 ? { fromTraits } : {}),
      ...(byRace ? { byRace } : {}),
      ...(words ? { text: words } : {}),
      ...(words && blocks ? { textBlocks: blocks } : {}),
    };
  };
  const everyoneCodes = [...ofEveryone.keys()].filter((c) => codes.includes(c));
  // The class skills an everyone's skill stands for (plf-1): at this level, and comparable (plf-2). Each everyone's
  // skill reads its own, so two that name the same class skill both carry it.
  const bests = refs.bests ?? {};
  const standsFor = (id: string): string[] => (bests[id]?.classSkills ?? []).filter((c) => c.onScale !== null && classOrder.includes(c.code) && one(c.code, 'class').given === undefined).map((c) => c.code);
  const folded = new Set(everyoneCodes.flatMap(standsFor));
  const kept = (id: string): Skill => {
    const own = one(id, 'everyone');
    const codesHidden = standsFor(id);
    const hides = classOrder.filter((c) => codesHidden.includes(c)).map((c) => one(c, 'class'));
    if (hides.length === 0) return own;
    const from = own.given === undefined ? hides.find((h) => h.code === bests[id]?.classCounted) : undefined;
    return { ...own, gmRolls: own.gmRolls || hides.some((h) => h.gmRolls), hides, ...(from ? { fromClass: { name: from.name, shown: from.shown } } : {}) };
  };
  return [...everyoneCodes.map(kept), ...classOrder.filter((c) => !folded.has(c)).map((c) => one(c, 'class'))];
}

/**
 * The class's one line on its skills as a whole (G-210, R3-13): its `skills.note`, else a `skills.notes` written as one
 * string (older packs, until they're rebuilt); '' when the pack has none. Shown muted at the top of the Skills list.
 */
export function classSkillsNote(klass: Record<string, unknown> | null): string {
  const skills = klass && isRecord(klass.skills) ? klass.skills : {};
  return text(skills.note) || text(skills.notes);
}

export interface Save {
  key: string;
  name: string;
  /** The Save tile's word: the pack's short name ("Wands"), else the name's first word, else "Save <key>"; never the bare key. */
  short: string;
  value: string;
  /** Present when `value` is typed in Edit (#1846): the setting's figure, before any bonus; null when it gives none. */
  given?: string | null;
  /** The pack's words for this save, if it has any. */
  note: string;
  /** What the race says beside it ("+3 to the roll vs poison"; fills.ts raceNotes); absent when it says nothing. */
  raceNote?: string;
}

/** The rules sets merged, the highest winning. */
const merged = (rulesSets: readonly Record<string, unknown>[]) => Object.assign({}, ...rulesSets) as Record<string, unknown>;

/** The saves at this level, in the setting's order, with its names; `notes` what the race says beside each, `typed` what stands over a figure (#1846). */
export function savesOf(filled: Filled, rulesSets: readonly Record<string, unknown>[], notes: Readonly<Record<string, string>> = {}, typed: TypedFigures = {}): Save[] {
  const figures = withTyped(filled, typed);
  const categories = merged(rulesSets).saveCategories;
  const list: Record<string, unknown>[] = Array.isArray(categories)
    ? categories.filter(isRecord)
    : isRecord(categories)
      ? Object.entries(categories).map(([key, c]) => (isRecord(c) ? { key, ...c } : { key, name: c }))
      : [];
  const keys = Object.keys(figures).filter((k) => k.startsWith('saves.')).map((k) => k.slice('saves.'.length));
  const known = (k: string) => list.find((c) => c.key === k || c.id === k);
  const order = [...list.map((c) => String(c.key ?? c.id ?? '')).filter((k) => keys.includes(k)), ...keys.filter((k) => !known(k))];
  return order.map((key) => {
    const c = known(key) ?? {};
    return {
      key,
      name: text(c.name) || `Save ${key}`,
      // The Save tile's word (the 2026-11-09 ruling, gate finding F8): the pack's short name, else the first word of its
      // name ("Death" from "Death ray or poison"), never the bare key; a pack fixes a wrong guess with `short` (G-216).
      // An `abbreviation` no longer than the key ("D") is the key again, so it doesn't count.
      short: text(c.short) || (text(c.abbreviation).length > key.length ? text(c.abbreviation) : '') || (text(c.name).split(/\s+/)[0] ?? '').replace(/[,;:/]+$/, '') || `Save ${key}`,
      value: String(figures[`saves.${key}`] ?? '—'),
      ...(typed[`saves.${key}`] === undefined ? {} : { given: filled[`saves.${key}`] === undefined ? null : String(filled[`saves.${key}`]) }),
      // The setting's short description (N23): `notes` as everywhere in packs, or `note` / `description`.
      note: text(c.notes) || text(c.note) || text(c.description),
      ...(notes[`saves.${key}`] ? { raceNote: notes[`saves.${key}`] } : {}),
    };
  });
}

/** What a save's "Modifiers" read from: the character's filled figures, its kindred and class, and the scores. */
export interface SaveModifierInput {
  filled: Filled;
  rulesSets: readonly Record<string, unknown>[];
  race: Record<string, unknown> | null;
  raceName: string | null;
  klass: Record<string, unknown> | null;
  className: string | null;
  scores: Record<string, number>;
  /** A score's long name ("Lore"). */
  label: (key: string) => string;
  /** The picked trait-list entries' bonuses to saves, each named by its entry (pp-14, #2600; bonuses.ts PickedBonuses). */
  traits?: readonly Pick<PickedBonuses, 'name' | 'saveBonus' | 'bonuses' | 'abilities'>[];
  /** The character's level, for a bonus by level and an ability that comes at one. */
  level: number;
}

const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) ? value : null);
const capital = (words: string) => `${words.charAt(0).toUpperCase()}${words.slice(1)}`;

/** The rules set's `saveModifiers` entries, the rules sets merged (the highest winning). */
export function saveModifierEntries(rulesSets: readonly Record<string, unknown>[]): Record<string, unknown>[] {
  const list = merged(rulesSets).saveModifiers;
  return Array.isArray(list) ? list.filter(isRecord) : [];
}

/** A save modifier's name as the pack gives it: `name`, else `tag`, `against`, `id`. */
export const saveModifierName = (m: Record<string, unknown>) => text(m.name) || text(m.tag) || text(m.against) || text(m.id);

/** One part of a save modifier for this character: how much, from whom ("Lore", "Bog folk"), and which kind of source. */
export interface SaveModifierPart {
  bonus: number;
  from: string;
  kind: 'score' | 'kindred';
}

/**
 * The parts of one save modifier a score or the kindred drives, read as fills.ts ruleFills reads them (fill, then
 * raceField, then from): a `fill` path into a score's row, that column's number; `{ raceField }` (pf-21), the
 * kindred's own field; `{ from, plusRaceField }`, the score's part and the kindred's part. Nothing at 0. Shared by a
 * save's "Modifiers" lines and its working (saveWorking.ts). A plain-number `value` is not read here.
 */
export function saveModifierParts(m: Record<string, unknown>, input: SaveModifierInput): SaveModifierPart[] {
  const kindred = input.raceName ?? 'your kindred';
  const path = scoreFill(m);
  if (path) {
    const row = input.filled[`abilityModifiers.${path.score}`];
    const own = isRecord(row) ? whole(row[path.column]) : null;
    return own ? [{ bonus: own, from: input.label(path.score), kind: 'score' }] : [];
  }
  const raceField = raceFieldOf(m);
  if (raceField !== null) {
    const own = whole(input.race?.[raceField]);
    return own ? [{ bonus: own, from: kindred, kind: 'kindred' }] : [];
  }
  if (!fromScore(m)) return [];
  const spec = m.value as Record<string, unknown>;
  const from = String(spec.from);
  const field = typeof spec.plusRaceField === 'string' ? spec.plusRaceField : '';
  const row = input.filled[`abilityModifiers.${from}`];
  const numbers = isRecord(row) ? Object.values(row).filter((v): v is number => typeof v === 'number') : [];
  const fromScoreRow = whole(isRecord(row) && field && typeof row[field] === 'number' ? row[field] : numbers.length === 1 ? numbers[0] : null);
  const parts: SaveModifierPart[] = [];
  if (fromScoreRow) parts.push({ bonus: fromScoreRow, from: input.label(from), kind: 'score' });
  const fromKindred = field ? whole(input.race?.[field]) : null;
  if (fromKindred) parts.push({ bonus: fromKindred, from: kindred, kind: 'kindred' });
  return parts;
}

/**
 * A save's "Modifiers" (sv-2b, and the lead's ruling on ⚑ 1 of plan dec-player-figure-sheet): each thing that really
 * changes this save for this character, one line each, worded as a score's line is, "<what>: +N from <where>.":
 *  - a save modifier a score drives (`saveModifiers` `{ from, plusRaceField }`): the score's own part, from its filled
 *    row as fills.ts ruleFills reads it ("Spell ward: +1 from Lore."), and the kindred's part (`plusRaceField`) on its
 *    own line ("Spell ward: +2 from Stone kin."). The pack doesn't say which save it belongs to, so every save has it;
 *  - a save modifier read from the kindred's own field (`{ raceField }`, pf-21): "Vs hexes: +2 from Marsh-born.", nothing
 *    at 0; a value carrying two shapes is read fill, then raceField, then from, as explain.ts reads it;
 *  - the kindred's bonus by its Constitution row (`saveBonusByCon`) for the saves it names ("Vs poison: +3 from Stone
 *    kin."), and the kindred's, class's and each picked trait's `saveBonus` ("To the roll: +2 from Lantern Warden.").
 * A part that gives nothing is left out; none at all means no section. The class-and-level number is where the save
 * comes from, not a modifier, so it is never here. No new arithmetic: each part is a number the pack gives.
 */
export function saveModifierLines(saveKey: string, input: SaveModifierInput): string[] {
  const lines: string[] = [];
  const kindred = input.raceName ?? 'your kindred';
  const klass = input.className ?? 'your class';
  for (const m of saveModifierEntries(input.rulesSets).filter((x) => fromScore(x) || raceFieldOf(x) !== null)) {
    const name = capital(saveModifierName(m));
    for (const part of saveModifierParts(m, input)) lines.push(`${name}: ${signed(part.bonus)} from ${part.from}.`);
  }
  const byCon = conSaveBonus(input.race, input.scores);
  const table = isRecord(input.race?.saveBonusByCon) ? input.race.saveBonusByCon : null;
  if (byCon && table && Array.isArray(table.saves)) {
    for (const s of table.saves.filter((x): x is string => typeof x === 'string' && x.trim() !== '')) {
      const { key, against } = saveKeyOf(s);
      if (key === saveKey) lines.push(`${saveBonusLead(against)}: ${signed(byCon)} from ${kindred}.`);
    }
  }
  const owners = [[input.race, kindred], [input.klass, klass], ...(input.traits ?? []).map((t) => [t, t.name] as const)] as const;
  for (const [owner, from] of owners) for (const b of saveBonusesOn(owner, saveKey, input.level)) lines.push(`${saveBonusLead(b.against, b.when)}: ${signed(b.bonus)} from ${from}.`);
  return lines;
}

/** Which way AC runs: higher is better (ascending) or lower is better (descending). */
export type AcDirection = 'ascending' | 'descending';

/**
 * The setting's AC direction: the rules set's `attack.style`, else the campaign's AC-style choice (an option id
 * starting with the style, "descending-…"), else the only style `attack.unarmouredAC` names, else ascending.
 */
export function acDirection(rulesSets: readonly Record<string, unknown>[], chosenStyle: string | null = null): AcDirection {
  return acDirectionStated(rulesSets, chosenStyle) ?? 'ascending';
}

/**
 * The AC direction only when the setting says it (its `attack.style`, the campaign's AC-style choice, or the one
 * style `attack.unarmouredAC` names); null when it doesn't, so the attack figure stays as the class gives it (A4).
 */
export function acDirectionStated(rulesSets: readonly Record<string, unknown>[], chosenStyle: string | null = null): AcDirection | null {
  const attack = merged(rulesSets).attack;
  const read = (style: string): AcDirection | null => (/^desc/i.test(style) ? 'descending' : /^asc/i.test(style) ? 'ascending' : null);
  const said = (isRecord(attack) && read(text(attack.style))) || (chosenStyle ? read(chosenStyle) : null);
  if (said) return said;
  const unarmoured = isRecord(attack) ? (attack.unarmouredAC ?? attack.unarmouredAc) : null;
  const named = isRecord(unarmoured) ? [...new Set(Object.keys(unarmoured).map(read).filter((d): d is AcDirection => d !== null))] : [];
  return named.length === 1 ? named[0]! : null;
}

/**
 * Something worn that sets AC: its name, where it's worn (`slot`: armour, shield, or another slot for a bonus item)
 * and its pack `armour` block; its category and whether it's cursed say whether a magic bonus is hidden.
 */
export interface WornGear {
  name: string;
  slot: unknown;
  armour: unknown;
  category?: string;
  cursed?: boolean;
  /** The item's own `startsUnidentified` (#375), over its category: only the GM's copy of the entry holds it. */
  startsUnidentified?: boolean;
  /** The facts the GM has told on the item's line (K22b, its `revealedFields`): "bonus" makes its bonus the player's. */
  told?: readonly string[];
  /**
   * Magic armour whose base is picked when it's found (`armour.baseArmour: { choose: [item ids] }`; ruled
   * 2026-10-29): the base armour chosen for this item (its name and its pack armour block), stored per item and
   * logged. Null or missing until it's chosen.
   */
  chosenBase?: { id: string; name: string; armour: unknown } | null;
  /** The chosen base's item id as the line keeps it (resolved to chosenBase from the setting rules). */
  baseArmourId?: string | null;
  /** The item's line, for choosing its base from AC ("Choose base armour"). */
  line?: { id: string; version: number };
  /**
   * An attached pack's patch changed its armour block (of-13, bq3-17 (7)): the block as the pack has it, and a line
   * for each figure changed ("AC −1 · Bronze, Mire zine"), so the breakdown shows the pack's figure, then the patch.
   */
  patched?: { before: unknown; lines: string[] };
  /** What the conditions on it do (PKT6; `effectsOnThing`): their `ac` counts while it is worn. */
  conditions?: readonly NamedEffects[];
  /** The line's own details and its entry's id, for the equip check's test of it (#2643). */
  details?: Record<string, unknown>;
  entryId?: string | null;
}

/** What gear the class does not allow costs while the setting's option opens it (07 `disallowedGear`, #2643): 0 or less, worse by so much. */
export interface AcPenalty {
  label: string;
  value: number;
}

/** AC worked out from the setting (ruled 2026-10-29, B9): the number, or null when the setting can't say. */
export interface AcWorkedOut {
  /** Null while what's worn is still loading, or when the setting gives no AC for it ("—" and Set AC). */
  value: number | null;
  /** The breakdown, one line each, in the setting's direction: the base, then each modifier. */
  lines: string[];
  /** False until what's worn is known. */
  known: boolean;
  /**
   * Worn magic armour whose base hasn't been chosen yet: its name and the item ids to choose from. While it's set
   * the value is null and AC shows "Choose base armour", not "—" (acEmpty).
   */
  chooseBase?: { item: string; choices: string[] };
  /**
   * The bonuses that hold only at times (a `when` the app can't read as armour, `acBonusCounts` 'at-the-table'; pp-24):
   * one a `when`, its sources summed (as a save's, ruling 6 of plans/dec-15-save-bonus.md), with the AC then, in the
   * campaign's direction ("16", "in the dark"). Absent when there are none or the AC has no number.
   */
  atTimes?: AcAtTimes[];
}

/** An at-times AC: the armour class with the bonus counted in, and the pack's `when` words ("in the dark"). */
export interface AcAtTimes {
  value: number;
  when: string;
}

const asNumber = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * Worn armour's AC in the setting's direction (07, the armour block; ruled 2026-10-29): a plain number is the base;
 * a block gives `aac` (ascending) or `ac` (descending) for the matching direction, else `base` (the rules set's
 * direction).
 */
function armourAc(armour: unknown, direction: AcDirection): number | null {
  if (asNumber(armour) !== null) return asNumber(armour);
  if (!isRecord(armour)) return null;
  return (direction === 'ascending' ? asNumber(armour.aac) : asNumber(armour.ac)) ?? asNumber(armour.base);
}

/** Magic armour's `baseArmour.choose`: the item ids its base is picked from; null when it has none. */
export function baseArmourChoices(armour: unknown): string[] | null {
  if (!isRecord(armour) || !isRecord(armour.baseArmour) || !Array.isArray(armour.baseArmour.choose)) return null;
  const ids = armour.baseArmour.choose.filter((id): id is string => typeof id === 'string' && id.trim() !== '');
  return ids.length ? ids : null;
}

/** Whether an equipped item counts for AC: armour or a shield, or any item whose armour block gives a bonus. */
export function wornForAc(details: Record<string, unknown>): boolean {
  if (details.slot === 'armour' || details.slot === 'shield') return true;
  const armour = details.armour;
  return isRecord(armour) && (asNumber(armour.acBonus) !== null || asNumber(armour.magicBonus) !== null);
}

/**
 * Whether a worn item's magic bonus is hidden from the player (the 2026-10-24 rule, as ruled for AC on 2026-10-29):
 * the item starts unidentified (startsUnidentified: its own value, else its category, and any cursed item), and the GM hasn't
 * told its bonus (K22a: the line's revealed fields hold "bonus" once told; until then the player's numbers leave it out).
 */
export function bonusHidden(gear: WornGear, rulesSets: readonly Record<string, unknown>[]): boolean {
  if (gear.told?.includes('bonus')) return false;
  return startsUnidentified(gear, rulesSets);
}

/**
 * Whether an item starts unidentified (#375; the database's private.is_masked reads it the same way): the item's own
 * `startsUnidentified` (true or false) decides over its category's `unidentified: true`, and a curse (`cursed: true`, or
 * a negative magic bonus on its `weapon` or `armour` block) starts it unidentified either way. The app's one reading of
 * it; the pack checker (scripts/pack-ruled-fields.mjs) reads through it too. A player's copy never holds
 * `startsUnidentified` (it is always the GM's, ⚑ B-3 = A), so on a player's device it reads by the category and the curse.
 */
export function startsUnidentified(
  item: { category?: string | undefined; cursed?: boolean | undefined; startsUnidentified?: unknown; weapon?: unknown; armour?: unknown },
  rulesSets: readonly Record<string, unknown>[],
): boolean {
  if (item.cursed === true) return true;
  if ([item.weapon, item.armour].some((block) => isRecord(block) && typeof block.magicBonus === 'number' && block.magicBonus < 0)) return true;
  if (typeof item.startsUnidentified === 'boolean') return item.startsUnidentified;
  if (!item.category) return false;
  return rulesSets.some(
    (rules) => Array.isArray(rules.itemCategories) && rules.itemCategories.some((c) => isRecord(c) && c.id === item.category && c.unidentified === true),
  );
}

/** "−2" for a negative number, else the number. */
export const acNumber = (value: number) => (value < 0 ? `−${-value}` : String(value));

/**
 * AC as players use it (ruled 2026-10-29, B9 and the armour block): the base (worn armour's AC from the pack, else
 * with nothing worn the class's armour class for the level (pp-8), else the setting's), each shield's bonus (its `armour.acBonus`, else the rules set's
 * `attack.shieldBonus`), any other worn item's `armour.acBonus`, each worn item's `armour.magicBonus`, and each
 * ability modifier the scores give AC, and what a condition on a worn item does to it (PKT6). Bonuses make AC better: added when AC ascends, taken off when it descends.
 * A hidden magic bonus (bonusHidden) counts only for those who see hidden things (the GM): the player's numbers
 * leave it out, with no line hinting at it. When the pack gives no number for the base or a shield, the value is
 * null: never a guess.
 */
export function workOutAc(input: {
  rulesSets: readonly Record<string, unknown>[];
  chosenStyle: string | null;
  /** What the character wears; null while it's loading. */
  worn: readonly WornGear[] | null;
  filled: Filled;
  /** An ability's long name. */
  abilityName: (ability: string) => string;
  /** The GM: sees the true AC, hidden magic bonuses included. */
  seesHidden?: boolean;
  /** The kindred's and class's own AC bonuses (cs-7; bonuses.ts acBonusesOf), each counted when its condition holds. */
  bonuses?: readonly AcBonus[];
  /** The class's armour class by level (pp-8; bonuses.ts classUnarmouredAcOf): the base with no armour worn. */
  classAc?: ClassUnarmouredAc | null;
  /** The penalty for armour or a shield that the class does not allow (#2643), a line of its own; counted once. */
  penalty?: AcPenalty | null;
}): AcWorkedOut {
  if (input.worn === null) return { value: null, lines: [], known: false };
  const direction = acDirection(input.rulesSets, input.chosenStyle);
  const attack = merged(input.rulesSets).attack;
  const better = (bonus: number) => (direction === 'ascending' ? bonus : -bonus);
  const lines: string[] = [];
  const armour = input.worn.find((g) => g.slot === 'armour');
  // Magic armour with baseArmour.choose: AC is the chosen base's plus its magicBonus; until a base is chosen, none.
  const choices = armour ? baseArmourChoices(armour.armour) : null;
  const chosen = choices ? (armour?.chosenBase ?? null) : null;
  const chooseBase = choices && !chosen ? { item: armour!.name, choices } : undefined;
  // With no armour worn, the class's armour class for the level is the base when it has a whole number in this
  // direction (pp-8); else the setting's unarmoured figure. With armour worn it isn't read.
  const byClass = armour || !input.classAc ? null : armourAc(input.classAc.figure, direction);
  const classBase = byClass !== null && Number.isInteger(byClass) ? byClass : null;
  const base = chooseBase ? null : chosen ? armourAc(chosen.armour, direction) : armour ? armourAc(armour.armour, direction) : (classBase ?? unarmouredAc(input.rulesSets, input.chosenStyle));
  const baseName = armour ? (chosen ? `${armour.name} (${chosen.name})` : armour.name) : classBase !== null ? input.classAc!.label : 'Unarmoured';
  // A patched figure (of-13): the pack's own number on the item's line, then each patch's line; the total is the patched one.
  const patchedArmour = armour && !chosen && !chooseBase && armour.patched && base !== null ? armour.patched : null;
  const shownBase = patchedArmour ? (armourAc(patchedArmour.before, direction) ?? base) : base;
  lines.push(chooseBase ? `${baseName}: choose base armour` : base === null ? `${baseName}: no AC in the setting rules` : `${baseName}: ${acNumber(shownBase!)}`);
  if (patchedArmour) lines.push(...patchedArmour.lines);
  let total = base;
  for (const shield of input.worn.filter((g) => g.slot === 'shield')) {
    const bonus = (isRecord(shield.armour) ? asNumber(shield.armour.acBonus) : null) ?? (isRecord(attack) ? asNumber(attack.shieldBonus) : null);
    if (bonus === null) {
      lines.push(`${shield.name}: no AC bonus in the setting rules`);
      total = null;
      continue;
    }
    const before = shield.patched && isRecord(shield.patched.before) ? asNumber(shield.patched.before.acBonus) : null;
    lines.push(`${shield.name}: ${signed(better(before ?? bonus))}`);
    if (shield.patched && before !== null) lines.push(...shield.patched.lines);
    if (total !== null) total += better(bonus);
  }
  // Other worn items that make AC better (a ring, a cloak): their own acBonus.
  for (const item of input.worn.filter((g) => g.slot !== 'armour' && g.slot !== 'shield')) {
    const bonus = isRecord(item.armour) ? asNumber(item.armour.acBonus) : null;
    if (bonus === null || bonus === 0) continue;
    lines.push(`${item.name}: ${signed(better(bonus))}`);
    if (total !== null) total += better(bonus);
  }
  // Magic bonuses: the player's numbers leave out a hidden one until it's revealed; the GM sees it, marked.
  for (const item of input.worn) {
    const bonus = isRecord(item.armour) ? asNumber(item.armour.magicBonus) : null;
    if (bonus === null || bonus === 0) continue;
    const hidden = bonusHidden(item, input.rulesSets);
    if (hidden && !input.seesHidden) continue;
    lines.push(`${item.name}, magic: ${signed(better(bonus))}${hidden ? HIDDEN_FROM_PLAYER : ''}`);
    if (total !== null) total += better(bonus);
  }
  // A condition on what is worn (PKT6): its own line, by the thing's name and its own.
  for (const item of input.worn) {
    for (const condition of item.conditions ?? []) {
      if (condition.ac === 0) continue;
      lines.push(`${item.name}, ${condition.name}: ${signed(better(condition.ac))}`);
      if (total !== null) total += better(condition.ac);
    }
  }
  if (input.penalty && input.penalty.value !== 0) {
    lines.push(`${input.penalty.label}: ${signed(better(input.penalty.value))}`);
    if (total !== null) total += better(input.penalty.value);
  }
  for (const [name, row] of Object.entries(input.filled)) {
    if (!name.startsWith('abilityModifiers.') || !isRecord(row)) continue;
    const ability = name.slice('abilityModifiers.'.length);
    for (const [key, value] of Object.entries(row)) {
      if (!AC_KEY.test(key) || typeof value !== 'number' || value === 0) continue;
      lines.push(`${input.abilityName(ability)}: ${signed(better(value))}`);
      if (total !== null) total += better(value);
    }
  }
  // The kindred's and class's own bonuses (cs-7): counted when the condition holds; the others named, not counted.
  const state = armourStateOf(armour);
  const atTimes: { when: string; bonus: number }[] = [];
  for (const bonus of input.bonuses ?? []) {
    const counts = acBonusCounts(bonus, state);
    const amount = signed(better(bonus.value));
    if (counts === 'counts') {
      lines.push(bonus.when ? `${bonus.source}, ${bonus.when}: ${amount}` : `${bonus.source}: ${amount}`);
      if (total !== null) total += better(bonus.value);
    } else if (counts === 'not-now') lines.push(`${bonus.source}: ${amount} only when ${bonus.when}, not now`);
    else if (counts === 'unknown') lines.push(`${bonus.source}: ${amount} only when ${bonus.when}; the setting doesn't say how heavy ${armour?.name ?? 'the armour'} is, so it isn't counted`);
    else {
      lines.push(`${bonus.source}: ${amount} ${bonus.when}, counted at the table`);
      const when = bonus.when ?? '';
      const found = atTimes.find((a) => a.when.toLowerCase() === when.toLowerCase());
      if (found) found.bonus += bonus.value;
      else atTimes.push({ when, bonus: bonus.value });
    }
  }
  if (direction === 'descending') lines.push('Lower is better.');
  if (classBase !== null) lines.push(CLASS_AC_USED);
  if (chooseBase) return { value: null, lines, known: true, chooseBase };
  // The AC with each at-times bonus counted in (pp-24): none without a number, and none for a bonus that gives nothing.
  const shownAtTimes = total === null ? [] : atTimes.filter((a) => a.bonus !== 0).map((a) => ({ value: total + better(a.bonus), when: a.when }));
  return shownAtTimes.length > 0 ? { value: total, lines, known: true, atTimes: shownAtTimes } : { value: total, lines, known: true };
}

/** The Breakdown's last line when the class's armour class for the level is the base (pp-8; frame 64-A2). */
export const CLASS_AC_USED = 'No armour worn, so your class’s armour class for your level is used.';

/** What AC shows with no number: "Choose base armour" while worn magic armour waits for its base, else "—". */
export function acEmpty(worked: AcWorkedOut): string {
  return worked.chooseBase ? 'Choose base armour' : '—';
}

/**
 * The AC to show (ruled 2026-10-29, B9 and Set AC): the character's AC set by hand (Set AC, kept per character);
 * else a value typed in the sheet's AC field; else the worked-out number; else null, shown as "—" with a quiet
 * Set AC.
 */
export function acShown(fieldValue: string | null, worked: AcWorkedOut, setByHand: number | null = null): string | null {
  if (setByHand !== null) return acNumber(setByHand);
  if (fieldValue !== null) return fieldValue;
  return worked.value === null ? null : acNumber(worked.value);
}

/**
 * The Armour class tile's at-times lines (pp-24, pp-31; frames 64-A1 to A4): the number, then the pack's `when` words
 * ("16", "in the dark"). None while the AC is set by hand or typed in the sheet's AC field (its pop-up says "Set by
 * hand" for both), since nothing is counted then; none while the worked AC has no number.
 */
export function acAtTimesLines(fieldValue: string | null, worked: AcWorkedOut, setByHand: number | null = null): { number: string; words: string }[] {
  if (setByHand !== null || fieldValue !== null || worked.value === null) return [];
  return (worked.atTimes ?? []).map((a) => ({ number: acNumber(a.value), words: a.when }));
}

/**
 * AC's pop-up: what it's made of (B9), or that it was set by hand (with what Clear brings back), or why there's no
 * number. It ends with how the figure is worked out, never with a line about the GM (tfw-1, 2026-11-19; voice rule 16).
 * Character creation adds its own line after it (creationAcLines).
 */
export function acLines(fieldValue: string | null, worked: AcWorkedOut, setByHand: number | null = null): string[] {
  if (setByHand !== null) {
    const back = fieldValue ?? (worked.value === null ? null : acNumber(worked.value));
    return [`Set by hand: ${acNumber(setByHand)}.`, back === null ? 'Clear it to go back to "—".' : `Clear it to go back to ${back}.`];
  }
  if (fieldValue !== null) return [`Set by hand: ${fieldValue}.`];
  if (!worked.known) return ["Reading what's worn…"];
  if (worked.chooseBase) return [...worked.lines, `Choose the base armour for ${worked.chooseBase.item} to work out AC.`];
  if (worked.value === null) return [...worked.lines, "There's no number to show, so enter it by hand."];
  return worked.lines;
}

/**
 * The setting's AC with nothing worn (N22, ruled 2026-10-28): the rules set's `attack.unarmouredAC`, either one
 * number or one per AC style (`{ "descending": 9, "ascending": 10 }`). The style is the rules set's
 * `attack.style`, else the campaign's AC-style choice (an option id that names the style, "descending-…"), else
 * the only one given, else the first. Null when the setting gives none.
 */
export function unarmouredAc(rulesSets: readonly Record<string, unknown>[], chosenStyle: string | null = null): number | null {
  const attack = merged(rulesSets).attack;
  if (!isRecord(attack)) return null;
  const value = attack.unarmouredAC ?? attack.unarmouredAc;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (!isRecord(value)) return null;
  const styles = Object.entries(value).filter((entry): entry is [string, number] => typeof entry[1] === 'number');
  const named = (style: string) => styles.find(([key]) => style === key || style.startsWith(`${key}-`) || style.startsWith(`${key}_`));
  const found = (text(attack.style) && named(text(attack.style))) || (chosenStyle && named(chosenStyle)) || styles[0];
  return found ? found[1] : null;
}

/** A save modifier's `fill` path into a score's row (`abilityModifiers.<score>.<column>`), split; else null. */
function scoreFill(m: Record<string, unknown>): { score: string; column: string } | null {
  const found = isRecord(m.value) && typeof m.value.fill === 'string' ? /^abilityModifiers\.([^.]+)\.([^.]+)$/.exec(m.value.fill) : null;
  return found ? { score: found[1]!, column: found[2]! } : null;
}

/**
 * A save modifier that a score drives: its `value.from` names the score, or its `value.fill` is a path into a score's
 * row (07 `saveModifiers`, fills.ts ruleFills; Francis's bug report, 24 Nov 2026).
 */
const fromScore = (m: Record<string, unknown>) => (isRecord(m.value) && typeof m.value.from === 'string') || scoreFill(m) !== null;

/** A save modifier's `value.raceField` (pf-21), the kindred's field it reads; else null. */
const raceFieldOf = (m: Record<string, unknown>) => (isRecord(m.value) && typeof m.value.raceField === 'string' ? m.value.raceField : null);

/**
 * The setting's general rule for saves, the pack's `saveRule` itself (words, or `{ text }`), the rules sets merged;
 * '' when it gives none. The Saves ⓘ's pop-up reads this, never the first of a sheet's lines (l5b-6; ruling 10 of
 * plans/dec-15-save-bonus.md: a modifier is never shown as the rule).
 */
export function saveGeneralRule(rulesSets: readonly Record<string, unknown>[]): string {
  const rule = merged(rulesSets).saveRule;
  return text(rule) || (isRecord(rule) ? text(rule.text) : '');
}

/**
 * How saves are rolled and what changes them, from the rules set (`saveRule`, `saveModifiers`), as plain lines.
 * `scoresApart`: leave out the save modifiers a score drives (a save's sheet shows them under "Modifiers", sv-2b).
 * `modifiersApart`: leave out every save modifier, for a sheet whose working shows each as a row with its number
 * (pp-30: a shared bonus is said once, under "Only at times", never again in the rule's lines).
 */
export function saveRules(
  rulesSets: readonly Record<string, unknown>[],
  { scoresApart = false, ruleApart = false, modifiersApart = false }: { scoresApart?: boolean; ruleApart?: boolean; modifiersApart?: boolean } = {},
): string[] {
  const all = merged(rulesSets);
  const lines: string[] = [];
  // `ruleApart`: the general rule is said once, behind the Saves roll line's ⓘ (l5b-6), so a save's sheet leaves it out.
  const rule = saveGeneralRule(rulesSets);
  if (rule && !ruleApart) lines.push(rule);
  const mods = !modifiersApart && Array.isArray(all.saveModifiers) ? all.saveModifiers.filter(isRecord).filter((m) => !(scoresApart && fromScore(m))) : [];
  for (const m of mods) {
    const name = text(m.name) || text(m.tag) || text(m.against);
    const value = typeof m.value === 'number' ? signed(m.value) : typeof m.modifier === 'number' ? signed(m.modifier) : '';
    // An entry with no number of its own is left out, never a bare name: a score-driven or kindred-field one shows its
    // number under a save's Modifiers instead (24 Nov; #82 review).
    if (!value) continue;
    lines.push([name, value].filter(Boolean).join(' '));
  }
  return lines;
}
