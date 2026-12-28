// A pop-up's foot (std-6, prt-6, prt-9; page 105, 105-2 and 105-2P; #2321): equal parts of one row, 56 px high, the main
// button last. One button, two and three; words that take 16 px on a phone; words that make a list there; words beside a
// button; the two that touch (Copy a spell). Measured by tests/layout/sheetFoot.spec.ts. Invented words only.
import type { ReactElement, ReactNode } from 'react';
import { Dialog } from '../ui/Dialog.tsx';
import { StackedButton } from '../ui/parts.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const none = () => undefined;

export function SheetFootSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="One button: the whole row">
        <Dialog label="Storm lantern" onClose={none} preview>
          <p>Four herons, bought at the reed market.</p>
          <div className="dialog__actions">
            <button type="button" className="button-primary">
              Add to Wren’s pack
            </button>
          </div>
        </Dialog>
      </Specimen>
      <Specimen name="Two buttons: halves, the plain one, then the main one">
        <Dialog label="Lanterns need oil" onClose={none} preview noClose>
          <p>Lanterns burn down and need a flask to refill.</p>
          <div className="dialog__actions">
            <button type="button" className="button-secondary button-secondary--small">
              Cancel
            </button>
            <button type="button" className="button-primary">
              Save
            </button>
          </div>
        </Dialog>
      </Specimen>
      <Specimen name="Three buttons: thirds on a tablet; on a phone their words do not fit, so a list, the main one last">
        <Dialog label="Storm lantern, 4 herons" onClose={none} preview noClose>
          <p>The reed market has one left.</p>
          <div className="dialog__actions">
            <StackedButton icon="hourglass" label="Ask a price" onClick={none} />
            <StackedButton icon="exit-door" label="Leave it" onClick={none} />
            <StackedButton icon="two-coins" label="Buy it" variant="primary" onClick={none} />
          </div>
        </Dialog>
      </Specimen>
      <Specimen name="Longer words: on a phone the whole foot takes 16 px">
        <Dialog label="Dawn at the ferry" onClose={none} preview>
          <p>The watch asks what you do.</p>
          <div className="dialog__actions">
            <button type="button" className="button-secondary">
              Not now
            </button>
            <button type="button" className="button-primary">
              Start the count
            </button>
          </div>
        </Dialog>
      </Specimen>
      <Specimen name="Words beside the button: a part of the row">
        <Dialog label="Signs of the bog lurker" onClose={none} preview>
          <p>Two of these are yours.</p>
          <div className="dialog__actions">
            <span>Pick 1 more</span>
            <button type="button" className="button-primary">
              Done
            </button>
          </div>
        </Dialog>
      </Specimen>
      <Specimen name="Two that touch (Copy a spell)">
        <Dialog label="Lantern song" onClose={none} preview>
          <p>Roll, then say how it went.</p>
          <div className="dialog__actions dialog__actions--touching">
            <StackedButton icon="cancel" label="Failed" onClick={none} />
            <StackedButton icon="check-mark" label="Copied" variant="primary" onClick={none} />
          </div>
        </Dialog>
      </Specimen>
    </>
  );
}
