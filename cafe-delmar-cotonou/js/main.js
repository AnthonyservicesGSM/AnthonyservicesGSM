/**
 * Café Delmar Cotonou — Application principale (UI vitrine + visite 3D au défilement).
 * Conçu pour fonctionner :
 *  - en ligne sur GitHub Pages (chemins relatifs ./..., zéro dépendance obligatoire au réseau externe) ;
 *  - dans un aperçu local ou une iframe sandboxée sans réseau (secours embarqué des photos et du logo, fallback sans WebGL).
 */
import * as THREE from './vendor/three.module.min.js';
import {
  RESTAURANT,
  buildWhatsAppLink,
} from './data/restaurant.js';
import {
  MENU_CATEGORIES,
  MENU_ITEMS,
  FEATURED_DISHES,
  GALLERY_ITEMS,
  formatFCFA,
} from './data/menu.js';
import { CHAPTER_KEYFRAMES } from './camera/keyframes.js';
import { createDelmarWorld } from './scene/world.js';
import { createTextureSet } from './scene/textures.js';
import { createMaterials } from './scene/materials.js';
import { ScrollTour } from './camera/scrollTour.js';
import { EMBEDDED_PHOTOS, EMBEDDED_LOGO_URI } from './data/embeddedPhotos.js';
import { featuredDishesHtml, menuTabsHtml, menuGroupsHtml, galleryGridHtml } from './ui/menuHtml.js';

/* ------------------------------------------------------------------ */
/* Utilitaires                                                         */
/* ------------------------------------------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const reducedMotionQuery = typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeStorageGet(key) {
  try { return window.localStorage ? window.localStorage.getItem(key) : null; } catch (_) { return null; }
}
function safeStorageSet(key, value) {
  try { if (window.localStorage) window.localStorage.setItem(key, value); } catch (_) { /* mode privé ou iframe opaque */ }
}

let toastTimer = null;
function showToast(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('is-visible');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2800);
}

/* ------------------------------------------------------------------ */
/* Secours d'images intégrées (si les chemins relatifs ne sont pas     */
/* résolubles, par ex. aperçu de fichier isolé sans serveur de fichiers)*/
/* ------------------------------------------------------------------ */
let relativeAssetsWork = true; // par défaut optimiste pour le déploiement HTTP et le SEO
const pendingDomFixers = [];

function normalizeAssetKey(rawUrl) {
  if (!rawUrl) return '';
  const withoutHash = rawUrl.split('#')[0].split('?')[0];
  const norm = withoutHash.replace(/^\.\//, '').replace(/^\//, '');
  if (norm.startsWith('assets/images/')) return norm;
  const idx = norm.indexOf('assets/images/');
  if (idx >= 0) return norm.slice(idx);
  return norm;
}

function resolveAssetUrl(relPath) {
  const clean = relPath.replace(/^\.\//, '');
  if (!relativeAssetsWork && EMBEDDED_PHOTOS[clean]) return EMBEDDED_PHOTOS[clean];
  if (!relativeAssetsWork && clean === 'assets/brand/logo.svg') return EMBEDDED_LOGO_URI;
  return `./${clean}`;
}

function applyEmbeddedFallbackToDom() {
  $$('img').forEach((img) => {
    const raw = img.getAttribute('src') || '';
    if (raw.startsWith('data:')) return;
    const norm = normalizeAssetKey(raw);
    const isLogo = norm.includes('logo.svg') || raw.endsWith('assets/brand/logo.svg');
    if (isLogo) {
      img.src = EMBEDDED_LOGO_URI;
    } else if (EMBEDDED_PHOTOS[norm]) {
      img.src = EMBEDDED_PHOTOS[norm];
    }
  });
  $$('.card-photo, .dish-photo-box, .gallery-img-btn').forEach((box) => {
    const varName = box.classList.contains('dish-photo-box') ? '--dish-bg' : '--bg-img';
    const styleBg = box.style.getPropertyValue(varName) || '';
    const m = styleBg.match(/assets\/images\/[a-z0-9-]+\.jpg/i);
    if (m && EMBEDDED_PHOTOS[m[0]]) {
      box.style.setProperty(varName, `url("${EMBEDDED_PHOTOS[m[0]]}")`);
    }
  });
}

const OPAQUE_OR_FILE_ORIGIN = (typeof window !== 'undefined')
  && (window.location.protocol === 'file:' || window.location.protocol === 'about:' || window.location.origin === 'null');
if (OPAQUE_OR_FILE_ORIGIN) relativeAssetsWork = false;

function testRelativeAssets() {
  return new Promise((resolve) => {
    if (!relativeAssetsWork) {
      applyEmbeddedFallbackToDom();
      resolve(false);
      return;
    }
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      relativeAssetsWork = ok;
      if (!ok) {
        applyEmbeddedFallbackToDom();
        pendingDomFixers.forEach((fn) => { try { fn(); } catch (_) {} });
      }
      resolve(ok);
    };
    const probe = new Image();
    probe.onload = () => finish(probe.naturalWidth > 0);
    probe.onerror = () => finish(false);
    probe.src = './assets/images/grande-veranda-paillote.jpg';
    setTimeout(() => finish(false), 1500);
  });
}

// Sécurité supplémentaire : si une image du DOM échoue individuellement, la remplacer par son secours local.
document.addEventListener('error', (e) => {
  const target = e.target;
  if (target && target.tagName === 'IMG') {
    const raw = target.getAttribute('src') || '';
    if (raw.startsWith('data:') || target.dataset.fallbackApplied) return;
    const norm = normalizeAssetKey(raw);
    if ((raw.includes('logo.svg') || norm.includes('logo.svg')) ) {
      target.dataset.fallbackApplied = '1';
      target.src = EMBEDDED_LOGO_URI;
    } else if (EMBEDDED_PHOTOS[norm]) {
      target.dataset.fallbackApplied = '1';
      target.src = EMBEDDED_PHOTOS[norm];
    }
  }
}, true);

/* ------------------------------------------------------------------ */
/* Données & état commande / filtres / lightbox                         */
/* ------------------------------------------------------------------ */
const allItemIndex = new Map(MENU_ITEMS.map((item) => [item.id, item]));
const CART_STORAGE_KEY = 'cafe-delmar-cotonou-commande-v1';
const cart = new Map(); // id -> quantité
let orderMode = 'Sur place';
let activeMenuFilter = 'all';
let galleryFilter = 'all';
let visibleGalleryIndices = GALLERY_ITEMS.map((_, i) => i);
let lightboxList = GALLERY_ITEMS.map((_, i) => i);
let lightboxPos = 0;
let lastFocusedBeforeModal = null;

// Restaurer une sélection éventuelle
try {
  const rawSaved = safeStorageGet(CART_STORAGE_KEY);
  if (rawSaved) {
    const parsed = JSON.parse(rawSaved);
    if (parsed && typeof parsed === 'object') {
      for (const [id, val] of Object.entries(parsed)) {
        if (val && typeof val === 'object' && Number(val.qty) > 0) {
          cart.set(id, { name: String(val.name || 'Plat'), price: Number(val.price || 0), qty: Math.min(30, Math.floor(Number(val.qty))) });
        }
      }
    }
  }
} catch (_) { /* ignore */ }

function saveCart() {
  const toSave = {};
  for (const [id, entry] of cart.entries()) {
    if (entry && entry.qty > 0) toSave[id] = entry;
  }
  safeStorageSet(CART_STORAGE_KEY, JSON.stringify(toSave));
}

/* ------------------------------------------------------------------ */
/* Menu : plats phares + menu complet en texte clair                   */
/* ------------------------------------------------------------------ */
function renderFeaturedDishes() {
  const container = $('#featured-dishes');
  if (!container) return;
  container.innerHTML = featuredDishesHtml(resolveAssetUrl);
  pendingDomFixers.push(() => {
    $$('.dish-card img', container).forEach((img, i) => {
      const f = FEATURED_DISHES[i];
      if (f) img.src = resolveAssetUrl(f.image);
    });
    $$('.dish-photo-box', container).forEach((box, i) => {
      const f = FEATURED_DISHES[i];
      if (f) box.style.setProperty('--dish-bg', `url("${resolveAssetUrl(f.image)}")`);
    });
  });
}

function renderMenuTabs() {
  const tabs = $('#menu-tabs');
  if (!tabs) return;
  tabs.innerHTML = menuTabsHtml(activeMenuFilter);
}

function renderMenuItems() {
  const host = $('#menu-groups');
  if (!host) return;
  host.innerHTML = menuGroupsHtml(activeMenuFilter);
}

// Délégation de clic centralisée (compatible HTML pré-généré et re-rendus dynamiques)
/**
 * Aller directement à une section de la vitrine (Menu, Photos, Avis, Infos) ou à #accueil.
 * Sort proprement de l'immersion 3D (plus de pastille, dock ou rail résiduel sur la zone crème).
 */
function jumpToVitrine(target) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return;
  closeMobileNav();
  closeHotspotPopover();
  if (activeTour) {
    if (activeTour.autoPlay && typeof activeTour.setAutoPlay === 'function') activeTour.setAutoPlay(false);
    activeTour.enabled = true;
  }
  const headerH = document.querySelector('.site-header')?.offsetHeight || 76;
  const vitrineEl = document.getElementById('vitrine-content');
  const vDocTop = vitrineEl ? (vitrineEl.getBoundingClientRect().top + window.scrollY) : Infinity;
  const elDocTop = el.getBoundingClientRect().top + window.scrollY;
  let targetY;
  const isAccueil = el.id === 'accueil' || el.closest('#accueil');
  if (isAccueil) {
    targetY = 0;
  } else {
    targetY = Math.max(vDocTop, elDocTop - headerH - 12);
    if (!Number.isFinite(targetY)) targetY = elDocTop - headerH - 12;
  }
  targetY = Math.max(0, Math.round(targetY));

  const root = document.documentElement;
  const prev = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  window.scrollTo(0, targetY);
  root.style.scrollBehavior = prev;

  const inTour = !isAccueil ? false : targetY < (vDocTop - window.innerHeight * 0.35);
  document.body.classList.toggle('in-tour', inTour);
  if (!inTour) {
    closeHotspotPopover();
    document.querySelectorAll('#hotspot-layer .hs-pin').forEach((p) => { p.style.display = 'none'; });
  }
  window.dispatchEvent(new Event('scroll'));
  requestAnimationFrame(() => { updateNavActiveByScroll(); });
  setTimeout(() => { updateNavActiveByScroll(); }, 80);
}

