// The coin boxes (#1880; docs/specs/pack-tab.md, PKT8; page 100, frames 100-P14, P15, Q14, Q15, approved 2026-12-22,
// pkb-8): one tile for each coin the setting has, a coin of which there is none too. A tile: the count and the coin's
// name, its icon in its metal's colour, a quiet line, and a box to type how many. The Purse draws them, and the coin of
// the Party Stash (#1881; its quiet line says what the character has).
import { useId, type ReactNode } from 'react';
import { amountWords, type CoinMetal } from '../modules/inventory/coinWords.ts';
import { Icon } from '../ui/icons.tsx';
import { WarningLine } from '../ui/parts.tsx';
import type { PurseRow } from './PurseSheet.tsx';
import './CoinBoxes.css';

/** The pop-up's own form: the boxes, the line under them that says why a tap did nothing, and the row of buttons. */
export function CoinForm({ coins, children }: { coins: number; children: ReactNode }) {
  return <div className={`coin-form${coins > 3 ? ' coin-form--four' : ''}`}>{children}</div>;
}

const TINT: Record<CoinMetal, string> = { gold: 'coin-box__icon--gold', silver: 'coin-box__icon--silver', copper: 'coin-box__icon--copper', pale: 'coin-box__icon--pale' };

/** How wide a count is drawn: from a thousand it is a step smaller, and a phone's tiles stand two across; from a hundred thousand it is drawn at the name's size. */
const widthOf = (has: number) => (has >= 100_000 ? 'long' : has >= 1000 ? 'wide' : 'plain');

export function CoinBoxes({
  rows,
  noteOf,
  typed,
  onType,
  refusal,
}: {
  rows: readonly PurseRow[];
  /** The quiet line under a coin's count: "12 herons each"; '' for none. */
  noteOf: (row: PurseRow) => string;
  typed: Readonly<Record<string, string>>;
  onType: (key: string, text: string) => void;
  /** Why the last tap did nothing, and the coin whose box it is about. */
  refusal: { key: string; text: string } | null;
}) {
  const id = useId();
  const across = Math.min(rows.length, 4);
  return (
    <>
      <div role="group" aria-label="How much" className={`coin-boxes coin-boxes--${across}${rows.some((r) => r.has >= 1000) ? ' coin-boxes--pairs' : ''}`}>
        {rows.map((row) => {
          const { coin, has } = row;
          // "30 herons" in the setting's words, the figure apart from the name.
          const said = amountWords(coin, has) ?? `${has} ${coin.label}`;
          const at = said.indexOf(' ');
          const note = noteOf(row);
          const bad = refusal?.key === coin.key;
          const box = `${id}-${coin.key}`;
          return (
            <div key={coin.key} className="tile-surface coin-box">
              {/* The icon floats in the count's own lines: a long name runs under it, and a long figure goes below it. */}
              <p className="coin-box__count">
                <span className={`coin-box__icon${coin.metal ? ` ${TINT[coin.metal]}` : ''}`} aria-hidden="true">
                  <Icon name="two-coins" />
                </span>
                <span id={`${box}-has`}>
                  <span className={`coin-box__figure coin-box__figure--${widthOf(has)}`}>{said.slice(0, at)}</span> <span className="coin-box__name">{said.slice(at + 1)}</span>
                </span>
              </p>
              <p className="coin-box__note">{note}</p>
              <input
                className="field__input coin-box__input"
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
                aria-label={`How many ${coin.pluralName ?? coin.label}`}
                aria-describedby={bad ? `${box}-has ${id}-why` : `${box}-has`}
                aria-invalid={bad || undefined}
                value={typed[coin.key] ?? ''}
                onChange={(event) => onType(coin.key, event.target.value)}
              />
            </div>
          );
        })}
      </div>
      {refusal && (
        <p className="coin-form__why" id={`${id}-why`} role="alert">
          <WarningLine>{refusal.text}</WarningLine>
        </p>
      )}
    </>
  );
}
