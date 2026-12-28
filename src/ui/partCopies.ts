// Finds a screen's own copy of a shared part in the stylesheets (docs/06, "The standard look"; #2307): a raised tile,
// a pop-up's foot, an old typeface, a line between rows, a section heading, a small name, a row of choices, − and +, and an error line. Each part has one home; today's copies are on a known
// list (partCopies.known.ts) that only gets shorter. Pure, so a test can run it over every CSS file. A new kind is one
// entry in PARTS.

/** One rule of a stylesheet: its selector on one line, and its own declarations. */
export interface StyleRule {
  line: number;
  selector: string;
  declarations: { property: string; value: string }[];
}

interface Part {
  /** The files that may hold it. */
  homes: string[];
  isCopy: (rule: StyleRule, footClasses: ReadonlySet<string>) => boolean;
  /** What the rule does, and which shared part to use in its place. */
  says: string;
}

const TOKENS = '/src/ui/tokens.css';
const uses = (rule: StyleRule, pattern: RegExp) => rule.declarations.some((d) => pattern.test(d.value));

const PARTS = {
  tile: {
    homes: ['/src/ui/tileSurface.css', TOKENS],
    isCopy: (rule) => uses(rule, /var\(\s*--shadow-tile\b/),
    says: 'draws its own raised tile; give it the class tile-surface (src/ui/tileSurface.css)',
  },
  foot: {
    homes: ['/src/ui/Dialog.css'],
    isCopy: (rule, footClasses) => /\.dialog__actions/.test(rule.selector) || classesOf(rule.selector).some((name) => footClasses.has(name)),
    says: "lays out a pop-up's foot by itself; use the shared foot (src/ui/Dialog.css)",
  },
  typeface: {
    homes: [TOKENS],
    isCopy: (rule) => uses(rule, /--(font|weight)-folio-/),
    says: 'names an old typeface; use --font-book-text, or --font-heading and --font-body, which the root sets',
  },
  line: {
    homes: [TOKENS],
    // `--divider` is the double line and `--row-rule` the dotted one. A custom property counts too, or a file could
    // keep the line under a name of its own. The dotted line under words that open something is a text-decoration.
    isCopy: (rule) =>
      rule.declarations.some(
        ({ property, value }) =>
          /^(border|--)/.test(property) && (/(?<![\w-])(dotted|double)(?![\w-])/.test(value) || (/var\(\s*--(divider|row-rule)\b/.test(value) && !/(?<![\w-])solid(?![\w-])/.test(value))),
      ),
    says: 'draws a dotted or double line; a line between rows is thin and solid, in --rule',
  },
  heading: {
    homes: ['/src/ui/SectionHeading.css'],
    // 20 px and bold is also a button's or a row's name, so the selector must name a heading.
    isCopy: (rule) =>
      /(?<![\w.#-])h[2-6]\b|(?:head|heading|subhead|title)\b/.test(rule.selector) &&
      rule.declarations.some((d) => d.property === 'font-size' && /--text-(20|label|item)\b/.test(d.value)) &&
      rule.declarations.some((d) => d.property === 'font-weight' && /--weight-|\bbold\b|[6-9]00/.test(d.value)),
    says: 'draws its own section heading; use SectionHeading (src/ui/SectionHeading.tsx)',
  },
  'small name': {
    homes: ['/src/ui/SmallName.css', TOKENS],
    isCopy: (rule) => uses(rule, /--font-book-descriptor\b/) || rule.declarations.some((d) => /^font(-variant(-caps)?)?$/.test(d.property) && /small-caps/.test(d.value)),
    says: 'draws its own small name; use SmallName (src/ui/SmallName.tsx)',
  },
  choice: {
    homes: ['/src/ui/ButtonRow.css'],
    // A rule may still place the shared row or slide its parts (LevelTabs.css), but not draw it.
    isCopy: (rule) => /\.button-row\b/.test(rule.selector.replace(/:has\([^)]*\)/g, '')) && rule.declarations.some((d) => /^(border|background|color|font|box-shadow)/.test(d.property)),
    says: 'draws its own row of choices; use ButtonRow (src/ui/ButtonRow.tsx)',
  },
  stepper: {
    homes: ['/src/ui/Stepper.css'],
    // A rule may still place the pill or give its number a width (EditBook.css), but not draw it.
    isCopy: (rule) =>
      /(?<!average-)stepper/.test(rule.selector.replace(/:has\([^)]*\)/g, '')) &&
      rule.declarations.some((d) => /^(border|background|box-shadow)/.test(d.property)),
    says: 'draws its own − and +; use Stepper, TypedStepper or PillStep (src/ui/Stepper.tsx)',
  },
  error: {
    homes: ['/src/ui/ErrorLine.css'],
    // The band is its line at the left; a rule may still place the shared line in a row (flex, margin).
    isCopy: (rule) =>
      rule.declarations.some((d) => /^border-(left|inline-start)(-color)?$/.test(d.property) && /--warning\b/.test(d.value)) ||
      (/\.(form-error|error-line)\b/.test(rule.selector) && rule.declarations.some((d) => /^(border|background|color|font|padding)/.test(d.property))),
    says: "draws its own error line; use ErrorLine (src/ui/ErrorLine.tsx), or the warning sign where it is no error",
  },
} satisfies Record<string, Part>;

export type PartKind = keyof typeof PARTS;

/** A rule on a list, named by its file, its kind and its selector on one line. A selector that copies twice stands twice. */
export interface ListedCopy {
  file: string;
  kind: PartKind;
  selector: string;
}

/** A rule that looks like a copy and is right as it is, with its reason. */
export interface AllowedCopy extends ListedCopy {
  reason: string;
}

export interface PartCopy extends ListedCopy {
  line: number;
}

const classesOf = (selector: string) => [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!);

/** Every rule of a stylesheet, those inside @media and other blocks included. */
export function styleRules(css: string): StyleRule[] {
  // Comments out, and a string's own braces and semicolons, keeping the length and the line numbers.
  const text = css
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/"[^"\n]*"|'[^'\n]*'/g, (s) => s.replace(/[{};]/g, ' '));
  const rules: StyleRule[] = [];
  const open: StyleRule[] = [];
  let from = 0;
  const declare = (end: number) => {
    const [, property, value] = /^\s*([\w-]+)\s*:\s*([\s\S]+)$/.exec(text.slice(from, end)) ?? [];
    if (property && value) open.at(-1)?.declarations.push({ property: property.toLowerCase(), value: value.trim() });
  };
  for (const { 0: mark, index } of text.matchAll(/[{};]/g)) {
    if (mark === '{') {
      const head = text.slice(from, index);
      const line = text.slice(0, from + head.search(/\S|$/)).split('\n').length;
      const rule = { line, selector: head.trim().replace(/\s+/g, ' '), declarations: [] };
      open.push(rule);
      rules.push(rule);
    } else {
      declare(index);
      if (mark === '}') open.pop();
    }
    from = index + 1;
  }
  return rules;
}

/**
 * The classes that screens put beside `dialog__actions` on one element (`spread-reader__foot`): a rule for one of them styles a
 * pop-up's foot. Read from each string that names both, so a class added in another way is not found.
 */
export function footClassesIn(screens: Readonly<Record<string, string>>): Set<string> {
  const found = new Set<string>();
  for (const source of Object.values(screens))
    for (const { 1: text } of source.matchAll(/["'`]([^"'`\n]*\bdialog__actions\b[^"'`\n]*)["'`]/g))
      if (/^[\w\s-]+$/.test(text!)) for (const name of text!.split(/\s+/)) if (name && !name.startsWith('dialog__actions')) found.add(name);
  return found;
}

/** Every copy of a shared part in `styles` (path to stylesheet), outside the part's home. */
export function partCopies(styles: Readonly<Record<string, string>>, footClasses: ReadonlySet<string> = new Set()): PartCopy[] {
  const kinds = Object.entries(PARTS) as [PartKind, Part][];
  return Object.entries(styles).flatMap(([file, css]) =>
    styleRules(css).flatMap((rule) =>
      kinds.filter(([, part]) => !part.homes.includes(file) && part.isCopy(rule, footClasses)).map(([kind]) => ({ file, kind, selector: rule.selector, line: rule.line })),
    ),
  );
}

const keyOf = ({ file, kind, selector }: ListedCopy) => `${file} | ${kind} | ${selector}`;

/** Every copy on neither list, and every listed one that is gone. A list entry stands for one rule. */
export function copyProblems(copies: readonly PartCopy[], known: readonly ListedCopy[], allowed: readonly AllowedCopy[]): string[] {
  const left = new Map<string, number>();
  for (const entry of [...known, ...allowed]) left.set(keyOf(entry), (left.get(keyOf(entry)) ?? 0) + 1);
  const fresh = copies.flatMap((copy) => {
    const count = left.get(keyOf(copy)) ?? 0;
    if (count > 0) left.set(keyOf(copy), count - 1);
    return count > 0 ? [] : [`${copy.file}:${copy.line} ${copy.selector} ${PARTS[copy.kind].says}`];
  });
  const gone = [...left].flatMap(([key, count]) => (count > 0 ? [`${key} is on a list in src/ui/partCopies.known.ts but is gone: take it off the list`] : []));
  return [...fresh, ...gone];
}
