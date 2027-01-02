// The layout pages served from their source files, one request a file (playwright.config.ts; #2866). In CI the other
// specs open built pages, where no address holds `/src/`. A spec that breaks, holds back or imports one source file by
// its address opens these instead: `test.use({ baseURL: SOURCE_PAGES })`. src/testing/layoutPort.test.ts checks it does.
import { sourcePort } from '../../src/testing/layoutPort.ts';

declare const process: { env: Record<string, string | undefined>; cwd(): string };

export const SOURCE_PAGES = `http://localhost:${sourcePort(process.env, process.cwd())}`;
