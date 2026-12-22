// Locks (encrypts) and opens the daily backup's copies (scripts/daily-backup.mjs), with Node's own crypto only.
//
// Why two keys: the daily run is unattended, and the password must never sit on the PC. So setup makes a key pair. The
// public key locks and stays in the settings in the clear. The private key opens; it is kept only locked with the
// password, and each copy carries it in its header. So a copy and the password are enough to open it, on any computer,
// and nothing on the PC opens a copy without the password.
//
// A locked copy: MAGIC, one line of JSON (the header), then the gzipped text under AES-256-GCM with its 16-byte tag at
// the end. The header is authenticated with the text, so a change to either is refused.
import { createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, randomBytes, scryptSync } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

const MAGIC = Buffer.from('TOME-LOCKED-1\n');
const TAG_BYTES = 16;
const KEY_FIELDS = ['publicKey', 'salt', 'lockedPrivateKey'];

/** Seals bytes under a 32-byte key: the nonce, the sealed bytes, the tag. */
function seal(key, bytes, aad) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(aad);
  return Buffer.concat([nonce, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
}

/** Undoes seal; throws when the key is wrong or a byte changed. */
function unseal(key, sealed, aad) {
  const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12), { authTagLength: TAG_BYTES }).setAAD(aad);
  decipher.setAuthTag(sealed.subarray(-TAG_BYTES));
  return Buffer.concat([decipher.update(sealed.subarray(12, -TAG_BYTES)), decipher.final()]);
}

/** The key a password gives; slow on purpose. NFC: the same letters typed on another keyboard give the same key. */
const passwordKey = (password, salt) => scryptSync(password.normalize('NFC'), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });

const publicFrom = (text) => createPublicKey({ key: Buffer.from(text, 'base64'), format: 'der', type: 'spki' });

/** The key of one file, from one side's private key and the other side's public key; both sides get the same one. */
const fileKeyFrom = (privateKey, publicKey, onceKey) =>
  Buffer.from(hkdfSync('sha256', diffieHellman({ privateKey, publicKey }), Buffer.from(onceKey, 'base64'), 'tome daily backup', 32));

const checksum = (keys) => createHash('sha256').update(KEY_FIELDS.map((field) => keys[field]).join('\n')).digest('hex');

/** A new key pair for the settings file; nothing in it opens a copy without the password. */
export function newKeys(password) {
  const pair = generateKeyPairSync('x25519');
  const publicKey = pair.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  const salt = randomBytes(16);
  const privateBytes = pair.privateKey.export({ format: 'der', type: 'pkcs8' });
  const lockedPrivateKey = seal(passwordKey(password, salt), privateBytes, Buffer.from(publicKey)).toString('base64');
  const keys = { publicKey, salt: salt.toString('base64'), lockedPrivateKey };
  return { ...keys, checksum: checksum(keys) };
}

/** True when the keys are the ones setup wrote. A damaged set would lock copies that no password opens. */
export const keysWhole = (keys) => KEY_FIELDS.every((field) => typeof keys?.[field] === 'string') && keys.checksum === checksum(keys);

/** Locks bytes. `fileKey` opens this one file, so the run can prove the copy without the password; never save it. */
export function lock(bytes, keys) {
  const once = generateKeyPairSync('x25519');
  const onceKey = once.publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
  const fileKey = fileKeyFrom(once.privateKey, publicFrom(keys.publicKey), onceKey);
  const { publicKey, salt, lockedPrivateKey } = keys;
  const head = Buffer.concat([MAGIC, Buffer.from(`${JSON.stringify({ publicKey, salt, lockedPrivateKey, onceKey })}\n`)]);
  return { locked: Buffer.concat([head, seal(fileKey, gzipSync(bytes), head)]), fileKey };
}

/** The header, its bytes and the sealed text of a locked copy. */
function parts(locked) {
  const end = locked.indexOf('\n', MAGIC.length);
  if (!locked.subarray(0, MAGIC.length).equals(MAGIC) || end === -1) throw new Error('This file is not a locked Tome backup.');
  return { head: locked.subarray(0, end + 1), header: JSON.parse(locked.subarray(MAGIC.length, end).toString('utf8')), sealed: locked.subarray(end + 1) };
}

/** Opens a locked copy with its own file key. */
export function openWithFileKey(locked, fileKey) {
  const { head, sealed } = parts(locked);
  return gunzipSync(unseal(fileKey, sealed, head));
}

/** Opens a locked copy with the password alone: no settings file, no other computer. */
export function openWithPassword(locked, password) {
  const { header } = parts(locked);
  let privateBytes;
  try {
    privateBytes = unseal(passwordKey(password, Buffer.from(header.salt, 'base64')), Buffer.from(header.lockedPrivateKey, 'base64'), Buffer.from(header.publicKey));
  } catch {
    throw new Error('The password is not the one this copy was locked with, or the file is damaged.');
  }
  const privateKey = createPrivateKey({ key: privateBytes, format: 'der', type: 'pkcs8' });
  try {
    return openWithFileKey(locked, fileKeyFrom(privateKey, publicFrom(header.onceKey), header.onceKey));
  } catch {
    throw new Error('The password is right, but the file is damaged. Use another copy.');
  }
}
