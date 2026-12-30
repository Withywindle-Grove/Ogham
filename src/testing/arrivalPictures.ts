// The pictures of the arrival in a town for the layout checks (#2252), by the word of `?arrival=`: a drawn town, made for
// these checks and invented (hard rule 2), and a white, a black and a black and white one, on which the words must be read.
// layoutTownArrival.ts keeps one with the pack; the layout spec serves the players' copy itself.
const house = (x: number, y: number, w: number, roof: string, wall: string) =>
  `<path d="M${x} ${y}h${w}v90h${-w}z" fill="${wall}"/><path d="M${x - 8} ${y}l${w / 2 + 8} -58 ${w / 2 + 8} 58z" fill="${roof}"/><path d="M${x + w / 2 - 9} ${y + 42}h18v48h-18z" fill="#3b1c18"/>`;
const tree = (x: number, y: number, fill: string) => `<path d="M${x} ${y}v46" stroke="#4a2a1a" stroke-width="7"/><ellipse cx="${x}" cy="${y - 14}" rx="26" ry="38" fill="${fill}"/>`;
const across = (n: number, one: (i: number) => string) => Array.from({ length: n }, (_, i) => one(i)).join('');
const drawing = (inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1180 820" width="1770" height="1230">${inside}</svg>`;

export const ARRIVAL_ART: Readonly<Record<string, string>> = {
  art: drawing(
    `<rect width="1180" height="820" fill="#4d8f78"/>${across(14, (i) => tree(40 + i * 88, 90 + ((i * 53) % 90), ['#1f4d38', '#b5532c', '#d39a35', '#2f6b4a'][i % 4]!))}
<path d="M420 0Q470 170 560 250T600 560" fill="none" stroke="#e6dcae" stroke-width="26"/>
${across(9, (i) => house(30 + i * 128, 330 + ((i * 37) % 60), 84, i % 2 ? '#a82f38' : '#8a2430', '#e7cf72'))}<path d="M640 180l44 210h-88z" fill="#c76a68"/><path d="M596 390h88v150h-88z" fill="#d99a92"/>
${across(10, (i) => house(-20 + i * 122, 500 + ((i * 41) % 50), 92, i % 2 ? '#8a2430' : '#a82f38', '#dcc062'))}${across(11, (i) => house(-40 + i * 118, 660 + ((i * 29) % 40), 96, '#74202a', '#cbb058'))}`,
  ),
  light: drawing('<rect width="1180" height="820" fill="#fff"/>'),
  dark: drawing('<rect width="1180" height="820" fill="#000"/>'),
  busy: drawing('<defs><pattern id="p" width="44" height="44" patternUnits="userSpaceOnUse"><rect width="44" height="44" fill="#fff"/><path d="M0 0h22v22H0zM22 22h22v22H22z" fill="#000"/></pattern></defs><rect width="1180" height="820" fill="url(#p)"/>'),
};
