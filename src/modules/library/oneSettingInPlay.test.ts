// The guard (spec setting-in-play, Testing Decisions, seam 3; SP7 #845): the setting in play is the one place that
// settles the campaign's choices and builds its rule sources (src/modules/library/settingInPlay.ts, arch2-10). No file
// outside the pack library settles the choices again on raw arrays, calls the book-view helper the module replaced
// (`campaignEntriesInPlay`, ap4-1), or builds a `RuleSource` by hand. Read from the source with the TypeScript parser,
// so a comment can't trip it and a renamed import can't slip past. Prior art: the carrier-load guard
// (src/modules/inventory/oneCarrierLoad.test.ts).
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

const MODULE = '/src/modules/library/';
/** The readers that settle the choices from raw arrays; outside the module a screen reads the settled ones instead. */
const SETTLERS = ['choicesInPlay', 'withPackChoices', 'choicesWithPackKeys', 'choiceInPlay'];
/** The book-view helper the module replaced (ap4-1): the book view is `bookView`. */
const REMOVED = 'campaignEntriesInPlay';

/** The property names an object literal gives itself (`{ packId, rules: … }`), spreads left out. */
function ownKeys(node: ts.ObjectLiteralExpression): Set<string> {
  return new Set(node.properties.flatMap((p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? [p.name.text] : [])));
}

/** Whether a type node names `RuleSource` (a cast or a `satisfies` to it, or to a list of it). */
function namesRuleSource(type: ts.TypeNode): boolean {
  if (ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && type.typeName.text === 'RuleSource') return true;
  if (ts.isArrayTypeNode(type)) return namesRuleSource(type.elementType);
  return false;
}

/** Every place in one source file that settles the setting's answers itself outside the module: "<path>:<line> <what>". */
function settlingOutsideTheModule(path: string, text: string): string[] {
  if (path.startsWith(MODULE)) return [];
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const at = (node: ts.Node) => `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`;
  const visit = (node: ts.Node) => {
    if (ts.isImportSpecifier(node)) {
      const name = (node.propertyName ?? node.name).text;
      if (SETTLERS.includes(name)) found.push(`${at(node)} imports ${name}`);
      if (name === REMOVED) found.push(`${at(node)} imports ${REMOVED}`);
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : null;
      if (name && SETTLERS.includes(name)) found.push(`${at(node)} calls ${name}`);
      if (name === REMOVED) found.push(`${at(node)} calls ${REMOVED}`);
    }
    // A rule source built by hand: an object literal with a pack id, its rules and its choices, or a cast to the type.
    if (ts.isObjectLiteralExpression(node)) {
      const keys = ownKeys(node);
      if (keys.has('packId') && keys.has('rules') && keys.has('choices')) found.push(`${at(node)} builds a rule source by hand`);
    }
    if ((ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) && namesRuleSource(node.type)) found.push(`${at(node)} builds a rule source by hand`);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'])).map((path) => [path, fs.readFileSync(`.${path}`, 'utf8')] as const);

describe('one setting in play (seam 3)', () => {
  // Purpose: every screen reads the settled choices and the rule sources from the setting in play; none works them out itself.
  it('no file outside the pack library settles the choices, uses the removed book-view helper or builds a rule source', () => {
    expect(sources.length).toBeGreaterThan(100);
    expect(sources.flatMap(([path, text]) => settlingOutsideTheModule(path, text))).toEqual([]);
  });

  // Purpose: the guard would catch a screen that settles the choices on raw arrays, however it names the import.
  it('names a planted settling of the choices on a screen, and a renamed import of it', () => {
    const planted = "import { choicesInPlay } from '../modules/library/settingInPlay.ts';\nexport const chosen = choicesInPlay({ all, packs });\n";
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', planted)).toEqual(['/src/app/Planted.tsx:1 imports choicesInPlay', '/src/app/Planted.tsx:2 calls choicesInPlay']);
    const renamed = "import { withPackChoices as keyed } from '../modules/library/settingInPlay.ts';\nexport const chosen = keyed(setting, {});\n";
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', renamed)).toEqual(['/src/app/Planted.tsx:1 imports withPackChoices']);
    const one = "export const chosen = library.choiceInPlay(setting, 'fen-lanterns');\n";
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', one)).toEqual(['/src/app/Planted.tsx:1 calls choiceInPlay']);
  });

  // Purpose: the guard would catch the old book-view helper coming back.
  it('names a planted call to the removed book-view helper', () => {
    const planted = "import { campaignEntriesInPlay } from './campaignSetting.ts';\nexport const shown = campaignEntriesInPlay(packs, entries);\n";
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', planted)).toEqual(['/src/app/Planted.tsx:1 imports campaignEntriesInPlay', '/src/app/Planted.tsx:2 calls campaignEntriesInPlay']);
  });

  // Purpose: the guard would catch a screen that maps attached packs to rule sources itself.
  it('names a planted rule source built by hand, and a cast to one', () => {
    const planted = 'export const sources = packs.map((p) => ({ packId: p.packId, name: p.name, shortName: p.name, kind: p.kind, rules: [], choices: p.optionChoices }));\n';
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', planted)).toEqual(['/src/app/Planted.tsx:1 builds a rule source by hand']);
    const cast = 'export const sources = packs.map((p) => p as unknown as RuleSource);\n';
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', cast)).toEqual(['/src/app/Planted.tsx:1 builds a rule source by hand']);
  });

  // Purpose: the module itself, the settled readers, the one builder, comments and an unrelated object stay allowed.
  it('leaves the module, the settled readers, the one builder, comments and other objects alone', () => {
    const inside = "import { choicesInPlay } from './settingChoices.ts';\nexport const chosen = choicesInPlay({ all, packs });\nconst s = { packId, rules, choices };\n";
    expect(settlingOutsideTheModule('/src/modules/library/Planted.ts', inside)).toEqual([]);
    const reads = "import { packChoiceOf, ruleSourcesOf, settledChoices } from '../modules/library/settingInPlay.ts';\nconst a = settledChoices(setting)['fen-lanterns'];\nconst b = packChoiceOf(setting, 'fen-lanterns', 'fen');\nconst c = ruleSourcesOf(packs, rawOf);\n";
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', reads)).toEqual([]);
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', '// choicesInPlay(setting) once settled them here.\n')).toEqual([]);
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', 'const row = { packId, name, choices };\n')).toEqual([]);
  });
});
