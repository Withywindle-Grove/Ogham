// @vitest-environment jsdom
// One main-color button on a screen (std-26, #2457; accentTurn.tsx), on the app's own cards. Invented words only. What it
// checks, in plain words:
//   * a card with one clear end button has the main color, and the players' Move on is quiet until the card goes;
//   * of two cards only the first on the page has it, also when it comes later; when it goes, the next one does;
//   * the night's Morning has it; Rest in a pop-up asks for nothing on the page; a card off the page does not count;
//   * Urgent and a list have none;
//   * a card with no Scene round it has the main color.
// The prompt slot's order and the GM's Move on are promptSlotAccent.test.tsx's.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../core/supabase.ts';
import type { Request } from '../modules/requests/requests.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { AccentTurns, TurnButton, useAccentLook, useAccentTurn } from './accentTurn.tsx';
import { RevealedCard } from './CallCard.tsx';
import { NightSlept } from './GmNight.tsx';
import { PlayersBottomTiles } from './PlayersSceneTiles.tsx';
import { PlayersSuggestionsContext, type PlayersSuggestionsView } from './playersSuggestions.ts';
import { EscapeRollCard } from './RequestCard.tsx';
import { RestChoice } from './RestRule.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(cleanup);

const suggestions = { choosing: false, asked: [] } as unknown as PlayersSuggestionsView;
const MoveOn = () => (
  <PlayersSuggestionsContext.Provider value={suggestions}>
    <PlayersBottomTiles db={null as unknown as Db} userId="sam" campaignId="c1" initials={new Map()} />
  </PlayersSuggestionsContext.Provider>
);
const page = (cards: ReactNode) => (
  <ToastHost>
    <AccentTurns>
      {cards}
      <MoveOn />
    </AccentTurns>
  </ToastHost>
);
const reveal = (id: string) => <RevealedCard key={id} reveal={{ id, text: `Words of ${id}.` } as unknown as Parameters<typeof RevealedCard>[0]['reveal']} onGotIt={() => undefined} />;
/** Every button in the main color, by what it says. */
const inColor = () => [...document.querySelectorAll('.button-primary, .raised-tile--accent')].map((b) => b.getAttribute('data-name') ?? b.textContent);
const escape = { id: 'r1', kind: 'escapeRoll', prompt: { roll: { save: 'Doom' }, modifiers: [], depth: 0, levelsDown: 0 }, entry: null, requesterId: 'a1', status: 'waiting' } as unknown as Request;

describe('one main color on the players’ Scene (std-26)', () => {
  // Purpose: with no card Move on has the main color; a card takes it, and Move on has it again when the card goes.
  it('a card has it and Move on is quiet; with the card gone Move on has it again', () => {
    const { rerender } = render(page(null));
    expect(inColor()).toEqual(['Move on']);
    rerender(page(reveal('one')));
    expect(inColor()).toEqual(['Got it']);
    rerender(page(null));
    expect(inColor()).toEqual(['Move on']);
  });

  // Purpose: of two cards the first on the page has it, whichever came first; when it goes, the next one has it.
  it('of two cards only the first on the page has it', () => {
    const named = (name: string) => (
      <TurnButton key={name} data-name={name}>
        Got it
      </TurnButton>
    );
    const { rerender } = render(page([named('second')]));
    expect(inColor()).toEqual(['second']);
    rerender(page([named('first'), named('second')]));
    expect(inColor()).toEqual(['first']);
    rerender(page([named('second')]));
    expect(inColor()).toEqual(['second']);
  });

  // Purpose: a card that shows its color whatever else is there (a vote's chosen answer) goes before one above it.
  it('a card that keeps its color goes first', () => {
    function Vote() {
      const { turn } = useAccentTurn<HTMLButtonElement>(true, true);
      return (
        <button ref={turn} type="button" className="button-primary">
          Yay
        </button>
      );
    }
    render(page([reveal('one'), <Vote key="vote" />]));
    expect(inColor()).toEqual(['Yay']);
  });

  // Purpose: the night's second step keeps Morning in the main color, as its first keeps Quiet night, so Move on is quiet.
  it('the night’s Morning has it, and Move on is quiet', () => {
    render(page(<NightSlept db={null as unknown as Db} campaignId="c1" sleepers={[]} well={new Set()} lines={{ well: '', badly: '' }} effects={[]} answers={new Map()} onAnswer={() => undefined} onToggle={() => undefined} onMorning={() => undefined} />));
    expect(inColor()).toEqual(['Morning']);
  });

  // Purpose: Push on and Rest in a pop-up have their own main button, and leave Move on behind it as it was; on the page
  // Rest takes its turn.
  it('Rest in a pop-up asks for nothing on the page', () => {
    const { rerender } = render(page(<RestChoice inPopUp onAnswer={() => undefined} />));
    expect(inColor()).toEqual(['Rest', 'Move on']);
    rerender(page([reveal('one'), <RestChoice key="rest" onAnswer={() => undefined} />]));
    expect(inColor()).toEqual(['Got it']);
  });

  // Purpose: a card that is drawn but off the page (an encounter that is a bar) holds nothing back; it has the main color
  // when it is put on the page, and gives it back when it is taken off.
  it('a card that is off the page does not count', () => {
    const away = document.createElement('div');
    const Looks = () => (
      <button type="button" onClick={useAccentLook()}>
        Look again
      </button>
    );
    const look = () => fireEvent.click(screen.getByRole('button', { name: 'Look again' }));
    const Bar = () => createPortal(<TurnButton>Start encounter</TurnButton>, away);
    render(page([<Bar key="bar" />, <Looks key="looks" />]));
    expect(inColor()).toEqual(['Move on']);
    document.body.prepend(away);
    look();
    expect(inColor()).toEqual(['Start encounter']);
    away.remove();
    look();
    expect(inColor()).toEqual(['Move on']);
  });

  // Purpose: the escape roll's Enter roll has the main color on its card, and never in the player's Urgent pop-up (92-11).
  it('the escape roll has it on its card, and is plain in Urgent', () => {
    const { rerender } = render(page(<EscapeRollCard request={escape} onEnter={async () => null} />));
    expect(inColor()).toEqual(['Enter roll']);
    rerender(page(<EscapeRollCard request={escape} onEnter={async () => null} bare />));
    expect(inColor()).toEqual(['Move on']);
  });

  // Purpose: buttons of a list do not ask, so Move on keeps the main color; a card with no Scene round it has it.
  it('a list asks for none; a card alone has it', () => {
    const { unmount } = render(page([<TurnButton key="a" wants={false}>Eat</TurnButton>, <TurnButton key="b" wants={false}>Eat</TurnButton>]));
    expect(inColor()).toEqual(['Move on']);
    unmount();
    render(<TurnButton>Eat</TurnButton>);
    expect(inColor()).toEqual(['Eat']);
    expect(screen.getByRole('button', { name: 'Eat' }).getAttribute('type')).toBe('button');
  });
});
