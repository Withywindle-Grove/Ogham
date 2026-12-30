// The weapon skills step on the creation step shell (M5b step 0c, slice 6; cr-16; mockup creation/08 §1; first built in
// M5b step 0b, design/rulings/m5b-0-weapon-skills-and-traits-2026-11-01.md; 06 Weapon skills step). A pick list, never
// a form field (ct-8, second test, 2026-11-02; mockup creation/10 §5): the setting's weapons the class may use, one
// pick row each, grouped by category, under a count line "Pick 2 · 1 of 2 picked" from `weaponProficiency` at the
// starting level; Other… at the foot for a weapon the list doesn't have. With the specialisation option on, the count
// line says so, the pack's rule is in the why-line, and a second Pick on a picked weapon marks it Specialised ✓✓ (a
// third unpicks). With restricted weapons on, the weapons the race may not use and those the class may not use sit in a
// folded group each, the pack's words as its line; each can be picked (R3-5, the closed class's path; the race's: #2666):
// it carries the sign and "Needs the GM's special approval", and the GM's card lists it with the pack's rule as the why.
// A weapon of the race's that Wield still refuses (the option off, or a weapon rule's bar) is in a fold to read, never
// to pick (#2638). The row opens the weapon's full entry with the same button. Opens from creation and from the To finish card.
// After approval the owner only adds (the picks already made stay), so a tap on one of those explains instead.
import { useState } from 'react';
import { APP_WHY, blurbOf } from '../modules/characters/creationGuide.ts';
import type { DamageRule } from '../modules/characters/weaponDamage.ts';
import { SPECIAL_NOTE } from '../modules/characters/creationSteps.ts';
import { penaltyWords, picksUsed, weaponLine, type Proficiency, type WeaponSkill } from '../modules/characters/weaponSkills.ts';
import { CreationStep, FoldedGroup, OtherRow, PickGroup, PickRow } from '../ui/creation.tsx';
import { ItemEntry, itemEntryContent } from './ItemEntry.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useRefusal } from '../ui/refusal.tsx';
import { idsOfEntry, ofKindByRef } from '../modules/library/stack.ts';

interface Weapon {
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
}

/** The specialisation's bonus in words: "+1 to hit, +1 damage"; '' without one. */
export function specialisationBonus(p: Proficiency): string {
  const sp = p.specialisation;
  if (!sp) return '';
  const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
  return [sp.attack ? `${signed(sp.attack)} to hit` : '', sp.damage ? `${signed(sp.damage)} damage` : ''].filter(Boolean).join(', ');
}

/**
 * The step's why-line: the pack's creationGuide line, else its weaponProficiency note, else the app's (the ruling);
 * with specialisation on, the pack's rule for it after (ct-8), else the app's words from its cost and bonus.
 */
export function weaponSkillsWhy(guideWhy: string | null, p: Proficiency): string {
  // One sentence, the ruled words (dec-10 A, cs-2); the count is the list's own line and the foot's.
  const why = guideWhy ?? (p.note || APP_WHY.weaponSkills);
  const sp = p.specialisation;
  if (!sp) return why;
  const bonus = specialisationBonus(p);
  // The pack's rule after "Specialisation is on: " (after-test A2), so it reads as the option's, not the step's.
  const rule = sp.note ? `Specialisation is on: ${sp.note}` : `Picking a weapon twice specialises it: it spends ${sp.cost} picks${bonus ? ` for ${bonus}` : ''}.`;
  return why.includes(sp.note || rule) ? why : `${why} ${rule}`;
}

/**
 * The line over the list (ct-8): "Pick 2", saying when specialisation is on. The count itself is in the footer only
 * (final drafts D, P26a: one count per step).
 */
export function weaponCountLine(_picks: readonly WeaponSkill[], p: Proficiency, allowed: number): { title: string; meta: string } {
  return { title: `Pick ${allowed}`, meta: p.specialisation ? 'Specialisation is on: pick one again to specialise' : '' };
}

/** The foot's hint: "4 of 4 picked · Reed spear spends 2". */
export function weaponSkillsHint(picks: readonly WeaponSkill[], p: Proficiency, allowed: number, nameOf: (itemId: string) => string): string {
  const special = p.specialisation ? picks.find((s) => s.specialised) : undefined;
  return `${picksUsed(picks, p)} of ${allowed} picked${special && p.specialisation ? `, ${nameOf(special.itemId)} spends ${p.specialisation.cost}` : ''}`;
}

