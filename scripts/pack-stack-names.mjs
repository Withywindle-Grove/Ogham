// The stack's checks on names a pack gives into a pack it requires (spec zine-rebuild, ticket #587; 07, "Format
// additions from the zine rebuild"), each found only with the required pack in the stack:
//   crossOptionNotes     (ZS-T3) a `byOption` key written "<pack id>:<option id>=<choice>" (an entry's, anywhere in
//                        it, or a patch's): a pack this one doesn't require, a pack not in the stack, an option that
//                        pack doesn't have, or a choice that option doesn't have.
//   choiceRequiresNotes  (ZS-T4) a choice's `requires` ({ option: choice } or { option: [choices] }) that isn't that
//                        shape, names an option no pack of the stack has, or a choice that option doesn't have.
//   listMemberNotes      (ZS-T1) a patch path's `<list>[id=…]` or `<list>[name=…]` step, or a remove's member (by id,
//                        name or value), that finds no member in any copy of an entry the patch matches in the stack
//                        (the one-file shape is pack-patch-lists.mjs'). The app doesn't make that change (cl-3, #607).
// A class's or kindred's group named through `requires` (ZS-S4) is stackReferences' (pack-stack.mjs). Notes only.
// Used by scripts/pack-stack-report.mjs; tested in scripts/pack-stack-names.test.mjs (invented packs).
import { PACK_PARTS } from '../src/modules/library/packFile.ts';
import { memberStep, pathSteps, removedNames } from './pack-patch-lists.mjs';
import { packIdOf, requiresOf } from './pack-stack.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const PART_OF = new Map(Object.entries(PACK_PARTS).map(([part, kind]) => [kind, part]));
const patchesOf = (file) => (isObject(file) && Array.isArray(file.patches) ? file.patches : []);

/** A key's part written "<pack id>:<option id>=<choice>" (ZS-T3), read; else null. */
export function crossPart(part) {
  const found = /^([^:=,]+):([^:=,]+)=([^:=,]+)$/.exec(part.trim());
  return found ? { pack: found[1].trim(), option: found[2].trim(), choice: found[3].trim() } : null;
}

/** Each pack's options by id: its choice ids (an option with no choices list takes any). */
const optionsOf = (pack) =>
  new Map(
    (pack.entries ?? [])
      .filter((e) => e.kind === 'option')
      .map((o) => [o.packEntryId, Array.isArray(o.data?.choices) ? new Set(o.data.choices.filter(isObject).map((c) => c.id).filter(isText)) : null]),
  );

/** Every `byOption` table's keys in an entry's data, wherever it sits (a rules set may carry them in any section, 07). */
function byOptionKeys(value, out = []) {
  if (Array.isArray(value)) value.forEach((v) => byOptionKeys(v, out));
  else if (isObject(value))
    for (const [key, inner] of Object.entries(value)) {
      if (key === 'byOption' && isObject(inner)) out.push(...Object.keys(inner));
      byOptionKeys(inner, out);
    }
  return out;
}

/** ZS-T3: each `byOption` key naming a required pack's option, checked against that pack in the stack. */
export function crossOptionNotes(packs) {
  const byId = new Map(packs.map((p) => [packIdOf(p), p]));
  const notes = [];
  for (const pack of packs) {
    const own = packIdOf(pack);
    const required = requiresOf(pack.file);
    const keyed = [
      ...(pack.entries ?? []).filter((e) => e.kind !== 'option' && e.kind !== 'patch').flatMap((e) => byOptionKeys(e.data).map((key) => [`${PART_OF.get(e.kind) ?? e.kind}: "${e.packEntryId}": byOption`, key])),
      ...patchesOf(pack.file).flatMap((patch, i) => (isObject(patch) && isText(patch.byOption) ? [[`patches #${i + 1}: byOption`, patch.byOption]] : [])),
    ];
    for (const [where, key] of keyed) {
      for (const part of key.split(',').map(crossPart).filter(Boolean)) {
        const at = `${pack.name}, ${where} "${key}"`;
        if (part.pack !== own && !required.includes(part.pack)) {
          notes.push(`${at} names pack "${part.pack}", which ${pack.name} doesn't require; a byOption reaches only a required pack's options (ZS-T3).`);
          continue;
        }
        const target = byId.get(part.pack);
        if (!target) {
          notes.push(`${at} names pack "${part.pack}", which isn't in this stack, so its option can't be checked; name its file too.`);
          continue;
        }
        const options = optionsOf(target);
        if (!options.has(part.option)) notes.push(`${at} names option "${part.option}", which ${target.name} doesn't have.`);
        else if (options.get(part.option) && !options.get(part.option).has(part.choice))
          notes.push(`${at} names choice "${part.choice}", which isn't one of option "${part.option}"'s choices in ${target.name} (${[...options.get(part.option)].join(', ')}).`);
      }
    }
  }
  return [...new Set(notes)];
}

