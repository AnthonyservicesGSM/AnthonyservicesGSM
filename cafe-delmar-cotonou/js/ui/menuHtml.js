/**
 * Générateurs de HTML partagés (utilisés par main.js au chargement et par scripts/build.mjs
 * pour pré-générer le contenu complet en texte clair dans index.html — SEO et mode sans JS).
 */
import {
  MENU_CATEGORIES,
  MENU_ITEMS,
  FEATURED_DISHES,
  GALLERY_ITEMS,
  formatFCFA,
} from '../data/menu.js';
import { buildWhatsAppLink } from '../data/restaurant.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function priceWithPrefix(price, prefix = '') {
  return `${prefix}${formatFCFA(price)}`;
}

export function featuredDishesHtml(srcFor) {
  return FEATURED_DISHES.map((f, index) => {
    const url = srcFor(f.image);
    const waHref = buildWhatsAppLink(
      `Bonjour Café Delmar Cotonou 👋\nJe souhaite commander : 1 × ${f.name} (${priceWithPrefix(f.price, f.pricePrefix || '')}).\nPouvez-vous me confirmer le prix et la disponibilité ?`
    );
    return `
      <article class="dish-card">
        <div class="dish-photo-box" style="--dish-bg: url('${url}')">
          <span class="dish-tag">${esc(f.tag)}</span>
          <img src="${url}" alt="${esc(f.imageAlt)}" loading="lazy" decoding="async">
          <button type="button" class="dish-photo-open" data-feat-photo="${index}" aria-label="Agrandir la photo de ${esc(f.name)}">Voir en grand ⤢</button>
        </div>
        <div class="dish-body">
          <div class="dish-title-row">
            <h3>${esc(f.name)}</h3>
            <div class="dish-price">${f.pricePrefix ? `<span class="price-prefix">${esc(f.pricePrefix.trim())}</span> ` : ''}${formatFCFA(f.price)}</div>
          </div>
          <p class="dish-desc">${esc(f.description)}</p>
          <div class="dish-actions">
            <button type="button" class="btn btn-teal btn-sm add-btn-cta" data-add-id="${esc(f.id)}" data-add-name="${esc(f.name)}" data-add-price="${f.price}">+ Ajouter</button>
            <a class="btn btn-wa btn-sm" href="${waHref}" target="_blank" rel="noopener">Commander</a>
          </div>
        </div>
      </article>`;
  }).join('');
}

export function menuTabsHtml(activeMenuFilter = 'all') {
  const all = [{ id: 'all', short: 'Tout le menu' }, ...MENU_CATEGORIES.map((c) => ({ id: c.id, short: c.short || c.label }))];
  return all.map((c) => {
    const active = activeMenuFilter === c.id;
    return `<button type="button" class="menu-tab${active ? ' is-active' : ''}" data-menu-filter="${esc(c.id)}" aria-pressed="${active}">${esc(c.short)}</button>`;
  }).join('');
}

export function menuGroupsHtml(activeMenuFilter = 'all') {
  const cats = activeMenuFilter === 'all'
    ? MENU_CATEGORIES
    : MENU_CATEGORIES.filter((c) => c.id === activeMenuFilter);

  return cats.map((cat) => {
    const items = MENU_ITEMS.filter((item) => item.category === cat.id);
    return `
      <div class="menu-group" data-menu-group="${esc(cat.id)}">
        <div class="menu-group-head">
          <h3>${esc(cat.label)}</h3>
          <span class="menu-group-line" aria-hidden="true"></span>
        </div>
        <div class="menu-items-grid">
          ${items.map((item) => `
            <article class="menu-item-card">
              <div class="mi-top">
                <span class="mi-name">${esc(item.name)}</span>
                <span class="mi-dots" aria-hidden="true"></span>
                <span class="mi-price">${item.pricePrefix ? `<span class="price-prefix">${esc(item.pricePrefix.trim())}</span> ` : ''}${formatFCFA(item.price)}</span>
              </div>
              <p class="mi-desc">${esc(item.description)}</p>
              <div class="mi-bottom">
                ${item.badge ? `<span class="mi-badge">${esc(item.badge)}</span>` : '<span class="mi-badge empty"></span>'}
                <button type="button" class="add-btn" data-add-id="${esc(item.id)}" data-add-name="${esc(item.name)}" data-add-price="${item.price}" aria-label="Ajouter ${esc(item.name)} à ma commande">+ Ajouter</button>
              </div>
            </article>`).join('')}
        </div>
      </div>`;
  }).join('');
}

export function galleryGridHtml(srcFor) {
  return GALLERY_ITEMS.map((g, i) => `
    <figure class="gallery-card" data-gal-cat="${esc(g.category)}" style="margin-left:0;margin-right:0">
      <button type="button" class="gallery-img-btn" data-gal-index="${i}" aria-label="Ouvrir en grand : ${esc(g.title)}" style="--bg-img: url('${srcFor(g.src)}')">
        <img src="${srcFor(g.src)}" alt="${esc(g.alt || g.title)}" loading="lazy" decoding="async" width="${g.w}" height="${g.h}">
      </button>
      <figcaption class="gallery-caption">
        <strong>${esc(g.title)}</strong>
        <span>${esc(g.caption)}</span>
      </figcaption>
    </figure>`).join('');
}
