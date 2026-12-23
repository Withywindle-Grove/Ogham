// ESLint: flags common mistakes and React hook misuse (the recommended rules), plus the project's hard-rule and size
// checks (docs/specs/hard-rule-and-size-checks.md).
// Runs as part of `npm run check` (see docs/testing.md).
import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

// Hard rule 1: no AI service in the app. Each known AI service's client packages (by exact name, or every package under
// a scope) and API hosts. To ban a new service, add it here: this list is the one place the check reads
// (docs/specs/hard-rule-and-size-checks.md, check 2).
const AI_SERVICES = [
  { service: 'OpenAI', packages: ['openai'], scopes: ['@openai'], hosts: ['api.openai.com'] },
  // Every Azure OpenAI resource is a sub-domain of openai.azure.com, which the host scan finds inside a longer host.
  { service: 'Azure OpenAI', packages: ['@azure/openai'], scopes: [], hosts: ['openai.azure.com'] },
  { service: 'Anthropic', packages: [], scopes: ['@anthropic-ai'], hosts: ['api.anthropic.com'] },
  {
    service: 'Google generative AI',
    packages: ['@google/generative-ai', '@google/genai', '@google-cloud/vertexai', '@google-cloud/aiplatform'],
    scopes: ['@google-ai'],
    hosts: ['generativelanguage.googleapis.com', 'aiplatform.googleapis.com'],
  },
  { service: 'Mistral', packages: [], scopes: ['@mistralai'], hosts: ['api.mistral.ai', 'codestral.mistral.ai'] },
  { service: 'Cohere', packages: ['cohere-ai'], scopes: ['@cohere-ai'], hosts: ['api.cohere.ai', 'api.cohere.com'] },
  { service: 'Groq', packages: ['groq-sdk'], scopes: [], hosts: ['api.groq.com'] },
  { service: 'Together', packages: ['together-ai'], scopes: [], hosts: ['api.together.xyz', 'api.together.ai'] },
  { service: 'Replicate', packages: ['replicate'], scopes: [], hosts: ['api.replicate.com'] },
  {
    service: 'Hugging Face inference',
    packages: [],
    scopes: ['@huggingface'],
    hosts: ['api-inference.huggingface.co', 'router.huggingface.co'],
  },
  { service: 'Ollama', packages: ['ollama'], scopes: [], hosts: ['localhost:11434', '127.0.0.1:11434', 'ollama.com'] },
  { service: 'LangChain', packages: ['langchain'], scopes: ['@langchain'], hosts: ['api.smith.langchain.com'] },
  { service: 'Vercel AI SDK', packages: ['ai'], scopes: ['@ai-sdk'], hosts: ['ai-gateway.vercel.sh'] },
];
const AI_PACKAGES = AI_SERVICES.flatMap((s) => s.packages);
const AI_SCOPES = AI_SERVICES.flatMap((s) => s.scopes);
const AI_HOSTS = AI_SERVICES.flatMap((s) => s.hosts);
// A listed package by its exact name or a sub-path of it ('openai', 'openai/resources'), or any package under a listed
// scope ('@anthropic-ai/sdk'); a longer name that only starts alike ('openai-lantern') is not one.
const isAiPackage = (source) =>
  AI_PACKAGES.some((name) => source === name || source.startsWith(`${name}/`)) ||
  AI_SCOPES.some((scope) => source.startsWith(`${scope}/`));
// A break goes to Francis, never to the list: the message says to remove it, and to ask him before changing the list.
const AI_FIX =
  'Remove it; the app never calls an AI service. If it is not one, ask Francis before changing AI_SERVICES in eslint.config.js.';