document.addEventListener('click', (e) => {
  const addBtn = e.target.closest('[data-add-id]');
  if (addBtn) {
    const id = addBtn.dataset.addId;
    const existing = cart.get(id);
    const fallback = allItemIndex.get(id);
    const name = addBtn.dataset.addName || (existing && existing.name) || (fallback && fallback.name) || 'Plat';
    const price = Number(addBtn.dataset.addPrice || (existing && existing.price) || (fallback && fallback.price) || 0);
    const qty = (existing ? existing.qty : 0) + 1;
    cart.set(id, { name, price, qty: Math.min(30, qty) });
    saveCart();
    updateCartUI();
    showToast(`Ajouté à votre commande : ${name}`);
    pulseFab();
    return;
  }

  const tabBtn = e.target.closest('[data-menu-filter]');
  if (tabBtn) {
    activeMenuFilter = tabBtn.dataset.menuFilter || 'all';
    renderMenuTabs();
    renderMenuItems();
    return;
  }

  const featPhotoBtn = e.target.closest('[data-feat-photo]');
  if (featPhotoBtn) {
    const f = FEATURED_DISHES[Number(featPhotoBtn.dataset.featPhoto) || 0];
    if (f) {
      const gi = Math.max(0, GALLERY_ITEMS.findIndex((g) => g.src === f.image));
      openLightboxFromList(GALLERY_ITEMS.map((_, i) => i), gi);
    }
    return;
  }

  const galBtn = e.target.closest('[data-gal-index]');
  if (galBtn) {
    const gIdx = Number(galBtn.dataset.galIndex) || 0;
    openLightboxFromList(visibleGalleryIndices.slice(), gIdx);
    return;
  }

  const openRes = e.target.closest('[data-open-reserve]');
  if (openRes) {
    openModal('#reserve-modal');
    return;
  }

  const openPhotoBtn = e.target.closest('[data-open-photo]');
  if (openPhotoBtn) {
    const idx = Number(openPhotoBtn.dataset.openPhoto) || 0;
    openLightboxFromList(GALLERY_ITEMS.map((_, i) => i), idx);
    return;
  }

  const gotoChap = e.target.closest('[data-goto-chapter]');
  if (gotoChap && activeTour) {
    e.preventDefault();
    closeMobileNav();
    activeTour.goToChapter(Number(gotoChap.dataset.gotoChapter) || 0);
    return;
  }
  if (gotoChap && !activeTour) {
    // Mode photos animées (sans WebGL) : les étapes du rail mènent quand même à la carte du chapitre voulu
    e.preventDefault();
    closeMobileNav();
    const idx = Number(gotoChap.dataset.gotoChapter) || 0;
    const sec = document.querySelector(`.tour-chapter[data-chapter="${idx}"]`) || $$('.tour-chapter')[idx];
    if (sec) {
      const root = document.documentElement;
      const prev = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, sec.getBoundingClientRect().top + window.scrollY);
      root.style.scrollBehavior = prev;
    }
    return;
  }

  const gotoMenu = e.target.closest('[data-goto-menu]');
  if (gotoMenu) {
    e.preventDefault();
    jumpToVitrine('#menu');
    return;
  }

  const anchorLink = e.target.closest('a[href^="#"]');
  if (anchorLink) {
    const href = anchorLink.getAttribute('href');
    if (href === '#accueil') {
      e.preventDefault();
      jumpToVitrine('#accueil');
      return;
    }
    if (['#menu', '#photos', '#avis', '#infos'].includes(href)) {
      e.preventDefault();
      jumpToVitrine(href);
      return;
    }
  }

  const copyBtn = e.target.closest('[data-copy]');
  if (copyBtn) {
    copyText(copyBtn.dataset.copy, `Copié : ${copyBtn.dataset.copy}`);
  }
});

