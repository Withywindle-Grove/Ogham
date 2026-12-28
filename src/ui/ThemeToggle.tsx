import { useState } from 'react';
import { ButtonRow } from './parts.tsx';
import { getThemeChoice, setThemeChoice, type ThemeChoice } from './theme.ts';

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'device', label: 'Device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

// Device / Light / Dark, shown under "This device" in the ⋯ menu. A tap saves and applies the choice; showing
// the toggle changes nothing (main.tsx applies the saved choice at start, and the gallery sets its own).
export function ThemeToggle() {
  const [choice, setChoice] = useState<ThemeChoice>(getThemeChoice);
  const choose = (next: ThemeChoice) => {
    setChoice(next);
    setThemeChoice(next);
  };
  return <ButtonRow label="Theme" options={OPTIONS} value={choice} onChange={choose} />;
}
