// Safety and encounters on the GM's place card (mc-15; December piece 2c), as built; drawn by the town's parts
// (`GmTownParts`, loop 5b piece F). Moved to its own file in STL6 (#1144) with no change, so that GmTownParts stays under
// 400 lines (cs-10).
import { useState } from 'react';
import { runCommand } from '../core/commands.ts';
import { chanceWords } from '../modules/expedition/play.ts';
import type { Place } from '../modules/expedition/placePlay.ts';
import { setActiveNight, setOutDay } from '../modules/expedition/townPlay.ts';
import { ACTIVE_NIGHT, OUT_DAY, type TownSwitches } from '../modules/expedition/townSwitches.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { ButtonRow, OpenCard } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import type { GmTownPartsProps } from './GmTownParts.tsx';
import { registry } from './services.ts';
import { useTapGlow } from './tapGlow.ts';
import './GmTownParts.css';

/**
 * Safety and encounters (mc-15; December piece 2c), as built: one fact that opens its sheet, with the current mode's
 * checks and the two town switches (sw-2: a second way in to the strip's ⋯ state), each change logged with Undo. Drawn
 * on the GM's place card.
 */
export function SafetyAndEncounters({
  db,
  user,
  campaign,
  place,
  checks,
  switches,
  offerSwitches,
  underWay,
  onChanged,
}: Pick<GmTownPartsProps, 'db' | 'user' | 'campaign' | 'place' | 'checks' | 'switches' | 'offerSwitches' | 'underWay' | 'onChanged'>) {
  const show = useToast();
  const { glow, glowClass } = useTapGlow();
  const [sheet, setSheet] = useState(false);
  const uses = (which: 'outDay' | 'activeNight') => checks.some((c) => c.onlyWhen === which);
  const offered = (['outDay', 'activeNight'] as const).filter((w) => offerSwitches && (uses(w) || switches?.[w]));
  if (checks.length === 0 && offered.length === 0) return null;

  async function flip(which: keyof TownSwitches, on: boolean) {
    const command = which === 'outDay' ? setOutDay : setActiveNight;
    const done = await runCommand(registry, db, user, command, { campaignId: campaign.id, on });
    onChanged();
    if (!done.ok) return show({ text: done.message, error: true });
    // On/off (92-6): no toast; the row glows, and the other's too when a turn-on puts it out (sw-2).
    glow(which);
    if (on && switches?.[which === 'outDay' ? 'activeNight' : 'outDay']) glow(which === 'outDay' ? 'activeNight' : 'outDay');
  }

  const words = safetyWords(place, offered, switches);
  return (
    <>
      <OpenCard title="Safety and encounters" summary={words} label={`Safety and encounters: ${words}`} onOpen={() => setSheet(true)} />
      {sheet && (
        <Dialog wide label="Safety and encounters" onClose={() => setSheet(false)}>
          <div className="gm-town__sheet">
            <h4 className="label">Encounters</h4>
            {checks.length > 0 && (
              <ul className="gm-town__checks">
                {checks.map((c) => (
                  <li key={c.id}>{`${c.name}, ${c.byTerrain ? 'by terrain' : chanceWords(c.chance)}${c.onlyWhen === 'outDay' ? `, only while ${OUT_DAY}` : c.onlyWhen === 'activeNight' ? `, only while ${ACTIVE_NIGHT}` : ''}`}</li>
                ))}
              </ul>
            )}
            {!underWay && checks.length > 0 && <p className="place-page__hint">They come due only during an expedition.</p>}
            {offered.map((w) => (
              <div key={w} className={glowClass('gm-town__switch', w)}>
                <span className="gm-town__switch-name">{w === 'outDay' ? OUT_DAY : ACTIVE_NIGHT}</span>
                <ButtonRow<'off' | 'on'>
                  label={w === 'outDay' ? OUT_DAY : ACTIVE_NIGHT}
                  options={[
                    { value: 'off', label: 'Off' },
                    { value: 'on', label: 'On' },
                  ]}
                  value={switches?.[w] ? 'on' : 'off'}
                  onChange={(v) => {
                    if ((v === 'on') !== !!switches?.[w]) void flip(w, v === 'on');
                  }}
                />
              </div>
            ))}
            <p className="place-page__hint">Each change is logged, with Undo.</p>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** The Safety and encounters fact's line (mc-15): Safe or Hostile when the GM set it, then each switch offered, On or Off. */
function safetyWords(place: Place, offered: readonly (keyof TownSwitches)[], switches: TownSwitches | null): string {
  const safety = place.safety === 'hostile' ? 'Hostile' : place.safety === 'safe' ? 'Safe' : '';
  const flips = offered.map((w) => `${w === 'outDay' ? OUT_DAY : ACTIVE_NIGHT}: ${switches?.[w] ? 'On' : 'Off'}`);
  return [safety, ...flips].filter(Boolean).join('. ') || 'The checks in town';
}
