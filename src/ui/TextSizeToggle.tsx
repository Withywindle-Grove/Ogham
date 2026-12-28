import { useState } from 'react';
import { ButtonRow } from './parts.tsx';
import { getTextSize, setTextSize, TEXT_SIZES, type TextSize } from './textSize.ts';

// Standard / Large / Larger, shown under "This device" in the ⋯ menu beside the theme. A tap saves and applies
// it; showing the toggle changes nothing (main.tsx applies the saved size at start).
export function TextSizeToggle() {
  const [size, setSize] = useState<TextSize>(() => getTextSize());
  const choose = (next: TextSize) => {
    setSize(next);
    setTextSize(next);
  };
  return <ButtonRow label="Text size" options={TEXT_SIZES} value={size} onChange={choose} />;
}
