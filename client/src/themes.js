// Temas de color de la app. Cada tema define variables CSS que se aplican en <html>.
export const THEMES = [
  {
    id: 'rosa',
    name: 'Rosa eterna',
    emoji: '🌹',
    vars: {
      '--bg': '#190812',
      '--bg-2': '#3a1229',
      '--accent': '#ff5f9e',
      '--accent-2': '#ffb26b',
      '--glow': 'rgba(255, 95, 158, 0.45)',
    },
  },
  {
    id: 'medianoche',
    name: 'Medianoche',
    emoji: '🌙',
    vars: {
      '--bg': '#080d1c',
      '--bg-2': '#16224a',
      '--accent': '#7aa2ff',
      '--accent-2': '#c08bff',
      '--glow': 'rgba(122, 162, 255, 0.42)',
    },
  },
  {
    id: 'amanecer',
    name: 'Amanecer',
    emoji: '🌅',
    vars: {
      '--bg': '#1d0d0a',
      '--bg-2': '#48201a',
      '--accent': '#ff7a59',
      '--accent-2': '#ffd08a',
      '--glow': 'rgba(255, 122, 89, 0.42)',
    },
  },
  {
    id: 'bosque',
    name: 'Bosque',
    emoji: '🌿',
    vars: {
      '--bg': '#06150e',
      '--bg-2': '#123526',
      '--accent': '#43d9a3',
      '--accent-2': '#c2f07a',
      '--glow': 'rgba(67, 217, 163, 0.38)',
    },
  },
  {
    id: 'oceano',
    name: 'Océano',
    emoji: '🌊',
    vars: {
      '--bg': '#03141c',
      '--bg-2': '#0b3346',
      '--accent': '#38d0e6',
      '--accent-2': '#7ba8ff',
      '--glow': 'rgba(56, 208, 230, 0.38)',
    },
  },
  {
    id: 'lavanda',
    name: 'Lavanda',
    emoji: '💜',
    vars: {
      '--bg': '#120c22',
      '--bg-2': '#2f1c52',
      '--accent': '#b184ff',
      '--accent-2': '#ff9ee0',
      '--glow': 'rgba(177, 132, 255, 0.42)',
    },
  },
  {
    id: 'dorado',
    name: 'Dorado',
    emoji: '✨',
    vars: {
      '--bg': '#171004',
      '--bg-2': '#3a2a0c',
      '--accent': '#ffc44d',
      '--accent-2': '#ff8f5a',
      '--glow': 'rgba(255, 196, 77, 0.38)',
    },
  },
  {
    id: 'cereza',
    name: 'Cereza',
    emoji: '🍒',
    vars: {
      '--bg': '#1a060f',
      '--bg-2': '#43101f',
      '--accent': '#ff3d6e',
      '--accent-2': '#ff9ec4',
      '--glow': 'rgba(255, 61, 110, 0.42)',
    },
  },
];

export const DEFAULT_THEME = 'rosa';

export const themeById = (id) => THEMES.find((theme) => theme.id === id) || THEMES[0];

export function applyTheme(id, root = document.documentElement) {
  const theme = themeById(id);
  Object.entries(theme.vars).forEach(([name, value]) => root.style.setProperty(name, value));
  root.dataset.theme = theme.id;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.vars['--bg']);
  return theme;
}

export function applyWallpaper(url, root = document.documentElement) {
  if (url) {
    root.style.setProperty('--wallpaper', `url("${url}")`);
    root.dataset.wallpaper = 'on';
  } else {
    root.style.removeProperty('--wallpaper');
    delete root.dataset.wallpaper;
  }
}
