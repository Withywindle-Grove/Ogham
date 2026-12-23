// Saving a file from the browser (on the iPad, Safari offers to save or share it).

export function downloadFile(fileName: string, file: Blob): boolean {
  try {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    // Kept for a minute: a large file is still being read when the tap is over.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return true;
  } catch {
    return false;
  }
}

export function downloadJson(fileName: string, data: unknown): boolean {
  return downloadFile(fileName, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
}
