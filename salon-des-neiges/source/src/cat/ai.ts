/**
 * Le chat pense grâce au programme Cloudflare de Teddy. Seule son adresse est ici :
 * la clé de l'IA reste chez Cloudflare, dans un secret que ce site ne voit jamais.
 * Sans réponse, null : le chat se sert de ses phrases prêtes.
 */
import type { CatAction } from './talk.ts';
import { MESSAGE_MAX, tidy } from './memory.ts';

export const BRAIN_URL = 'https://shy-meadow-a6b4.moncoeurcapa.workers.dev/';
const ACTIONS: CatAction[] = ['aucune', 'cheminee_allumer', 'cheminee_eteindre', 'train_marche', 'train_arret', 'me_guider', 'temps_restant', 'venir', 'dormir', 'musique_lire', 'musique_pause', 'meteo_neige', 'meteo_soleil', 'meteo_pluie', 'meteo_fonte'];
export type Line = { de: 'chat' | 'joueur'; texte: string };
export type Thought = { text: string; action: CatAction };
/** délai avant de redemander à l'IA, selon ce qui l'a empêchée de répondre */
const REST: Record<string, number> = { trop_de_messages: 20_000, quota: 120_000, erreur_ia: 45_000, indisponible: 20_000, cle_absente: 600_000, pays: 3_600_000 };

/** Ce qui s'est passé au dernier message, pour le mode test. Jamais montré au visiteur. */
export type Report = {
  at: number;
  /** faux : rien n'est parti, et `pause` dit pourquoi ; le reste décrit alors l'essai précédent */
  called: boolean;
  pause?: string;
  ms: number;
  http?: number; source?: string; raison?: string;
  /** message de Google, transmis par le programme Cloudflare */
  detail?: string;
  /** l'erreur exacte, si le programme n'a pas répondu normalement */
  error?: string;
  text?: string;
};

export class CatMind {
  last: Report | null = null;
  private history: Line[] = [];
  private until = 0;
  private get: typeof fetch;
  private now: () => number;
  constructor(get: typeof fetch = (...a) => fetch(...a), now = () => Date.now()) { this.get = get; this.now = now; }
  /** note un échange, pour la suite de la conversation */
  note(de: Line['de'], texte: string) { this.history = [...this.history, { de, texte: tidy(texte, MESSAGE_MAX) }].slice(-6); }
  /** l'IA est-elle joignable pour l'instant ? */
  get awake() { return this.now() >= this.until; }
  /** le dernier message est resté sans réponse de l'IA */
  failing = false;
  /** mode test : redemande tout de suite, sans attendre la fin de la pause */
  probe(message: string, name: string, memories: string[]) { this.until = 0; return this.think(message, name, memories); }
  private rest(ms: number) { this.until = this.now() + ms; return null; }

  async think(message: string, name: string, memories: string[]): Promise<Thought | null> {
    const text = tidy(message, MESSAGE_MAX);
    if (!text) return null;
    const at = this.now(), skip = (pause: string) => { this.last = { ...this.last, at, called: false, ms: 0, pause }; this.failing = true; return null; };
    if (!this.awake) return skip(`pause, nouvel essai possible dans ${Math.ceil((this.until - at) / 1000)} s`);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return skip('appareil hors ligne');
    const report: Report = this.last = { at, called: true, ms: 0 };
    try {
      const r = await this.get(BRAIN_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', referrerPolicy: 'origin', signal: AbortSignal.timeout(14_000),
        body: JSON.stringify({ message: text, nomChat: name, souvenirs: memories, historique: this.history }),
      });
      report.http = r.status;
      const raw = await r.text();
      let o: { reponse?: unknown; action?: unknown; source?: unknown; raison?: unknown; detail?: unknown; erreur?: unknown };
      try { o = JSON.parse(raw) ?? {}; } catch { report.error = `réponse illisible : ${tidy(raw, 160) || 'vide'}`; return this.rest(15_000); }
      const said = typeof o.reponse === 'string' ? tidy(o.reponse, 500) : '';
      if (o.source !== undefined) report.source = String(o.source);
      if (o.raison !== undefined) report.raison = String(o.raison);
      if (typeof o.detail === 'string') report.detail = tidy(o.detail, 400);
      if (o.erreur !== undefined) report.error = String(o.erreur);
      report.text = said;
      if (o.source !== 'ia') return this.rest(REST[String(o.raison)] ?? 0);
      return said ? { text: said, action: ACTIONS.includes(o.action as CatAction) ? (o.action as CatAction) : 'aucune' } : null;
    } catch (e) {
      const x = e as Error;
      report.error = x.name === 'TimeoutError' ? 'pas de réponse en 14 secondes' : `${x.name} : ${x.message}`;
      return this.rest(15_000);
    } finally { report.ms = this.now() - at; this.failing = report.source !== 'ia' || !report.text; }
  }
}
