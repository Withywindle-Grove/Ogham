// Tests for the screens a change reaches (scripts/screens-affected.mjs). The files here are invented.
import { describe, expect, it } from 'vitest';
import { affectedScreens, FOLD_AT, importers, isScreen, section } from './screens-affected.mjs';

/** A small app: a shared picker drawn by a card and, through a helper, by a page; a style sheet only the root draws. */
const FILES = {
  'src/main.tsx': "import { App } from './app/App.tsx';\n",
  'src/app/App.tsx': "import './App.css';\nimport { SignedIn } from './SignedIn.tsx';\nconst Lantern = lazy(() => import('./LanternPage.tsx'));\n",
  'src/app/SignedIn.tsx': "const Gm = lazyScreen(() => import('./GmMarsh.tsx'));\n",
  'src/app/GmMarsh.tsx': "import { BogPickerBody } from './BogPicker.tsx';\n",
  'src/app/App.css': '.app { }\n',
  'src/app/BogPicker.tsx': "import { Button } from '../ui/Button';\n",
  'src/app/bogActions.ts': "import { BogPickerBody } from './BogPicker.tsx';\n",
  'src/app/WardenCard.tsx': "import { BogPickerBody } from './BogPicker.tsx';\n",
  'src/app/LanternPage.tsx': "import { act } from './bogActions';\nimport { WardenCard } from './WardenCard.tsx';\n",
  'src/ui/Button.tsx': "import './Button.css';\n",
  'src/ui/Button.css': '.button { }\n',
};

describe('the screens a change reaches', () => {
  // The names of screens are known by their endings, so the walk knows where to stop.
  it('knows a screen by its name', () => {
    expect(isScreen('src/app/WardenCard.tsx')).toBe(true);
    expect(isScreen('src/app/LanternPage.tsx')).toBe(true);
    expect(isScreen('src/app/BogPicker.tsx')).toBe(false);
    expect(isScreen('src/ui/WardenCard.tsx')).toBe(false);
    expect(isScreen('src/app/player/NoticesSheet.tsx')).toBe(true);
  });

  // Imports with or without an extension, and lazy imports, all count.
  it('reads who imports whom', () => {
    const up = importers(FILES);
    expect([...up.get('src/app/BogPicker.tsx')].sort()).toEqual(['src/app/GmMarsh.tsx', 'src/app/WardenCard.tsx', 'src/app/bogActions.ts']);
    expect([...up.get('src/app/LanternPage.tsx')]).toEqual(['src/app/App.tsx']);
    expect([...up.get('src/ui/Button.css')]).toEqual(['src/ui/Button.tsx']);
  });

  // #799 changed a shared picker and two screens that draw it had no picture: the walk lists each screen above it,
  // stopping at the first screen on each path, even through a file that is not a screen.
  it('lists every screen above a shared part, and stops at the first screen on each path', () => {
    expect(affectedScreens(['src/app/BogPicker.tsx'], FILES)).toEqual([
      { screen: 'src/app/GmMarsh.tsx', from: ['src/app/BogPicker.tsx'] },
      { screen: 'src/app/LanternPage.tsx', from: ['src/app/BogPicker.tsx'] },
      { screen: 'src/app/WardenCard.tsx', from: ['src/app/BogPicker.tsx'] },
    ]);
    expect(affectedScreens(['src/ui/Button.css'], FILES).map(({ screen }) => screen)).toEqual([
      'src/app/GmMarsh.tsx',
      'src/app/LanternPage.tsx',
      'src/app/WardenCard.tsx',
    ]);
  });

  // Review of #922: a screen the shell opens without a screen's name (the GM's campaign screen) was dropped when
  // another path reached a named screen. A .tsx file the shell imports directly is a screen, and the walk never
  // climbs into the shell itself.
  it('lists a screen the shell imports directly, though its name is not a screen name', () => {
    const screens = affectedScreens(['src/app/BogPicker.tsx'], FILES).map(({ screen }) => screen);
    expect(screens).toContain('src/app/GmMarsh.tsx');
    expect(screens).not.toContain('src/app/SignedIn.tsx');
    expect(screens).not.toContain('src/app/App.tsx');
  });

  // A changed screen is its own picture; a file that reaches no screen is listed itself; tests and logic start no walk.
  it('lists a changed screen as it is, a file that reaches no screen itself, and skips tests and .ts files', () => {
    expect(affectedScreens(['src/app/WardenCard.tsx'], FILES)).toEqual([{ screen: 'src/app/WardenCard.tsx', from: ['src/app/WardenCard.tsx'] }]);
    expect(affectedScreens(['src/app/App.css'], FILES)).toEqual([{ screen: 'src/app/App.css', from: ['src/app/App.css'] }]);
    expect(affectedScreens(['src/app/bogActions.ts', 'src/app/WardenCard.test.tsx', 'docs/a-note.md'], FILES)).toEqual([]);
  });

  // The printed section is what pr-text:scan reads: each line waits for a picture or "no visible change".
  it('prints a section with a "?" on each line', () => {
    expect(section(affectedScreens(['src/app/BogPicker.tsx', 'src/app/WardenCard.tsx'], FILES))).toBe(
      ['### Screens affected', '', '- GmMarsh (through BogPicker): ?', '- LanternPage (through BogPicker): ?', '- WardenCard (through BogPicker): ?'].join('\n'),
    );
  });

  // Purpose (retro of speed at the table, finding 5): more than FOLD_AT screens reached only through one shared file
  // are one line with their count, still waiting for an answer; a screen another changed file also reaches, and a
  // changed screen, keep their own lines; `all` lists every screen.
  it('folds the screens reached only through one shared file into one line, and lists all on request', () => {
    const through = (file, count) => Array.from({ length: count }, (_, i) => ({ screen: `src/app/Bog${i}Page.tsx`, from: [file] }));
    const screens = [
      ...through('src/ui/parts.css', FOLD_AT + 1),
      { screen: 'src/app/OwnCard.tsx', from: ['src/app/OwnCard.tsx'] },
      { screen: 'src/app/BothPage.tsx', from: ['src/ui/parts.css', 'src/ui/Rule.css'] },
      ...through('src/ui/small.css', FOLD_AT).map((s) => ({ ...s, screen: s.screen.replace('Bog', 'Fen') })),
    ];
    const folded = section(screens).split('\n');
    expect(folded).toContain('- OwnCard: ?');
    expect(folded).toContain('- BothPage (through parts.css, Rule.css): ?');
    expect(folded.filter((l) => l.includes('screens through parts.css alone'))).toEqual([
      `- ${FOLD_AT + 1} screens through parts.css alone (\`npm run screens:affected -- <base> --all\` names them): ?`,
    ]);
    expect(folded.filter((l) => l.startsWith('- Fen'))).toHaveLength(FOLD_AT);
    expect(folded.some((l) => l.startsWith('- Bog'))).toBe(false);
    expect(section(screens, { all: true }).split('\n').filter((l) => l.startsWith('- Bog'))).toHaveLength(FOLD_AT + 1);
  });
});
