// The players' reminders on Scene (M5 step 6; docs/05 "Expeditions, time and light"; docs/03: players see the public
// ones). The GM's sheet to make and change them went with the new Scene (scene-build SB18, #1693): Timers is the tool now.
import { everyWords, type Reminder } from '../modules/expedition/reminderPlay.ts';
import './SceneExplore.css';

/**
 * The players' reference list: the public reminders. (The procedure opens from the strip's mode and turn since the
 * M5 gate, B5; the Procedure button here went.)
 */
export function PlayerReference({ reminders }: { reminders: Reminder[] }) {
  const shown = reminders.filter((r) => r.active);
  if (shown.length === 0) return null;
  return (
    <section className="scene-reminders" aria-label="Reference">
      <h3 className="label">Reference</h3>
      {shown.length > 0 && (
        <ul className="scene-reminders__list">
          {shown.map((r) => (
            <li key={r.id} className="scene-reminders__static">
              <span className="scene-reminders__label">{r.label}</span>
              <span className="scene-card__note">{everyWords(r.every)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
