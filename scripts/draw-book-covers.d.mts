export type Cover = [id: string, symbol: string];
export const COVERS: Cover[];
export const SIZE: { width: number; height: number };
export function coverTokens(): Record<string, string>;
export function coverSvg(cover: Cover, tokens?: Record<string, string>): string;
