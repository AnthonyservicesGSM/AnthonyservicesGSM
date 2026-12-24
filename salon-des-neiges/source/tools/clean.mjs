/** Avant une nouvelle construction : enlève l'ancien code publié. */
import { rmSync } from 'node:fs';
rmSync(new URL('../../app', import.meta.url), { recursive: true, force: true });
