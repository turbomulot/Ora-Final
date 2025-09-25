// authService.js content here
// authService.js - derive key via PBKDF2 and AES-GCM encrypt/decrypt
export async function deriveKeyFromPassword(password, saltBase64 = null, iterations = 200000) {
  const enc = new TextEncoder();
  const pwKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey', 'deriveBits']
  );
  const salt = saltBase64
    ? Uint8Array.from(atob(saltBase64), c => c.charCodeAt(0))
    : crypto.getRandomValues(new Uint8Array(16));

  const derived = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    pwKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', derived)); // fixed Uint8Array
  const toB64 = (u8) => btoa(String.fromCharCode(...u8));
  return { key: derived, keyRawBase64: toB64(raw), saltBase64: toB64(salt) };
}

export async function encryptWithDerivedKey(derivedKey, dataUint8) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, derivedKey, dataUint8);
  const toB64 = (u8) => btoa(String.fromCharCode(...u8));
  return { iv: toB64(iv), ciphertext: toB64(new Uint8Array(ct)) };
}

export async function decryptWithDerivedKey(derivedKey, ivBase64, ctBase64) {
  const fromB64 = (b64) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const iv = fromB64(ivBase64);
  const ct = fromB64(ctBase64);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, derivedKey, ct);
  return new Uint8Array(pt);
}
