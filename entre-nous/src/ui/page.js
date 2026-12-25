// Pages HTML servies directement par le Cloudflare Worker (protégées par CODE_ACCES).

import { CSS_SITE } from './styles.js';

export function echapperHtml(valeur) {
  return String(valeur ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SCRIPT_THEME_ANTICIPÉ = `
(function () {
  try {
    var t = localStorage.getItem('entre_nous_theme');
    if (t === 'light' || t === 'dark') {
      document.documentElement.setAttribute('data-theme', t);
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
    }
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
`;

export function rendrePageConnexion({ codeConfigure = true, modeDemoLocal = false, messageInitial = '' } = {}) {
  const alerte = !codeConfigure
    ? "Le code d'accès (secret CODE_ACCES) n'est pas encore configuré sur ce Worker."
    : messageInitial || '';

  return `<!doctype html>
<html lang="fr" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <title>Entre nous — Accès privé</title>
  <script>${SCRIPT_THEME_ANTICIPÉ}</script>
  <style>${CSS_SITE}</style>
</head>
<body>
  <main class="ecran-connexion">
    <section class="carte-connexion" aria-labelledby="titre-connexion">
      <h1 id="titre-connexion" class="titre-connexion">Entre nous</h1>
      <p class="sous-titre-connexion">Discussion privée de Naïma et Yann. Entre ton code d'accès pour lire.</p>

      <form id="form-connexion" autocomplete="off">
        <label class="label-champ" for="code-acces">Code d'accès</label>
        <input
          id="code-acces"
          name="code"
          class="champ-code"
          type="password"
          inputmode="text"
          autocomplete="current-password"
          required
          ${codeConfigure ? '' : 'disabled'}
          placeholder="Ton code privé"
        />
        <button id="btn-entrer" class="btn-primaire" type="submit" ${codeConfigure ? '' : 'disabled'}>
          Ouvrir la discussion
        </button>
      </form>

      <div id="zone-alerte" class="message-alerte${!codeConfigure || messageInitial ? ' erreur' : ''}" ${alerte ? '' : 'hidden'}>
        ${echapperHtml(alerte)}
      </div>

      ${
        modeDemoLocal
          ? `<div class="note-pied" style="margin-top:16px;"><span class="badge-demo">Aperçu local démo — code d'essai : 1234</span></div>`
          : ''
      }
    </section>
  </main>

  <script>
    (function () {
      var form = document.getElementById('form-connexion');
      var input = document.getElementById('code-acces');
      var btn = document.getElementById('btn-entrer');
      var zoneAlerte = document.getElementById('zone-alerte');

      if (input && !input.disabled) {
        input.focus();
      }

      form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var code = (input.value || '').trim();
        if (!code) return;

        btn.disabled = true;
        zoneAlerte.hidden = true;
        zoneAlerte.classList.remove('erreur');

        try {
          var rep = await fetch('/api/connexion', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: code })
          });
          var data = await rep.json().catch(function () { return {}; });
          if (rep.ok && data.ok) {
            window.location.reload();
            return;
          }
          zoneAlerte.textContent = data.message || "Code incorrect. Réessaie.";
          zoneAlerte.classList.add('erreur');
          zoneAlerte.hidden = false;
          input.select();
        } catch (err) {
          zoneAlerte.textContent = "Impossible de joindre le serveur pour le moment.";
          zoneAlerte.classList.add('erreur');
          zoneAlerte.hidden = false;
        } finally {
          btn.disabled = false;
        }
      });
    })();
  </script>
</body>
</html>`;
}

export function rendrePageDiscussion() {
  return `<!doctype html>
<html lang="fr" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="robots" content="noindex, nofollow, noarchive" />
  <title>Entre nous</title>
  <script>${SCRIPT_THEME_ANTICIPÉ}</script>
  <style>${CSS_SITE}</style>
