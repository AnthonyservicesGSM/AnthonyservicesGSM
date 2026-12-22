// Captures de la visite, réunies dans une seule image.
// node captures.mjs 390x844@2 accueil,facade+.4,6.2 vues.png [colonnes] [--image] [--sans3d] [--leger] [--calme] [--date=AAAA-MM-JJ] [--barres=81]
// Un repère est une section (« +.4 » : 0,4 écran plus bas) ou une étape du parcours ; --image masque les textes ;
// --barres : hauteur rendue par les barres du navigateur une fois repliées (un iPhone affiche 390x664, puis 390x745 : 390x745 --barres=81).
import sharp from 'sharp';
import { navigateur, pause, placer, servir, visiter } from './navigateur.mjs';

const options = process.argv.slice(2).filter((a) => a.startsWith('--')), [format, reperes, sortie = 'vues.png', colonnes = '4'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!reperes) { console.log('node captures.mjs 390x844@2 accueil,salle,infos vues.png'); process.exit(1); }
const [l, h, densite = 1] = format.split(/[x@]/).map(Number), avec = (o) => options.includes(o), valeur = (o) => options.find((x) => x.startsWith(`${o}=`))?.split('=')[1];

const serveur = await servir((f, d) => (f === 'style.css' && valeur('--barres') ? d.toString().replaceAll('100svh', `${h - valeur('--barres')}px`) : d)), nav = await navigateur();
const p = await visiter(nav, serveur.url, { l, h, densite, sans3d: avec('--sans3d'), leger: avec('--leger'), calme: avec('--calme'), date: valeur('--date') });
await p.addStyleTag({ content: `.scene canvas{transition:none!important}${avec('--image') ? 'main,.barre{visibility:hidden!important}' : ''}` }); await pause(1500);

const vues = [], n = Math.min(Number(colonnes), reperes.split(',').length), L = l * densite, H = h * densite;
for (const r of reperes.split(',')) { await placer(p, r); await pause(500); vues.push(await p.screenshot({ type: 'png' })); }
await sharp({ create: { width: n * (L + 6) - 6, height: Math.ceil(vues.length / n) * (H + 6) - 6, channels: 3, background: '#fff' } })
  .composite(vues.map((input, i) => ({ input, left: (i % n) * (L + 6), top: Math.floor(i / n) * (H + 6) }))).toFile(sortie);
for (const e of p.erreurs) console.log('erreur :', e);
console.log(sortie, `${vues.length} vues`); await nav.close(); serveur.fermer();
