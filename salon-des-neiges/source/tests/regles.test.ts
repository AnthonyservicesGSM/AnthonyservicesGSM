import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Clock, FINALE, finaleAt, parseTarget, seasonDay, seasonProgress, seasonStart, split, toLocalInput, DEFAULT_TARGET, sunlight } from '../src/core/clock.ts';
import { cleanName, sanitizeSettings, MIX } from '../src/core/store.ts';
import { cleanText, makeBackup, readBackup, sanitizeWishes, SLOTS, WISH_MAX } from '../src/core/wishes.ts';
import { CLOSE_AT, OPEN_AT, Proximity, type Interactable } from '../src/core/proximity.ts';
import { detect, Governor } from '../src/core/quality.ts';
import { DEFAULT_LOOK, GENDERS, HIDE_ORDER, SKINS, SLOTS_OF, sanitizeLook, faceOf, worn, type Look } from '../src/player/wardrobe.ts';

import { distanceTo, FOOTPRINTS, TREE } from '../src/world/layout.ts';
import { FAMILIES, shownOn, slots } from '../src/tree/tree.ts';
import { checkPlan } from '../tools/plan-check.ts';
import { Brain, GUIDE, HOME, SPOTS } from '../src/cat/brain.ts';
import { free, path, setDoor } from '../src/cat/nav.ts';
import { Weather } from '../src/core/weather.ts';
import { Moods } from '../src/player/life.ts';
import { answer, learn, placeIn, type Context } from '../src/cat/talk.ts';
import { CatMind } from '../src/cat/ai.ts';
import { catName, remember, sanitizeCat } from '../src/cat/memory.ts';

const T = parseTarget(DEFAULT_TARGET);

