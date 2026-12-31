// @vitest-environment jsdom
// The section heading, the small name and the error line (#2324; page 105, frame 105-5, approved 2026-12-27). Their
// sizes, space and colours are measured in tests/layout/textParts.spec.ts. Invented words only.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SetupPacksStep } from '../app/CampaignSetupSteps.tsx';
import { ErrorLine } from './ErrorLine.tsx';
import { SectionHeading } from './SectionHeading.tsx';
import { SmallName } from './SmallName.tsx';

const fs = (await import(/* @vite-ignore */ ['node', 'fs'].join(':'))) as { readFileSync: (path: string, encoding: 'utf8') => string };

afterEach(() => cleanup());

describe('the section heading, the small name and the error line', () => {
  // Purpose: the heading takes the level its caller gives, so the page's outline skips none.
  it('the heading is a heading of its caller’s level, with its id', () => {
    for (const level of [2, 3, 4] as const) {
      render(
        <SectionHeading level={level} id={`saves-${level}`}>
          Saves
        </SectionHeading>,
      );
      expect(screen.getByRole('heading', { level, name: 'Saves' }).id).toBe(`saves-${level}`);
    }
  });

  // Purpose: the small name shows its words as written, and a tile can take its spoken name from it.
  it('the small name can name its tile', () => {
    render(
      <section aria-labelledby="drowning">
        <SmallName id="drowning">Drowning</SmallName>
      </section>,
    );
    expect(screen.getByRole('region', { name: 'Drowning' })).toBeTruthy();
  });

  // Purpose: the error line is always spoken at once, and a field can name it.
  it('the error line is an alert, with its id', () => {
    render(<ErrorLine id="why">Couldn’t save the name. Check your connection and try again.</ErrorLine>);
    expect(screen.getByRole('alert').textContent).toBe('Couldn’t save the name. Check your connection and try again.');
    expect(screen.getByRole('alert').id).toBe('why');
  });
});

describe('every error line is spoken', () => {
  // Purpose: with its button in the band (#2694), the words alone are spoken, and the button stands outside them.
  it('the error line with a button speaks its words only', () => {
    render(<ErrorLine action={<button type="button">Try again</button>}>This page couldn’t open.</ErrorLine>);
    const line = screen.getByRole('alert');
    expect(line.textContent).toBe('This page couldn’t open.');
    expect(line.parentElement?.className).toContain('error-line--action');
    expect(screen.getByRole('button', { name: 'Try again' }).parentElement).toBe(line.parentElement);
  });

  // Purpose: no component writes the error band by hand without the alert role, so none is silent.
  it('no component writes a silent error line', () => {
    const files = Object.keys(import.meta.glob(['/src/**/*.tsx', '!/src/**/*.test.tsx']));
    const silent = files.flatMap((file) =>
      [...fs.readFileSync(`.${file}`, 'utf8').matchAll(/<\w+[^<>]*\bform-error\b[^<>]*>/g)].filter(([tag]) => !tag.includes('role="alert"')).map(([tag]) => `${file}: ${tag}`),
    );
    expect(silent).toEqual([]);
  });

  // Purpose: a new campaign's set-up says aloud that the library could not be loaded.
  it('the set-up step speaks a library that could not be loaded', () => {
    const nothing = () => {};
    render(<SetupPacksStep library="error" picked={[]} hint="" onPick={nothing} loadEntries={() => Promise.resolve(null)} onImport={nothing} onBack={nothing} onNext={nothing} onCreateNow={nothing} busy={false} counter={{ at: 2, of: 4 }} />);
    expect(screen.getByRole('alert').textContent).toMatch(/^Couldn't load your library\./);
  });
});
