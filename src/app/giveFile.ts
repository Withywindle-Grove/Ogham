// Giving a finished file to the person (docs/specs/print-sheets.md, PRS1): the share sheet on a tablet or a phone, where
// Print and Save to Files are, and a download on a PC. Call it straight from a tap, with the file ready: a browser
// opens the share sheet only then.
import { downloadFile } from './download.ts';

/** Whether this device gets the share sheet: it can share this file, and its main pointer is a finger. A PC's browser can say yes to the first, and its share window has no Print. */
export function sharesFile(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }) && window.matchMedia('(pointer: coarse)').matches;
}

/** 'shared' or 'closed' from the share sheet, 'downloaded' (asked for: no browser says when it has arrived), or 'failed' when neither way worked. */
export type Given = 'shared' | 'closed' | 'downloaded' | 'failed';

export async function giveFile(file: File): Promise<Given> {
  if (sharesFile(file)) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (problem) {
      // Closing the share sheet is fine, and so is a second tap while it opens: the browser refuses that one with
      // InvalidStateError, and the first tap's sheet is there. Anything else: the file reaches the person as a download.
      if (problem instanceof DOMException && ['AbortError', 'InvalidStateError'].includes(problem.name)) return 'closed';
    }
  }
  return downloadFile(file.name, file) ? 'downloaded' : 'failed';
}
