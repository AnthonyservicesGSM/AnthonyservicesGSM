/** Mode test (?test=1) : fait croire au salon qu'il est une autre date. Rien n'est enregistré. */
import { BRAIN_URL } from '../cat/ai.ts';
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
  // l'IA du chat : ce que le programme Cloudflare a répondu, mot pour mot
  const mind = salon.mind, state = el('pre', { id: 'test-ia' });
  const ask = el('button', { type: 'button', click: async () => { ask.disabled = true; await mind.probe('Bonjour, tu vas bien ?', store.data.cat.name, []); ask.disabled = false; } }, 'Tester l’IA');
  const tell = () => {
    const r = mind.last;
    if (!r) return 'IA : aucun message envoyé';
    if (r.called && !r.ms && !r.error && r.http === undefined) return 'IA : j’attends la réponse…';
    return [`IA : ${r.source === 'ia' && r.called ? 'elle répond' : 'elle ne répond pas'} (${new Date(r.at).toLocaleTimeString('fr-FR')})`, `appel : ${r.called ? `envoyé, ${(r.ms / 1000).toFixed(1)} s` : `pas envoyé (${r.pause})`}`, !r.called && 'dernier essai réel :', `HTTP : ${r.http ?? 'aucune réponse'}`, `source : ${r.source ?? '—'}`, `raison : ${r.raison ?? '—'}`, r.detail && `détail : ${r.detail}`, r.error && `erreur : ${r.error}`, r.text && `texte : ${r.text}`].filter(Boolean).join('\n');
  };
  list.append(ask, el('small', {}, new URL(BRAIN_URL).host), state);
  box.replaceChildren(el('button', { type: 'button', click: () => { list.hidden = !list.hidden; } }, 'Mode test'), out, list);
  box.hidden = false;
  setInterval(() => {
    const s = tell(); if (state.textContent !== s) state.textContent = s;
    out.textContent = `${new Date(clock.now()).toLocaleString('fr-FR')} · ${salon.fps} i/s · ${salon.level}`; }, 250);
  (window as unknown as Record<string, unknown>).__salon = { salon, clock, store, wishes };
}
