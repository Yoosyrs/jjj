// Cifrado de extremo a extremo en el navegador.
// La clave nunca se envía al servidor: se deriva del código de pareja con PBKDF2
// y se usa para cifrar con AES-GCM. El servidor solo recibe el hash del código
// (para poder emparejar) y el texto cifrado (iv + ct).

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PBKDF2_ITERATIONS = 150000;
const keyCache = new Map();

function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Genera un código de pareja aleatorio (base32, 125 bits) con formato XXXXX-XXXXX-XXXXX-XXXXX-XXXXX */
export function generateCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  // 25 caracteres = 5 grupos de 5, fáciles de dictar por teléfono.
  return out.slice(0, 25).match(/.{5}/g).join('-');
}

/** Longitud del código sin guiones (5 grupos de 5). */
export const CODE_LENGTH = 25;

/** Deja solo los caracteres significativos del código (mayúsculas y base32). */
export function normalizeCode(input) {
  return String(input || '')
    .toUpperCase()
    .replace(/[^A-Z2-7]/g, '');
}

/** Presenta el código con guiones para que sea fácil de dictar. */
export function formatCode(input) {
  const normalized = normalizeCode(input);
  return normalized.match(/.{1,5}/g)?.join('-') ?? '';
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(text)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function deriveKey(code, pairId) {
  const normalized = normalizeCode(code);
  const cacheKey = `${pairId}:${normalized}`;
  if (keyCache.has(cacheKey)) return keyCache.get(cacheKey);

  const material = await crypto.subtle.importKey('raw', encoder.encode(normalized), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: encoder.encode(`entredos:${pairId}`),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  keyCache.set(cacheKey, key);
  return key;
}

export async function encryptText(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(String(text)));
  return { iv: toBase64(iv), ct: toBase64(new Uint8Array(cipher)) };
}

/** Devuelve null si el mensaje no se puede descifrar (código distinto o dañado). */
export async function decryptText(key, iv, ct) {
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, key, fromBase64(ct));
    return decoder.decode(plain);
  } catch {
    return null;
  }
}

export function cryptoAvailable() {
  return typeof crypto !== 'undefined' && !!crypto.subtle;
}
