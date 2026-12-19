// The pop-up from the button (page 92 part 2, ⚑ 10; frames 92-8 and 92-P3, approved 2026-12-17) in the component
// gallery: the still pop-up above the Camp's buttons, the reason in bold and its second line; a short reason alone; and
// a live Cook that opens the real one, as `useBlockedSheet`'s `explain` does when given the tapped button. Invented
// words only.
import type { ReactElement, ReactNode } from 'react';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { ButtonTipPreview } from '../ui/ButtonTip.tsx';
import { Icon } from '../ui/icons.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const small = 'button-secondary button-secondary--small';

function CampButtons({ onCook }: { onCook?: (button: Element) => void }) {
  return (
    <ButtonGroup>
      <button type="button" className={small} onClick={(e) => onCook?.(e.currentTarget)}>
        <Icon name="campfire" size={20} />
        Cook
      </button>
      <button type="button" className={small}>
        Set watches
      </button>
      <button type="button" className={small}>
        Rest
      </button>
    </ButtonGroup>
  );
}

function LiveCook() {
  const { sheet, explain } = useBlockedSheet();
  return (
    <>
      <CampButtons onCook={(button) => explain('Only someone in the camp can cook.', 'Odo is on watch outside it.', button)} />
      {sheet}
    </>
  );
}

export function ButtonTipSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="Pop-up from the button (92-8): the reason in bold, a second line, pointing at the tapped button; no timer, the next tap closes it">
        <ButtonTipPreview title="Only someone in the camp can cook." why="Odo is on watch outside it." />
        <CampButtons />
      </Specimen>
      <Specimen name="Pop-up from the button, the reason alone">
        <ButtonTipPreview title="Pick one first." why="" />
      </Specimen>
      <Specimen name="Pop-up from the button, live: Cook opens it, above or below by room">
        <LiveCook />
      </Specimen>
    </>
  );
}