const pageOf = (weapon: Weapon) => (typeof weapon.data.source === 'string' ? weapon.data.source.trim() : '');

export function WeaponSkillsStep({
  groups,
  restricted,
  raceRefused,
  exceptions,
  proficiency,
  allowed,
  chosen,
  carried,
  title = 'Weapon skills',
  why,
  help,
  counter,
  locked = [],
  damageRule = null,
  rulesSets = [],
  onPicks,
  onSave,
  onLater,
  onBack,
}: {
  groups: { name: string; items: Weapon[] }[];
  restricted: Weapon[];
  /** The weapons the race may not use, with its name and the pack's words on that (#2638). */
  raceRefused: { name: string; note: string; openNote: string; weapons: Weapon[] } | null;
  /** Those of `restricted` and `raceRefused` that can be picked with the GM's special approval (#2666); the rest never. */
  exceptions: Weapon[];
  proficiency: Proficiency;
  /** How many picks this level allows. */
  allowed: number;
  chosen: WeaponSkill[];
  /** Weapons the character already carries (item ids): marked, and first in Help me choose. */
  carried: string[];
  title?: string;
  why: string;
  help: string | null;
  counter?: { at: number; of: number };
  /** Picks the owner can't change any more (approved: only the GM removes or specialises). */
  locked?: string[];
  /** A rule that sets every weapon's die (of-8): the weapons' lines read it, with its reason. */
  damageRule?: DamageRule | null;
  /** The setting's rules sets, lowest first: the weapon's entry reads its qualities' words from them (FX2-8). */
  rulesSets?: readonly Record<string, unknown>[];
  /** Told of every change, so Back keeps the picks (cr-2). */
  onPicks?: (picks: WeaponSkill[]) => void;
  onSave: (picks: WeaponSkill[]) => Promise<boolean>;
  onLater?: () => void;
  onBack: () => void;
}) {
  const toast = useToast();
  // A refusal says why from the tapped button, until the next tap (page 92 part 2, 92-8), not in a toast.
  const { tip, refuse } = useRefusal();
  const [picks, setLocal] = useState<WeaponSkill[]>(chosen);
  const [openedWith] = useState(chosen);
  const setPicks = (next: WeaponSkill[]) => {
    setLocal(next);
    onPicks?.(next);
  };
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const used = picksUsed(picks, proficiency);
  const left = allowed - used;
  const sp = proficiency.specialisation;
  const lockedWords = 'Only the GM can change a weapon skill once the character is approved.';
  // Every weapon the step can pick: the class's, then the exceptions (pickable with the sign, R3-5): the race's in its
  // own fold, one that both refuse included, and the class's.
  const raceWeapon = (itemId: string) => ofKindByRef(raceRefused?.weapons ?? [], 'item', itemId);
  const raceWhy = (name: string) => `${raceRefused?.name ?? ''} can't use ${name}`;
  const shownRace = exceptions.filter((w) => raceWeapon(w.packEntryId));
  const shownRestricted = exceptions.filter((w) => !raceWeapon(w.packEntryId));
  const all = [...groups.flatMap((g) => g.items), ...exceptions];
  const isException = (itemId: string) => !!ofKindByRef(exceptions, 'item', itemId);
  const raceClosed = (itemId: string) => !!raceWeapon(itemId) && !isException(itemId);
  // By the picks as the step opened: a fold starts open only with a pick inside (a pick is never hidden).
  const startsOpen = (list: readonly Weapon[]) => openedWith.some((p) => !!ofKindByRef(list, 'item', p.itemId));
  // A weapon the list doesn't offer, for a pick saved before (#2638): the race's, else the class's with its fold off.
  const unlisted = (itemId: string) => raceWeapon(itemId) ?? ofKindByRef(restricted, 'item', itemId);
  // A typed Other… keeps its name as its id (ct-8).
  const nameOf = (itemId: string) => ofKindByRef(all, 'item', itemId)?.name ?? unlisted(itemId)?.name ?? itemId;
  const typed = picks.filter((p) => p.other || !ofKindByRef(all, 'item', p.itemId));
  // The race's fold: a pick saved before stays among the picks instead, so it can be taken off.
  const raceToRead = (raceRefused?.weapons ?? []).filter((w) => raceClosed(w.packEntryId) && !picks.some((p) => idsOfEntry(w).includes(p.itemId)));
  const count = weaponCountLine(picks, proficiency, allowed);
  const pickedWords = (pick: WeaponSkill | undefined) => (pick?.specialised ? 'Specialised ✓✓' : undefined);

  /**
   * The row's button, one cycle (ct-8): Pick → Picked ✓; with specialisation, a second Pick → Specialised ✓✓ (it moves
   * from another weapon); a third, or a second when the picks left can't pay for it, unpicks and says why.
   */
  function tap(itemId: string, name: string, other = false) {
    const picked = picks.find((p) => p.itemId === itemId);
    if (!picked) {
      // More than the count can't be picked: the row says why, never greyed.
      if (left < 1) return refuse(`${used} of ${allowed} picked: take one off to pick another.`);
      return setPicks([...picks, other ? { itemId, other: true as const } : { itemId }]);
    }
    if (locked.includes(itemId)) return refuse(lockedWords);
    // One that Wield refuses for the race, saved before (#2638), only comes off: no more picks are spent on it.
    if (!sp || picked.specialised || raceClosed(itemId)) return setPicks(picks.filter((p) => p !== picked));
    // One weapon at most: specialising this one moves it from another.
    const plain = (p: WeaponSkill): WeaponSkill => (p.other ? { itemId: p.itemId, other: true as const } : { itemId: p.itemId });
    const others = picks.map((p) => (p.specialised ? plain(p) : p));
    if (allowed - picksUsed(others, proficiency) < sp.cost - 1) {
      setPicks(picks.filter((p) => p !== picked));
      return refuse(`${name} unpicked. Specialising spends ${sp.cost} of your ${allowed} picks, so unpick another first.`);
    }
    const moved = picks.find((p) => p.specialised);
    setPicks(others.map((p) => (p.itemId === itemId ? { ...p, specialised: true as const } : p)));
    if (moved) toast({ text: `${name} specialised. ${nameOf(moved.itemId)} is back to one pick.` });
  }

  async function next() {
    if (busy) return;
    // Next stays tappable and says what's missing (cr-2).
    if (left > 0) return refuse(`Pick ${left} more${onLater ? ', or Decide later' : ''}.`);
    setBusy(true);
    await onSave(picks);
    setBusy(false);
  }

  const helpChoices = [...all.filter((w) => carried.includes(w.packEntryId) && !isException(w.packEntryId)), ...all.filter((w) => !carried.includes(w.packEntryId) && !isException(w.packEntryId))].map((w) => ({
    name: carried.includes(w.packEntryId) ? `${w.name}, in your pack` : w.name,
    blurb: blurbOf(w.data) || weaponLine(w, damageRule),
  }));
  const open = opened ? [...all, ...raceToRead].find((w) => w.packEntryId === opened) : undefined;
  // The weapon's full entry (R3-10): the pack's description, qualities, damage and use, cost, weight, source; Pick.
  const panel = open ? (
    <ItemEntry
      item={open}
      damageRule={damageRule}
      rulesSets={rulesSets}
      picked={picks.some((p) => idsOfEntry(open).includes(p.itemId))}
      pickedLabel={pickedWords(picks.find((p) => idsOfEntry(open).includes(p.itemId)))}
      {...(raceClosed(open.packEntryId)
        ? { closed: { why: raceWhy(open.name), note: raceRefused?.note ?? '' } }
        : {
            onPick: () => {
              tap(open.packEntryId, open.name);
              setOpened(null);
            },
          })}
      onClose={() => setOpened(null)}
    />
  ) : null;

  // Collapsed under its fold row, the pack's words its line (R3-5); each row pickable with the sign.
  // The pack's rule on using them, else the penalty in the app's words: a pick doesn't take it away (as-4).
  const cost = penaltyWords(proficiency);
  const costWords = proficiency.restricted?.note || (cost ? `${cost.charAt(0).toUpperCase()}${cost.slice(1)}.` : '');
  const exceptionFold = (label: string, notes: (string | undefined)[], list: readonly Weapon[]) => {
    // Each on its own line, so a long one never cuts the other short on a phone.
    const [note, detail] = notes.filter(Boolean);
    return list.length > 0 && (
      <FoldedGroup label={`${label}: ${list.length}`} note={note} detail={detail} open={startsOpen(list)}>
        {list.map((weapon) => {
          const pick = picks.find((p) => idsOfEntry(weapon).includes(p.itemId));
          return (
            <PickRow
              key={weapon.packEntryId}
              name={weapon.name}
              blurb={weaponLine(weapon) || undefined}
              fit={[{ text: SPECIAL_NOTE, warn: true }]}
              source={pageOf(weapon) || undefined}
              picked={!!pick}
              pickedLabel={pickedWords(pick)}
              onPick={() => tap(weapon.packEntryId, weapon.name)}
              onOpen={() => setOpened(opened === weapon.packEntryId ? null : weapon.packEntryId)}
              entry={itemEntryContent(weapon, { damageRule, rulesSets })}
            />
          );
        })}
      </FoldedGroup>
    );
  };

  return (
    <CreationStep
      title={title}
      counter={counter}
      why={why}
      help={help}
      helpChoices={helpChoices}
      onBack={onBack}
      decideLater={onLater ? { onPick: onLater } : undefined}
      hint={weaponSkillsHint(picks, proficiency, allowed, nameOf)}
      busy={busy}
      waitsOnline
      unchanged={JSON.stringify(picks) === JSON.stringify(openedWith)}
      onNext={() => void next()}
    >
      <h2 className="pick-group__head weapon-skills__count">
        <span className="pick-group__title">{count.title}</span>
        {/* No middle dot (final drafts A9): the meta set apart by space and type; a reader hears a comma. */}
        {count.meta && (
          <>
            <span className="visually-hidden">,</span> <span className="pick-group__meta">{count.meta}</span>
          </>
        )}
      </h2>
      {groups.map((group) => (
        <PickGroup key={group.name} title={group.name} meta={group.items.some((w) => carried.includes(w.packEntryId)) ? 'you carry one' : undefined}>
          {group.items.map((weapon) => {
            const pick = picks.find((p) => idsOfEntry(weapon).includes(p.itemId));
            return (
              <PickRow
                key={weapon.packEntryId}
                name={weapon.name}
                blurb={[weaponLine(weapon), carried.includes(weapon.packEntryId) ? 'in your pack' : ''].filter(Boolean).join(', ')}
                source={pageOf(weapon) || undefined}
                picked={!!pick}
                pickedLabel={pickedWords(pick)}
                onPick={() => tap(weapon.packEntryId, weapon.name)}
                onOpen={() => setOpened(opened === weapon.packEntryId ? null : weapon.packEntryId)}
                entry={itemEntryContent(weapon, { damageRule, rulesSets })}
              />
            );
          })}
        </PickGroup>
      ))}
      {typed.map((pick) => {
        // A saved pick the list no longer offers (the race may not use it, #2638) keeps its name and says why.
        const weapon = pick.other ? undefined : unlisted(pick.itemId);
        const name = weapon?.name ?? pick.itemId;
        return (
          <PickRow
            key={pick.itemId}
            name={name}
            blurb={weapon ? weaponLine(weapon) || undefined : 'Typed in by you'}
            fit={weapon && raceClosed(pick.itemId) ? [{ text: raceWhy(name), warn: true }] : undefined}
            picked
            pickedLabel={pickedWords(pick)}
            onPick={() => tap(pick.itemId, name, !weapon)}
          />
        );
      })}
      <OtherRow
        label="A weapon the list doesn't have"
        blurb="Type its name; it counts as one pick."
        onAdd={(name) => {
          const listed = all.find((w) => w.name.toLowerCase() === name.toLowerCase());
          const refused = raceRefused?.weapons.find((w) => raceClosed(w.packEntryId) && w.name.toLowerCase() === name.toLowerCase());
          if (refused) return refuse(`${raceWhy(refused.name)}.`);
          const id = listed?.packEntryId ?? name;
          if (picks.some((p) => p.itemId.toLowerCase() === id.toLowerCase())) return refuse(`${listed?.name ?? name} is picked already.`);
          tap(id, listed?.name ?? name, !listed);
        }}
        onEmpty={() => refuse('Type a name first, then tap Add.')}
      />
      {raceRefused && raceToRead.length > 0 && (
        <FoldedGroup label={`${raceRefused.name} can't use: ${raceToRead.length}`} note={raceRefused.note || undefined}>
          {raceToRead.map((weapon) => (
            <PickRow
              key={weapon.packEntryId}
              name={weapon.name}
              blurb={weaponLine(weapon) || undefined}
              source={pageOf(weapon) || undefined}
              picked={false}
              closed
              onPick={() => setOpened(weapon.packEntryId)}
              onOpen={() => setOpened(opened === weapon.packEntryId ? null : weapon.packEntryId)}
            />
          ))}
        </FoldedGroup>
      )}
      {exceptionFold(`Not weapons for ${raceRefused?.name ?? ''}`, [raceRefused?.openNote, costWords], shownRace)}
      {exceptionFold("Not your class's weapons", [costWords], shownRestricted)}
      {panel}
      {tip}
    </CreationStep>
  );
}
