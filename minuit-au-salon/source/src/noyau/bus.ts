/** Petit bus d'évènements typé, partagé par les modules. */
export interface Evenements {
  date: void; // la date (ou la cible) a changé
  minuit: void; // passage à la cible
  finalDebut: void;
  finalFin: void;
  voeux: void;
  reglages: void;
  qualite: string;
}
type Cb<T> = (v: T) => void;
const abonnes = new Map<keyof Evenements, Set<Cb<never>>>();
export function sur<K extends keyof Evenements>(nom: K, cb: Cb<Evenements[K]>): () => void {
  let s = abonnes.get(nom);
  if (!s) abonnes.set(nom, (s = new Set()));
  s.add(cb as Cb<never>);
  return () => s.delete(cb as Cb<never>);
}
export function emettre<K extends keyof Evenements>(nom: K, ...v: Evenements[K] extends void ? [] : [Evenements[K]]): void {
  abonnes.get(nom)?.forEach((cb) => (cb as Cb<unknown>)(v[0]));
}
