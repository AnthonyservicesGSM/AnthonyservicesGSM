/** Appli installable : mémoire hors ligne et bouton « Installer ». */
type Ask = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let ask: Ask | null = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as Ask; });
window.addEventListener('appinstalled', () => { ask = null; });
export const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !document.fullscreenElement || (navigator as { standalone?: boolean }).standalone === true;
/** le navigateur propose-t-il l'installation en un geste ? */
export const canInstall = () => ask !== null;
export const isApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export async function install() { const a = ask; if (!a) return false; ask = null; await a.prompt(); return (await a.userChoice).outcome === 'accepted'; }
/** après l'arrivée dans le salon : le réseau est libre, on garde les fichiers utilisés */
export async function offline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('./sw.js'); const r = await navigator.serviceWorker.ready;
    setTimeout(() => r.active?.postMessage({ used: [...new Set(performance.getEntriesByType('resource').map((e) => e.name.split('#')[0]))] }), 4000);
  } catch { /* le salon marche aussi sans */ }
}
