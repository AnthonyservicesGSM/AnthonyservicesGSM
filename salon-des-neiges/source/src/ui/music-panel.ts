/** Panneau « Mes musiques ». */
import { ACCEPT, type Jukebox } from '../music/jukebox.ts';
import { ICONS } from './icons.ts';
import { el, type UI } from './ui.ts';

const svg = (h: string) => { const t = document.createElement('template'); t.innerHTML = h; return t.content.firstElementChild!; };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function musicPanel(ui: UI, j: Jukebox, volume: () => number, setVolume: (v: number) => void, back: () => void) {
  const body = el('div', { class: 'music' }), file = el('input', { type: 'file', accept: ACCEPT, multiple: true, hidden: true });
  let busy = false;
  const add = el('button', { type: 'button', class: 'main', click: () => file.click() }, svg(ICONS.plus), 'Ajouter des musiques');
  file.addEventListener('change', () => { const l = [...(file.files ?? [])]; file.value = ''; if (!l.length || busy) return; busy = true; draw(); void j.add(l).then((t) => { busy = false; draw(); ui.toast(t, /illisible|pleine/i.test(t) ? 'warn' : 'note'); if (!j.playing && j.index < 0 && j.tracks.length) void j.play(0); }); });
  const bar = el('input', { type: 'range', min: 0, max: 1, step: 0.001, value: 0, 'aria-label': 'Position dans le morceau', input: () => j.seek(Number(bar.value)) }), time = el('small', {});
  const b = (label: string, i: string, run: () => void, on?: boolean, main = false) => el('button', { type: 'button', class: main ? 'go' : '', 'aria-label': label, title: label, ...(on === undefined ? {} : { 'aria-pressed': String(on) }), click: run }, svg(i));
  const draw = () => {
    const c = j.current, vol = el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: volume(), 'aria-label': 'Volume de la musique', input: (e) => setVolume(Number((e.target as HTMLInputElement).value)) });
    add.toggleAttribute('disabled', busy); add.lastChild!.textContent = busy ? 'Je lis les fichiers…' : 'Ajouter des musiques';
    body.replaceChildren(
      ...(c ? [el('p', { class: 'now' }, c.name), el('div', { class: 'time' }, bar, time)] : []),
      ...(j.tracks.length ? [el('div', { class: 'deck' }, b('Au hasard', ICONS.shuffle, () => { j.shuffle = !j.shuffle; draw(); }, j.shuffle), b('Morceau précédent', ICONS.prev, () => j.step(-1)), b(j.playing ? 'Pause' : 'Lecture', j.playing ? ICONS.pause : ICONS.play, () => j.toggle(), undefined, true), b('Morceau suivant', ICONS.next, () => j.step(1)),
        b(j.repeat === 'une' ? 'Répéter ce morceau' : j.repeat === 'tout' ? 'Répéter la liste' : 'Sans répétition', j.repeat === 'une' ? ICONS.once : ICONS.repeat, () => { j.repeat = j.repeat === 'tout' ? 'une' : j.repeat === 'une' ? 'non' : 'tout'; draw(); }, j.repeat !== 'non')), el('label', { class: 'field vol' }, svg(ICONS.sound), vol)] : []),
      add, file, el('p', { class: 'muted' }, 'Tes musiques restent sur ton appareil.'),
      ...(j.tracks.length ? [el('ul', { class: 'tracks' }, ...j.tracks.map((t, i) => el('li', { class: i === j.index ? 'on' : '' }, el('button', { type: 'button', click: () => void j.play(i) }, t.name), b(`Supprimer ${t.name}`, ICONS.x, () => void j.remove(t.id)))))] : []));
  };
  j.onChange = () => { if (ui.shown === '!music') draw(); };
  draw();
  ui.sheet('!music', 'Mes musiques', [body], back);
  const tick = setInterval(() => { if (ui.shown !== '!music') { clearInterval(tick); return; } const { at, of } = j.time; if (document.activeElement !== bar || j.playing) bar.value = String(of ? at / of : 0); time.textContent = `${clock(at)} / ${clock(of)}`; }, 400);
}