function pulseFab() {
  const fab = $('#cart-fab');
  if (!fab) return;
  fab.animate?.([
    { transform: 'scale(1)' },
    { transform: 'scale(1.07)' },
    { transform: 'scale(1)' },
  ], { duration: 260, easing: 'ease-out' });
}

/* ------------------------------------------------------------------ */
/* Tiroir « Ma commande »                                              */
/* ------------------------------------------------------------------ */
function cartTotals() {
  let count = 0, total = 0;
  for (const entry of cart.values()) {
    if (!entry || entry.qty <= 0) continue;
    count += entry.qty;
    total += entry.price * entry.qty;
  }
  return { count, total };
}

function updateCartUI() {
  const { count, total } = cartTotals();
  const fab = $('#cart-fab');
  const topLabel = $('#order-open-top-label');
  if (topLabel) topLabel.textContent = `Ma commande (${count})`;
  if (fab) {
    fab.hidden = count === 0;
    const txt = $('#cart-fab-text');
    if (txt) txt.textContent = `Ma commande (${count})`;
  }

  const itemsHost = $('#order-items');
  const footer = $('#order-footer');
  if (!itemsHost) return;

  if (count === 0) {
    itemsHost.innerHTML = `
      <div class="order-empty">
        <p>Votre sélection est encore vide.<br>Ajoutez vos plats ou boissons depuis le menu pour envoyer votre commande sur WhatsApp.</p>
        <button type="button" class="btn btn-teal" id="order-go-menu">Parcourir le menu</button>
      </div>`;
    $('#order-go-menu')?.addEventListener('click', () => {
      closeOrderDrawer();
      jumpToVitrine('#menu');
    });
    if (footer) footer.hidden = true;
  } else {
    if (footer) footer.hidden = false;
    itemsHost.innerHTML = Array.from(cart.entries()).filter(([, entry]) => entry && entry.qty > 0).map(([id, entry]) => {
      return `
        <div class="order-line">
          <div class="ol-info">
            <strong>${escapeHtml(entry.name)}</strong>
            <small>${formatFCFA(entry.price)} / portion</small>
          </div>
          <div class="qty-ctrl" aria-label="Quantité pour ${escapeHtml(entry.name)}">
            <button type="button" class="qty-btn" data-cart-dec="${escapeHtml(id)}" aria-label="Diminuer la quantité">−</button>
            <span class="qty-val">${entry.qty}</span>
            <button type="button" class="qty-btn" data-cart-inc="${escapeHtml(id)}" aria-label="Augmenter la quantité">+</button>
          </div>
        </div>`;
    }).join('');

    $$('[data-cart-inc]', itemsHost).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.cartInc;
      const entry = cart.get(id);
      if (entry) { entry.qty = Math.min(30, entry.qty + 1); saveCart(); updateCartUI(); }
    }));
    $$('[data-cart-dec]', itemsHost).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.cartDec;
      const entry = cart.get(id);
      if (entry) {
        entry.qty -= 1;
        if (entry.qty <= 0) cart.delete(id);
        saveCart();
        updateCartUI();
      }
    }));

    $('#order-total-value').textContent = formatFCFA(total);
    const lines = [];
    for (const entry of cart.values()) {
      if (entry && entry.qty > 0) lines.push(`• ${entry.qty} × ${entry.name} — ${formatFCFA(entry.price * entry.qty)}`);
    }
    const msg = `Bonjour Café Delmar Cotonou 👋\nJe souhaite commander (${orderMode}) :\n\n${lines.join('\n')}\n\nTotal estimé (prix indicatifs) : ${formatFCFA(total)}\nMerci de me confirmer les disponibilités et le montant !`;
    const waLink = $('#order-send-wa');
    if (waLink) waLink.href = buildWhatsAppLink(msg);
  }

  $$('.mode-btn').forEach((b) => {
    const active = b.dataset.orderMode === orderMode;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}

$$('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    orderMode = btn.dataset.orderMode || 'Sur place';
    updateCartUI();
  });
});

let drawerOpen = false;
function openOrderDrawer() {
  const drawer = $('#order-drawer');
  const backdrop = $('#order-backdrop');
  if (!drawer || !backdrop) return;
  updateCartUI();
  drawer.hidden = false;
  drawer.setAttribute('aria-hidden', 'false');
  backdrop.hidden = false;
  drawerOpen = true;
  document.body.classList.add('modal-open');
  $('#order-close')?.focus({ preventScroll: true });
}
function closeOrderDrawer() {
  const drawer = $('#order-drawer');
  const backdrop = $('#order-backdrop');
  if (!drawer || drawer.hidden) return;
  drawer.hidden = true;
  drawer.setAttribute('aria-hidden', 'true');
  if (backdrop) backdrop.hidden = true;
  drawerOpen = false;
  if (!$('.modal-backdrop:not([hidden])')) document.body.classList.remove('modal-open');
}

$('#cart-fab')?.addEventListener('click', openOrderDrawer);
$('#order-open-top')?.addEventListener('click', openOrderDrawer);
$('#order-close')?.addEventListener('click', closeOrderDrawer);
$('#order-backdrop')?.addEventListener('click', closeOrderDrawer);

/* ------------------------------------------------------------------ */
/* Modales génériques (réservation, lightbox)                          */
/* ------------------------------------------------------------------ */
function syncBodyModalLock() {
  const anyOpen = $$('.modal-backdrop').some((m) => !m.hidden) || drawerOpen;
  document.body.classList.toggle('modal-open', anyOpen);
}

function openModal(selector) {
  const modal = $(selector);
  if (!modal) return;
  lastFocusedBeforeModal = document.activeElement;
  modal.hidden = false;
  syncBodyModalLock();
  if (selector === '#reserve-modal') {
    setupReserveFormDefaults();
    setTimeout(() => $('#reserve-form input[name="name"]')?.focus({ preventScroll: true }), 30);
  }
}

function closeModal(modalOrSelector) {
  const modal = typeof modalOrSelector === 'string' ? $(modalOrSelector) : modalOrSelector;
  if (!modal || modal.hidden) return;
  modal.hidden = true;
  syncBodyModalLock();
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus({ preventScroll: true });
  }
}

$$('[data-close-modal]').forEach((b) => b.addEventListener('click', (e) => {
  const m = e.target.closest('.modal-backdrop');
  if (m) closeModal(m);
}));

$$('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal(backdrop);
  });
});

function setupReserveFormDefaults() {
  const form = $('#reserve-form');
  if (!form) return;
  const dateInput = form.querySelector('input[name="date"]');
  if (dateInput) {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    dateInput.min = `${y}-${m}-${day}`;
    if (!dateInput.value || dateInput.value < dateInput.min) dateInput.value = dateInput.min;
  }
}

