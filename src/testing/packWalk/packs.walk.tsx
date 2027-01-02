// @vitest-environment jsdom
// The pack walk's run, started by scripts/pack-walk.mjs (`npm run pack:walk`, #2867). It prints two kinds of line, and
// the script passes on no other: how far it is, and the report. An error is printed by neither.
import { inject, it, vi } from 'vitest';
import { readPackFile } from '../../modules/library/packMarkdown.ts';
import { walkPacks } from './walk.tsx';

declare module 'vitest' {
  interface ProvidedContext {
    packWalk: { packs: { name: string; text: string }[]; optionsOn: boolean };
  }
}

vi.mock('../../app/services.ts', async () => {
  const { createAppRegistry } = await import('../../app/commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

it('walks the packs', async () => {
  const { packs, optionsOn } = inject('packWalk');
  const read = packs.map(({ name, text }) => readPackFile(name, text)).flatMap((r) => (r.ok ? [r.pack] : []));
  if (read.length < packs.length) return;
  const report = await walkPacks(read, { optionsOn, onMade: (done, all) => console.log(`PACK-WALK-AT ${done} ${all}`) });
  console.log(`PACK-WALK ${JSON.stringify(report)}`);
});
