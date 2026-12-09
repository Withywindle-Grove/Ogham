// The spread on the shared P1-like character (FX2-11a, #752; page 72, frames 72-B6, B6b and P3, approved 2026-12-07):
// the Lantern Warden's and the Bog folk's spreads as the book would print them, in pf-18's blocks, with the Warden's
// after-level text (fx2-23, B24). `?p1=spread`: page 72's words; `?p1=spreadmessy`: the class named at 45 letters and
// its advancement table running to level 999 (the messy data of seam 5). All invented (hard rule 2): no book's words.
// A cross-reference to a thing the setting holds (the storm lantern) is a link that opens its entry; one to a rule
// (`rule:`, which has no ids yet, 07 Links) stays its label.

export const SPREAD_HEADS = ['spread', 'spreadmessy'] as const;
export const isSpreadHead = (head: string): boolean => (SPREAD_HEADS as readonly string[]).includes(head);
/** The class named at 45 letters (`spreadmessy`). */
export const SPREAD_LONG_CLASS = 'Lantern Warden of the Seven Drowned Causeways';

const ADV: [string, string, string, string][] = [
  ['1', '0', '1d6', '2'],
  ['2', '1,600', '2d6', '2'],
  ['3', '3,200', '3d6', '3'],
  ['4', '6,400', '4d6', '3'],
  ['5', '13,000', '5d6', '3'],
  ['6', '26,000', '6d6', '4'],
  ['7', '52,000', '7d6', '4'],
  ['8', '100,000', '8d6', '4'],
  ['9', '200,000', '9d6', '5'],
  ['10', '300,000', '9d6+2', '5'],
  ['11', '400,000', '9d6+4', '5'],
  ['12', '500,000', '9d6+6', '6'],
];
const MESSY_ADV: [string, string, string, string][] = [...ADV, ['13 to 998', '600,000 more a level', '9d6+8', '6'], ['999', '999,999,999', '9d6+999', '999']];

const classSpread = (messy: boolean, name: string) => ({
  blocks: [
    { lead: 'Requirements', text: 'None' },
    { lead: 'Prime score', text: 'Grit' },
    { lead: 'Hit dice', text: '1d6 a level' },
    { lead: 'Highest level', text: messy ? '999' : '12' },
    { lead: 'Armour', text: 'Light only' },
    { lead: 'Weapons', text: 'Any blunt weapon' },
    { lead: 'Languages', text: 'The common tongue, Reed-speech' },
    { p: 'Lantern Wardens keep the light the fen-dead fear. They walk first into the dark and last out of it, and the reed villages feed them for it.' },
    { h: 'Steady flame' },
    { p: 'A light a warden carries never gutters in wind or rain. It still burns out (see [[rule:light-and-dark|Light and dark]]), and a [[item:storm-lantern|storm lantern]] is the warden’s first charge.' },
    { h: 'Reed-speech' },
    { p: 'Wardens speak with the reed folk and the herons of the deep fen, though herons say little worth hearing.' },
    { table: { title: `${name} advancement`, columns: ['Level', 'Experience', 'Hit dice', 'Quellings a day'], rows: messy ? MESSY_ADV : ADV } },
    { table: { title: `${name} saves`, columns: ['Level', 'Venom', 'Wands', 'Breath', 'Stone', 'Spells'], rows: [['1 to 4', '11', '12', '14', '13', '14'], ['5 to 8', '9', '10', '12', '11', '12'], ['9 to 12', '7', '8', '10', '9', '10']] } },
    { h: 'Quell the drowned' },
    { p: 'Once a turn the warden may raise the lantern and name the drowned: the restless dead within its light must answer. Roll 2d6 and read the Quelling table.' },
    { table: { title: 'Quelling', die: '2d6', columns: ['Roll', 'The dead'], rows: [['3 or less', 'Nothing answers.'], ['4 to 8', 'The weakest falter.'], ['9 to 11', 'The weakest sink back.'], ['12', 'All within the light sink back.']] } },
    { source: 'pp. 18 to 19' },
  ],
});

const AFTER_LEVEL = [{ level: 8, text: 'A warden may raise a lantern-house on a fen island. Reed folk come to live under its light, and 2d6 wardens-in-training ask to serve.' }];

const KINDRED_SPREAD = {
  blocks: [
    { lead: 'Requirements', text: 'Grit 9 or more' },
    { lead: 'Ability changes', text: 'Grit +1, Charm −1' },
    { lead: 'Classes', text: 'Any but the Bell-ringer' },
    { lead: 'Languages', text: 'The common tongue, Reed-speech' },
    { p: 'The Bog folk live on stilts above the deep fen, and never learned to fear the water.' },
    { h: 'Wader' },
    { p: 'Bog folk move through mud and shallow water at their full speed.' },
    { h: 'Lamp-eye' },
    { p: 'They see in the dark as far as a lantern throws its light, in shades of grey (see [[rule:light-and-dark|Light and dark]]).' },
    { h: 'Still-water lungs' },
    { p: 'A Bog folk counts their Grit twice when holding their breath in still water (see [[rule:holding-breath|Holding your breath]]).' },
    { table: { title: 'Bog folk names', die: 'd6', columns: ['d6', 'Name'], rows: [['1', 'Wren'], ['2', 'Sedge'], ['3', 'Tam'], ['4', 'Mere'], ['5', 'Rush'], ['6', 'Heron']] } },
    { source: 'p. 7' },
  ],
};

/** The class's or kindred's entry with its spread, for the spread heads; any other entry, or head, as it is. */
export function withSpread(head: string, kind: string, data: Record<string, unknown>): Record<string, unknown> {
  if (!isSpreadHead(head)) return data;
  const messy = head === 'spreadmessy';
  if (kind === 'class' && data.id === 'lantern-warden') {
    const name = messy ? SPREAD_LONG_CLASS : String(data.name);
    return { ...data, name, spread: classSpread(messy, name), afterLevel: AFTER_LEVEL };
  }
  if (kind === 'race' && data.id === 'bog-folk') return { ...data, spread: KINDRED_SPREAD };
  return data;
}
