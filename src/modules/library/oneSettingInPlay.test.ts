// The guard (spec setting-in-play, Testing Decisions, seam 3; SP7 #845): the setting in play is the one place that
// settles the campaign's choices and builds its rule sources (src/modules/library/settingInPlay.ts, arch2-10). No file
// but its three (`MODULE`) settles the choices again on raw arrays (by import, re-export or call), calls the book-view
// helper the module replaced (`campaignEntriesInPlay`, ap4-1), or builds a `RuleSource` by hand (an object with its
// keys, or one made a `RuleSource` by a cast, `satisfies` or the type on its variable or function). Read from the source with the TypeScript parser,
// so a comment can't trip it and a renamed import can't slip past. Prior art: the carrier-load guard
// (src/modules/inventory/oneCarrierLoad.test.ts).
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

/**
 * The only files allowed to settle the choices and build rule sources (the spec's "outside the module"): the setting in
 * play, the settled choices it reads, and the attached packs with the one builder of rule sources.
 */
const MODULE = ['/src/modules/library/settingInPlay.ts', '/src/modules/library/settingChoices.ts', '/src/modules/library/attachedPacks.ts'];
/** The readers that settle the choices from raw arrays; outside the module a screen reads the settled ones instead. */
const SETTLERS = ['choicesInPlay', 'withPackChoices', 'choicesWithPackKeys', 'choiceInPlay'];
/** The book-view helper the module replaced (ap4-1): the book view is `bookView`. */
const REMOVED = 'campaignEntriesInPlay';

/** The property names an object literal gives itself (`{ packId, rules: … }`), spreads left out. */
function ownKeys(node: ts.ObjectLiteralExpression): Set<string> {
  return new Set(node.properties.flatMap((p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? [p.name.text] : [])));
}

/** Whether a type node names `RuleSource` (a cast, a `satisfies` or an annotation to it, or to a list of it). */
function namesRuleSource(type: ts.TypeNode): boolean {
  if (ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && type.typeName.text === 'RuleSource') return true;
  if (ts.isArrayTypeNode(type)) return namesRuleSource(type.elementType);
  if (ts.isTypeOperatorNode(type)) return namesRuleSource(type.type);
  if (ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) && ['Array', 'ReadonlyArray'].includes(type.typeName.text)) return type.typeArguments?.some(namesRuleSource) ?? false;
  return false;
}

/** Whether an object literal is written anywhere inside this node (an object the annotation then makes a `RuleSource`). */
function holdsObject(node: ts.Node): boolean {
  return ts.isObjectLiteralExpression(node) || (ts.forEachChild(node, (child) => holdsObject(child) || undefined) ?? false);
}

/** Every place in one source file that settles the setting's answers itself outside the module: "<path>:<line> <what>". */
function settlingOutsideTheModule(path: string, text: string): string[] {
  if (MODULE.includes(path)) return [];
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const at = (node: ts.Node) => `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}`;
  const visit = (node: ts.Node) => {
    if (ts.isImportSpecifier(node) || ts.isExportSpecifier(node)) {
      const name = (node.propertyName ?? node.name).text;
      const what = ts.isImportSpecifier(node) ? 'imports' : 'exports';
      if (SETTLERS.includes(name)) found.push(`${at(node)} ${what} ${name}`);
      if (name === REMOVED) found.push(`${at(node)} ${what} ${REMOVED}`);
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
    // An object (a spread of another, say) made a `RuleSource` by the type on its variable or on the function returning it.
    if (ts.isVariableDeclaration(node) && node.type && namesRuleSource(node.type) && node.initializer && holdsObject(node.initializer)) found.push(`${at(node)} builds a rule source by hand`);
    if (ts.isFunctionLike(node) && node.type && namesRuleSource(node.type) && 'body' in node && node.body && holdsObject(node.body)) found.push(`${at(node)} builds a rule source by hand`);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const sources = Object.keys(import.meta.glob(['/src/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'])).map((path) => [path, fs.readFileSync(`.${path}`, 'utf8')] as const);

describe('one setting in play (seam 3)', () => {
  // Purpose: every screen reads the settled choices and the rule sources from the setting in play; none works them out itself.
  it('no file outside the module’s three settles the choices, uses the removed book-view helper or builds a rule source', () => {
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

  // Purpose (review of #848, B1): the guard would catch a rule source made by the type on a variable or on a function's
  // return (a spread of another object, say), not only by a cast.
  it('names a planted rule source made by a type annotation on a variable or a return', () => {
    const variable = 'export const source: RuleSource = { ...base, name: link.name };\n';
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', variable)).toEqual(['/src/app/Planted.tsx:1 builds a rule source by hand']);
    const list = 'export const sources: readonly RuleSource[] = packs.map((p) => ({ ...base, packId: p.packId }));\n';
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', list)).toEqual(['/src/app/Planted.tsx:1 builds a rule source by hand']);
    const returned = 'export const sources = packs.map((p): RuleSource => ({ ...base, packId: p.packId }));\n';
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', returned)).toEqual(['/src/app/Planted.tsx:1 builds a rule source by hand']);
    const fn = 'export function sourceOf(p: Pack): RuleSource {\n  return { ...base, packId: p.packId };\n}\n';
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', fn)).toEqual(['/src/app/Planted.tsx:1 builds a rule source by hand']);
    // A variable that only holds the builder's answer makes nothing.
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', 'const sources: RuleSource[] = setting.ruleSources;\n')).toEqual([]);
  });

  // Purpose (review of #848, B1): the guard would catch a settler re-exported from a file outside the allowed ones,
  // renamed or not, so a screen can't import it under another file's name.
  it('names a planted re-export of a settler', () => {
    const planted = "export { choicesWithPackKeys } from '../modules/library/settingChoices.ts';\nexport { withPackChoices as keyed } from '../modules/library/settingChoices.ts';\n";
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', planted)).toEqual(['/src/app/Planted.tsx:1 exports choicesWithPackKeys', '/src/app/Planted.tsx:2 exports withPackChoices']);
  });

  // Purpose (review of #848, B1): only the three files that need it may settle the choices; another file of the pack
  // library may not.
  it('names a planted settling in another file of the pack library', () => {
    const planted = "import { choicesInPlay } from './settingChoices.ts';\n";
    expect(settlingOutsideTheModule('/src/modules/library/Planted.ts', planted)).toEqual(['/src/modules/library/Planted.ts:1 imports choicesInPlay']);
  });

  // Purpose: the module itself, the settled readers, the one builder, comments and an unrelated object stay allowed.
  it('leaves the module, the settled readers, the one builder, comments and other objects alone', () => {
    const inside = "import { choicesInPlay } from './settingChoices.ts';\nexport const chosen = choicesInPlay({ all, packs });\nconst s = { packId, rules, choices };\n";
    expect(settlingOutsideTheModule('/src/modules/library/settingInPlay.ts', inside)).toEqual([]);
    const reads = "import { packChoiceOf, ruleSourcesOf, settledChoices } from '../modules/library/settingInPlay.ts';\nconst a = settledChoices(setting)['fen-lanterns'];\nconst b = packChoiceOf(setting, 'fen-lanterns', 'fen');\nconst c = ruleSourcesOf(packs, rawOf);\n";
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', reads)).toEqual([]);
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', '// choicesInPlay(setting) once settled them here.\n')).toEqual([]);
    expect(settlingOutsideTheModule('/src/app/Planted.tsx', 'const row = { packId, name, choices };\n')).toEqual([]);
  });
});
