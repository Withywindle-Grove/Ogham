// A stylesheet as its page reads it: the file's words with each sheet it imports put in that place, in order. For the unit
// tests that read a rule from the CSS itself (jsdom applies no stylesheet). `src/ui/creation.css` is a list of imports
// since #2396, so a test names it here and finds a rule whichever of its files holds it.
const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

export function readStyles(path: string): string {
  const folder = path.slice(0, path.lastIndexOf('/') + 1);
  return fs.readFileSync(path, 'utf8').replace(/@import '\.\/([^']+)';/g, (_, name: string) => readStyles(folder + name));
}
