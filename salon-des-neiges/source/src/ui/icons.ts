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
  clock: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7.6V12l2.8 2"/>'),
};
