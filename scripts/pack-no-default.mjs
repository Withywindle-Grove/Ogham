// npm run pack:check's checks of an option's `noDefault` mark (PB1 of docs/specs/pick-before-start.md, #2545; brl-3; 07,
// options): the book prefers none of the choices, so a new campaign must pick one. The app reads only `true`, and the
// option keeps a `default` for every reader that finds no choice stored.

const options = (entries) => entries.filter((entry) => entry.kind === 'option');
const marked = (entries) => options(entries).filter((entry) => entry.data?.noDefault === true);
const filled = (value) => typeof value === 'string' && value.trim() !== '';

/** Notes: a `noDefault` that isn't true or false; a marked option with no `default`, with fewer than two choices, or with `extends`. */
export function noDefaultNotes(entries) {
  return options(entries).flatMap(({ packEntryId, data }) => {
    const at = `options: "${packEntryId}"`;
    if (data?.noDefault === undefined || data.noDefault === false) return [];
    if (data.noDefault !== true) return [`${at}: noDefault should be true or false; the app reads only true (a new campaign must pick), so this one starts at its default.`];
    const choices = (Array.isArray(data.choices) ? data.choices : []).filter((choice) => choice?.id);
    return [
      ...(filled(data.default) ? [] : [`${at}: noDefault needs a default beside it; the app falls back on it wherever no choice is stored.`]),
      ...(choices.length < 2 ? [`${at}: noDefault on an option with fewer than two choices; there is nothing to pick.`] : []),
      ...(filled(data.extends) ? [`${at}: noDefault on an option that extends another does nothing; put the mark on the base option.`] : []),
    ];
  });
}

/** The list of the marked options, "Name (id)" in the pack's order, as the lines to print; none when no option is marked. */
export function noDefaultLines(entries) {
  const found = marked(entries);
  if (found.length === 0) return [];
  return [`\nThe book prefers no choice, a new campaign must pick one (${found.length}):\n${found.map((entry) => `  - ${entry.name} (${entry.packEntryId})`).join('\n')}`];
}
