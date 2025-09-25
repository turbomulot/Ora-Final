// friendCode.js content here
// friendCode.js - code-ami Base32 Crockford + checksum Luhn mod 32
const CROCK = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // sans I L O U
const CROCK_MAP = Object.fromEntries(CROCK.split('').map((c,i)=>[c,i]));

const NORMALIZE = (s) => s
  .toUpperCase()
  .replace(/[\s\-]/g, '')
  .replace(/[IL]/g, '1')
  .replace(/[OU]/g, '0');

function b32encode(bytes) {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) {
      out += CROCK[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += CROCK[(value << (5 - bits)) & 31];
  return out;
}

function b32val(ch) {
  const v = CROCK_MAP[ch];
  if (v === undefined) throw new Error('bad base32 char');
  return v;
}

// Luhn mod N (N=32)
function luhnModN(digits) {
  let factor = 2, sum = 0, n = 32;
  for (let i = digits.length - 1; i >= 0; i--) {
    let addend = factor * digits[i];
    factor = (factor === 2) ? 1 : 2;
    addend = Math.floor(addend / n) + (addend % n);
    sum += addend;
  }
  return (n - (sum % n)) % n;
}

export async function publicKeyToFriendCode(publicKeyArmored) {
  const enc = new TextEncoder();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(publicKeyArmored)));
  const core = b32encode(hash.slice(0, 10)).slice(0, 15);
  const digits = core.split('').map(c => b32val(c));
  const check = CROCK[luhnModN(digits)];
  return `ORA-${core.slice(0,5)}-${core.slice(5,10)}-${core.slice(10,15)}-${check}`;
}

export function validateFriendCode(code) {
  const m = code.trim().toUpperCase().match(/^ORA-([0-9A-Z]{5})-([0-9A-Z]{5})-([0-9A-Z]{5})-([0-9A-Z])$/);
  if (!m) return { ok: false, reason: 'format' };
  const coreRaw = NORMALIZE(m[1] + m[2] + m[3]);
  const checkChar = NORMALIZE(m[4]);
  try {
    const digits = coreRaw.split('').map(c => b32val(c));
    const expect = luhnModN(digits);
    const got = b32val(checkChar);
    return { ok: expect === got, reason: expect === got ? null : 'checksum', core: coreRaw };
  } catch {
    return { ok: false, reason: 'alphabet' };
  }
}
