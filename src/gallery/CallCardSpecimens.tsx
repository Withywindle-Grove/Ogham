// The revealed result's card in the component gallery (sf-7b; page 44's EN5, approved 2026-11-26), as the players' prompt
// slot shows it. The call to adventure's own card stood here until it became a tile (#1689, #1693). Invented words.
import type { ReactElement, ReactNode } from 'react';
import { RevealedCard } from '../app/CallCard.tsx';

const reveal = (id: string, words: string) => ({ id, words, shownAt: '2026-11-26T12:00:00Z' });
const nothing = () => {};

export function CallCardSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  return (
    <>
      <Specimen name="A revealed encounter (EN5): the words the GM sent, and nothing of the check">
        <RevealedCard reveal={reveal('short', 'Two grey shapes rise from the weed.')} onGotIt={nothing} />
      </Specimen>
      <Specimen name="Messy data: long words, a long name, 999">
        <RevealedCard
          reveal={reveal(
            'long',
            'The Lantern Warden of the Long Causeway below the Old Lantern stands in the road with 999 eels in a net behind him, and he will not say who sent him.\n\nHe asks, twice, whether anyone here has seen a boat riding lower than it should.',
          )}
          onGotIt={nothing}
        />
      </Specimen>
    </>
  );
}
