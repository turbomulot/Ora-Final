// lib/kdfStore.js
const KDF_KEY = 'ora.kdf.v1';

export async function getKdf() {
  const raw = localStorage.getItem(KDF_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function saveKdf({ saltBase64, iterations = 200000 }) {
  localStorage.setItem(KDF_KEY, JSON.stringify({ saltBase64, iterations }));
}