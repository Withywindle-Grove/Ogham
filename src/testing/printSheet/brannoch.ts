// The invented character of mockup page 101 (101-1), as the printed sheet's module takes one
// (src/modules/characters/filledPages.ts), and the invented sheet it is printed on. Nothing in it is from a real sheet.
import { readPrintedSheet, type PrintedSheet } from '../../modules/library/printedSheet.ts';
import type { CarriedThing, PrintedCharacter } from '../../modules/characters/filledPages.ts';
import lowMarsh from './low-marsh.json';

export const lowMarshSheet = (): PrintedSheet => readPrintedSheet({ printed: lowMarsh.printed })!;

const thing = (place: CarriedThing['place'], [name, weight]: [string, string]): CarriedThing => ({ name, weight, place, small: weight === '', kinds: [] });
const { words } = lowMarsh;
const traits = [...words['Traits 1'], ...words['Traits 2']].map((trait) => {
  const [name] = trait.split('. ', 1);
  return { name: name!, text: trait.slice(name!.length + 2) };
});

export const brannoch: PrintedCharacter = {
  name: 'Brannoch',
  figures: {
    name: 'Brannoch',
    race: 'Bogfolk',
    class: 'Lantern Warden',
    title: 'Wick-bearer',
    outlook: 'Neutral',
    company: 'The Wardens of Low Marsh',
    'scores.MUS': '15',
    'abilityModifiers.MUS': '+2',
    'scores.NIM': '12',
    'abilityModifiers.NIM': '+1',
    'scores.GRI': '13',
    'abilityModifiers.GRI': '+1',
    'scores.WIT': '10',
    'abilityModifiers.WIT': '0',
    'scores.LOR': '9',
    'abilityModifiers.LOR': '0',
    'scores.CHA': '11',
    'abilityModifiers.CHA': '0',
    'saves.mire': '11',
    'saves.drowning': '12',
    'saves.fever': '13',
    'saves.wisps': '14',
    'saves.barrow': '15',
    hp: '11',
    hpMax: '16',
    ac: '13',
    attack: '+1',
    'movement.round': '18',
    'movement.watch': '54',
    'movement.day': '4',
    level: '3',
    xp: '3,400',
    xpNext: '6,000',
    xpBonus: '+10%',
    load: '595',
    'coin.crown': '19',
    'coin.silver': '12',
    'coin.bit': '3',
  },
  skills: [
    { code: 'hark', name: 'Hark', roll: '33%' },
    { code: 'unheard', name: 'Move unheard', roll: '42%' },
    { code: 'flame', name: 'Tend a flame', roll: '4 in 6' },
    { code: 'pole', name: 'Pole a boat', roll: '3 in 6' },
  ],
  traits,
  languages: ['Common', 'Marsh', 'Old Reed', 'Heron-sign'],
  spells: ['Marsh light', 'Hush', 'Still water', 'Warm hands'],
  spellsReady: ['Marsh light', 'Marsh light', 'Hush'],
  notes: ['Owes the ferryman at Low Marsh a favour. The third stone on the causeway is loose.'],
  things: [
    ...(words['Worn and in hand'] as [string, string][]).map((t) => thing('worn', t)),
    ...(words.Stowed as [string, string][]).map((t) => thing('stowed', t)),
    ...words['Small things'].split('\n').map((name) => thing('stowed', [name, ''])),
  ],
  loadBy: 'coin',
};

/** The traits of 101-2: so many words that the letters shrink to the smallest. */
const manyTraits = [
  { name: 'Damp skin', text: 'Never catches fire from a splash of oil. Cold water does no harm.' },
  { name: 'Reed sight', text: 'Sees in fog as others see in clear air, to 60 paces.' },
  { name: 'Small feet', text: 'Leaves no track in mud or shallow water.' },
  { name: 'Marsh tongue', text: 'Speaks with frogs, herons and eels.' },
  { name: 'Keeper’s oath', text: 'May not put out a flame that someone else lit for safety.' },
  {
    name: 'Ever-lit wick',
    text: 'Once a day, the Warden may light a lantern that burns for a full night without oil. Wind does not put it out. Water does. The light reaches as far as that of any common lantern, and the Warden always knows in which direction it stands.',
  },
  {
    name: 'Turn the dark',
    text: 'The Warden raises a light and speaks the words of the order. Roll 2d6 and compare the sum with the table for the Warden’s level. On a success, 2d6 levels of the restless dead must turn away. They do not come back while the light is raised, unless they are attacked.',
  },
  { name: 'Lantern strike', text: 'While a lit lantern is in one hand, the Warden has +1 to hit against things that live in darkness.' },
  {
    name: 'Prayers',
    text: 'From level 2 the Warden prepares prayers each dawn. A prayer that is spoken is gone until the next dawn. The Warden may prepare the same prayer twice. The prayers a Warden can prepare are found in the list of the order, and the number is set by level.',
  },
  { name: 'Safe harbour', text: 'A camp with the Warden’s lantern at its centre is not surprised in the first watch.' },
  {
    name: 'Lodging of the order',
    text: 'Any house of the order gives the Warden and up to six friends a bed, soup and a dry place for one night, and asks for news in return. A Warden who breaks the oath loses this until the oath is mended.',
  },
  { name: 'Ferry right', text: 'No ferry in the Low Marsh may ask a Warden for coin.' },
  { name: 'Call an apprentice', text: 'At level 9 the Warden may light a new beacon. 1d6 apprentices of level 1 come to it within a month.' },
  {
    name: 'Wading rights',
    text: 'The Warden may cross any field of the Low Marsh, planted or not, and no reeve may stop it. This right was given after the long flood, when the lanterns led nine villages over the causeway by night. It ends at the marsh’s edge.',
  },
  {
    name: 'Known by the light',
    text: 'People of the marsh know a Warden by the lantern. They answer one honest question. They expect one honest answer back, and they remember a lie for longer than they remember a name.',
  },
  { name: 'Slow to drown', text: 'The Warden can hold breath for as many rounds as the Grit score.' },
  {
    name: 'Nine knots',
    text: 'The Warden ties the nine knots of the order. A rope that is tied so does not slip, and a door that is tied so holds for one watch against anything of the Warden’s own level or lower.',
  },
  { name: 'Weather sense', text: 'Each dawn the Warden may ask the GM what the sky will do before the next dawn. The answer is true.' },
];

/** The same character with a long name, long traits and more things than the lines hold (101-2): six go on to an extra page. */
export const laden: PrintedCharacter = {
  ...brannoch,
  traits: manyTraits,
  name: 'Bartholomew Underhedge-Marrowby of the Seven Low Causeways',
  figures: { ...brannoch.figures, name: 'Bartholomew Underhedge-Marrowby of the Seven Low Causeways', 'movement.round': '6', 'movement.watch': '18', 'movement.day': '1', load: '1,197' },
  things: [
    ...(words['Worn and in hand'] as [string, string][]).map((t) => thing('worn', t)),
    ...(
      [
        ...(words.Stowed as [string, string][]),
        ['Torches × 6', '60'],
        ['Holy water × 2', '20'],
        ['Grappling hook', '80'],
        ['Tent, two people', '200'],
        ['Cooking pot', '100'],
        ['Wolf pelt', '60'],
        ['Pole, ten feet', '70'],
        ['Garnet, small × 2', '2'],
        ['Hourglass', '10'],
      ] as [string, string][]
    ).map((t) => thing('stowed', t)),
    ...words['Small things'].split('\n').map((name) => thing('stowed', [name, ''])),
  ],
};