// The project's own lint rules, kept here (no package). Each has its own name, so ESLint's suppressions file
// (eslint-suppressions.json, the known old breaks; docs/testing.md) counts each rule's cases on their own.
const MAX_LINES = 400;
const tome = {
  rules: {
    // Hard rule 1: no AI service's client package imported (also re-exported, or imported later), and no AI service's
    // API host named in a string or a template literal.
    'no-ai-service': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const checkSource = (source) => {
          if (source && source.type === 'Literal' && typeof source.value === 'string' && isAiPackage(source.value)) {
            context.report({
              node: source,
              message: `No AI service in the app (hard rule 1): '${source.value}' is an AI service's client package. ${AI_FIX}`,
            });
          }
        };
        const checkText = (node, text) => {
          const lower = text.toLowerCase();
          const host = AI_HOSTS.find((h) => lower.includes(h));
          if (host) {
            context.report({
              node,
              message: `No AI service in the app (hard rule 1): this names ${host}, an AI service's API host. ${AI_FIX}`,
            });
          }
        };
        return {
          ImportDeclaration: (node) => checkSource(node.source),
          ExportNamedDeclaration: (node) => checkSource(node.source),
          ExportAllDeclaration: (node) => checkSource(node.source),
          ImportExpression: (node) => checkSource(node.source),
          Literal(node) {
            if (typeof node.value === 'string') checkText(node, node.value);
          },
          TemplateElement(node) {
            checkText(node, node.value.cooked ?? node.value.raw);
          },
        };
      },
    },
    // Hard rule 10: never a disabled button. A blocked action stays tappable and explains why in a pop-up.
    'no-disabled': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        return {
          'JSXAttribute[name.name="disabled"]'(node) {
            context.report({
              node,
              message: 'Never a disabled button (hard rule 10): keep it tappable and explain why in a pop-up.',
            });
          },
        };
      },
    },
    // cs-35: a logic file (`.ts`) imports no screen file (`.tsx`), so a logic test never loads React or CSS
    // (retro of loop 7b, carrier-load). Counts imports, re-exports and `import()` whose path ends in `.tsx`; every
    // relative import in src names its ending.
    'no-screen-import': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const check = (source) => {
          if (!source || source.type !== 'Literal' || typeof source.value !== 'string') return;
          if (!/\.tsx$/.test(source.value.split('?')[0])) return;
          context.report({
            node: source,
            message: `A logic file imports no screen file (cs-35): '${source.value}' is a .tsx module. Move what both need into a .ts file and import it from there.`,
          });
        };
        return {
          ImportDeclaration: (node) => check(node.source),
          ExportNamedDeclaration: (node) => check(node.source),
          ExportAllDeclaration: (node) => check(node.source),
          ImportExpression: (node) => check(node.source),
        };
      },
    },
    // #1245 (menu put-away retro, change 8): a layout loop over `await <locator>.all()` runs zero times when nothing
    // matches, and then checks nothing. It passes when an earlier statement of its block asserts the same locator's
    // count at one or more (`await expect(<locator>).toHaveCount(<n ≥ 1>)`); otherwise it goes through `allOf`
    // (tests/layout/checks.ts), which says how many it needs. Also caught inside the loop's list, as in
    // `Promise.all((await x.all()).map(…))`.
    'layout-loop-runs': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const text = (node) => context.sourceCode.getText(node);
        const isAllCall = (node) =>
          node.type === 'CallExpression' &&
          node.arguments.length === 0 &&
          node.callee.type === 'MemberExpression' &&
          !node.callee.computed &&
          node.callee.property.name === 'all' &&
          !(node.callee.object.type === 'Identifier' && node.callee.object.name === 'Promise');
        const awaitedAllCalls = (node, found = []) => {
          if (!node || typeof node.type !== 'string') return found;
          if (node.type === 'AwaitExpression' && isAllCall(node.argument)) found.push(node.argument);
          for (const key of context.sourceCode.visitorKeys[node.type] ?? []) {
            const child = node[key];
            for (const part of Array.isArray(child) ? child : [child]) awaitedAllCalls(part, found);
          }
          return found;
        };
        // `await expect(<locator>).toHaveCount(<number ≥ 1>)`, for that locator's text.
        const countsAtLeastOne = (statement, locator) => {
          const call = statement.type === 'ExpressionStatement' && statement.expression.type === 'AwaitExpression' ? statement.expression.argument : null;
          if (call?.type !== 'CallExpression' || call.callee.type !== 'MemberExpression' || call.callee.property.name !== 'toHaveCount') return false;
          const target = call.callee.object;
          const [n] = call.arguments;
          return (
            target.type === 'CallExpression' &&
            target.callee.type === 'Identifier' &&
            target.callee.name === 'expect' &&
            target.arguments.length > 0 &&
            text(target.arguments[0]) === locator &&
            n?.type === 'Literal' &&
            typeof n.value === 'number' &&
            n.value >= 1
          );
        };
        return {
          ForOfStatement(node) {
            const before = Array.isArray(node.parent.body) ? node.parent.body.slice(0, node.parent.body.indexOf(node)) : [];
            for (const call of awaitedAllCalls(node.right)) {
              const locator = text(call.callee.object);
              if (before.some((statement) => countsAtLeastOne(statement, locator))) continue;
              context.report({
                node: call,
                message: `This loop runs zero times when ${locator} finds nothing, and then checks nothing (#1245). Loop over \`await allOf(locator, { atLeast: 1 })\` (tests/layout/checks.ts; \`{ atLeast: 0 }\` where none is a right answer), or assert first: \`await expect(locator).toHaveCount(n)\`.`,
              });
            }
          },
        };
      },
    },
    // Retro of device copy two, finding 3: a layout check that clicks a tab by `getByRole('button', { name: 'Pack' })`
    // fails when another loop moves the tabs into the Menu bar's drawer (80-A3a, after PR 1182). `openTab`
    // (tests/layout/playerTabs.ts) opens a tab both ways; about 98 layout files use it. A tab word (Player, Scene, Pack,
    // Magic, Log, Players, Rules) named as a button's whole name or the start of its pattern is reported.
    'layout-open-tab': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        const TAB = /^\^?(?:Player|Scene|Pack|Magic|Log|Players|Rules)(?:$|[\\/(|,:\s])/;
        const isTabName = (node) => (node.type === 'Literal' && (typeof node.value === 'string' ? TAB.test(node.value) : node.regex !== undefined && TAB.test(node.regex.pattern)));
        return {
          CallExpression(node) {
            const { callee, arguments: args } = node;
            if (callee.type !== 'MemberExpression' || callee.computed || callee.property.name !== 'getByRole') return;
            if (args[0]?.type !== 'Literal' || args[0].value !== 'button' || args[1]?.type !== 'ObjectExpression') return;
            const name = args[1].properties.find((p) => p.type === 'Property' && !p.computed && p.key.name === 'name');
            if (!name || !isTabName(name.value)) return;
            context.report({
              node,
              message: 'This clicks a tab by its name, which fails when the tabs sit in the Menu bar\'s drawer. Use `openTab(page, name)` (tests/layout/playerTabs.ts), which opens a tab both ways.',
            });
          },
        };
      },
    },
    // cs-10: a source file stays at 400 lines or fewer. Counts as ESLint's own `max-lines` does with every line counted
    // (blank lines and comments too), the empty line after the last newline left out; reported once, at line 401.
    'max-lines': {
      meta: { type: 'suggestion', schema: [] },
      create(context) {
        return {
          Program() {
            const lines = context.sourceCode.lines;
            const count = lines.length > 0 && lines[lines.length - 1] === '' ? lines.length - 1 : lines.length;
            if (count <= MAX_LINES) return;
            context.report({
              loc: { start: { line: MAX_LINES + 1, column: 0 }, end: { line: count, column: lines[count - 1].length } },
              message: `This file has ${count} lines; a source file stays at ${MAX_LINES} or fewer (cs-10). Find the second module in it and move that to its own file.`,
            });
          },
        };
      },
    },
  },
};

