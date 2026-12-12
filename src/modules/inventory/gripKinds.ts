// A grip on a weapon both melee and missile shows one kind's lines (#1174, Francis 2026-12-11: "Melee, app adds a Thrown
// grip"): a held grip ("One hand") the melee line alone, a throwing grip the missile line alone, and the app adds a
// Thrown grip where the pack writes none. Plain functions; weaponModes.ts reads them.
import type { WeaponMode, WeaponModes } from './weaponModes.ts';
import { APP_HELD_ID, APP_HELD_NAME, APP_THROWN_ID, APP_THROWN_NAME } from '../../core/appGrip.ts';

type Kind = 'melee' | 'missile';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export const stringsOf = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/** A quality's or a tag's names, for a grip: its own name, and its first word when figures follow ("Missile 5-10/…" → "missile"). */
export const gripNames = (q: string) => {
  const name = q.toLowerCase();
  return [name, ...(name.match(/^([^\s(,]+)[\s,]*\(?\d/)?.slice(1, 2) ?? [])];
};
const namesKind = (q: string, kind: Kind) => gripNames(q).includes(kind);

/**
 * The weapon is both melee and missile: a tag or a quality named Melee and one named Missile, read as the roll lines
 * read them (`weaponRolls`), so a weapon with one kind's line is never split by grip.
 */
export function bothKinds(item: Record<string, unknown>): boolean {
  const weapon = isRecord(item.weapon) ? item.weapon : {};
  const all = [...stringsOf(item.weaponTags), ...stringsOf(weapon.qualities)].map((q) => q.toLowerCase());
  return all.includes('melee') && all.includes('missile');
}

/**
 * Which kind a grip uses on a weapon both melee and missile: the app's Thrown, a grip whose qualities name missile alone,
 * or one that names no kind but has its own range or is named Thrown, is `missile`; a grip whose qualities name both is
 * `both` (C16, as the pack writes it); any other ("One hand", "Braced") is held, so `melee`.
 */
export type GripKind = Kind | 'both';
export function gripKind(mode: WeaponMode): GripKind {
  if (mode.id === APP_THROWN_ID) return 'missile';
  const qs = mode.qualities ?? [];
  const melee = qs.some((q) => namesKind(q, 'melee'));
  const missile = qs.some((q) => namesKind(q, 'missile'));
  if (melee && missile) return 'both';
  if (missile || (!melee && (mode.range !== null || mode.name.toLowerCase() === APP_THROWN_NAME.toLowerCase()))) return 'missile';
  return 'melee';
}

/**
 * The app's Thrown grip, added last: a weapon both melee and missile, whose pack writes two grips or more and none that
 * throws, gets one that keeps the weapon's qualities but its melee ones. A pack with one grip has no button (ah-4) and
 * gets none.
 */
export function withThrownGrip(weapon: Record<string, unknown>, item: Record<string, unknown>, list: WeaponMode[]): WeaponMode[] {
  if (list.length < 2 || !bothKinds(item) || list.some((m) => gripKind(m) !== 'melee')) return list;
  return [...list, thrownGrip(weapon)];
}

const thrownGrip = (weapon: Record<string, unknown>): WeaponMode => {
  const qualities = stringsOf(weapon.qualities).filter((q) => !namesKind(q, 'melee'));
  return { id: APP_THROWN_ID, name: APP_THROWN_NAME, draws: null, qualities, damage: null, toHit: null, note: null, range: null };
};

/**
 * The app's grips for a weapon both melee and missile whose pack writes no modes at all (Francis 2026-12-11, "Add a Grip
 * button to them"; only such weapons): Held first (the default, the melee line), then Thrown. Null for any other weapon.
 */
export function appGrips(weapon: Record<string, unknown>, item: Record<string, unknown>): WeaponModes | null {
  if (!bothKinds(item)) return null;
  const held: WeaponMode = { id: APP_HELD_ID, name: APP_HELD_NAME, draws: null, qualities: null, damage: null, toHit: null, note: null, range: null };
  return { button: 'grip', list: [held, thrownGrip(weapon)] };
}

/**
 * The weapon's qualities and tags under a grip of one kind (`kind`): the other kind's leave; the grip's own kind stays,
 * its tag put back where the grip's qualities dropped it ("Braced": Brace alone). `tags` are the tags as the grip's
 * qualities left them; `undefined` stays so unless a tag must be added.
 */
export function oneKind(item: Record<string, unknown>, qualities: unknown, tags: unknown, kind: Kind): { qualities: string[]; tags: unknown } {
  const other: Kind = kind === 'melee' ? 'missile' : 'melee';
  const kept = stringsOf(qualities).filter((q) => !namesKind(q, other));
  const left = stringsOf(tags);
  const keptTags = stringsOf(item.weaponTags).filter((t) => !namesKind(t, other) && (left.includes(t) || t.toLowerCase() === kind));
  const has = [...keptTags, ...kept].some((t) => t.toLowerCase() === kind);
  if (!Array.isArray(item.weaponTags) && has) return { qualities: kept, tags };
  return { qualities: kept, tags: has ? keptTags : [...keptTags, kind === 'melee' ? 'Melee' : 'Missile'] };
}
