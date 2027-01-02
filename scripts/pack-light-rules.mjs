// The pack checker's rule of a light type (#2463; 07, lightTypes): `rule`, `{ text, source? }`, the book's words on the
// light, which the open book in the light's pop-up opens (src/modules/library/lightRule.ts). So:
// - its `text` goes through the rule text checks, there (scripts/pack-rule-text.mjs, `lightRuleFields`): what the reader
//   leaves out is an error, the rest a note; its links stay with the town check, which reads every string in a pack;
// - a note for a `rule` that isn't an object, one with no `text`, and a `source` that isn't words: the app reads past it.
// Used by scripts/pack-format.mjs (notes); tested in scripts/pack-light-rules.test.mjs.
// Every name in the tests is made up (hard rule 2).

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** Every light type that has a `rule`, as `[path, rule]`. */
const rulesOf = (file) =>
  (isObject(file) && Array.isArray(file.lightTypes) ? file.lightTypes : []).flatMap((light, i) => (isObject(light) && light.rule !== undefined ? [[`lightTypes[${i}].rule`, light.rule]] : []));

/** Every light rule's text a pack carries, as [path, value]. */
export const lightRuleFields = (file) => rulesOf(file).flatMap(([path, rule]) => (isObject(rule) && rule.text !== undefined ? [[`${path}.text`, rule.text]] : []));

/** The notes on the field's shape, for scripts/pack-format.mjs. */
export function lightRuleNotes(file) {
  return rulesOf(file).flatMap(([path, rule]) => {
    if (!isObject(rule)) return [`${path} should be { "text", "source"? }; the app reads none of it. Words alone go in the light type's notes.`];
    const empty = rule.text === undefined || rule.text === null || (typeof rule.text === 'string' && !isText(rule.text));
    return [
      ...(empty ? [`${path} has no text, so the light's pop-up opens only its notes, if it has any.`] : []),
      ...(rule.source !== undefined && !isText(rule.source) ? [`${path}.source should be the page in words, like "p. 41"; the app leaves it out.`] : []),
    ];
  });
}