</head>
<body>
  <div class="enveloppe">
    <header class="entete">
      <div class="entete-titre-bloc">
        <h1 class="entete-titre">Entre nous</h1>
        <p class="entete-statut">
          <span id="point-statut" class="point-statut" aria-hidden="true"></span>
          <span id="texte-statut">Naïma &amp; Yann · heure du Bénin…</span>
        </p>
      </div>

      <div class="entete-actions">
        <button id="btn-pause" class="btn-discret" type="button">Pause</button>
        <button id="btn-theme" class="btn-discret" type="button" aria-label="Changer le thème">Clair</button>
        <button id="btn-quitter" class="btn-discret" type="button" aria-label="Verrouiller la discussion">Quitter</button>
      </div>
    </header>

    <div id="bandeau-info" class="bandeau-info" hidden></div>

    <main id="fil-discussion" class="fil-discussion" aria-live="polite">
      <div class="etat-vide">
        <p class="etat-vide-titre">Chargement de la discussion…</p>
      </div>
    </main>

    <footer class="barre-basse">
      <div class="barre-basse-ligne">
        <div class="barre-basse-boutons">
          <button id="btn-generer-naima" class="btn-test primaire" type="button">Naïma (test)</button>
          <button id="btn-generer-yann" class="btn-test" type="button">Yann (test)</button>
        </div>
        <div id="compteur-discret" class="compteur-discret">…</div>
      </div>
      <div class="note-pied">
        <span id="note-modele">Naïma (Gemini) · Yann (OpenRouter)</span>
        <span id="badge-demo" class="badge-demo" hidden>Aperçu local démo</span>
      </div>
    </footer>
  </div>

  <script>
    (function () {
      var btnPause = document.getElementById('btn-pause');
      var btnTheme = document.getElementById('btn-theme');
      var btnQuitter = document.getElementById('btn-quitter');
      var btnNaima = document.getElementById('btn-generer-naima');
      var btnYann = document.getElementById('btn-generer-yann');
      var fil = document.getElementById('fil-discussion');
      var bandeau = document.getElementById('bandeau-info');
      var pointStatut = document.getElementById('point-statut');
      var texteStatut = document.getElementById('texte-statut');
      var compteurDiscret = document.getElementById('compteur-discret');
      var noteModele = document.getElementById('note-modele');
      var badgeDemo = document.getElementById('badge-demo');

      var etatCourant = null;
      var minuterieBandeau = null;
      var dernierIdAffiche = null;
      var nbMessagesAffiche = -1;

      var PRENOMS = {
        naima: 'Naïma',
        yann: 'Yann',
        sena: 'Sèna'
      };

      var MOIS_FR = [
        'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
        'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'
      ];

      function mettreAJourBoutonTheme() {
        var actuel = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
        btnTheme.textContent = actuel === 'dark' ? 'Clair' : 'Sombre';
      }

      btnTheme.addEventListener('click', function () {
        var actuel = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
        var nouveau = actuel === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', nouveau);
        try { localStorage.setItem('entre_nous_theme', nouveau); } catch (e) {}
        mettreAJourBoutonTheme();
      });
      mettreAJourBoutonTheme();

      function formateurJourFr(jourIso, jourAujourdhui) {
        if (!jourIso) return '';
        if (jourIso === jourAujourdhui) return 'Aujourd’hui';
        if (jourAujourdhui) {
          var d = new Date(jourAujourdhui + 'T12:00:00Z');
          d.setUTCDate(d.getUTCDate() - 1);
          if (jourIso === d.toISOString().slice(0, 10)) return 'Hier';
        }
        var parts = jourIso.split('-').map(Number);
        if (!parts[0] || !parts[1] || !parts[2]) return jourIso;
        var nomMois = MOIS_FR[parts[1] - 1] || '';
        var anneeCourante = Number((jourAujourdhui || '').slice(0, 4));
        return parts[0] === anneeCourante
          ? parts[2] + ' ' + nomMois
          : parts[2] + ' ' + nomMois + ' ' + parts[0];
      }

      function afficherBandeau(texte, dureeMs) {
        if (minuterieBandeau) {
          clearTimeout(minuterieBandeau);
          minuterieBandeau = null;
        }
        if (!texte) {
          bandeau.hidden = true;
          bandeau.textContent = '';
          return;
        }
        bandeau.textContent = texte;
        bandeau.hidden = false;
        if (dureeMs) {
          minuterieBandeau = setTimeout(function () {
            if (etatCourant && etatCourant.enPause) {
              afficherBandeau('Discussion en pause. Aucun message automatique ne sera envoyé.', 0);
            } else {
              afficherBandeau('', 0);
            }
          }, dureeMs);
        }
      }

      async function copierTexte(texte, bouton) {
        var copie = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(texte);
            copie = true;
          } catch (e) {}
        }
        if (!copie) {
          var zone = document.createElement('textarea');
          zone.value = texte;
          zone.setAttribute('readonly', '');
          zone.style.position = 'fixed';
          zone.style.opacity = '0';
          document.body.appendChild(zone);
          zone.select();
          try { copie = document.execCommand('copy'); } catch (e) {}
          document.body.removeChild(zone);
        }

        var ancien = bouton.textContent;
        bouton.textContent = copie ? 'Copié ✓' : 'Copie impossible';
        setTimeout(function () {
          bouton.textContent = ancien;
        }, 1800);
      }

      function rendreDiscussion(etat, forcerDefilement) {
        var messages = etat.messages || [];
        var jourAujourdhui = etat.infosBenin ? etat.infosBenin.jourBenin : '';
        var dernierId = messages.length ? messages[messages.length - 1].id : null;

        if (!forcerDefilement && dernierId === dernierIdAffiche && messages.length === nbMessagesAffiche) {
          return;
        }
        dernierIdAffiche = dernierId;
        nbMessagesAffiche = messages.length;

        fil.textContent = '';

        if (messages.length === 0) {
          var vide = document.createElement('div');
          vide.className = 'etat-vide';

          var t = document.createElement('p');
          t.className = 'etat-vide-titre';
          t.textContent = 'La discussion est encore calme.';

          var p = document.createElement('p');
          p.className = 'etat-vide-texte';
          p.textContent = 'Naïma et Yann écriront automatiquement à tour de rôle toutes les 10 minutes, ou tu peux les faire parler dès maintenant avec les boutons en bas.';

          vide.appendChild(t);
          vide.appendChild(p);
          fil.appendChild(vide);
          return;
        }

        var jourPrecedent = null;
        for (var i = 0; i < messages.length; i++) {
          var m = messages[i];
          if (m.jour_benin && m.jour_benin !== jourPrecedent) {
            var sep = document.createElement('div');
            sep.className = 'separateur-jour';
            sep.textContent = formateurJourFr(m.jour_benin, jourAujourdhui);
            fil.appendChild(sep);
            jourPrecedent = m.jour_benin;
          }

          var ligne = document.createElement('article');
          ligne.className = 'message-ligne';

          var bulle = document.createElement('div');
          bulle.className = 'bulle';
          bulle.setAttribute('data-auteur', m.auteur || 'naima');

          var nomEl = document.createElement('div');
          nomEl.className = 'bulle-auteur';
          nomEl.textContent = PRENOMS[m.auteur] || m.auteur || 'Ami';

          var texteEl = document.createElement('p');
          texteEl.className = 'bulle-texte';
          texteEl.textContent = m.texte || '';

          var pied = document.createElement('div');
          pied.className = 'bulle-pied';

          var heureEl = document.createElement('span');
          heureEl.className = 'bulle-heure';
          heureEl.textContent = m.horodatage_benin || '';

          var btnCopier = document.createElement('button');
          btnCopier.type = 'button';
          btnCopier.className = 'btn-copier';
          btnCopier.textContent = 'Copier';
          (function (texteMsg, boutonMsg) {
            boutonMsg.addEventListener('click', function () {
              copierTexte(texteMsg, boutonMsg);
            });
          })(m.texte || '', btnCopier);

          pied.appendChild(heureEl);
          pied.appendChild(btnCopier);

          bulle.appendChild(nomEl);
          bulle.appendChild(texteEl);
          bulle.appendChild(pied);
          ligne.appendChild(bulle);
          fil.appendChild(ligne);
        }

        if (forcerDefilement) {
          window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        }
      }

      function appliquerEtat(etat, forcerDefilement) {
        etatCourant = etat;

        var heureBenin = etat.infosBenin ? etat.infosBenin.horodatageBenin : '';
        if (etat.enPause) {
          pointStatut.classList.add('pause');
          texteStatut.textContent = 'En pause' + (heureBenin ? ' · Cotonou ' + heureBenin : '');
          btnPause.textContent = 'Reprendre';
          btnPause.classList.add('actif-pause');
          afficherBandeau('Discussion en pause. Aucun message automatique ne sera envoyé.', 0);
        } else if (etat.sommeilBenin) {
          pointStatut.classList.add('pause');
          texteStatut.textContent = 'Naïma & Yann dorment' + (heureBenin ? ' · Cotonou ' + heureBenin : '');
          btnPause.textContent = 'Pause';
          btnPause.classList.remove('actif-pause');
          if (bandeau.textContent.indexOf('en pause') !== -1) {
            afficherBandeau('', 0);
          }
        } else {
          pointStatut.classList.remove('pause');
          texteStatut.textContent = 'Naïma & Yann · autonome' + (heureBenin ? ' · Cotonou ' + heureBenin : '');
          btnPause.textContent = 'Pause';
          btnPause.classList.remove('actif-pause');
          if (bandeau.textContent.indexOf('en pause') !== -1) {
            afficherBandeau('', 0);
          }
        }

        var qG = etat.quotaGemini || { requetes: 0, limiteJour: 130 };
        var qO = etat.quotaOpenRouter || { requetes: 0, limiteJour: 45 };
        var nb = etat.nbAujourdhui || 0;
        compteurDiscret.textContent =
          nb + ' msg' + (nb > 1 ? 's' : '') + ' · G ' + qG.requetes + '/' + qG.limiteJour + ' · OR ' + qO.requetes + '/' + qO.limiteJour;

        if (!etat.cleGeminiConfiguree && !etat.modeDemoLocal && !etat.cleOpenRouterConfiguree) {
          afficherBandeau('Ajoute les secrets CLE_GEMINI et CLE_OPENROUTER dans Cloudflare.', 0);
        } else if (!etat.cleGeminiConfiguree && !etat.modeDemoLocal) {
          afficherBandeau('Secret CLE_GEMINI manquant dans Cloudflare.', 0);
        } else if (!etat.cleOpenRouterConfiguree && !etat.modeDemoLocal) {
          afficherBandeau('Secret CLE_OPENROUTER manquant dans Cloudflare.', 0);
        } else if (etat.modeDemoLocal) {
          badgeDemo.hidden = false;
          noteModele.textContent = 'Naïma (Gemini) · Yann (OpenRouter) — aperçu local';
        } else {
          badgeDemo.hidden = true;
          noteModele.textContent = 'Naïma (' + (etat.modeleGemini || 'gemini') + ') · Yann (' + (etat.modeleOpenRouter || 'openrouter') + ')';
        }

        rendreDiscussion(etat, forcerDefilement);
      }

      async function chargerEtat(forcerDefilement) {
        try {
          var rep = await fetch('/api/etat', { cache: 'no-store' });
          if (rep.status === 401) {
            window.location.reload();
            return;
          }
          if (!rep.ok) return;
          var data = await rep.json();
          appliquerEtat(data, Boolean(forcerDefilement));
        } catch (e) {
          // Silencieux : on réessaiera au prochain rafraîchissement
        }
      }

      btnPause.addEventListener('click', async function () {
        if (!etatCourant) return;
        btnPause.disabled = true;
        try {
          var rep = await fetch('/api/pause', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ enPause: !etatCourant.enPause })
          });
          if (rep.status === 401) { window.location.reload(); return; }
          var data = await rep.json().catch(function () { return {}; });
          if (data.ok && typeof data.enPause === 'boolean') {
            etatCourant.enPause = data.enPause;
            appliquerEtat(etatCourant, false);
          }
        } finally {
          btnPause.disabled = false;
        }
      });

      async function declencherAmi(cible, bouton, texteRepos, texteAction) {
        btnNaima.disabled = true;
        btnYann.disabled = true;
        bouton.textContent = texteAction;
        try {
          var rep = await fetch('/api/generer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cible: cible })
          });
          if (rep.status === 401) { window.location.reload(); return; }
          var data = await rep.json().catch(function () { return {}; });

          if (data.ok && data.message) {
            if (data.secoursDemoLocal) {
              afficherBandeau('Aperçu local : clé chargée, mais le réseau du sandbox bloque Google/OpenRouter (message démo affiché). Sur ton PC ou sur Cloudflare, le vrai message arrive.', 6000);
            } else {
              afficherBandeau('', 0);
            }
          } else if (data.message) {
            afficherBandeau(data.message, 4500);
          } else {
            afficherBandeau('Ami occupé pour le moment.', 4000);
          }
          await chargerEtat(true);
        } catch (e) {
          afficherBandeau('Ami occupé pour le moment.', 4000);
        } finally {
          btnNaima.disabled = false;
          btnYann.disabled = false;
          bouton.textContent = texteRepos;
        }
      }

      btnNaima.addEventListener('click', function () {
        declencherAmi('naima', btnNaima, 'Naïma (test)', 'Naïma écrit…');
      });

      btnYann.addEventListener('click', function () {
        declencherAmi('yann', btnYann, 'Yann (test)', 'Yann écrit…');
      });

      btnQuitter.addEventListener('click', async function () {
        btnQuitter.disabled = true;
        try {
          await fetch('/api/deconnexion', { method: 'POST' });
        } finally {
          window.location.reload();
        }
      });

      chargerEtat(true);
      setInterval(function () {
        chargerEtat(false);
      }, 25000);
    })();
  </script>
</body>
</html>`;
}
