// @vitest-environment jsdom
// The Link in text (pw-5, 2026-11-30; mockup december/55, frame 55-8 A; spec popups-wide, Seam 1). Invented names only
// (Lantern Wardens, Bog lurker, Captain Orla). In plain words:
//   1. A name the pack marks as a link, and the app can open, is one control that reads as a link, named by its label.
//   2. A tap on it (or Enter, once it has the focus) calls open with the kind and id the mark names.
//   3. A mark whose entry can't be found, or of a kind the app can't open, shows its label as plain words, no control.
//   4. Two names in one text are two controls, each opening its own entry; the words between them stay plain.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkMark } from '../modules/library/linkMarks.ts';
import { LinkInText } from './LinkInText.tsx';

afterEach(cleanup);

const known = new Set(['statBlock/lantern-warden', 'statBlock/bog-lurker']);
const canOpen = (link: LinkMark) => known.has(`${link.kind}/${link.id}`);

describe('the link in text', () => {
  it('draws a resolved link as one control, read as a link and named by its label', () => {
    render(
      <p>
        <LinkInText text="Six [[statBlock:lantern-warden|Lantern Wardens]] walk the quays." canOpen={canOpen} onOpen={vi.fn()} />
      </p>,
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Lantern Wardens' })).toBeTruthy();
    expect(screen.getByText(/walk the quays/).textContent).toBe('Six Lantern Wardens walk the quays.');
  });

  it('calls open with the kind and id of the mark tapped, or of the one focused when Enter is pressed', () => {
    const onOpen = vi.fn();
    render(<LinkInText text="Six [[statBlock:lantern-warden|Lantern Wardens]] walk." canOpen={canOpen} onOpen={onOpen} />);
    const link = screen.getByRole('link', { name: 'Lantern Wardens' });
    expect(link.tabIndex).toBe(0);
    fireEvent.click(link);
    fireEvent.keyDown(link, { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(onOpen.mock.calls[0]![0]).toMatchObject({ kind: 'statBlock', id: 'lantern-warden', label: 'Lantern Wardens' });
  });

  it('shows an unresolved link, or a kind the app cannot open, as its label in plain words', () => {
    const { container } = render(<LinkInText text="Ask [[npc:captain-orla|Captain Orla]] at [[place:the-quays|the quays]]." canOpen={canOpen} onOpen={vi.fn()} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(container.querySelector('[tabindex]')).toBeNull();
    expect(container.textContent).toBe('Ask Captain Orla at the quays.');
  });

  it('draws two names in one text as two controls, each opening its own entry', () => {
    const onOpen = vi.fn();
    const { container } = render(
      <LinkInText text="Six [[statBlock:lantern-warden|Lantern Wardens]] by day; at night a [[statBlock:bog-lurker|Bog lurker]] in the reeds." canOpen={canOpen} onOpen={onOpen} />,
    );
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Lantern Wardens', 'Bog lurker']);
    fireEvent.click(links[1]!);
    expect(onOpen.mock.calls[0]![0]).toMatchObject({ kind: 'statBlock', id: 'bog-lurker' });
    expect(container.textContent).toBe('Six Lantern Wardens by day; at night a Bog lurker in the reeds.');
  });
});
