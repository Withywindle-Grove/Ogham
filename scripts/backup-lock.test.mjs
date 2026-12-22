// The daily backup's lock (scripts/backup-lock.mjs, #1782). All text and passwords here are invented.
// Purposes:
//   1. A copy and the password are enough to open it: no settings file is needed, so it opens on another computer.
//   2. A wrong password, a changed byte anywhere and a file that is no copy are each refused with a plain reason.
//   3. Nothing the PC keeps (the settings' keys) and nothing in a copy shows the password or the text.
//   4. The daily run can open the one file it just made without the password, and no other file.
//   5. A damaged key set is noticed before it locks copies nobody can open.
import { describe, expect, it } from 'vitest';
import { keysWhole, lock, newKeys, openWithFileKey, openWithPassword } from './backup-lock.mjs';

const PASSWORD = 'a lantern in the bég';
const TEXT = Buffer.from('COPY "public"."lanterns" ("id") FROM stdin;\nBog lurker é\n\\.\n');
const keys = newKeys(PASSWORD);

describe('the daily backup’s lock', () => {
  it('opens a copy with the password alone, typed with either form of an accent', () => {
    const { locked } = lock(TEXT, keys);
    expect(openWithPassword(locked, PASSWORD).equals(TEXT)).toBe(true);
    expect(openWithPassword(locked, PASSWORD.normalize('NFD')).equals(TEXT)).toBe(true);
  });

  it('refuses a wrong password, a damaged copy and a file that is no copy', () => {
    const { locked } = lock(TEXT, keys);
    expect(() => openWithPassword(locked, 'another password')).toThrow(/password is not the one/);
    const damaged = Buffer.from(locked);
    damaged[damaged.length - 20] ^= 1;
    expect(() => openWithPassword(damaged, PASSWORD)).toThrow(/file is damaged/);
    expect(() => openWithPassword(TEXT, PASSWORD)).toThrow(/not a locked Tome backup/);
  });

  it('refuses a copy whose header was changed, even with the right file key', () => {
    const { locked, fileKey } = lock(TEXT, keys);
    const changed = Buffer.from(locked);
    changed[changed.indexOf('"salt":"') + 9] ^= 1;
    expect(() => openWithFileKey(changed, fileKey)).toThrow();
  });

  it('keeps the password and the text out of the settings and out of the copy', () => {
    const { locked } = lock(TEXT, keys);
    for (const kept of [JSON.stringify(keys), locked.toString('utf8')]) {
      expect(kept).not.toContain(PASSWORD);
      expect(kept).not.toContain('lurker');
    }
    expect(Object.keys(keys).sort()).toEqual(['checksum', 'lockedPrivateKey', 'publicKey', 'salt']);
  });

  it('gives each file a key of its own', () => {
    const one = lock(TEXT, keys);
    const two = lock(TEXT, keys);
    expect(openWithFileKey(one.locked, one.fileKey).equals(TEXT)).toBe(true);
    expect(() => openWithFileKey(two.locked, one.fileKey)).toThrow();
  });

  it('notices a key set that is not the one setup wrote', () => {
    expect(keysWhole(keys)).toBe(true);
    expect(keysWhole({ ...keys, publicKey: newKeys(PASSWORD).publicKey })).toBe(false);
    expect(keysWhole({ ...keys, salt: undefined })).toBe(false);
    expect(keysWhole(undefined)).toBe(false);
  });
});
