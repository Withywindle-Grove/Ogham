// The invented page of creation's first step (#2492): what a pack's book says of the two ways to make a character of the
// creation fixture (scripts/fixtures/m5b-creation.fixture.json, `creation-path`), marked for the step. Used by the tests
// and by the layout page (?creation=full&bookwords=1). Every word is invented (hard rule 2).
export const METHOD_PANEL = {
  id: 'fen-making',
  title: 'Making a marsher',
  entries: [
    { heading: 'Two Ways to Begin', step: 'method', source: 'p. 4', text: 'A marsher is made in one of two ways: one for a table in a hurry, and one for a table that likes to linger over [[mark:i|who]] somebody is.' },
    { heading: 'Kindred, then calling', step: 'method', choice: 'kindred-first', source: 'p. 4', text: 'By this way a marsher is two things: the people they were born to, and the calling they took up. The player picks both, one after the other.' },
    {
      heading: 'Kindred and Calling Apart',
      step: 'method',
      choice: 'kindred-first',
      source: 'p. 4',
      text: { blocks: [{ p: 'The player picks a kindred [[mark:i|and]] a calling. A kindred gives its gifts whatever the calling is, so a bog-born warden and a stone-born warden are not the same warden.' }, { p: 'A marsher of [[mark:b|two callings]] may also be allowed.' }] },
    },
    { heading: 'Calling as kindred', step: 'method', choice: 'calling-only', source: 'p. 5', text: 'By this way a marsher is one thing: the calling. The rest follows from it.' },
    { heading: 'Where They Were Born', step: 'method', choice: 'calling-only', source: 'p. 5', text: 'The calling says which people the marsher was born to. With no word on it, they are fen folk.' },
    { heading: 'Two Callings at Once', step: 'method', choice: 'kindred-first', optionalRule: 'fen-two-bands', source: 'p. 5', text: 'A marsher may follow two callings, and learns each at half the pace.' },
    {
      heading: 'Which Way to Take',
      step: 'method',
      source: 'p. 6',
      text: { blocks: [{ p: 'The table picks one way, and all its marshers are made by it.' }, { lead: 'Mixed tables.', text: 'Both ways may sit at one table, where the GM says so.' }] },
    },
    { heading: 'For and Against', step: 'method', source: 'p. 6', text: { blocks: [{ list: ['The short way is quick, and asks little.', 'The long way gives [[mark:b|more]] to choose from.'] }] } },
    { heading: 'Rules a Table May Add', step: 'method', optionalRule: ['fen-two-bands', 'fen-omens'], source: 'p. 7', text: 'A table that plays with both bands and omens reads this too.' },
    { heading: 'The Making Room', source: 'p. 8', text: 'The fen keeps a room for it, and nobody goes in twice.' },
  ],
};
