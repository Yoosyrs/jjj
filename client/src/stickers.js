// Stickers personalizados: se crean en el teléfono y viajan cifrados como un mensaje más.
export const STICKER_PREFIX = '::sticker::';

const MAX = 60;

export const STICKER_COLORS = ['#ffd9e6', '#ffe8c2', '#d7f0ff', '#e6ddff', '#d8f7e6', '#ffe3d1'];

export const STICKER_EMOJI = ['💞', '😘', '🥰', '🥺', '😂', '🤗', '😴', '🍫', '🌙', '🐻', '🌸', '☕', '🎁', '💐', '🥳'];

function key(userId) {
  return `entredos:stickers:${userId || 'anon'}`;
}

function valid(sticker) {
  return Boolean(sticker && typeof sticker === 'object' && typeof sticker.emoji === 'string' && sticker.emoji.trim());
}

function persist(userId, list) {
  try {
    window.localStorage.setItem(key(userId), JSON.stringify(list.slice(0, MAX)));
  } catch {
    /* almacenamiento no disponible: seguimos solo en memoria */
  }
}

export function listStickers(userId) {
  try {
    const raw = window.localStorage.getItem(key(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(valid) : [];
  } catch {
    return [];
  }
}

export function addSticker(userId, { emoji, label, color }) {
  const clean = String(emoji || '').trim().slice(0, 8);
  if (!clean) return listStickers(userId);
  const item = {
    id: `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    emoji: clean,
    label: String(label || '').trim().slice(0, 24),
    color: STICKER_COLORS.includes(color) ? color : STICKER_COLORS[0],
    createdAt: new Date().toISOString(),
  };
  const list = [item, ...listStickers(userId).filter((saved) => saved.emoji !== item.emoji || saved.label !== item.label)];
  persist(userId, list);
  return list.slice(0, MAX);
}

export function removeSticker(userId, id) {
  const list = listStickers(userId).filter((sticker) => sticker.id !== id);
  persist(userId, list);
  return list;
}

export function encodeSticker(sticker) {
  return (
    STICKER_PREFIX +
    JSON.stringify({
      s: String(sticker?.emoji || '').slice(0, 8),
      t: String(sticker?.label || '').slice(0, 24),
      c: STICKER_COLORS.includes(sticker?.color) ? sticker.color : '',
    })
  );
}

export function parseSticker(text) {
  if (typeof text !== 'string' || !text.startsWith(STICKER_PREFIX)) return null;
  try {
    const parsed = JSON.parse(text.slice(STICKER_PREFIX.length));
    const emoji = String(parsed?.s || '').trim().slice(0, 8);
    if (!emoji) return null;
    return {
      emoji,
      label: String(parsed?.t || '').trim().slice(0, 24),
      color: STICKER_COLORS.includes(parsed?.c) ? parsed.c : '',
    };
  } catch {
    return null;
  }
}