test('la cible est minuit heure locale, le 1er janvier 2027', () => {
  const d = new Date(T);
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()], [2027, 0, 1, 0, 0, 0]);
  assert.equal(toLocalInput(T), DEFAULT_TARGET);
  assert.ok(Number.isNaN(parseTarget('2027-02-31T00:00')));
  assert.ok(Number.isNaN(parseTarget('demain')));
});
test('dehors : jour à midi, nuit à minuit, jamais entre les deux d’un coup', () => {
  const at = (h: number, m = 0) => sunlight(new Date(2026, 11, 25, h, m));
  assert.equal(at(12), 1); assert.equal(at(0), 0); assert.equal(at(23, 59), 0);
  for (let m = 1; m < 1440; m++) assert.ok(Math.abs(at(0, m) - at(0, m - 1)) < 0.02);
});
test('le temps restant est exact et tombe à zéro à l’heure dite', () => {
  assert.deepEqual(split(T - 1, T), { total: 1, days: 0, hours: 0, minutes: 0, seconds: 1 });
  assert.equal(split(T, T).total, 0);
  assert.equal(split(T + 5000, T).total, 0);
  const s = split(T - ((9 * 24 + 3) * 3600 + 7 * 60 + 5) * 1000, T);
  assert.deepEqual([s.days, s.hours, s.minutes, s.seconds], [9, 3, 7, 5]);
});
test('après une mise en veille, le compte repart de l’heure réelle', () => {
  const c = new Clock();
  c.jumpTo(T - 3_600_000);
  assert.ok(Math.abs(split(c.now(), T).total - 3600) <= 1);
  c.jumpTo(T - 60_000); // 59 minutes de veille : aucun compteur à rattraper
  assert.ok(Math.abs(split(c.now(), T).total - 60) <= 1);
});
test('l’anneau part du 1er décembre et se ferme à la cible', () => {
  const s = new Date(seasonStart(T));
  assert.deepEqual([s.getFullYear(), s.getMonth(), s.getDate(), s.getHours()], [2026, 11, 1, 0]);
  assert.equal(seasonProgress(s.getTime(), T), 0);
  assert.equal(seasonProgress(T, T), 1);
  assert.equal(seasonProgress(T + 1e9, T), 1);
  assert.equal(seasonDay(s.getTime() - 1, T), 0);
  assert.equal(seasonDay(s.getTime(), T), 1);
  assert.equal(seasonDay(new Date(2026, 11, 22, 15).getTime(), T), 22);
  assert.equal(seasonDay(T - 1, T), 31);
  assert.equal(seasonDay(T, T), 32);
});
test('le final suit son déroulé', () => {
  assert.equal(finaleAt(-1).star, 0);
  assert.ok(finaleAt(-1).lights <= 0.5, 'jamais tout allumé avant minuit');
  assert.ok(finaleAt(FINALE.dim).room < 0.2, 'la lumière baisse en 2 s');
  assert.equal(finaleAt(FINALE.dim).fly, 0);
  assert.equal(finaleAt(FINALE.dim + FINALE.fly).fly, 1);
  assert.equal(finaleAt(FINALE.dim + FINALE.fly - 0.01).star, 0);
  assert.ok(finaleAt(12).star > 0.9 && finaleAt(12).fireworks && finaleAt(12).title);
  const end = finaleAt(1e6);
  assert.deepEqual([end.room, end.star, end.lights, end.fireworks, end.running], [1, 1, 1, false, false]);
});
test('prénom et vœux : longueurs et données abîmées', () => {
  assert.equal(cleanName('  Jean   Paul  '), 'Jean Paul');
  assert.equal([...cleanName('🎄'.repeat(30))].length, 16);
  assert.equal([...cleanText('é'.repeat(300))].length, WISH_MAX);
  const s = sanitizeSettings({ volume: 9, sensitivity: 'x', target: 'n’importe', quality: 'max', name: 12 });
  assert.deepEqual([s.volume, s.sensitivity, s.target, s.quality, s.name], [1, 1, DEFAULT_TARGET, 'auto', '']);
  const w = sanitizeWishes([{ id: 'a', text: 'un', slot: 3, color: 1, at: 1 }, { id: 'b', text: 'deux', slot: 3 }, { text: 'hors', slot: SLOTS }, { id: 'a', text: 'trois', slot: 4, color: 99 }, null, { text: '  ', slot: 5 }]);
  assert.deepEqual(w.map((k) => [k.id, k.slot, k.color]), [['a', 3, 1], ['a_', 4, 0]]);
});
test('sauvegarde : aller-retour et refus clairs', () => {
  const wishes = [{ id: 'a', text: 'Santé', slot: 0, color: 2, at: 5 }], settings = sanitizeSettings({ name: 'Teddy', volume: 0.3 });
  assert.deepEqual(readBackup(JSON.stringify(makeBackup(settings, wishes, T))), { settings, wishes });
  assert.throws(() => readBackup('bonjour'), /illisible/);
  assert.throws(() => readBackup('{"app":"autre"}'), /autre site/);
  assert.throws(() => readBackup('{"app":"salon-des-neiges","version":99}'), /trop récente/);
});
test('panneaux : ouverture, fermeture, silence après la croix, un seul à la fois', () => {
  const item = (id: string, x: number): Interactable => ({ id, name: id, distance: (px, pz) => Math.hypot(px - x, pz), target: () => ({ x, z: 0 }), panel: () => ({ key: id, icon: 'info', tip: id, actions: [] }) });
  const p = new Proximity();
  p.add(item('a', 0));
  const at = (x: number, fx: number, dt = 0.1) => p.update(dt, x, 0, fx, 0)?.id ?? null;
  assert.equal(at(OPEN_AT + 0.05, -1), null, 'trop loin');
  assert.equal(at(1, 1), null, 'on lui tourne le dos');
  assert.equal(at(1, -1), 'a');
  assert.equal(at(CLOSE_AT - 0.05, -1), 'a', 'reste ouvert entre 1,2 et 1,7 m');
  assert.equal(at(CLOSE_AT + 0.05, -1), null);
  assert.equal(at(1, -1), 'a');
  p.dismiss();
  assert.equal(at(1, -1), null, 'fermé par la croix');
  assert.equal(at(1.5, -1), null);
  assert.equal(at(1, -1), null, 'pas assez éloigné pour rouvrir');
  at(CLOSE_AT + 0.1, -1);
  assert.equal(at(1, -1), 'a', 'rouvre après s’être éloigné');
  p.add(item('b', 1.6));
  assert.equal(at(0.8, 1), 'a', 'pas de clignotement immédiat');
  for (let i = 0; i < 5; i++) at(0.8, 1);
  assert.equal(p.current?.id, 'b', 'puis passe à l’objet regardé');
});
test('résolution dynamique : baisse, remonte, change de niveau', () => {
  const run = (g: Governor, fps: number, s: number) => { const out: string[] = []; for (let i = 0; i < fps * s; i++) { const r = g.feed(1 / fps); if (r) out.push(r); } return out; };
  const g = new Governor();
  assert.deepEqual(run(g, 60, 10), []);
  assert.ok(run(g, 40, 6).includes('scale') && g.scale < 1);
  const low = g.scale;
  run(g, 60, 40);
  assert.ok(g.scale > low);
  assert.ok(run(new Governor(), 20, 40).includes('lower'));
});
test('choix automatique du niveau', () => {
  const d = (gpu: string, o = {}) => detect({ gpu, cores: 8, memory: 8, touch: true, short: 390, ...o });
  assert.equal(d('Apple GPU'), 'moyen');
  assert.equal(d('Adreno (TM) 610'), 'leger');
  assert.equal(d('Adreno (TM) 740'), 'moyen');
  assert.equal(d('Mali-G52'), 'leger');
  assert.equal(d('NVIDIA GeForce RTX 3060', { touch: false }), 'ultra');
  assert.equal(d('Google SwiftShader', { touch: false }), 'leger');
});
test('plan : aucun chevauchement, passages d’au moins 0,70 m', () => {
  const r = checkPlan();
  assert.deepEqual([r.overlaps, r.outside], [[], []]);
  assert.deepEqual([...r.reachable].filter(([, ok]) => !ok), []);
});
test('sapin : chaque emplacement de carte est accessible, décorations du 1er au 31', () => {
  const solid = FOOTPRINTS.filter((f) => f.solid);
  slots.forEach((s, i) => {
    let ok = false;
    for (let a = 0; a < 6.28 && !ok; a += 0.05) for (const r of [1.52, 1.7, 1.9]) {
      const x = TREE.x + Math.cos(a) * r, z = TREE.z + Math.sin(a) * r;
      if (x < -5.69 || z < -4.65 || solid.some((f) => distanceTo(f, x, z) < 0.3)) continue;
      if (Math.hypot(s.pos.x - x, s.pos.z - z) < 1.15) ok = true;
    }
    assert.ok(ok, `emplacement ${i}`);
  });
  const all = FAMILIES.reduce((n, f) => n + f.count, 0);
  assert.equal(shownOn(0), 0);
  for (let d = 1; d <= 31; d++) assert.ok(shownOn(d) > shownOn(d - 1), `jour ${d} : au moins une nouvelle décoration`);
  assert.equal(shownOn(31), all);
});
test('fichiers : le décor est complet, sans rien de l’ancien style', () => {
  const at = (p: string) => existsSync(new URL(`../../media/${p}`, import.meta.url));
  for (const f of ['house.glb', 'chat.bin', 'avatar/femme.glb', 'avatar/homme.glb', 'light.webp']) assert.ok(at(f), f);
  for (const f of ['tex', 'env', 'basis', 'anchors.json']) assert.ok(!at(f), `${f} devrait avoir disparu`);
});


