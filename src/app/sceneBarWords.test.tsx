// @vitest-environment jsdom
// The GM Scene's session line and date out of the band (pp93-1, gpp-3; page 93, 93-18C, 93-22, 93-P8; #1385), as
// parts: what they draw, what a tap opens, and that SendSceneTop hands them to the Menu bar and takes them back.
// What it checks, in plain words:
//   * the session line: "Session 1." a button read aloud "Session 1. Change the number", the rest plain words; with no
//     number, plain words only;
//   * the date: "Day 1 · 14 Thawmonth", the season said to a screen reader, the light after it; unset, one button
//     "Day 1. Set the date", with no light;
//   * the phone's one line: the session line, " · ", the date, each tap kept;
//   * SendSceneTop sends the two parts, sends again when the words change, and sends null when it goes;
//   * before the first session (gpp-13) there is no session line: SendSceneTop sends none for it and the phone's line
//     is the date alone; the line returns once a session starts.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SceneBandTopLine, SceneBarDate, SceneBarSession, SendSceneTop, type SceneTopWords } from './SceneBarWords.tsx';

afterEach(cleanup);

describe("the Menu bar's session line (gpp-3)", () => {
  // Purpose (FX2-14): "Session 1." stays the link to the number, read aloud with what it does; the rest is words.
  it('makes "Session N." the link to the number', () => {
    const onNumber = vi.fn();
    render(<SceneBarSession session="Session 1." rest="The Drowned Harbour." onNumber={onNumber} />);
    fireEvent.click(screen.getByRole('button', { name: 'Session 1. Change the number' }));
    expect(onNumber).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/The Drowned Harbour\./)).toBeTruthy();
  });

  // Purpose: before the first session there is no number, so the line is plain words and holds no button.
  it('is plain words with no number', () => {
    const { container } = render(<SceneBarSession session={null} rest="The Drowned Marches" />);
    expect(container.textContent).toBe('The Drowned Marches');
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe("the Menu bar's date (gpp-3)", () => {
  // Purpose (93-22, gpp-3): "Day 1, 14 Thawmonth", the season said after it for a screen reader, the light last; a
  // comma for the frame's middle dot (words rule 11).
  it('says the day, the date, the season and the light, a comma between', () => {
    const { container } = render(<SceneBarDate icon="sprout" day="Day 1" date="14 Thawmonth" season="spring" light="2 hours of light left." />);
    expect(container.textContent).toBe('Day 1, 14 Thawmonth, spring, 2 hours of light left.');
    expect(container.querySelector('svg')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  // Purpose: with no calendar the date is the day alone.
  it('says the day alone with no calendar date', () => {
    const { container } = render(<SceneBarDate icon={null} day="Day 14" date={null} season={null} light={null} />);
    expect(container.textContent).toBe('Day 14');
  });

  // Purpose (st-2): while the date is unset the whole date is one button that sets it, and no light stands beside it.
  it('is one button while the date is unset', () => {
    const onSet = vi.fn();
    render(<SceneBarDate icon={null} day="Day 1" date={null} season={null} light="Night." onSet={onSet} />);
    fireEvent.click(screen.getByRole('button', { name: 'Day 1. Set the date' }));
    expect(onSet).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Night/)).toBeNull();
  });
});

describe("the phone's one line (93-P8)", () => {
  // Purpose: on a phone the session line and the date are one line, in that order a space apart (words rule 11 for
  // the frame's middle dot), each tap kept.
  it('joins the session line and the date a space apart, each tap kept', () => {
    const onNumber = vi.fn();
    const onSet = vi.fn();
    const { container } = render(
      <SceneBandTopLine session={{ session: 'Session 1.', rest: 'The Drowned Harbour.', onNumber }} date={{ icon: null, day: 'Day 1', date: null, season: null, light: null, onSet }} />,
    );
    expect(container.textContent).toBe('Session 1. The Drowned Harbour. Day 1. Set the date');
    fireEvent.click(screen.getByRole('button', { name: 'Session 1. Change the number' }));
    fireEvent.click(screen.getByRole('button', { name: 'Day 1. Set the date' }));
    expect([onNumber.mock.calls.length, onSet.mock.calls.length]).toEqual([1, 1]);
  });
});

describe('SendSceneTop (gpp-3)', () => {
  // Purpose: the Scene hands its two parts up, again when the words change, and null when it goes; a tap on a part
  // sent earlier runs the newest handler.
  it('sends the parts, sends again on new words, and takes them back', () => {
    const sent: (SceneTopWords | null)[] = [];
    const to = (words: SceneTopWords | null) => {
      sent.push(words);
    };
    const first = vi.fn();
    const date = { icon: null, day: 'Day 1', date: null, season: null, light: null };
    const { rerender, unmount } = render(<SendSceneTop to={to} session={{ session: 'Session 1.', rest: 'The jetty.', onNumber: first }} date={date} />);
    expect(sent).toHaveLength(1);
    const newest = vi.fn();
    rerender(<SendSceneTop to={to} session={{ session: 'Session 1.', rest: 'The jetty.', onNumber: newest }} date={date} />);
    expect(sent).toHaveLength(1);
    render(<>{sent[0]!.session}</>);
    fireEvent.click(screen.getByRole('button', { name: 'Session 1. Change the number' }));
    expect([first.mock.calls.length, newest.mock.calls.length]).toEqual([0, 1]);
    rerender(<SendSceneTop to={to} session={{ session: 'Session 2.', rest: 'The jetty.', onNumber: newest }} date={date} />);
    expect(sent).toHaveLength(2);
    act(() => unmount());
    expect(sent.at(-1)).toBeNull();
  });
});

describe('no session line before the first session (gpp-13)', () => {
  // Purpose (gpp-13): before the first session the Menu bar has no session line (it no longer repeats the campaign's
  // name); once a session starts the line returns.
  it('sends no session line before the first session, and one once a session starts', () => {
    const sent: (SceneTopWords | null)[] = [];
    const to = (words: SceneTopWords | null) => {
      sent.push(words);
    };
    const date = { icon: null, day: 'Day 1', date: null, season: null, light: null };
    const { rerender } = render(<SendSceneTop to={to} session={{ session: null, rest: '' }} date={date} />);
    expect(sent.at(-1)!.session).toBeNull();
    expect(sent.at(-1)!.date).toBeTruthy();
    rerender(<SendSceneTop to={to} session={{ session: 'Session 1.', rest: '', onNumber: vi.fn() }} date={date} />);
    render(<>{sent.at(-1)!.session}</>);
    expect(screen.getByRole('button', { name: 'Session 1. Change the number' })).toBeTruthy();
  });

  // Purpose (gpp-13, 93-P8): on a phone, before the first session, the band's one small line is the date alone.
  it("draws the phone's line as the date alone before the first session", () => {
    const { container } = render(<SceneBandTopLine session={{ session: null, rest: '' }} date={{ icon: null, day: 'Day 1', date: null, season: null, light: null }} />);
    expect(container.textContent).toBe('Day 1');
    expect(container.querySelector('.scene-bar__session')).toBeNull();
  });
});