$('#reserve-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim();
  const guests = String(fd.get('guests') || '2');
  const date = String(fd.get('date') || '').trim();
  const time = String(fd.get('time') || '').trim();
  const note = String(fd.get('note') || '').trim();

  let prettyDate = date;
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, d] = date.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    prettyDate = dateObj.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  const lines = [
    'Bonjour Café Delmar Cotonou 👋',
    'Je souhaite réserver une table :',
    '',
    `• Nom : ${name || 'Non précisé'}`,
    `• Nombre de personnes : ${guests}`,
    `• Date : ${prettyDate}`,
    `• Heure d’arrivée : ${time.replace(':', 'h')}`,
  ];
  if (note) lines.push(`• Précision : ${note}`);
  lines.push('', 'Merci de me confirmer la disponibilité !');

  const url = buildWhatsAppLink(lines.join('\n'));
  // Ouvre directement l'application WhatsApp sans ouvrir d'onglet navigateur
  window.location.href = url;
  showToast('Ouverture de WhatsApp pour envoyer votre réservation…');
  closeModal('#reserve-modal');
});

/* ------------------------------------------------------------------ */
/* Lightbox photos                                                     */
/* ------------------------------------------------------------------ */
function openLightboxFromList(listIndices, startIndexInGallery) {
  lightboxList = listIndices.slice();
  let pos = lightboxList.indexOf(startIndexInGallery);
  if (pos < 0) {
    lightboxList = GALLERY_ITEMS.map((_, i) => i);
    pos = Math.max(0, GALLERY_ITEMS.indexOf(GALLERY_ITEMS[startIndexInGallery] || GALLERY_ITEMS[0]));
  }
  lightboxPos = Math.max(0, pos);
  lastFocusedBeforeModal = document.activeElement;
  updateLightboxContent();
  openModal('#lightbox');
  $('#lightbox-close')?.focus({ preventScroll: true });
}

function updateLightboxContent() {
  const idx = lightboxList[lightboxPos] ?? 0;
  const item = GALLERY_ITEMS[idx] || GALLERY_ITEMS[0];
  const img = $('#lightbox-img');
  if (img) {
    img.src = resolveAssetUrl(item.src);
    img.alt = item.alt || item.title;
    img.width = item.w || 390;
    img.height = item.h || 278;
  }
  $('#lightbox-title').textContent = item.title;
  $('#lightbox-desc').textContent = `${item.caption} — Café Delmar Cotonou`;
  $('#lightbox-count').textContent = `${lightboxPos + 1} / ${lightboxList.length}`;
}

function stepLightbox(delta) {
  if (!lightboxList.length) return;
  lightboxPos = (lightboxPos + delta + lightboxList.length) % lightboxList.length;
  updateLightboxContent();
}

$('#lightbox-close')?.addEventListener('click', () => closeModal('#lightbox'));
$('#lightbox-prev')?.addEventListener('click', () => stepLightbox(-1));
$('#lightbox-next')?.addEventListener('click', () => stepLightbox(1));

// Glisser tactile gauche/droite dans la lightbox
(() => {
  const lb = $('#lightbox');
  if (!lb) return;
  let sx = 0, sy = 0;
  lb.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  lb.addEventListener('pointerup', (e) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) stepLightbox(dx < 0 ? 1 : -1);
  });
})();

/* ------------------------------------------------------------------ */
/* Galerie photos réelles (jamais recadrées ni étirées)                */
/* ------------------------------------------------------------------ */
function renderGallery() {
  const grid = $('#gallery-grid');
  if (!grid) return;
  grid.innerHTML = galleryGridHtml(resolveAssetUrl);
  applyGalleryFilter();
  pendingDomFixers.push(() => {
    $$('.gallery-card img', grid).forEach((img, i) => {
      const g = GALLERY_ITEMS[i];
      if (g) img.src = resolveAssetUrl(g.src);
    });
  });
}

function applyGalleryFilter() {
  galleryFilter = $('#gallery-tabs .filter-pill.is-active')?.dataset.galleryFilter || galleryFilter;
  visibleGalleryIndices = [];
  GALLERY_ITEMS.forEach((g, i) => {
    if (galleryFilter === 'all' || g.category === galleryFilter) visibleGalleryIndices.push(i);
  });
  $$('.gallery-card').forEach((card, i) => {
    card.hidden = !(galleryFilter === 'all' || card.dataset.galCat === galleryFilter);
  });
  void galleryFilter;
}

$$('[data-gallery-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    galleryFilter = btn.dataset.galleryFilter;
    $$('[data-gallery-filter]').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    applyGalleryFilter();
  });
});

/* ------------------------------------------------------------------ */
/* Navigation principale & menus                                       */
/* ------------------------------------------------------------------ */
const navToggle = $('#nav-toggle');
const mainNav = $('#main-nav');

function closeMobileNav() {
  if (!mainNav || !navToggle) return;
  mainNav.classList.remove('is-open');
  navToggle.setAttribute('aria-expanded', 'false');
  navToggle.setAttribute('aria-label', 'Ouvrir le menu de navigation');
}

navToggle?.addEventListener('click', () => {
  const open = !mainNav.classList.contains('is-open');
  mainNav.classList.toggle('is-open', open);
  navToggle.setAttribute('aria-expanded', String(open));
  navToggle.setAttribute('aria-label', open ? 'Fermer le menu de navigation' : 'Ouvrir le menu de navigation');
});

$$('#main-nav a').forEach((a) => a.addEventListener('click', () => closeMobileNav()));

// Mettre à jour l'élément actif de la barre de navigation selon la section visible
const trackedSections = ['accueil', 'menu', 'photos', 'avis', 'infos']
  .map((id) => document.getElementById(id))
  .filter(Boolean);

function updateNavActiveByScroll() {
  const y = window.scrollY + window.innerHeight * 0.42;
  let currentId = 'accueil';
  for (const sec of trackedSections) {
    const docTop = sec.getBoundingClientRect().top + window.scrollY;
    if (docTop <= y) currentId = sec.id;
  }
  // Dans les chapitres de visite (2..6), « Visite 3D » reste actif
  const vitrine = $('#vitrine-content');
  if (vitrine && window.scrollY + window.innerHeight * 0.5 < vitrine.getBoundingClientRect().top + window.scrollY) {
    currentId = 'accueil';
  }
  $$('#main-nav .nav-link').forEach((link) => {
    const href = link.getAttribute('href') || '';
    link.classList.toggle('is-active', href === `#${currentId}`);
  });
}
window.addEventListener('scroll', () => {
  $('#site-header')?.classList.toggle('is-solid', window.scrollY > 40);
  updateNavActiveByScroll();
}, { passive: true });

/* ------------------------------------------------------------------ */
/* Infos pratiques : horloge de Cotonou, lien de partage officiel       */
/* ------------------------------------------------------------------ */
function updateCotonouClock() {
  const el = $('#cotonou-clock');
  if (!el) return;
  try {
    const fmt = new Intl.DateTimeFormat('fr-FR', {
      timeZone: RESTAURANT.timezone || 'Africa/Porto-Novo',
      hour: '2-digit',
      minute: '2-digit',
    });
    el.textContent = fmt.format(new Date());
  } catch (_) {
    const now = new Date(Date.now() + 60 * 60 * 1000);
    el.textContent = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
  }
}
updateCotonouClock();
setInterval(updateCotonouClock, 30000);

