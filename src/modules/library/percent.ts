// A percentage in words, the one writer (sitting C of the player feedback, C1, 2026-11-29): the number and the sign
// with no space between, "35%", "+10%", "−20%". In the setting rules' module, which the sheet, creation, the town and
// the rules browser already read, so they write a percentage one way; a style's width ("60%" of a bar) is not words
// and doesn't come here.

/** "35%" from 35, "+10%" from "+10": the figure as given, then the sign, nothing between. */
export const percent = (figure: number | string): string => `${String(figure).trim()}%`;