// Hard rule 6, the other direction: core has no single public entry, so these core files are it, the ones modules
// use. A module that needs another core file adds it here, in a reviewed change
// (docs/specs/hard-rule-and-size-checks.md, check 1).
const ALLOWED_CORE_FILES = [
  'alignments.ts',
  'appGrip.ts', // the app's grips' ids and names (Held, Thrown), read by the weapon modes and the log (#1174)
  'campaignCommands.ts',
  'campaignSettings.ts',
  'chargeUnit.ts',
  'commands.ts',
  'currentUser.ts',
  'database.types.ts',
  'eventTags.ts',
  'events.ts',
  'files.ts',
  'marchingRows.ts',
  'moveWords.ts', // the log's words for a move and the exploration method, read by the expedition module's log lines (LW6, #1521)
  'nameWords.ts',
  'partyGroups.ts',
  'storedWords.ts',
  'supabase.ts',
  'timeWords.ts',
  'travelWords.ts',
  'undo.ts',
  'uploadTries.ts', // sending a file again when it was lost on the way, used by the library's pack pictures (#2015)
  'useWords.ts',
];
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A relative import that reaches into a `core` folder and does not name exactly one listed file. It matches a folder
// named `core` anywhere in the path, not only src/core; none other exists, and if one did the error would be a false
// failure (the safe way), so the pattern stays simple.
const UNLISTED_CORE_FILE = `^(\\.\\.?/)+(.*/)?core/(?!(${ALLOWED_CORE_FILES.map(escapeRegex).join('|')})$)`;