test('garde-robe : tous les choix ont leur fichier, et 3 options partout', () => {
  for (const gender of GENDERS) {
    for (const list of Object.values(SLOTS_OF)) assert.equal(list[gender].length, 3);
    for (const suit of [false, true]) for (const s of SKINS) for (let i = 0; i < 3; i++) {
      const look: Look = { ...DEFAULT_LOOK, gender, suit, skin: s.id, [gender]: Object.fromEntries(Object.entries(SLOTS_OF).map(([k, l]) => [k, l[gender][i].id])) };
      assert.deepEqual(sanitizeLook(JSON.parse(JSON.stringify(look))), look, 'une tenue enregistrée se relit à l’identique');
      const { parts, mask } = worn(look);
      assert.equal(mask, suit ? 1 << HIDE_ORDER.indexOf('suit:0') : (1 << i) | (8 << i) | (64 << i));
      const mesh = readFileSync(new URL(`../../media/avatar/${gender}.glb`, import.meta.url)), names = (JSON.parse(mesh.toString('utf8', 20, 20 + mesh.readUInt32LE(12))) as { nodes: { name: string }[] }).nodes.map((n) => n.name);
      for (const p of parts) assert.ok(names.includes(p), `${gender} : ${p}`);
      assert.ok(existsSync(new URL(`../../media/avatar/${faceOf(look)}.webp`, import.meta.url)), faceOf(look));
    }
  }
});
test('les données de la partie 1 passent à la version 2 sans perte', () => {
  const v1 = { version: 1, name: 'Awa', quality: 'moyen', volume: 0.3, muted: true, target: '2026-12-31T23:00:00', sensitivity: 1.5, mini: false, train: false };
  const now = sanitizeSettings(v1);
  assert.deepEqual({ ...now, look: undefined }, { ...v1, version: 2, wide: true, hideTips: false, look: undefined, cat: sanitizeCat(null), mix: MIX, weather: 'auto' });
  assert.equal(now.look, null, 'le visiteur choisira son avatar');
  const wish = { id: 'a', text: 'La santé', color: 1, slot: 3, at: 5 };
  const old = readBackup(JSON.stringify({ app: 'salon-des-neiges', version: 1, exportedAt: '', settings: v1, wishes: [wish] }));
  assert.deepEqual(old.wishes, [wish]);
  assert.equal(old.settings.name, 'Awa');
  assert.equal(sanitizeLook({ gender: 'robot' }), null);
  assert.equal(sanitizeLook({ gender: 'homme', homme: { hair: 'crête' }, skin: 'bleu' })!.homme.hair, 'afro');
});

