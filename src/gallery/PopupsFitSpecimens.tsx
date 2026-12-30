// Pop-ups fit the screen (FX2-7, ticket #748; item 11; frame 72-B3 of december/72, approved 2026-12-07), on the layout
// page (`layout.html?popupsFit=1`, src/testing/layoutHarness.tsx): a page taller than the screen, its buttons at its foot
// so the page is scrolled to reach them, each opening one form of the pop-up (Dialog) with words too long for the
// screen: the card (B3's "Holding your breath"), a short card, Wide, Picture, the drawer, a reading card with
// no foot (the Side panel until fx3-7, #813), and a sheet (in `SheetScope`) with a card opened from inside it that keeps
// its own form (`SheetScope.Provider value={false}`).
// The rules here are invented (hard rule 2). tests/layout/popupsFit.spec.ts walks it.
import { useState, type ReactNode } from 'react';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';

const PARAS = [
  'A wader under water holds their breath for as many rounds as their Grit, then must come up or start to drown.',
  'Each round after, a save against Breath; a failed save, 1d6 damage.',
  'Brought out and turned over, a drowned wader may breathe again, if someone works the water out of them for a turn.',
  'Cold water halves the rounds; a wader who went in without a breath has one round only.',
  'A Bog folk wader counts their Grit twice in still water, never in a current.',
];

/** B3's long rule: words that overflow the screen, so the scroll inside the card is seen. */
const BREATH: RuleBlock[] = [
  { kind: 'p', lead: '', text: PARAS[0]! },
  { kind: 'table', title: 'Breath under water', columns: ['Doing', 'Rounds'], rows: [['Resting', 'Grit ×2'], ['Swimming', 'Grit'], ['Fighting', 'half the Grit'], ['Weighed down', 'half the Grit']] },
  { kind: 'h', text: 'Drowning' },
  ...PARAS.slice(1).map((text): RuleBlock => ({ kind: 'p', lead: '', text })),
  { kind: 'h', text: 'In a current' },
  ...PARAS.slice(0, 3).map((text): RuleBlock => ({ kind: 'p', lead: '', text })),
  { kind: 'h', text: 'Under the ice' },
  ...PARAS.slice(1).map((text): RuleBlock => ({ kind: 'p', lead: '', text })),
];

const PLACE = 'The Drowned Steps'; // words: names

/** A messy title: 45 letters, as the spec's messy cases ask. */
const LONG_TITLE = 'The oath of the Lantern Wardens at Drownstair'; // words: names

/** The foot of a pop-up you act in (std-6): the plain button, then the main one. */
function Foot({ onClose }: { onClose: () => void }) {
  return (
    <div className="dialog__actions">
      <button type="button" className="button-secondary" onClick={onClose}>
        Cancel
      </button>
      <button type="button" className="button-primary" onClick={onClose}>
        Spend 999 coins
      </button>
    </div>
  );
}

/** The one plain button a pop-up to read may have at its foot (onp-5). */
function GoTo({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" className="button-secondary" onClick={onClose}>
      Go to Waiting for you
    </button>
  );
}

/** One button that opens one pop-up. */
function Opens({ name, children }: { name: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
        {name}
      </button>
      {open && children(() => setOpen(false))}
    </>
  );
}

/** The page: a tall column first, so its buttons are reached only by scrolling down. */
export function PopupsFitLayoutPage() {
  return (
    <main className="gallery">
      <h1>Pop-ups fit the screen</h1>
      <div style={{ blockSize: 'calc(var(--space-8) * 20)' }} aria-hidden="true" />
      <div className="stack">
        <Opens name="Open the long pop-up">
          {(close) => (
            <Dialog label="Holding your breath" onClose={close} reading readingAction={<GoTo onClose={close} />}>
              <RuleText blocks={BREATH} />
            </Dialog>
          )}
        </Opens>
        <Opens name="Open the short pop-up">
          {(close) => (
            <Dialog label={LONG_TITLE} onClose={close}>
              <p>{PARAS[0]}</p>
              <Foot onClose={close} />
            </Dialog>
          )}
        </Opens>
        <Opens name="Open the wide pop-up">
          {(close) => (
            <Dialog label="Holding your breath" onClose={close} wide>
              <RuleText blocks={BREATH} />
              <Foot onClose={close} />
            </Dialog>
          )}
        </Opens>
        <Opens name="Open the picture pop-up">
          {(close) => (
            <Dialog label="The map" over={PLACE} onClose={close} picture>
              <div style={{ flex: 1, minBlockSize: 0, background: 'var(--control)' }} role="img" aria-label="A blank map" />
            </Dialog>
          )}
        </Opens>
        <Opens name="Open the drawer">
          {(close) => (
            <Dialog label="Holding your breath" onClose={close} drawer>
              <RuleText blocks={BREATH} />
            </Dialog>
          )}
        </Opens>
        <Opens name="Open the reading pop-up">
          {(close) => (
            <Dialog label="Holding your breath" onClose={close} reading>
              <RuleText blocks={BREATH} />
            </Dialog>
          )}
        </Opens>
        <SheetScope.Provider value={true}>
          <Opens name="Open the long sheet">
            {(close) => (
              <Dialog label="Holding your breath" onClose={close}>
                <RuleText blocks={BREATH} />
                {/* A pop-up opened from inside a sheet keeps its own form (CLAUDE.md, Things Claude gets wrong). */}
                <SheetScope.Provider value={false}>
                  <Opens name="Open a pop-up from the sheet">
                    {(closeInner) => (
                      <Dialog label="In a current" onClose={closeInner} reading readingAction={<GoTo onClose={closeInner} />}>
                        <RuleText blocks={BREATH} />
                      </Dialog>
                    )}
                  </Opens>
                </SheetScope.Provider>
                <Foot onClose={close} />
              </Dialog>
            )}
          </Opens>
        </SheetScope.Provider>
      </div>
    </main>
  );
}
