// @vitest-environment jsdom
// The rows "Only at times" (#2597): the shared part for bonuses that hold in a situation. Invented words only.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { OnlyAtTimes } from './AtTimes.tsx';

afterEach(cleanup);

describe('Only at times', () => {
  // Purpose: with nothing that holds at times there is no label over nothing.
  it('draws nothing without a row', () => {
    const { container } = render(<OnlyAtTimes rows={[]} />);
    expect(container.innerHTML).toBe('');
  });

  // Purpose: a person reads the situation, then who gives it, then each number, row by row, under one label.
  it('reads each situation, who gives it and every number', () => {
    render(
      <OnlyAtTimes
        rows={[
          { words: 'Against bog lurkers', from: 'from Lantern Warden', then: ['+1 to hit', '+1 damage'] },
          { words: 'In bright light', from: 'from Bog folk', then: ['−1 to hit'] },
        ]}
      />,
    );
    const part = screen.getByRole('region', { name: 'Only at times' });
    expect(within(part).getAllByRole('paragraph').map((p) => p.textContent)).toEqual([
      'Only at times',
      'Against bog lurkersfrom Lantern Warden',
      '+1 to hit',
      '+1 damage',
      'In bright lightfrom Bog folk',
      '−1 to hit',
    ]);
  });
});