const visitUrlInput = $('#share-url-input');
if (visitUrlInput) visitUrlInput.value = RESTAURANT.githubVisitUrl;
const shareWa = $('#share-wa-btn');
if (shareWa) {
  shareWa.href = `whatsapp://send?text=${encodeURIComponent(`Café Delmar Cotonou — Cuisine locale et grillades au feu de bois 🍽️🔥\nVisite 3D, menu, photos et réservation ici : ${RESTAURANT.githubVisitUrl}`)}`;
}
$('#copy-visit-link-btn')?.addEventListener('click', () => {
  copyText(RESTAURANT.githubVisitUrl, 'Lien de visite copié !');
});

async function copyText(text, confirmationMessage) {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (_) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (_) { ok = false; }
  }
  showToast(ok ? confirmationMessage : `À copier : ${text}`);
}

/* ------------------------------------------------------------------ */
/* Touches globales : fermeture au clavier et navigation lightbox       */
/* ------------------------------------------------------------------ */
document.addEventListener('keydown', (e) => {
  const lb = $('#lightbox');
  if (lb && !lb.hidden) {
    if (e.key === 'Escape') { e.preventDefault(); closeModal(lb); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
    return;
  }
  if (e.key === 'Escape') {
    if (drawerOpen) closeOrderDrawer();
    else {
      $$('.modal-backdrop:not([hidden])').forEach((m) => closeModal(m));
      closeMobileNav();
      closeHotspotPopover();
    }
  }
});

/* ------------------------------------------------------------------ */
/* Initialisation du contenu statique interactif                        */
/* ------------------------------------------------------------------ */
renderFeaturedDishes();
renderMenuTabs();
renderMenuItems();
renderGallery();
if (!relativeAssetsWork) applyEmbeddedFallbackToDom();
updateCartUI();
updateNavActiveByScroll();
setupReserveFormDefaults();

/* Bouton du hero « Visite guidée automatique » */
let activeTour = null;
let activeWorld = null;
let sceneCamera = null;
let sceneRef = null;

$('#hero-start-tour')?.addEventListener('click', () => {
  if (activeTour) {
    $('#accueil')?.scrollIntoView({ behavior: 'auto' });
    activeTour.goToChapter(0);
    activeTour.setAutoPlay(true);
    showToast('Visite guidée lancée — utilisez la molette pour reprendre la main');
  } else {
    $('#menu')?.scrollIntoView({ behavior: 'smooth' });
    showToast('Découvrez notre menu en texte ci-dessous !');
  }
});

$('#auto-tour-btn')?.addEventListener('click', () => {
  if (activeTour) activeTour.setAutoPlay(!activeTour.autoPlay);
});

/* ------------------------------------------------------------------ */
/* Pastilles interactives de la scène 3D                               */
/* ------------------------------------------------------------------ */
const hotspotLayer = $('#hotspot-layer');
const popEl = $('#hotspot-pop');
let popForId = null;

// Sur smartphone, 1 pastille claire par chapitre au maximum (positions vérifiées dans le plan)
const MOBILE_PRIMARY_HS = {
  1: 'hs-banquettes',
  2: 'hs-cocktails',
  3: 'hs-poisson',
  4: 'hs-salon',
  5: 'hs-soirees',
};

let hotspotButtons = [];
function buildHotspotButtons(hotspots) {
  if (!hotspotLayer) return;
  hotspotLayer.innerHTML = '';
  hotspotButtons = hotspots.map((h) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hs-pin';
    btn.innerHTML = `<i aria-hidden="true"></i><span>${escapeHtml(h.label)}</span>`;
    btn.setAttribute('aria-label', `${h.label} — afficher les détails`);
    btn.style.display = 'none';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openHotspotPopover(h, btn);
    });
    hotspotLayer.appendChild(btn);
    return { def: h, el: btn };
  });
}

function openHotspotPopover(h, anchorBtn) {
  if (!popEl) return;
  popForId = h.id;
  $('#hotspot-pop-title').textContent = h.title || h.label;
  $('#hotspot-pop-text').textContent = h.text || '';
  const img = $('#hotspot-pop-img');
  const pIndex = Number.isInteger(h.photoIndex) ? h.photoIndex : GALLERY_ITEMS.findIndex((g) => g.src === h.photoSrc);
  const photoItem = GALLERY_ITEMS[pIndex >= 0 ? pIndex : 0];
  if (img && photoItem) {
    img.src = relativeAssetsWork ? resolveAssetUrl(photoItem.src) : (EMBEDDED_PHOTOS[photoItem.src] || photoItem.src);
    img.alt = photoItem.alt || photoItem.title;
  }
  const actions = $('#hotspot-pop-actions');
  actions.innerHTML = '';
  if (h.type === 'menu') {
    const btnMenu = document.createElement('button');
    btnMenu.type = 'button';
    btnMenu.className = 'btn btn-gold btn-xs';
    btnMenu.textContent = 'Voir au menu';
    btnMenu.addEventListener('click', () => {
      closeHotspotPopover();
      activeMenuFilter = h.menuCategory || 'all';
      renderMenuTabs();
      renderMenuItems();
      jumpToVitrine('#menu');
    });
    actions.appendChild(btnMenu);
  }
  if (photoItem) {
    const btnPhoto = document.createElement('button');
    btnPhoto.type = 'button';
    btnPhoto.className = 'btn btn-gold btn-xs';
    btnPhoto.textContent = 'Photo en grand ⤢';
    btnPhoto.addEventListener('click', () => {
      closeHotspotPopover();
      openLightboxFromList(GALLERY_ITEMS.map((_, i) => i), photoItem === GALLERY_ITEMS[pIndex] ? pIndex : 0);
    });
    actions.appendChild(btnPhoto);
  }
  if (h.type === 'infos') {
    const btnInfo = document.createElement('button');
    btnInfo.type = 'button';
    btnInfo.className = 'btn btn-gold btn-xs';
    btnInfo.textContent = 'Infos & itinéraire';
    btnInfo.addEventListener('click', () => {
      closeHotspotPopover();
      $('#infos')?.scrollIntoView({ behavior: reducedMotionQuery.matches ? 'auto' : 'smooth' });
    });
    actions.appendChild(btnInfo);
  }
  const btnWa = document.createElement('a');
  btnWa.className = 'btn btn-wa btn-xs';
  btnWa.rel = 'noopener';
  btnWa.textContent = h.type === 'menu' ? 'Commander' : 'Réserver';
  btnWa.href = buildWhatsAppLink(`Bonjour Café Delmar Cotonou 👋 Je découvre votre restaurant en 3D (${h.label}) et je souhaite ${h.type === 'menu' ? 'commander' : 'réserver une table'} !`);
  actions.appendChild(btnWa);

  popEl.hidden = false;
  // Positionner le popover à côté de l'ancre en restant dans l'écran
  const rect = anchorBtn.getBoundingClientRect();
  const popW = Math.min(340, window.innerWidth - 24);
  let left = rect.left + rect.width / 2 - popW / 2;
  left = Math.max(12, Math.min(window.innerWidth - popW - 12, left));
  popEl.style.left = `${left}px`;
  const popHeight = Math.min(430, popEl.offsetHeight || 340);
  let top = rect.top - popHeight - 14;
  if (top < 85) top = rect.bottom + 14;
  top = Math.max(12, Math.min(window.innerHeight - popHeight - 12, top));
  popEl.style.top = `${top}px`;
}