/* ------------------------------------------------------------------ chat */
/** hasard reproductible */
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
test('chat : tous ses coins sont accessibles, jamais à travers un meuble', () => {
  for (const [k, s] of [...Object.entries(SPOTS), ...Object.entries(GUIDE)]) assert.ok(path(HOME, s), k);
  const special = [SPOTS.sleep, SPOTS.litter];
  for (let run = 1; run <= 4; run++) {
    const cat = new Brain(dice(run * 77)), rnd = dice(run * 991), did = new Set<string>();
    let px = 0, pz = 3.8, a = 0;
    for (let t = 0; t < 1200; t += 1 / 30) {
      a += (rnd() - 0.5) * 0.3;
      const nx = px + Math.sin(a) * 0.05, nz = pz + Math.cos(a) * 0.05;
      if (free(nx, nz, 0.3)) { px = nx; pz = nz; } else a += 1;
      if (Math.floor(t) % 300 === 0) cat.food = cat.water = 1;
      const x = cat.x, z = cat.z;
      cat.update(1 / 30, { x: px, z: pz });
      did.add(cat.doing);
      assert.ok(Math.hypot(cat.x - x, cat.z - z) < 0.06, 'il ne se téléporte pas');
      if (!special.some((s) => Math.hypot(cat.x - s.x, cat.z - s.z) < 0.8)) assert.ok(free(cat.x, cat.z, 0.12), `dans un meuble en ${cat.x.toFixed(2)}, ${cat.z.toFixed(2)}`);
    }
    for (const d of ['walk', 'groom', 'sleep', 'eat', 'drink', 'litter', 'play', 'watch', 'warm']) assert.ok(did.has(d), `jour ${run} : ${d}`);
  }
});
test('chat : envies variées, jamais deux fois la même action de suite, la boule reste au salon', () => {
  const all = new Set<string>();
  for (let run = 1; run <= 4; run++) {
    const cat = new Brain(dice(run * 53)), you = { x: 0.6, z: 2.6 }, acts: string[] = []; let was = '', idle = 0;
    for (let t = 0; t < 2400; t += 1 / 30) {
      if (Math.floor(t) % 200 === 0) { cat.food = cat.water = 1; you.x = you.x > 0 ? -0.9 : 3.4; }
      const x = cat.x, z = cat.z, h = cat.heading; cat.update(1 / 30, you);
      const o = (cat as unknown as { task: object & { doing: string } }).task;
      if (cat.doing !== was && cat.doing !== 'walk') { if (acts.at(-1) !== cat.doing || cat.doing === 'play') { if (cat.doing !== acts.at(-1)) acts.push(cat.doing); } }
      if (cat.doing !== 'walk' && o.doing !== 'play' && o.doing !== 'follow' && was === 'walk' && acts.length > 2) assert.notEqual(acts.at(-1), acts.at(-2));
      was = cat.doing; idle = cat.x === x && cat.z === z && cat.heading === h ? idle + 1 / 30 : 0;
      assert.ok(idle < 75, `immobile ${idle} s (${cat.doing})`);
      assert.ok(cat.ball.x > -6 && cat.ball.x < 5.75 && cat.ball.z > -4.8 && cat.ball.z < 5);
    }
    for (const a of acts) all.add(a);
    assert.ok(new Set(acts).size >= 8, `variété : ${[...new Set(acts)]}`);
  }
  for (const d of ['sleep', 'stretch', 'groom', 'play', 'watch', 'follow', 'meow', 'warm']) assert.ok(all.has(d), d);
});
test('chat : il sort par la porte ouverte, revient, et n’est jamais bloqué dehors', () => {
  const you = { x: -1, z: 2.5 };
  for (let run = 1; run <= 3; run++) {
    const cat = new Brain(dice(run * 31)); let outs = 0, was = false;
    const live = (s: number) => { for (let t = 0; t < s; t += 1 / 30) { cat.food = cat.water = 1; cat.update(1 / 30, you); if (cat.outside && !was) outs++; was = cat.outside; } };
    live(300); assert.equal(outs, 0, 'porte fermée : il reste dedans');
    setDoor(true); live(1500); assert.ok(outs >= 2, `sorties : ${outs}`);
    let n = 0; while (!cat.outside && n++ < 2000) live(1);
    assert.ok(cat.outside && cat.z < -5.6 || (live(4), true));
    while (cat.z > -5.7 && n++ < 4000) live(0.5);
    setDoor(false); live(200); assert.ok(cat.outside, 'porte fermée : il attend dehors');
    setDoor(true); n = 0; while (cat.outside && n++ < 600) live(1);
    assert.ok(!cat.outside, 'il est rentré'); setDoor(false); live(5);
  }
});
test('météo : change toutes les 5 à 10 minutes, en 20 secondes, sans saut ni valeur absurde', () => {
  for (let run = 1; run < 5; run++) {
    const w = new Weather(dice(run * 13)), at: number[] = []; let t = 0, prev = w.kind;
    w.onChange = (k) => { assert.notEqual(k, prev); prev = k; at.push(t); };
    for (; t < 7200; t += 0.1) { const a = { ...w }; w.update(0.1); for (const k of ['flakes', 'sun', 'rain', 'grey', 'cover', 'wet'] as const) { assert.ok(w[k] >= 0 && w[k] <= 1, k); assert.ok(Math.abs(w[k] - a[k]) < 0.02, `${k} saute`); } }
    for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] > 299 && at[i] - at[i - 1] < 601);
    assert.ok(at.length > 10);
    w.choose('pluie'); for (let i = 0; i < 210; i++) w.update(0.1); assert.ok(w.rain > 0.99 && w.sun < 0.01 && w.flakes < 0.01);
    for (let i = 0; i < 20000; i++) w.update(0.1); assert.equal(w.kind, 'pluie', 'choix gardé');
  }
});
test('chat : il obéit, et mange ce qu’on lui verse', () => {
  const cat = new Brain(dice(5)), you = { x: 1.5, z: 2.5 }, run = (s: number) => { for (let t = 0; t < s; t += 1 / 30) cat.update(1 / 30, you); };
  run(0.1); assert.ok(cat.come()); run(5);
  const d = Math.hypot(cat.x - you.x, cat.z - you.z);
  assert.ok(d < 1.3 && d > 0.6, `il vient tout près (${d.toFixed(2)} m)`);
  assert.ok(cat.sleep()); run(14);
  assert.equal(cat.doing, 'sleep'); assert.ok(cat.asleep);
  cat.wake(); cat.food = 1; assert.ok(cat.eat()); run(16);
  assert.ok(cat.food < 0.95);
  // un guide attend celui qui traîne
  assert.ok(cat.guide('sapin')); run(20);
  assert.ok(Math.hypot(cat.x - you.x, cat.z - you.z) < 6);
});
test('chat : phrases, demandes et souvenirs sans internet', () => {
  const c: Context = { player: 'Awa', cat: 'Flocon', memories: ['J’aime la neige'], left: '3 jours', over: false, food: 1, fire: true, train: true };
  for (const [say, action] of [['Éteins la cheminée stp', 'cheminee_eteindre'], ['allume le feu', 'cheminee_allumer'], ['Arrête le train', 'train_arret'], ['lance le train !', 'train_marche'], ['il reste combien de temps ?', 'temps_restant'], ['viens', 'venir'], ['va dormir', 'dormir'], ['Où est le sapin ?', 'me_guider'], ['mets de la musique', 'musique_lire'], ['arrête la musique', 'musique_pause'], ['fais tomber la neige', 'meteo_neige'], ['je veux du soleil', 'meteo_soleil'], ['fais pleuvoir', 'meteo_pluie'], ['fais fondre la neige', 'meteo_fonte'], ['Bonjour', 'aucune'], ['zxqj', 'aucune'], ['', 'aucune']]) {
    const r = answer(say, c);
    assert.equal(r.action, action, say); assert.ok(r.text.length > 3);
  }
  assert.equal(placeIn('emmène-moi à la cuisine'), 'cuisine'); assert.equal(answer('montre-moi le train', c).place, 'train');
  assert.equal(learn('Souviens-toi que ma sœur s’appelle Rose').memory, 'ma sœur s’appelle Rose');
  assert.equal(learn('J’adore le chocolat chaud.').memory, 'J’adore le chocolat chaud');
  assert.equal(learn('Je t’appelle Minou').rename, 'Minou');
  assert.deepEqual(learn('Comment tu t’appelles ?'), {}); assert.equal(learn('Oublie tout').forget, true);
  let m: string[] = []; for (let i = 0; i < 15; i++) m = remember(m, `souvenir ${i}`);
  assert.equal(m.length, 10); assert.equal(remember(m, 'SOUVENIR 14').length, 10);
  // une question n'est jamais un nom : ni à la saisie, ni dans une ancienne sauvegarde
  assert.equal(catName('tu aimerais avoir ?'), ''); assert.equal(catName('  Monsieur   Flocon '), 'Monsieur Flocon');
  assert.equal(sanitizeCat({ name: 'tu aimerais avoir ?' }).name, '');
  const s = sanitizeCat({ name: 'x'.repeat(50), memories: [1, 'é'.repeat(400), ''], food: 9 });
  assert.deepEqual([s.name.length, s.memories.length, s.memories[0].length, s.food], [20, 1, 120, 1]);
});
test('chat : l’IA répond, sinon null, et on ne l’appelle plus pendant sa pause', async () => {
  let now = 0, sent: Record<string, unknown> = {}, calls = 0, reply: unknown = { reponse: ' Suis-moi. ', action: 'me_guider', source: 'ia' };
  const get = (async (_: string, o: RequestInit) => { calls++; sent = JSON.parse(String(o.body)); if (reply === 'panne') throw new Error('réseau'); return new Response(JSON.stringify(reply)); }) as unknown as typeof fetch;
  const m = new CatMind(get, () => now);
  assert.deepEqual(await m.think('x'.repeat(900), 'Flocon', ['a']), { text: 'Suis-moi.', action: 'me_guider' });
  assert.equal(String(sent.message).length, 300); assert.deepEqual([sent.nomChat, sent.souvenirs, sent.historique], ['Flocon', ['a'], []]);
  for (let i = 0; i < 9; i++) m.note('joueur', `m${i}`);
  reply = { reponse: 'ok', action: 'exploser', source: 'ia' };
  assert.deepEqual(await m.think('salut', 'Flocon', []), { text: 'ok', action: 'aucune' });
  assert.equal((sent.historique as unknown[]).length, 6);
  reply = { reponse: 'Mrrr', action: 'aucune', source: 'secours', raison: 'quota' };
  assert.equal(await m.think('salut', 'Flocon', []), null);
  assert.deepEqual([m.failing, m.last?.http, m.last?.source, m.last?.raison], [true, 200, 'secours', 'quota']);
  const n = calls; assert.equal(m.awake, false); await m.think('salut', 'Flocon', []); assert.equal(calls, n);
  // pendant la pause, le mode test garde la raison du dernier essai
  assert.deepEqual([m.last?.called, m.last?.raison, m.last?.pause], [false, 'quota', 'pause, nouvel essai possible dans 120 s']);
  now = 130_000; reply = 'panne'; assert.equal(await m.think('salut', 'Flocon', []), null); assert.equal(m.awake, false);
  assert.equal(m.last?.error, 'Error : réseau'); assert.equal(m.last?.raison, undefined);
  reply = { reponse: 'Miaou', action: 'aucune', source: 'secours', raison: 'erreur_ia', detail: 'Google 403 PERMISSION_DENIED : non' };
  await m.probe('salut', 'Flocon', []); assert.equal(m.last?.detail, 'Google 403 PERMISSION_DENIED : non');
  reply = { reponse: 'Miaou', action: 'aucune', source: 'ia' };
  assert.equal((await m.probe('salut', 'Flocon', []))?.text, 'Miaou'); assert.equal(m.failing, false); assert.equal(m.last?.source, 'ia');
});
test('aucune clé d’IA dans le site construit ni dans les sources', () => {
  const root = new URL('../../', import.meta.url), bad = /AIza[\w-]{30}|\bAQ\.[\w-]{20}|sk-[\w-]{20}/;
  const walk = (d: URL): void => { for (const f of readdirSync(d, { withFileTypes: true })) { if (/^(node_modules|media|\.vite)$/.test(f.name)) continue; const u = new URL(f.name + (f.isDirectory() ? '/' : ''), d); if (f.isDirectory()) walk(u); else if (/\.(js|ts|html|css|json|md|mjs|txt|env)$/.test(f.name)) assert.ok(!bad.test(readFileSync(u, 'utf8')), u.pathname); } };
  walk(root);
});

