// Fondo de pantalla personalizado: se guarda solo en este dispositivo.
const keyFor = (userId) => `entredos.wallpaper.${userId}`;

export const wallpaperStore = {
  get(userId) {
    if (!userId) return null;
    try {
      return localStorage.getItem(keyFor(userId));
    } catch {
      return null;
    }
  },
  set(userId, dataUrl) {
    if (!userId) return false;
    try {
      localStorage.setItem(keyFor(userId), dataUrl);
      return true;
    } catch {
      return false;
    }
  },
  clear(userId) {
    if (!userId) return;
    try {
      localStorage.removeItem(keyFor(userId));
    } catch {
      /* almacenamiento no disponible */
    }
  },
};

// Reduce la foto antes de guardarla para que quepa en el almacenamiento del navegador.
export async function compressImage(file, maxSide = 1500, quality = 0.82) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Elige una imagen (JPG, PNG o WebP).');
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL('image/jpeg', quality);
}
