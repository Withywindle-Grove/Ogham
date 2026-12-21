// @vitest-environment jsdom
// Enter puts a search field's keyboard away (#1506, game feedback 20 Dec 2026). Every field has it:
// searchDoneEverywhere.test.ts.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { searchDone } from './searchDone.ts';

afterEach(() => {
  cleanup();
});

describe('a search field’s Enter key', () => {
  it('Purpose: Enter takes the cursor out of the field (the keyboard goes), keeps the typed words and stops the key’s default (no form is sent)', () => {
    render(
      <form>
        <input aria-label="Search items" type="search" {...searchDone} defaultValue="" />
      </form>,
    );
    const field = screen.getByRole('searchbox', { name: 'Search items' });
    field.focus();
    fireEvent.change(field, { target: { value: 'lantern' } });
    // fireEvent returns false when the handler stopped the key's default action.
    expect(fireEvent.keyDown(field, { key: 'Enter' })).toBe(false);
    expect(document.activeElement).not.toBe(field);
    expect((field as HTMLInputElement).value).toBe('lantern');
  });

  it('Purpose: the keyboard’s Enter key reads Done, since a search has nothing to send', () => {
    render(<input aria-label="Find" type="search" {...searchDone} />);
    expect(screen.getByRole('searchbox', { name: 'Find' }).getAttribute('enterkeyhint')).toBe('done');
  });

  it('Purpose: Enter that ends a word being composed (an accent key) keeps the cursor in the field, marked either way a browser marks it', () => {
    render(<input aria-label="Find" type="search" {...searchDone} />);
    const field = screen.getByRole('searchbox', { name: 'Find' });
    field.focus();
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    expect(document.activeElement).toBe(field);
    fireEvent.keyDown(field, { key: 'Enter', keyCode: 229 });
    expect(document.activeElement).toBe(field);
  });

  it('Purpose: any other key leaves the cursor in the field', () => {
    render(<input aria-label="Find" type="search" {...searchDone} />);
    const field = screen.getByRole('searchbox', { name: 'Find' });
    field.focus();
    fireEvent.keyDown(field, { key: 'a' });
    expect(document.activeElement).toBe(field);
  });
});