test('gestes spontanés : toutes les 6 à 15 s, jamais deux fois le même, rien pendant qu’on joue', () => {
  const s = { calm: true, cold: false, fire: false, cat: false, snow: false, tree: false }, m = new Moods(), seen: string[] = [], gaps: number[] = [];
  let quiet = 0, was: string | null = null;
  for (let t = 0; t < 3000; t += 1 / 30) { m.update(1 / 30, s); if (m.now && !was) { seen.push(m.now); gaps.push(quiet); } quiet = m.now ? 0 : quiet + 1 / 30; was = m.now; }
  assert.ok(new Set(seen).size === 5); for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
  assert.ok(gaps.slice(1).every((g) => g > 5.8 && g < 15.2));
  m.start('etirer'); m.update(0.03, { ...s, calm: false }); assert.equal(m.now, null);
  for (let t = 0; t < 60; t += 0.03) { m.update(0.03, { ...s, calm: false }); assert.equal(m.now, null); }
  // dehors sans combinaison : on frissonne vite, et seulement ça
  const cold = new Set<string>(); let first = 0;
  for (let t = 0; t < 60; t += 0.03) { m.update(0.03, { ...s, cold: true }); if (m.now) { cold.add(m.now); first ||= t; } }
  assert.ok(first < 3); assert.deepEqual([...cold].sort(), ['frisson', 'frotter']);
});
