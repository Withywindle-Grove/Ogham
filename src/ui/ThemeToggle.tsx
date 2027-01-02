import { useRef, useState, type MouseEvent } from 'react';
import { ButtonRow } from './parts.tsx';
import { getThemeChoice, setThemeChoice, type ThemeChoice } from './theme.ts';
import './ThemeToggle.css';

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'device', label: 'Device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

// Device / Light / Dark, shown under "This device" in the ⋯ menu. A tap saves and applies the choice; showing
// the toggle changes nothing (main.tsx applies the saved choice at start, and the gallery sets its own).
// The new theme comes in a circle from the tap (std-46), or from the middle of the part for a key press.
export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>(getThemeChoice);
  const from = useRef<{ x: number; y: number }>(undefined);
  // Before the row's own click. A key's click has no pointer, so no place of its own.
  const place = (event: MouseEvent) => {
    const box = event.detail === 0 && (event.target as Element).closest('button')?.getBoundingClientRect();
    from.current = box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: event.clientX, y: event.clientY };
  };
  const choose = (next: ThemeChoice) => {
    setChoice(next);
    setThemeChoice(next, from.current);
  };
  return (
    <div onClickCapture={place}>
      <ButtonRow label="Theme" options={OPTIONS} value={choice} onChange={choose} />
    </div>
  );
}
