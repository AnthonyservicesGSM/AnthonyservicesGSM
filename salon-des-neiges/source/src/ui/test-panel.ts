/** Mode test (?test=1) : fait croire au salon qu'il est une autre date. Rien n'est enregistré. */
import type { Clock } from '../core/clock.ts';
import { parseTarget } from '../core/clock.ts';
import type { Store } from '../core/store.ts';
import type { WishBook } from '../core/wishes.ts';
import type { Salon } from '../salon.ts';
import { el } from './ui.ts';

export function testPanel(salon: Salon, clock: Clock, store: Store, wishes: WishBook) {
  const box = document.querySelector<HTMLElement>('#test')!;
  const target = () => parseTarget(store.data.target);
  const go = (label: string, at: () => number | null) => el('button', { type: 'button', click: () => { const t = at(); if (t === null) clock.reset(); else clock.jumpTo(t); } }, label);
  const DAY = 86_400_000, out = el('output');
  // un appui sur le titre replie le panneau, pour libérer un petit écran
  const list = el('div', {},
    go('1er déc.', () => target() - 31 * DAY + 60_000), go('J-20', () => target() - 20 * DAY), go('J-10', () => target() - 10 * DAY), go('J-1', () => target() - DAY),
    go('−15 s', () => target() - 15_000), go('Après', () => target() + 3_600_000), go('Midi', () => new Date(clock.now()).setHours(12, 0, 0, 0)), go('Soir', () => new Date(clock.now()).setHours(23, 0, 0, 0)), go('Vraie heure', () => null),
    ...([['pick', 'Prendre'], ['put', 'Poser'], ['drink', 'Boire'], ['stroke', 'Caresser']] as const).map(([g, label]) => el('button', { type: 'button', click: () => salon.gesture(g) }, label)));
  box.replaceChildren(el('button', { type: 'button', click: () => { list.hidden = !list.hidden; } }, 'Mode test'), out, list);
  box.hidden = false;
  setInterval(() => { out.textContent = `${new Date(clock.now()).toLocaleString('fr-FR')} · ${salon.fps} i/s · ${salon.level}`; }, 250);
  (window as unknown as Record<string, unknown>).__salon = { salon, clock, store, wishes };
}
