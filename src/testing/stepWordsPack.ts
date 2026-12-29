// The invented pages of character creation's steps with a book's words, marked for their step, on the creation fixture
// (scripts/fixtures/m5b-creation.fixture.json): the first step's (#2492: what the book says of the two ways to make a
// character, `creation-path`), Adjust scores' and the alignments' (#2500). Used by the tests and by the layout page
// (?creation=full&bookwords=1). Every word is invented (hard rule 2).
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

/** The invented rule of Adjust scores (#2500): a paragraph and its points, as the book sets them out. */
export const ADJUST_PANEL = {
  id: 'fen-trading',
  title: 'Trading scores',
  entries: [
    {
      heading: 'Trade One Score for Another',
      step: 'adjust',
      source: 'p. 11',
      text: { blocks: [{ p: 'A marsher may grow [[mark:b|better at their calling]] by growing worse at something else. For each 2 points taken away, 1 point is given.' }, { list: ['Only a prime score is raised.', 'No score is taken [[mark:i|under]] 7.', 'A Lantern Warden never trades Grit.'] }] },
    },
  ],
};

/** The invented chapter on the fixture's alignments (its "Leaning": Lantern, Reed, Mire; #2500). */
export const LEANING_PANEL = {
  id: 'fen-leanings',
  title: 'Leanings',
  entries: [
    { heading: 'Leaning', step: 'who', source: 'p. 13', text: 'Everybody in the fens leans one of three ways when the lights go out. A player picks [[mark:i|one]] of them for a new marsher.' },
    {
      heading: 'The Three Ways',
      source: 'p. 13',
      text: {
        blocks: [
          { lead: 'Lanternwise:', text: 'Those who lean to the lantern keep it lit for everyone, [[mark:i|also]] for those who would not do the same.', step: 'who', choice: 'Lantern' },
          { lead: 'Reedwise:', text: 'Those who lean to the reed bend with the wind, and stand up again after it.', step: 'who', choice: 'Reed' },
        ],
      },
    },
    { heading: 'Mire', step: 'who', choice: 'mire', source: 'p. 13', text: '[[mark:b|Mirewise:]] Those who lean to the mire let the dark in, and ask what it wants.' },
    { heading: 'Telling Your Leaning', step: 'who', source: 'p. 14', text: 'A leaning is told to the GM alone. The others learn it from what the marsher does.' },
    { heading: 'Living by Your Leaning', step: 'who', source: 'p. 14', text: 'The GM watches what a marsher does, and may [[mark:b|move the leaning]] where the deeds go another way.' },
  ],
};
