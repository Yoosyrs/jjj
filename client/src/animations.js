// Animaciones personalizables del chat y de las pantallas.

export const ANIMS = [
  { id: 'suave', name: 'Suave', emoji: '🌙', hint: 'Entradas discretas' },
  { id: 'corazones', name: 'Corazones', emoji: '💗', hint: 'Corazones flotando' },
  { id: 'brillo', name: 'Brillo', emoji: '✨', hint: 'Destellos al aparecer' },
  { id: 'confeti', name: 'Confeti', emoji: '🎉', hint: 'Fiesta en cada mensaje' },
  { id: 'onda', name: 'Onda', emoji: '🌊', hint: 'Burbujas que rebotan' },
  { id: 'ninguna', name: 'Sin animación', emoji: '🚫', hint: 'Más tranquilo y ligero' },
];

export const DEFAULT_ANIM = 'suave';

export const animById = (id) => ANIMS.find((item) => item.id === id) || ANIMS[0];

export const animClass = (id) => `anim anim--${animById(id).id}`;

export const animEmoji = (id) =>
  ({ corazones: '💗', brillo: '✨', confeti: '🎉', onda: '🫧', suave: '🌙', ninguna: '' })[animById(id).id] || '';
