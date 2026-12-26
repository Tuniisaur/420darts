// Pure helpers for per-room PIN protection (stored only as a salted SHA-256 hash).

export function normalizePin(value) {
  return String(value ?? '').replace(/\D+/g, '').slice(0, 6);
}

export function isValidPin(pin) {
  return /^\d{4,6}$/.test(normalizePin(pin));
}

export async function hashPin(roomId, pin) {
  const clean = normalizePin(pin);
  if (!isValidPin(clean)) throw new Error('Il PIN deve avere tra 4 e 6 cifre.');
  const payload = `420darts:${roomId || 'default'}:${clean}`;
  const encoded = new TextEncoder().encode(payload);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyPin(roomId, pin, storedHash) {
  if (!storedHash) return true;
  const clean = normalizePin(pin);
  if (!isValidPin(clean)) return false;
  const candidate = await hashPin(roomId, clean);
  return candidate === storedHash;
}