function closeHotspotPopover() {
  if (popEl && !popEl.hidden) popEl.hidden = true;
  popForId = null;
}
$('#hotspot-pop-close')?.addEventListener('click', closeHotspotPopover);
document.addEventListener('click', (e) => {
  if (popEl && !popEl.hidden && !popEl.contains(e.target) && !e.target.closest('.hs-pin')) {
    closeHotspotPopover();
  }
});

/* ------------------------------------------------------------------ */
/* SCÈNE 3D — chargement des photos réelles & boucle de rendu           */
/* ------------------------------------------------------------------ */
function loadPhotoTexturesFor3D() {
  // Utiliser les data URI embarquées des mêmes JPEG garantit que WebGL peut uploader les textures
  // même dans une iframe origine opaque (pas de blocage CORS). Ce sont les fichiers authentiques.
  const urls = GALLERY_ITEMS.map((g) => EMBEDDED_PHOTOS[g.src] || `./${g.src}`);
  return Promise.all(urls.map((url, i) => new Promise((resolve) => {
    const item = GALLERY_ITEMS[i];
    const img = new Image();
    const finish = (loaded) => {
      let tex;
      if (loaded) {
        tex = new THREE.Texture(img);
      } else {
        const c = document.createElement('canvas');
        c.width = item.w || 390; c.height = item.h || 278;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#1E5C62'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.fillStyle = '#F8F2E6'; ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('Café Delmar', c.width / 2, c.height / 2);
        }
        tex = new THREE.CanvasTexture(c);
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      resolve(tex);
    };
    let done = false;
    img.onload = () => { if (!done) { done = true; finish(true); } };
    img.onerror = () => { if (!done) { done = true; finish(false); } };
    setTimeout(() => { if (!done) { done = true; finish(!!img.complete && img.naturalWidth > 0); } }, 3500);
    img.src = url;
  })));
}

function sampleExposure(mood) {
  const stops = [[0, 1.05], [0.42, 1.08], [0.68, 1.14], [1, 1.24]];
  const m = Math.max(0, Math.min(1, mood));
  for (let i = 0; i < stops.length - 1; i++) {
    const [m0, e0] = stops[i];
    const [m1, e1] = stops[i + 1];
    if (m <= m1) {
      const t = (m - m0) / (m1 - m0);
      return e0 + (e1 - e0) * Math.max(0, Math.min(1, t));
    }
  }
  return 1.2;
}

