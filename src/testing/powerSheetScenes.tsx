// The layout page's scenes for a power's pop-up (`?powerSheet=<scene>`; #2132, frame 104-A8), drawn alone, a sheet
// on a phone as the Magic tab's pop-ups are (tests/layout/spell-sheet.spec.ts); opened from the tab itself in
// tests/layout/magic-powers.spec.ts. Invented names only.
//   limit    twice a day, one use left
//   none     twice a day, none left: Use says why
//   nolimit  no limit: no embers and no Use
//   long     a long name, 999 uses a day, none spent
import { useState } from 'react';
import { PowerSheet, type CastingsLeft, type PowerEntry } from '../app/SpellSheet.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { SheetScope } from '../ui/Dialog.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { PinStar } from '../ui/parts.tsx';

const STILL_AS_A_HERON: PowerEntry = {
  name: 'Still as a heron',
  icon: 'sun',
  facts: [{ label: 'Lasts', text: 'Until you move or speak' }],
  blocks: [
    { kind: 'p', lead: '', text: 'Stand in water to the knee and be still. No beast and no one who does not know you are there sees you, by day or by night.' },
    { kind: 'p', lead: 'Twice a day', text: 'Each one comes back at first light.' },
  ],
  source: 'Fen rules p. 30',
};

const SCENES: Record<string, { power: PowerEntry; uses: CastingsLeft | null }> = {
  limit: { power: STILL_AS_A_HERON, uses: { left: 1, times: 2 } },
  none: { power: STILL_AS_A_HERON, uses: { left: 0, times: 2 } },
  nolimit: { power: STILL_AS_A_HERON, uses: null },
  long: { power: { ...STILL_AS_A_HERON, name: 'Still as the grey heron that waits at the drowned abbey’s last standing gate' }, uses: { left: 999, times: 999 } },
};

export function PowerSheetScene({ scene }: { scene: string }) {
  const { power, uses } = SCENES[scene]!;
  const [pinned, setPinned] = useState(true);
  const blocked = useBlockedSheet();
  return (
    <main>
      <h1>The Drowned Marches</h1>
      <SheetScope.Provider value>
        <PowerSheet
          power={power}
          uses={uses}
          star={<PinStar pinned={pinned} onToggle={() => setPinned(!pinned)} plain />}
          onUse={() => blocked.explain(`Can't use ${power.name}`, 'None left today. It comes back after a night’s rest.', tappedButton())}
          onClose={() => undefined}
        />
        {blocked.sheet}
      </SheetScope.Provider>
    </main>
  );
}
