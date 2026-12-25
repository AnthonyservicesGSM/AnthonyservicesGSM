// Feuille de styles mobile-first — « Entre nous »
// Simple, épurée, pensée pour le téléphone, sans 3D ni décor : uniquement des bulles de conversation.

export const CSS_SITE = `
:root {
  color-scheme: dark;
  --bg: #0f1116;
  --bg-header: #141720;
  --bg-card: #171b24;
  --bg-elev: #1e2330;
  --border: #262c3b;
  --border-doux: #1e2431;
  --texte: #eef1f7;
  --texte-doux: #9aa4b8;
  --texte-discret: #717c92;
  --accent: #e6a0b8;
  --accent-fort: #c96b8d;
  --accent-fond: rgba(230, 160, 184, 0.14);
  --danger-doux: #d99b9b;
  --succes: #8ecfa8;
  --btn-fond: #222838;
  --btn-survol: #2b3246;
  --btn-primaire: #e8a8be;
  --btn-primaire-texte: #1a1015;
  --input-bg: #11141c;
  --ombre-bulle: 0 2px 10px rgba(0, 0, 0, 0.22);
  --rayon-bulle: 18px;
}

html[data-theme="light"] {
  color-scheme: light;
  --bg: #f6f3ef;
  --bg-header: #fbf9f6;
  --bg-card: #ffffff;
  --bg-elev: #f0ece6;
  --border: #e2dbd2;
  --border-doux: #ece6de;
  --texte: #1e1d1c;
  --texte-doux: #5f5a54;
  --texte-discret: #857f78;
  --accent: #9e355a;
  --accent-fort: #822748;
  --accent-fond: rgba(158, 53, 90, 0.1);
  --danger-doux: #9f3c3c;
  --succes: #246b47;
  --btn-fond: #efeae3;
  --btn-survol: #e5ded4;
  --btn-primaire: #9e355a;
  --btn-primaire-texte: #ffffff;
  --input-bg: #fbf9f6;
  --ombre-bulle: 0 1px 4px rgba(31, 26, 22, 0.06);
}

/* Palette des trois amis (prête pour les 3 couleurs de la discussion) */
:root {
  --naima-bg: #33212c;
  --naima-bord: #4e3140;
  --naima-nom: #f1a8bf;
  --naima-texte: #f7ecf0;

  --sena-bg: #1c2a38;
  --sena-bord: #2d4459;
  --sena-nom: #93c5f5;
  --sena-texte: #ebf3fb;

  --yann-bg: #1c2c25;
  --yann-bord: #2d483c;
  --yann-nom: #95d6b4;
  --yann-texte: #ecf7f1;
}

html[data-theme="light"] {
  --naima-bg: #fce7ef;
  --naima-bord: #efc8d7;
  --naima-nom: #9b2c54;
  --naima-texte: #25131a;

  --sena-bg: #e4f1fc;
  --sena-bord: #c3ddf6;
  --sena-nom: #1a558a;
  --sena-texte: #112130;

  --yann-bg: #e5f4ec;
  --yann-bord: #c2e1cf;
  --yann-nom: #1e6643;
  --yann-texte: #11241a;
}

*, *::before, *::after {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  height: 100%;
  background: var(--bg);
  color: var(--texte);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 16px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}

button, input {
  font: inherit;
  color: inherit;
}

button {
  cursor: pointer;
}

.enveloppe {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  max-width: 680px;
  margin: 0 auto;
  background: var(--bg);
}

/* Écran de connexion privée */
.ecran-connexion {
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 18px;
}

.carte-connexion {
  width: 100%;
  max-width: 380px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 28px 22px;
}

.titre-connexion {
  margin: 0 0 6px 0;
  font-size: 1.5rem;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.sous-titre-connexion {
  margin: 0 0 22px 0;
  color: var(--texte-doux);
  font-size: 0.94rem;
}

.label-champ {
  display: block;
  font-size: 0.88rem;
  color: var(--texte-doux);
  margin-bottom: 8px;
}

.champ-code {
  width: 100%;
  padding: 13px 14px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--input-bg);
  color: var(--texte);
  font-size: 1rem;
  outline: none;
  transition: border-color 0.15s ease;
}

.champ-code:focus {
  border-color: var(--accent);
}

.btn-primaire {
  width: 100%;
  margin-top: 14px;
  padding: 13px 16px;
  border: none;
  border-radius: 12px;
  background: var(--btn-primaire);
  color: var(--btn-primaire-texte);
  font-weight: 600;
  font-size: 0.98rem;
  transition: opacity 0.15s ease;
}

.btn-primaire:disabled {
  opacity: 0.6;
  cursor: wait;
}

.message-alerte {
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 0.9rem;
  background: var(--accent-fond);
  color: var(--texte);
}

.message-alerte.erreur {
  color: var(--danger-doux);
}

/* En-tête de la discussion */
.entete {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--bg-header);
  border-bottom: 1px solid var(--border);
  padding: calc(10px + env(safe-area-inset-top)) 14px 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.entete-titre-bloc {
  min-width: 0;
}

.entete-titre {
  margin: 0;
  font-size: 1.08rem;
  font-weight: 650;
  letter-spacing: -0.015em;
  line-height: 1.25;
}

.entete-statut {
  margin: 2px 0 0 0;
  font-size: 0.78rem;
  color: var(--texte-doux);
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
}

.point-statut {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--succes);
  display: inline-block;
  flex-shrink: 0;
}

.point-statut.pause {
  background: var(--texte-discret);
}

.entete-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.btn-discret {
  border: 1px solid var(--border);
  background: var(--btn-fond);
  color: var(--texte);
  border-radius: 10px;
  padding: 7px 10px;
  font-size: 0.82rem;
  font-weight: 500;
  line-height: 1.2;
  white-space: nowrap;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.btn-discret:hover {
  background: var(--btn-survol);
}

.btn-discret.actif-pause {
  border-color: var(--accent);
  background: var(--accent-fond);
  color: var(--accent);
}

/* Bandeau d'état discret (pause ou message d'information temporaire) */
.bandeau-info {
  padding: 8px 14px;
  font-size: 0.84rem;
  text-align: center;
  border-bottom: 1px solid var(--border-doux);
  background: var(--bg-card);
  color: var(--texte-doux);
}

.bandeau-info[hidden] {
  display: none;
}

.bandeau-info.alerte-douce {
  color: var(--texte);
  background: var(--accent-fond);
}

/* Fil de discussion */
.fil-discussion {
  flex: 1;
  padding: 16px 14px 20px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.separateur-jour {
  align-self: center;
  margin: 10px 0 4px 0;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 0.76rem;
  color: var(--texte-discret);
  background: var(--bg-card);
  border: 1px solid var(--border-doux);
}

.message-ligne {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  max-width: 88%;
}

.bulle {
  width: 100%;
  border-radius: var(--rayon-bulle);
  border-top-left-radius: 6px;
  padding: 10px 13px 8px 13px;
  box-shadow: var(--ombre-bulle);
  border: 1px solid transparent;
}

.bulle[data-auteur="naima"] {
  background: var(--naima-bg);
  border-color: var(--naima-bord);
  color: var(--naima-texte);
}

.bulle[data-auteur="sena"] {
  background: var(--sena-bg);
  border-color: var(--sena-bord);
  color: var(--sena-texte);
}

.bulle[data-auteur="yann"] {
  background: var(--yann-bg);
  border-color: var(--yann-bord);
  color: var(--yann-texte);
}

.bulle-auteur {
  font-size: 0.78rem;
  font-weight: 650;
  margin-bottom: 3px;
  letter-spacing: 0.01em;
}

.bulle[data-auteur="naima"] .bulle-auteur { color: var(--naima-nom); }
.bulle[data-auteur="sena"] .bulle-auteur { color: var(--sena-nom); }
.bulle[data-auteur="yann"] .bulle-auteur { color: var(--yann-nom); }

.bulle-texte {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 0.98rem;
  line-height: 1.48;
}

.bulle-pied {
  margin-top: 6px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.bulle-heure {
  font-size: 0.74rem;
  opacity: 0.72;
}

.btn-copier {
  border: none;
  background: transparent;
  padding: 2px 6px;
  border-radius: 6px;
  font-size: 0.75rem;
  color: inherit;
  opacity: 0.75;
  transition: opacity 0.15s ease, background 0.15s ease;
}

.btn-copier:hover,
.btn-copier:focus-visible {
  opacity: 1;
  background: rgba(128, 128, 128, 0.18);
}

/* État vide */
.etat-vide {
  margin: auto 0;
  text-align: center;
  padding: 36px 18px;
  color: var(--texte-doux);
}

.etat-vide-titre {
  margin: 0 0 8px 0;
  font-size: 1.02rem;
  font-weight: 600;
  color: var(--texte);
}

.etat-vide-texte {
  margin: 0;
  font-size: 0.92rem;
  max-width: 320px;
  margin-inline: auto;
}

/* Barre basse d'action et d'information */
.barre-basse {
  position: sticky;
  bottom: 0;
  background: var(--bg-header);
  border-top: 1px solid var(--border);
  padding: 10px 14px calc(10px + env(safe-area-inset-bottom)) 14px;
}

.barre-basse-ligne {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.btn-test {
  border: 1px solid var(--border);
  background: var(--btn-fond);
  color: var(--texte);
  border-radius: 12px;
  padding: 9px 13px;
  font-size: 0.88rem;
  font-weight: 600;
  transition: opacity 0.15s ease, background 0.15s ease;
}

.btn-test.primaire {
  background: var(--btn-primaire);
  color: var(--btn-primaire-texte);
  border-color: transparent;
}

.btn-test:disabled {
  opacity: 0.55;
  cursor: wait;
}

.barre-basse-boutons {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.compteur-discret {
  font-size: 0.78rem;
  color: var(--texte-doux);
  text-align: right;
  line-height: 1.35;
}

.note-pied {
  margin-top: 6px;
  font-size: 0.74rem;
  color: var(--texte-discret);
  display: flex;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.badge-demo {
  font-size: 0.72rem;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid var(--border);
  color: var(--texte-doux);
}

@media (max-width: 390px) {
  .entete {
    padding-inline: 10px;
  }
  .btn-discret {
    padding: 6px 8px;
    font-size: 0.78rem;
  }
  .message-ligne {
    max-width: 92%;
  }
}
`;