/** ZS-T4: each choice's `requires`, against the options of every pack of the stack. */
export function choiceRequiresNotes(packs) {
  const all = new Map();
  // The same option id in two packs: its choices are both copies' (a copy with no choices list takes any).
  for (const pack of packs)
    for (const [id, choices] of optionsOf(pack)) {
      const prev = all.get(id);
      all.set(id, prev === undefined ? choices : prev === null || choices === null ? null : new Set([...prev, ...choices]));
    }
  const notes = [];
  for (const pack of packs) {
    for (const option of (pack.entries ?? []).filter((e) => e.kind === 'option')) {
      for (const choice of (Array.isArray(option.data?.choices) ? option.data.choices : []).filter((c) => isObject(c) && c.requires !== undefined)) {
        const at = `${pack.name}, options: "${option.packEntryId}": choice "${isText(choice.id) ? choice.id : '?'}": requires`;
        const wanted = isObject(choice.requires) ? Object.entries(choice.requires) : [];
        if (wanted.length === 0 || wanted.some(([, v]) => !(isText(v) || (Array.isArray(v) && v.length > 0 && v.every(isText))))) {
          notes.push(`${at} should be { "<option id>": "<choice id>" } or { "<option id>": ["<choice id>", …] }, as an option's (ZS-T4).`);
          continue;
        }
        for (const [optionId, value] of wanted) {
          if (!all.has(optionId)) {
            notes.push(`${at} names option "${optionId}", which no pack of this stack has.`);
            continue;
          }
          const choices = all.get(optionId);
          for (const id of (Array.isArray(value) ? value : [value]).map((v) => v.trim()))
            if (choices && !choices.has(id)) notes.push(`${at} names choice "${id}", which isn't one of option "${optionId}"'s choices (${[...choices].join(', ')}).`);
        }
      }
    }
  }
  return [...new Set(notes)];
}

/** Why a path's member steps find nothing in one entry's data, or null when each member is there. */
function memberMiss(data, steps) {
  const last = steps.map((s) => memberStep(s) !== null).lastIndexOf(true);
  let at = data;
  for (const step of steps.slice(0, last + 1)) {
    const member = memberStep(step);
    if (!member) {
      at = isObject(at) ? at[step.trim()] : undefined;
      continue;
    }
    const list = isObject(at) ? at[member.list] : undefined;
    if (!Array.isArray(list)) return `no list "${member.list}"`;
    at = list.find((m) => isObject(m) && isText(m[member.key]) && m[member.key].trim() === member.value);
    if (at === undefined) return `"${member.list}" has no member with ${member.key} "${member.value}"`;
  }
  return null;
}

/** Why a remove finds nothing in one entry's data: the list missing, or each name no member has by id, name or value; null when all are there. */
function removeMiss(data, steps, names) {
  let at = data;
  for (const step of steps) {
    const member = memberStep(step);
    at = member ? (isObject(at) && Array.isArray(at[member.list]) ? at[member.list].find((m) => isObject(m) && isText(m[member.key]) && m[member.key].trim() === member.value) : undefined) : isObject(at) ? at[step.trim()] : undefined;
  }
  if (!Array.isArray(at)) return `no list "${steps.at(-1)}"`;
  const named = (name) => at.some((m) => (isObject(m) ? [m.id, m.name].some((v) => isText(v) && v.trim() === String(name).trim()) : m === name));
  const lacking = names.filter((n) => !named(n));
  return lacking.length > 0 ? `"${steps.at(-1)}" has no member ${lacking.map((n) => `"${n}"`).join(', ')}` : null;
}

/** ZS-T1: each patch path naming a list member, or a remove naming one, that no copy of a matched entry in the stack has. */
export function listMemberNotes(packs) {
  const all = packs.flatMap((p) => (p.entries ?? []).map((e) => ({ entry: e, pack: p })));
  const notes = [];
  for (const pack of packs) {
    patchesOf(pack.file).forEach((patch, i) => {
      if (!isObject(patch) || !isObject(patch.change) || !isObject(patch.match) || !isText(patch.match.kind)) return;
      const { kind, category } = patch.match;
      const ids = Array.isArray(patch.match.ids) ? patch.match.ids.filter(isText).map((id) => id.trim()) : null;
      const found = all.filter(({ entry }) => entry.kind === kind.trim() && (!isText(category) || entry.data?.category === category) && (!ids || ids.includes(entry.packEntryId)));
      for (const [path, value] of Object.entries(patch.change)) {
        const steps = pathSteps(path.trim());
        const names = removedNames(value);
        // A malformed bracket is the one file's note (listFormNotes); only well-formed member steps are followed here.
        if ((!steps.some((s) => memberStep(s)) && !names) || steps.some((s) => (s.includes('[') || s.includes(']')) && !memberStep(s))) continue;
        const byId = new Map();
        for (const { entry, pack: holder } of found) byId.set(entry.packEntryId, [...(byId.get(entry.packEntryId) ?? []), { miss: memberMiss(entry.data, steps) ?? (names ? removeMiss(entry.data, steps, names) : null), holder }]);
        for (const [id, copies] of byId) {
          if (copies.some((c) => c.miss === null)) continue;
          notes.push(`${pack.name}: patches #${i + 1}: change "${path}": ${kind.trim()} "${id}" in ${copies.map((c) => c.holder.name).join(' and ')}: ${copies[0].miss}, so the patch changes nothing there (ZS-T1).`);
        }
      }
    });
  }
  return notes;
}
