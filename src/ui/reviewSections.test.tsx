// @vitest-environment jsdom
// The review of guided creation and a step's foot while it sends (#2401; page 106, frame 106-5). Every name is invented.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreationStep, ReviewSections, type ReviewPart } from './creation.tsx';

afterEach(cleanup);

const noop = () => {};
const part = (id: string, title: string, more: Partial<ReviewPart> = {}): ReviewPart => ({ id, title, lines: [{ text: `${title} words` }], onChange: noop, ...more });

describe('the review of creation', () => {
  // Purpose: the tiles read in the order of the steps, the first half in the left column; what the GM must approve
  // stands above both columns.
  it('puts the first half of the steps in the left column, and an approval above both', () => {
    const { container } = render(
      <ReviewSections parts={[part('special', '1 thing needs special approval', { warn: true, onChange: undefined }), part('a', 'Kindred'), part('b', 'Scores'), part('c', 'Gear'), part('d', 'Details'), part('e', 'Marks')]} />,
    );
    const columns = [...container.querySelectorAll<HTMLElement>('.creation-review__column')].map((column) => within(column).getAllByRole('heading').map((h) => h.textContent));
    expect(columns).toEqual([['Kindred', 'Scores', 'Gear'], ['Details', 'Marks']]);
    const special = screen.getByRole('heading', { name: /special approval/ });
    expect(special.closest('.creation-review__column')).toBeNull();
    expect(special.compareDocumentPosition(screen.getByRole('heading', { name: 'Kindred' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Purpose: no comma is seen beside a value that is a button (each stands apart by its shape), but one is still
  // spoken; between two plain words the comma stays.
  it('shows no comma beside a button, and keeps it between plain words', () => {
    const { container } = render(
      <ReviewSections
        parts={[
          part('tongues', 'Languages', { lines: [{ text: '', joiner: ', ', values: [{ text: 'Fen common', entry: { name: 'Fen common', headings: [] } }, { text: 'Reed' }, { text: 'Low mire' }, { text: 'Old lantern', entry: { name: 'Old lantern', headings: [] } }] }] }),
        ]}
        onEntry={noop}
      />,
    );
    const line = container.querySelector('.creation-review__line')!;
    expect(line.textContent).toBe('Fen common, Reed, Low mire, Old lantern');
    const seen = line.cloneNode(true) as HTMLElement;
    for (const hidden of seen.querySelectorAll('.creation-review__said, .visually-hidden')) hidden.remove();
    expect(seen.textContent!.match(/,/g)).toHaveLength(1);
    expect(seen.textContent).toContain('Reed, Low mire');
  });
});

describe("a step's foot while it sends", () => {
  // Purpose: the button says that it is on its way and keeps its own words beside them (the stylesheet holds their
  // width), and it stays a button that can be tapped.
  it('says "Sending…" and holds the width of its own words', () => {
    const onNext = vi.fn();
    const foot = (waitWords?: string) => (
      <CreationStep title="Review" why={null} help={null} onBack={noop} hint="" nextLabel="Send to the GM" waitWords={waitWords} onNext={onNext}>
        <p>Tiles</p>
      </CreationStep>
    );
    const { rerender } = render(foot());
    expect(screen.getByRole('button', { name: 'Send to the GM' }).querySelector('[data-own-words]')).toBeNull();
    rerender(foot('Sending…'));
    const going = screen.getByRole('button', { name: 'Sending…' });
    expect(going.querySelector('[data-own-words]')!.getAttribute('data-own-words')).toBe('Send to the GM');
    going.click();
    expect(onNext).toHaveBeenCalledOnce();
  });
});
