// Enlace de emparejamiento: la forma más fácil de vincular dos móviles.
// El código viaja en la propia URL (?pareja=XXXXX-...) y la app lo rellena sola.
// El código NO se envía al servidor: se queda en el enlace que compartes.

import { normalizeCode, formatCode, CODE_LENGTH } from './crypto.js';

const PARAMS = ['pareja', 'pair', 'code', 'invite'];
const STORAGE_KEY = 'entredos:invite';

/** Saca el código de un texto pegado: vale el código suelto o el enlace completo. */
export function extractCode(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      for (const key of PARAMS) {
        const found = normalizeCode(url.searchParams.get(key) || '');
        if (found.length === CODE_LENGTH) return found;
      }
      const hash = url.hash.replace(/^#/, '');
      const fromHash = new URLSearchParams(hash);
      for (const key of PARAMS) {
        const found = normalizeCode(fromHash.get(key) || '');
        if (found.length === CODE_LENGTH) return found;
      }
    } catch {
      /* no era un enlace válido: probamos como código suelto */
    }
  }
  const normalized = normalizeCode(raw);
  return normalized.length === CODE_LENGTH ? normalized : '';
}

/** Enlace para que la otra persona entre ya vinculada. */
export function buildPairLink(code) {
  const normalized = normalizeCode(code);
  const base = `${window.location.origin}${window.location.pathname || '/'}`;
  const url = new URL(base);
  url.searchParams.set('pareja', normalized);
  return url.toString();
}

/** Lee el código de la URL actual (si venimos de un enlace de invitación). */
export function readPairLink() {
  try {
    const params = new URLSearchParams(window.location.search);
    for (const key of PARAMS) {
      const found = extractCode(params.get(key) || '');
      if (found) return found;
    }
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) {
      const fromHash = new URLSearchParams(hash);
      for (const key of PARAMS) {
        const found = extractCode(fromHash.get(key) || '');
        if (found) return found;
      }
    }
  } catch {
    /* sin URL disponible */
  }
  return '';
}

/** ¿La URL trae un intento de invitación aunque el código no sea válido? */
export function hasInviteParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    for (const key of PARAMS) {
      const value = String(params.get(key) || '').trim();
      if (value) return true;
    }
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) {
      const fromHash = new URLSearchParams(hash);
      for (const key of PARAMS) {
        if (String(fromHash.get(key) || '').trim()) return true;
      }
    }
  } catch {
    /* sin URL disponible */
  }
  return false;
}

/** Quita el código de la barra de direcciones (ya lo tenemos guardado). */
export function clearPairLink() {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    PARAMS.forEach((key) => {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    });
    if (changed) window.history.replaceState({}, '', url.toString());
  } catch {
    /* nada que limpiar */
  }
}

export function rememberInvite(code) {
  try {
    if (code) sessionStorage.setItem(STORAGE_KEY, code);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* modo privado sin sessionStorage */
  }
}

export function rememberedInvite() {
  try {
    return extractCode(sessionStorage.getItem(STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function inviteMessage(code) {
  return `Únete a nuestro espacio de EntreDos 💞 Abre este enlace y ya estaremos vinculados:\n${buildPairLink(code)}`;
}

/** Comparte el enlace: hoja nativa del móvil y, si no hay, copia al portapapeles. */
export async function shareInvite(code) {
  const url = buildPairLink(code);
  const text = inviteMessage(code);
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: 'EntreDos · únete a nuestro espacio', text: 'Únete a nuestro espacio de EntreDos 💞', url });
      return 'shared';
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** Copia solo el enlace (o el texto completo si el navegador lo prefiere). */
export async function copyInvite(code) {
  const url = buildPairLink(code);
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function whatsappInviteUrl(code) {
  return `https://wa.me/?text=${encodeURIComponent(inviteMessage(code))}`;
}

/** Mensaje para pedirle el código a la pareja cuando aún no lo tienes. */
export function whatsappAskUrl(partnerName) {
  const who = String(partnerName || '').trim();
  const text = `Hola${who ? ` ${who}` : ''} 💞 ¿me pasas nuestro código de EntreDos o me mandas el enlace de invitación? Lo tienes en Ajustes → Código y enlace para invitar.`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Último código usado en este dispositivo. No se borra al emparejar: sirve
 * para devolverte a tu espacio si el servidor pierde los datos (por ejemplo
 * tras publicar una actualización).
 */
const LAST_KEY = 'entredos:last';

export function rememberLastCode(code) {
  try {
    const normalized = normalizeCode(code);
    if (normalized) localStorage.setItem(LAST_KEY, normalized);
  } catch {
    /* sin almacenamiento */
  }
}

export function lastCode() {
  try {
    return extractCode(localStorage.getItem(LAST_KEY) || '');
  } catch {
    return '';
  }
}

/** Olvida todos los códigos de este dispositivo (para empezar de cero). */
export function forgetCodes() {
  try {
    localStorage.removeItem(LAST_KEY);
    Object.keys(localStorage)
      .filter((key) => key.startsWith('entredos.code.'))
      .forEach((key) => localStorage.removeItem(key));
  } catch {
    /* sin almacenamiento */
  }
  rememberInvite('');
}

export { formatCode };
