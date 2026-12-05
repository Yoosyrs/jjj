// Guarda el código de pareja solo en este dispositivo (nunca en el servidor).
const keyFor = (pairId) => `entredos.code.${pairId}`;

export const secretStore = {
  get(pairId) {
    if (!pairId) return null;
    try {
      return localStorage.getItem(keyFor(pairId));
    } catch {
      return null;
    }
  },
  set(pairId, code) {
    if (!pairId) return;
    try {
      localStorage.setItem(keyFor(pairId), code);
    } catch {
      /* almacenamiento no disponible */
    }
  },
  clear(pairId) {
    if (!pairId) return;
    try {
      localStorage.removeItem(keyFor(pairId));
    } catch {
      /* ignore */
    }
  },
};
