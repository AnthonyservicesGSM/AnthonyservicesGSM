import type { Key } from '../core/proximity.ts';
const svg = (d: string) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const KEYS: Record<Key, string> = {
  cross: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  square: svg('<rect x="5.5" y="5.5" width="13" height="13" rx="1"/>'),
  circle: svg('<circle cx="12" cy="12" r="7"/>'),
  triangle: svg('<path d="M12 5 4.8 18h14.4z"/>'),
};
export const ICONS = {
  gear: svg('<circle cx="12" cy="12" r="3.1"/><path d="M12 3v2.6M12 18.4V21M3 12h2.6M18.4 12H21M5.6 5.6l1.9 1.9M16.5 16.5l1.9 1.9M18.4 5.6l-1.9 1.9M7.5 16.5l-1.9 1.9"/><circle cx="12" cy="12" r="6.4"/>'),
  insta: svg('<rect x="4" y="4" width="16" height="16" rx="4.6"/><circle cx="12" cy="12" r="3.7"/><path d="M16.6 7.4h.01"/>'),
  sound: svg('<path d="M4 9.6v4.8h3.4L12 18.4V5.6L7.4 9.6zM15.4 9a4.2 4.2 0 0 1 0 6M18 6.6a7.6 7.6 0 0 1 0 10.8"/>'),
  mute: svg('<path d="M4 9.6v4.8h3.4L12 18.4V5.6L7.4 9.6zM16 9.8l4.4 4.4M20.4 9.8 16 14.2"/>'),
  pen: svg('<path d="M5 19l.9-3.8L15.6 5.5a1.9 1.9 0 0 1 2.9 2.9L8.8 18.1zM14 7.2l2.8 2.8"/>'),
  send: svg('<path d="M12 19V5.5M6 11.2l6-6 6 6"/>'),
  x: svg('<path d="M7 7l10 10M17 7 7 17"/>'),
  heart: svg('<path d="M12 19.2S4.6 14.9 4.6 9.7A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7.4 1.7c0 5.2-7.4 9.5-7.4 9.5z"/>'),
  talk: svg('<path d="M5 5.5h14v10h-7.5L7.5 19v-3.5H5z"/>'),
  card: svg('<rect x="4" y="6.5" width="16" height="11" rx="2"/><path d="M7.5 10.5h9M7.5 13.5h5"/>'),
  tree: svg('<path d="M12 3.5 7.6 9.4h2L5.8 15h12.4l-3.8-5.6h2zM12 15v5"/>'),
  train: svg('<path d="M4 15.5v-4h7V7h5.5v8.5zM8 11.5V8"/><circle cx="7.5" cy="17.5" r="1.7"/><circle cx="14.5" cy="17.5" r="1.7"/><path d="M16.5 13.5 20 16.5h-3.5"/>'),
  sofa: svg('<path d="M6 11V8.5A2.5 2.5 0 0 1 8.5 6h7A2.5 2.5 0 0 1 18 8.5V11M4 12a1.8 1.8 0 0 1 3.6 0v2h8.8v-2A1.8 1.8 0 0 1 20 12v5.5H4z"/>'),
  fire: svg('<path d="M12 3.5c.6 3 4.9 4.9 4.9 9.8a4.9 4.9 0 0 1-9.8 0c0-2 1-3.200 2-4.100.3 1.300 1 1.800 1.500 1.800C10.200 8 10.700 5.500 12 3.500z"/>'),
  bowl: svg('<path d="M4 12h16l-2.2 6H6.200zM7.500 9.200h.01M12 8h.01M16.500 9.200h.01"/>'),
  snow: svg('<path d="M12 3.500v17M4.600 7.800l14.800 8.500M19.400 7.800 4.600 16.300M9.800 4.900 12 7l2.200-2.100M9.800 19.100 12 17l2.200 2.100"/>'),
  cup: svg('<path d="M5.500 9.500h10.500v6a3.500 3.500 0 0 1-3.500 3.500H9a3.500 3.500 0 0 1-3.500-3.500zM16 11h1.200a2.200 2.200 0 0 1 0 4.400H16M9 4.500v2M12.500 4.500v2"/>'),
  box: svg('<rect x="5" y="4.500" width="14" height="15" rx="1.800"/><path d="M12 4.500v15M9.800 11v2M14.200 11v2"/>'),
  info: svg('<circle cx="12" cy="12" r="8"/><path d="M12 11.200v4.600M12 8.200h.01"/>'),
  warn: svg('<path d="M12 4.500 3.800 19h16.400zM12 10v4.400M12 16.800h.01"/>'),
  check: svg('<path d="M5 12.500l4.600 4.600L19 7.500"/>'),
  clock: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7.6V12l2.8 2"/>'),
};