export default defineConfig([
  // .claude holds helper agents' copies of the repo (git worktrees); they aren't part of this one.
  globalIgnores(['dist', 'dev-dist', '.claude']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: {
      globals: globals.browser,
      // Type-aware lint reads each file's types through tsconfig.json. Two files fall outside its program, so they get
      // a default project with the same settings: a config file outside its `include`, and a .tsx test that shares its
      // name with a .ts one (TypeScript keeps only the .ts).
      parserOptions: {
        projectService: {
          allowDefaultProject: ['playwright.chromium.config.ts', 'src/app/packUpdateReachesItems.test.tsx'],
          defaultProject: 'tsconfig.json',
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // cs-22: a failure is never swallowed. A promise is awaited, returned or given a rejection handler, and a
      // promise-returning function goes only where a promise is expected. The old breaks are in eslint-suppressions.json.
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },
  {
    // Hard rule 3: screens never write to the database directly; they call commands (src/core/commands.ts).
    files: ['src/app/**/*.{ts,tsx}', 'src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: '@supabase/supabase-js', message: 'Screens call commands (runCommand), not Supabase.' }] },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name=/^(from|rpc|storage)$/][object.name=/^(db|supabase)$/]",
          message: 'Screens call commands (runCommand), not the database.',
        },
      ],
    },
  },
  {
    // Hard rule 6: core never imports a module; modules plug in through the registry.
    files: ['src/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['**/modules/**'], message: 'Core never imports a module (hard rule 6). Use the registry.' }] },
      ],
    },
  },
  {
    // Hard rule 6, the other direction: a module reaches core only through the allowed list above.
    files: ['src/modules/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: UNLISTED_CORE_FILE,
              message:
                'Modules use only the allowed core files (hard rule 6). To use another core file, add it to ALLOWED_CORE_FILES in eslint.config.js in a reviewed change.',
            },
          ],
        },
      ],
    },
  },
  {
    // Hard rule 1: no AI service in the app's own code (its tests included). The repository's scripts and the CI
    // workflows are not the app, so they are not checked.
    files: ['src/**/*.{ts,tsx}'],
    plugins: { tome },
    rules: { 'tome/no-ai-service': 'error' },
  },
  {
    // Hard rule 10: no `disabled` attribute on a control in the app's components (tests may render one to check it).
    files: ['src/**/*.tsx'],
    ignores: ['**/*.test.tsx'],
    plugins: { tome },
    rules: { 'tome/no-disabled': 'error' },
  },
  {
    // cs-35: a logic file under src (its tests included) imports no screen file. The old cases are known in
    // eslint-suppressions.json; a new one fails.
    files: ['src/**/*.ts'],
    plugins: { tome },
    rules: { 'tome/no-screen-import': 'error' },
  },
  {
    // cs-10: a source file stays at 400 lines or fewer, counting every line (blank lines and comments too). Tests and
    // the generated database types are not checked; stylesheets are not either (lint does not read CSS without a new
    // package). The old long files are known in eslint-suppressions.json; a known file that grows stays quiet (the
    // record covers the file, not its size).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}', 'src/core/database.types.ts'],
    plugins: { tome },
    rules: { 'tome/max-lines': 'error' },
  },
  {
    // #1245: a layout loop over `.all()` is shown to run (the rule above).
    files: ['tests/layout/**/*.{ts,tsx}'],
    plugins: { tome },
    rules: { 'tome/layout-loop-runs': 'error' },
  },
  {
    // Retro of device copy two, finding 3: a tab is opened with `openTab`, which knows both places it can be.
    files: ['tests/layout/**/*.{ts,tsx}'],
    ignores: ['tests/layout/playerTabs.ts'],
    plugins: { tome },
    rules: { 'tome/layout-open-tab': 'error' },
  },
  {
    // cs-10 for the repository's scripts too: an agent reads them whole like any source file. Their tests are not
    // checked.
    files: ['scripts/**/*.{js,mjs}'],
    ignores: ['**/*.test.mjs'],
    plugins: { tome },
    rules: { 'tome/max-lines': 'error' },
  },
]);