async function init3DTour(photoTextures, prebuiltTextures = null, prebuiltMaterials = null) {
  const canvas = $('#scene-canvas');
  if (!canvas || typeof WebGLRenderingContext === 'undefined') {
    throw new Error('WebGL non disponible');
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  let currentPixelRatio = Math.min(window.devicePixelRatio || 1, (window.innerWidth || 1280) < 900 ? 1.25 : 1.5);
  const applySize = () => {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    renderer.setPixelRatio(currentPixelRatio);
    renderer.setSize(w, h, false);
    if (sceneCamera) {
      sceneCamera.aspect = w / h;
      sceneCamera.updateProjectionMatrix();
    }
  };

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#C6DFDF', 32, 165);
  sceneRef = scene;

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 320);
  sceneCamera = camera;
  applySize();

  // Position initiale avant le premier update de ScrollTour
  const k0 = CHAPTER_KEYFRAMES[0];
  camera.position.set(...k0.position);
  camera.lookAt(new THREE.Vector3(...k0.target));

  const world = createDelmarWorld({ scene, photoTextures, prebuiltTextures, prebuiltMaterials, renderer });
  activeWorld = world;

  const sections = $$('.tour-chapter');
  const progressFill = $('#tour-progress-fill');
  const railItems = $$('#tour-rail .rail-item');

  let cachedVitrineTop = 999999;
  const measureLayoutTops = () => {
    const v = $('#vitrine-content');
    cachedVitrineTop = v ? (v.getBoundingClientRect().top + window.scrollY) : 999999;
    tour.measure();
  };

  const initialInTour = (window.scrollY || 0) < ((document.getElementById('vitrine-content')?.offsetTop || 999999) - window.innerHeight * 0.22);
  document.body.classList.toggle('in-tour', initialInTour);
  let inTourVisible = initialInTour;
  let lastChapterForUI = 0;
  const tourSectionsHost = $('#tour-sections');
  const vitrineEl = $('#vitrine-content');

  const computeInTourNow = () => {
    const vTop = vitrineEl ? (vitrineEl.getBoundingClientRect().top + window.scrollY) : cachedVitrineTop;
    cachedVitrineTop = vTop;
    return (window.scrollY || 0) < (vTop - window.innerHeight * 0.35);
  };
  const syncInTourOnScroll = () => {
    const nowInTour = computeInTourNow();
    if (nowInTour !== inTourVisible) {
      inTourVisible = nowInTour;
      document.body.classList.toggle('in-tour', nowInTour);
      if (!nowInTour) {
        closeHotspotPopover();
        hotspotButtons.forEach((hb) => { hb.el.style.display = 'none'; });
      }
    }
    if (nowInTour && !pinRefreshQueued) {
      pinRefreshQueued = true;
      setTimeout(() => {
        pinRefreshQueued = false;
        try { positionHotspots(true, tour, camera); } catch (_) { /* noop */ }
      }, 120);
    }
  };
  let pinRefreshQueued = false;
  window.addEventListener('scroll', syncInTourOnScroll, { passive: true });
  void tourSectionsHost;

  const tour = new ScrollTour({
    camera,
    canvas,
    sections,
    onChapterChange: (idx) => {
      lastChapterForUI = idx;
      const k = CHAPTER_KEYFRAMES[idx] || CHAPTER_KEYFRAMES[0];
      document.body.dataset.cardSide = k.side;
      railItems.forEach((b, i) => b.classList.toggle('is-active', i === idx));
      lastChapterForUI = idx;
      closeHotspotPopover();
    },
  });

  tour.onAutoPlayChange = (on) => {
    const btn = $('#auto-tour-btn');
    const label = $('#auto-tour-label');
    if (btn) btn.setAttribute('aria-pressed', String(on));
    if (label) label.textContent = on ? 'Pause visite' : 'Visite auto';
  };

  activeTour = tour;

  // Clic court sur le canvas 3D : ouvrir la photo des cadres physiques ou de l'enseigne
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const signMeshes = [];
  if (world.logoSignMesh) {
    if (world.logoSignMesh.isMesh) signMeshes.push(world.logoSignMesh);
    else if (world.logoSignMesh.traverse) world.logoSignMesh.traverse((o) => { if (o.isMesh) signMeshes.push(o); });
  }

  tour.setSceneClickHandler((clientX, clientY) => {
    ndc.x = (clientX / window.innerWidth) * 2 - 1;
    ndc.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const targets = [...world.clickablePhotos, ...signMeshes];
    const hits = raycaster.intersectObjects(targets, false);
    if (hits.length) {
      const hitObj = hits[0].object;
      if (hitObj.userData && Number.isInteger(hitObj.userData.photoIndex)) {
        openLightboxFromList(GALLERY_ITEMS.map((_, i) => i), hitObj.userData.photoIndex);
      } else {
        // Enseigne ronde cliquée -> photo officielle de l'enseigne (index 7)
        const idx = GALLERY_ITEMS.findIndex((g) => g.src.endsWith('enseigne-delmar-logo.jpg'));
        openLightboxFromList(GALLERY_ITEMS.map((_, i) => i), Math.max(0, idx));
      }
    }
  });

  buildHotspotButtons(world.hotspots);
  railItems.forEach((b, i) => b.classList.toggle('is-active', i === 0));
  document.body.dataset.cardSide = CHAPTER_KEYFRAMES[0].side;
  measureLayoutTops();
  window.addEventListener('resize', () => { applySize(); measureLayoutTops(); }, { passive: true });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => measureLayoutTops()).catch(() => {});
  }

  // Boutons d'ambiance lumineuse (Auto / Jour / Crépuscule / Nuit)
  $$('.mood-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.mood;
      const override = val === 'auto' ? null : parseFloat(val);
      tour.setMoodOverride(Number.isNaN(override) ? null : override);
      $$('.mood-btn').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    });
  });

  $('#reset-view-btn')?.addEventListener('click', () => {
    tour.resetViewOffset();
    showToast('Angle de vue réinitialisé');
  });

  // Préchauffage rapide (compile les shaders, 1 render minuscule à bas coût) SANS attendre de rAF :
  // la première frame pleine taille sera rendue par tick une fois window.__delmar exposé.
  // Première peinture de l'UI posée avant la compilation des shaders (yield macro-tâche, jamais rAF)
  await new Promise((r) => setTimeout(r, 0));
  const focusPoint = new THREE.Vector3(...k0.target);
  tour.pCurrent = tour.pTarget = 0;
  tour.update(0.016, 0);
  positionHotspots(document.body.classList.contains('in-tour'), tour, camera);
  world.update(0.016, 0, tour.moodCurrent, camera.position, tour._focusPoint || focusPoint);

  try {
    renderer.compile(scene, camera);
  } catch (_) { /* compile non bloquant */ }

  let revealed = false;
  const revealScene = () => {
    if (revealed) return;
    revealed = true;
    document.body.classList.remove('is-booting-3d');
    const fbEl = $('#scene-fallback');
    if (fbEl && !document.body.classList.contains('no-webgl')) {
      setTimeout(() => { if (!document.body.classList.contains('no-webgl')) fbEl.style.display = 'none'; }, 900);
    }
    const loader = $('#scene-loader');
    if (loader) {
      loader.classList.add('is-done');
      setTimeout(() => { loader.style.display = 'none'; }, 600);
    }
  };

  let prevNow = performance.now();
  let measureTimer = 0;
  const basePixelRatio = Math.min(window.devicePixelRatio || 1, window.innerWidth < 900 ? 1.25 : 1.5);
  currentPixelRatio = basePixelRatio;
  let slowFramesCount = 0;
  renderer.setPixelRatio(currentPixelRatio);

  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) {
      prevNow = now;
      return;
    }
    const rawDtMs = now - prevNow;
    const dt = Math.min(0.05, Math.max(0.001, rawDtMs / 1000));
    const tourDt = Math.min(1.2, Math.max(0.001, rawDtMs / 1000));
    prevNow = now;
    const elapsed = now / 1000;
    const scrollY = window.scrollY || window.pageYOffset || 0;

    measureTimer += dt;
    if (measureTimer > 1.2) { measureTimer = 0; cachedVitrineTop = $('#vitrine-content')?.getBoundingClientRect().top + window.scrollY || cachedVitrineTop; }

    const inTour = computeInTourNow();
    if (inTour !== inTourVisible) {
      inTourVisible = inTour;
      document.body.classList.toggle('in-tour', inTour);
      if (!inTour) closeHotspotPopover();
      if (!inTour) hotspotButtons.forEach((hb) => { hb.el.style.display = 'none'; });
    }

    const stageOnScreen = scrollY < cachedVitrineTop + window.innerHeight * 0.2;
    if (!stageOnScreen) { revealScene(); return; }

    if (inTour) {
      tour.enabled = true;
      tour.update(tourDt, elapsed);
      if (progressFill) progressFill.style.width = `${(tour.progress * 100).toFixed(2)}%`;
      if (rawDtMs > 140 && inTour) {
        slowFramesCount += 1;
        const floorRatio = rawDtMs > 350 ? 0.55 : 0.7;
        if (slowFramesCount >= 3 && currentPixelRatio > floorRatio) {
          currentPixelRatio = Math.max(floorRatio, currentPixelRatio * 0.72);
          renderer.setPixelRatio(currentPixelRatio);
          slowFramesCount = 0;
        }
      } else {
        slowFramesCount = Math.max(0, slowFramesCount - 1);
      }
    } else {
      tour.enabled = false;
    }

    const mood = inTour ? tour.moodCurrent : 1.0;
    renderer.toneMappingExposure = sampleExposure(mood);
    world.update(dt, elapsed, mood, camera.position, (tour && tour._focusPoint) ? tour._focusPoint : focusPoint);
    renderer.render(scene, camera);
    revealScene();

    if (inTour && lastChapterForUI >= 0) positionHotspots(inTour, tour, camera);
  }

  function positionHotspots(visible, t, cam) {
    if (!visible) return;
    const isMobile = window.innerWidth < 900;
    const vw = window.innerWidth, vh = window.innerHeight;
    const pCur = t.pCurrent;
    const placed = [];
    const tempV = new THREE.Vector3();

    // Récupérer les boîtes réelles des cartes de chapitre présentes à l'écran pour ne JAMAIS poser une pastille dessus
    const cardRects = [];
    sections.forEach((sec) => {
      const ch = Number(sec.dataset.chapter || 0);
      if (Math.abs(ch - pCur) > 1.25) return;
      const card = sec.querySelector('.tour-card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      if (r.bottom > 70 && r.top < vh - 10 && r.height > 20) cardRects.push(r);
    });
    const dockEl = $('#tour-dock');
    const dockRect = (dockEl && getComputedStyle(dockEl).display !== 'none') ? dockEl.getBoundingClientRect() : null;

    // 1) Décider de l'état visible et calculer les positions candidates (lectures uniquement)
    const nextStates = [];
    for (const hb of hotspotButtons) {
      const h = hb.def;
      const nearOwnChapter = Math.abs(h.chapter - pCur) < 0.55 && h.chapter === t.activeChapter;
      let show = nearOwnChapter && !isMobile;
      if (isMobile && nearOwnChapter) {
        show = MOBILE_PRIMARY_HS[h.chapter] === h.id;
      }
      if (!show) { nextStates.push(null); continue; }

      tempV.copy(h.vector).project(cam);
      if (tempV.z >= 1 || tempV.z < -1) { nextStates.push(null); continue; }
      let px = (tempV.x * 0.5 + 0.5) * vw;
      let py = (-tempV.y * 0.5 + 0.5) * vh;

      // Estimation de la taille de la pastille pour éviter qu'elle sorte de l'écran ou chevauche une carte
      const estHalfW = isMobile ? 114 : 78;
      const estHalfH = 22;
      if (isMobile) {
        px = Math.max(estHalfW + 8, Math.min(vw - estHalfW - 8, px));
      } else {
        px = Math.max(100, Math.min(vw - 75, px));
      }

      const overlapsBox = (x, y, pad = 14) => {
        for (const r of cardRects) {
          if (x + estHalfW > r.left - pad && x - estHalfW < r.right + pad && y + estHalfH > r.top - pad && y - estHalfH < r.bottom + pad) return true;
        }
        if (dockRect) {
          if (x + estHalfW > dockRect.left - 10 && x - estHalfW < dockRect.right + 10 && y + estHalfH > dockRect.top - 10 && y - estHalfH < dockRect.bottom + 10) return true;
        }
        for (const p of placed) {
          if (Math.abs(p.y - y) < 42 && Math.abs(p.x - x) < 178) return true;
        }
        return false;
      };

      const topSafe = 104;
      const bottomSafe = vh - 100;
      if (overlapsBox(px, py)) {
        // Chercher une position de repli proche (vers le haut ou le côté libre) pour garder la pastille visible sans recouvrir une carte
        const shifts = isMobile
          ? [[0, -42], [-55, -30], [55, -30], [0, -80], [-80, -20], [80, -20]]
          : [[0, -48], [-95, -32], [95, -32], [0, 48], [-120, 0], [120, 0], [0, -95]];
        let found = false;
        for (const [sx, sy] of shifts) {
          const nx = Math.max(estHalfW + 14, Math.min(vw - estHalfW - 14, px + sx));
          const ny = py + sy;
          if (ny < topSafe || ny > bottomSafe) continue;
          if (!overlapsBox(nx, ny)) { px = nx; py = ny; found = true; break; }
        }
        if (!found) { nextStates.push(null); continue; }
      }
      if (py < topSafe || py > bottomSafe || overlapsBox(px, py)) { nextStates.push(null); continue; }
      placed.push({ x: px, y: py });
      nextStates.push({ x: px, y: py });
    }

    // 2) Appliquer les styles (écritures groupées après toutes les lectures de layout)
    hotspotButtons.forEach((hb, i) => {
      const st = nextStates[i];
      if (!st) { hb.el.style.display = 'none'; return; }
      const px = Math.round(st.x), py = Math.round(st.y);
      const wasHidden = hb.el.style.display === 'none';
      const prevX = Number.isFinite(hb._lastX) ? hb._lastX : null;
      const prevY = Number.isFinite(hb._lastY) ? hb._lastY : null;
      // Stabilité au clic : on ne déplace une pastille posée que lors d'un déplacement réel (> 4px),
      // pour que la légère respiration de la caméra ne fasse pas vibrer le bouton sous la souris.
      if (wasHidden || prevX === null || prevY === null || Math.hypot(px - prevX, py - prevY) > 4) {
        hb.el.style.left = `${px}px`;
        hb.el.style.top = `${py}px`;
        hb._lastX = px;
        hb._lastY = py;
      }
      if (wasHidden) hb.el.style.display = '';
    });
  }

  window.__delmar = { scene, camera, renderer, world, tour, openLightbox: openLightboxFromList, THREE };
  setTimeout(revealScene, 6500);
  requestAnimationFrame(tick);
}

