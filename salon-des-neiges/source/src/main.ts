/** Point d'entrée : accueil, chargement, puis boucle du salon. */
import './styles/main.css';
import * as THREE from 'three';
import { UI } from './ui/ui.ts';
import { Store } from './core/store.ts';
import { WishBook } from './core/wishes.ts';
import { Clock } from './core/clock.ts';
import { Salon } from './salon.ts';
import { offline } from './core/install.ts';
import { Stage } from './player/stage.ts';

const ui = new UI(), store = new Store(), wishes = new WishBook(), clock = new Clock();
const canvas = document.querySelector<HTMLCanvasElement>('#scene')!;
const LOST = 'Le salon n’a pas pu se charger. Vérifiez votre connexion, puis réessayez.';

let renderer: THREE.WebGLRenderer | null = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
} catch { /* message affiché plus bas */ }
if (!renderer) ui.fail('Cet appareil ou ce navigateur n’affiche pas la 3D (WebGL 2). Mettez le navigateur à jour, ou essayez depuis un autre appareil.');
else {
  // le chargement commence pendant que le visiteur écrit son prénom
  const salon = new Salon(renderer, ui, store, wishes, clock);
  let entered = false, part = 0;
  salon.onProgress = (p) => { part = Math.max(part, p); if (entered) ui.progress(part); };
  const ready = Promise.all([salon.load(), wishes.open()]);
  ready.catch((e) => { console.error(e); ui.fail(LOST); });
  const stage = new Stage(renderer, salon.dressing, document.querySelector('#stage')!);
  ui.entry(store.data, stage, (name, look) => {
    entered = true;
    store.set({ name, look });
    salon.unlockSound();
    ui.progress(part);
    ready.then(() => salon.enter(look)).then(() => { salon.start(); ui.open(); void offline(); }, (e) => { console.error(e); ui.fail(LOST); });
  });
  if (new URLSearchParams(location.search).get('test') === '1') void import('./ui/test-panel.ts').then((m) => m.testPanel(salon, clock, store, wishes));
}
