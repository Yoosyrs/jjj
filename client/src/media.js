// Fotos: se reducen en el dispositivo antes de cifrarlas.
// Nunca se sube el archivo original: el servidor solo recibe texto cifrado.

export const FRAMES = [
  { id: 'ninguno', name: 'Sin marco', emoji: '⬜' },
  { id: 'amor', name: 'Amor', emoji: '💗' },
  { id: 'polaroid', name: 'Polaroid', emoji: '📷' },
  { id: 'neon', name: 'Neón', emoji: '🌈' },
  { id: 'dorado', name: 'Dorado', emoji: '🏆' },
  { id: 'flores', name: 'Flores', emoji: '🌸' },
  { id: 'cine', name: 'Cine', emoji: '🎬' },
  { id: 'corazon', name: 'Corazón', emoji: '❤️' },
];

export const frameName = (id) => FRAMES.find((frame) => frame.id === id)?.name || 'Sin marco';

export const frameClass = (id) => `frame frame--${FRAMES.some((f) => f.id === id) ? id : 'ninguno'}`;

/** Lee una imagen del dispositivo y la devuelve como JPEG reducido (data URL). */
export function fileToDataUrl(file, { max = 1280, quality = 0.82 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No has elegido ninguna foto.'));
      return;
    }
    if (!/^image\//.test(file.type)) {
      reject(new Error('Ese archivo no es una imagen.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la foto.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('No se pudo abrir la foto.'));
      image.onload = () => {
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