/* ------------------------------------------------------------------ */
/* Démarrage global : tester les chemins relatifs puis lancer la 3D     */
/* ------------------------------------------------------------------ */
const yieldTask = (ms = 0) => new Promise((r) => setTimeout(r, ms));

function prepareBootFallbackSlides() {
  const fbHost = $('#scene-fallback');
  if (!fbHost) return;
  const paths = [
    'assets/images/grande-veranda-paillote.jpg',
    'assets/images/paillotes-palmier-ambiance.jpg',
    'assets/images/salon-banquettes-rouges.jpg',
  ];
  const imgs = $$('img.fb-real-img', fbHost);
  imgs.forEach((im, i) => {
    if (paths[i] && EMBEDDED_PHOTOS[paths[i]]) im.src = EMBEDDED_PHOTOS[paths[i]];
  });
}

(async () => {
  // Fond photos data URI prêt dès la 1re peinture (UI visible très vite et hors-ligne garanti)
  prepareBootFallbackSlides();
  await yieldTask(35);

  // Tests réseau légers et textures des 12 vraies photos chargés en parallèle du monde procédural
  const assetsPromise = testRelativeAssets();
  const photoPromise = loadPhotoTexturesFor3D();

  try {
    await yieldTask(0);
  const prebuiltTextures = createTextureSet();
    await yieldTask(0);
  const prebuiltMaterials = createMaterials(prebuiltTextures);
    await yieldTask(0);
    const [, photoTextures] = await Promise.all([assetsPromise, photoPromise]);
    await init3DTour(photoTextures, prebuiltTextures, prebuiltMaterials);
  } catch (err) {
    console.warn('Mode visite photo activé (WebGL indisponible) :', err && err.message ? err.message : err);
    document.body.classList.remove('is-booting-3d');
    document.body.classList.add('no-webgl');
    document.body.classList.toggle('in-tour', window.scrollY < 200);
    const loader = $('#scene-loader');
    if (loader) loader.style.display = 'none';
    const hint = $('#canvas-hint');
    if (hint) hint.textContent = 'Mode photos animées — faites défiler pour découvrir chaque espace';
    // En fond, un crossfade fluide de vraies photos du restaurant (chargées en data URI, donc hors-ligne)
    const fbHost = $('#scene-fallback');
    if (fbHost) {
      fbHost.style.display = '';
      fbHost.innerHTML = '';
      ['assets/images/grande-veranda-paillote.jpg', 'assets/images/paillotes-palmier-ambiance.jpg', 'assets/images/salon-banquettes-rouges.jpg'].forEach((p) => {
        const im = document.createElement('img');
        im.className = 'fb-real-img';
        im.alt = '';
        im.src = EMBEDDED_PHOTOS[p] || `./${p}`;
        fbHost.appendChild(im);
      });
    }
    window.addEventListener('scroll', () => {
      const vitrine = $('#vitrine-content');
      const inTour = vitrine ? window.scrollY < (vitrine.getBoundingClientRect().top + window.scrollY) - window.innerHeight * 0.25 : false;
      document.body.classList.toggle('in-tour', inTour);
    }, { passive: true });
  }
})();


/* Repère local & itinéraire : le panneau officiel (Cotonou + Plus Code 9928+J7 Cotonou) reste affiché
   en toutes circonstances (en ligne, hors-ligne, ou dans une iframe sandboxée sans réseau).
   Aucune requête à un service tiers n'est faite au chargement de la page ; l'itinéraire Google Maps
   s'ouvre dans un nouvel onglet au clic sur les boutons "Itinéraire" prévus à cet effet. */
