// The tiles of creation's Who they are (#2399; page 106, frame 106-3, approved 2026-12-28): a field in a raised tile with
// its small name over it. The hit points and the alignment are Characters.tsx's own, in the same tile and rows.
import type { HighestLevel } from '../modules/characters/highestLevel.ts';
import { useId, type ReactNode } from 'react';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { SmallName } from '../ui/SmallName.tsx';

/** A tile of several parts (the level, the hit points), named by its small name. */
export function WhoTile({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="who-tile tile-surface" role="group" aria-labelledby={id}>
      <SmallName id={id}>{label}</SmallName>
      {children}
    </div>
  );
}

/** The highest level the stepper goes to. */
const TOP_LEVEL = 20;

/** The campaign's limit on a new character's level, the highest level of the class and the kindred with its line (#2635; 124-2c), and what the hint says. */
export interface Levels {
  max: number | null;
  highest?: HighestLevel | null;
  hint: string;
}

/** What the GM does with the level, for the line under it. */
export const levelHint = (levels: Levels | undefined): string => levels?.hint ?? "Your GM approves it. Ask them if you're not sure.";

/** The starting level: words when the campaign sets it, else the stepper of a proposal (B21). */
export function LevelStepper({ level, onLevel, levels }: { level: number; onLevel: (value: number) => void; levels: Levels | undefined }) {
  const setLevel = levels?.max ?? null;
  if (setLevel !== null) return <p className="character-level">You start at level {setLevel}.</p>;
  const highest = Math.min(TOP_LEVEL, levels?.highest?.level ?? TOP_LEVEL);
  return (
    <LimitStepper
      label="starting level"
      value={level}
      min={1}
      max={highest}
      onChange={onLevel}
      atLeast={{ title: 'Level 1 is the lowest.' }}
      atMost={{ title: levels?.highest && levels.highest.level <= TOP_LEVEL ? levels.highest.words : `Level ${highest} is the highest.` }}
    />
  );
}

/** The starting level with its line under it. */
export function StartingLevel({ level, onLevel, levels }: { level: number; onLevel: (value: number) => void; levels?: Levels }) {
  return (
    <>
      <LevelStepper level={level} onLevel={onLevel} levels={levels} />
      <p className="auth__meta">{levelHint(levels)}</p>
    </>
  );
}

/** The name, with Roll for a name and Add a portrait beside it (under it on a phone); a portrait added stands under them. */
export function NameTile({
  name,
  onName,
  placeholder,
  roll,
  from,
  portrait,
  portraitAdded,
}: {
  name: string;
  onName: (value: string) => void;
  /** "Type a name, or roll for one" where the kindred has name tables (R3-1). */
  placeholder?: string;
  /** Roll for a name; null without a name table. */
  roll: ReactNode;
  /** Where a rolled name came from. */
  from: ReactNode;
  /** The portrait's picker: a button until a picture is added, then the picture with Change and Remove. */
  portrait: ReactNode;
  portraitAdded: boolean;
}) {
  return (
    <div className="who-tile tile-surface">
      <label htmlFor="character-name">
        <SmallName>Name</SmallName>
      </label>
      <div className="name-roll">
        <input
          id="character-name"
          className="field__input field__input--name"
          type="text"
          autoComplete="off"
          maxLength={80}
          placeholder={placeholder}
          value={name}
          onChange={(event) => onName(event.target.value)}
        />
        {(roll || !portraitAdded) && (
          <div className="name-roll__buttons">
            {roll}
            {!portraitAdded && portrait}
          </div>
        )}
      </div>
      {from}
      {portraitAdded && portrait}
    </div>
  );
}

export function BackstoryTile({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="who-tile tile-surface">
      <label htmlFor="character-backstory">
        <SmallName>Backstory (optional)</SmallName>
      </label>
      <textarea id="character-backstory" className="field__input field__textarea" maxLength={4000} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
