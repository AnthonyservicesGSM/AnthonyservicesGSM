import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const site = join(dirname(fileURLToPath(import.meta.url)), "..", "La-Tentation-des-Mets");
const lire = (f) => readFileSync(join(site, f), "utf8");
const html = lire("index.html"), css = lire("style.css");
const texte = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
const url = "https://anthonyservicesgsm.github.io/AnthonyservicesGSM/La-Tentation-des-Mets/";

// Nom exact, logo et adresse de la page
assert.ok(html.includes("<title>La Tentation des Mets"), "nom du restaurant absent du titre");
assert.match(texte, /La Tentation des Mets/, "nom du restaurant absent de la page");
assert.ok(html.includes('src="logo.svg"') && lire("logo.svg").includes("La Tentation des Mets"), "logo manquant");
assert.ok(html.includes(`rel="canonical" href="${url}"`), "adresse de la page incorrecte");

// Réserver / Commander : appel direct partout, WhatsApp si un numéro est renseigné
const boutons = html.match(/<a[^>]*data-reserver[^>]*>/g) || [];
assert.equal(boutons.length, 3, "trois boutons de réservation attendus");
for (const b of boutons) assert.ok(b.includes('href="tel:+33298852272"'), `bouton sans appel direct : ${b}`);
assert.match(html, /<html[^>]*data-whatsapp="(\d{8,15})?"/, "data-whatsapp : numéro international sans « + », ou vide");
assert.ok(texte.includes("Réserver / Commander"), "bouton principal manquant");
assert.ok(lire("app.js").includes("https://wa.me/"), "ouverture de WhatsApp manquante");

// La carte est du vrai texte, avec des prix
for (const m of ["fete", "soir", "midi", "tentation"]) {
  assert.ok(html.includes(`id="m-${m}"`) && html.includes(`aria-controls="m-${m}"`), `menu ${m} manquant`);
}
for (const v of ["Menu 31 décembre", "80 €", "Oursin d’Augustin", "Sorbet cassis, yuzu et kaki", "32 €", "40 €", "60 €", "Cotriade"]) {
  assert.ok(texte.includes(v), `absent de la carte : ${v}`);
}
assert.ok(!/\.pdf/i.test(html), "la carte ne doit pas être un PDF");

// Infos pratiques
for (const v of ["2 rue de l’Observatoire", "29200 Brest", "02 98 85 22 72", "Horaires habituels", "249 avis sur Google"]) assert.ok(texte.includes(v), `information absente : ${v}`);
assert.ok(html.includes("https://www.google.com/maps/dir/?api=1"), "itinéraire Google Maps manquant");

// Chaque photo existe dans ses deux formats, avec une légende
const photos = [...html.matchAll(/<li data-id="(p\d+)"><a href="([^"]+)"[^>]*><img src="([^"]+)" alt="([^"]+)"/g)];
assert.equal(photos.length, 14, "14 photos attendues");
for (const [, id, grande, cadre, legende] of photos) {
  assert.ok(existsSync(join(site, grande)) && existsSync(join(site, cadre)), `fichier manquant pour ${id}`);
  assert.ok(legende.trim().length > 5, `légende manquante pour ${id}`);
}

// Aucun lien cassé vers un fichier du site
for (const [, f] of html.matchAll(/(?:src|href|srcset)="([^"#:]+)"/g)) assert.ok(existsSync(join(site, f)), `fichier absent : ${f}`);
for (const [, f] of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) if (!/^(data|https?):/.test(f)) assert.ok(existsSync(join(site, f)), `fichier absent : ${f}`);
const code = readdirSync(site).filter((f) => f.endsWith(".js")).map(lire).join("\n");
for (const f of readdirSync(join(site, "3d"))) assert.ok(code.includes(f.replace(/(-m)?\.(webp|glb)$/, "")), `modèle ou texture inutilisé : ${f}`);

// Tous les appareils : mobile, sans 3D, animations réduites
assert.ok(html.includes("width=device-width"), "adaptation aux mobiles manquante");
assert.ok(css.includes("html:not(.en3d)") && existsSync(join(site, "facade.webp")), "version sans 3D manquante");
assert.ok(css.includes("prefers-reduced-motion"), "respect de prefers-reduced-motion manquant");

console.log("la tentation des mets smoke test: OK");
