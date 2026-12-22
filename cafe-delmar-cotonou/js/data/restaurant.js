/**
 * Données officielles du Café Delmar Cotonou (informations Google Maps et enseigne fournies).
 */
export const RESTAURANT = Object.freeze({
  name: 'Café Delmar Cotonou',
  brandShort: 'Café Delmar',
  tagline: 'Café · Bar · Grillades',
  baseline: 'Cuisine locale et grillades au feu de bois',
  city: 'Cotonou',
  country: 'Bénin',
  plusCode: '9928+J7 Cotonou',
  // Téléphone tel qu'affiché et lié sur la fiche : 01 92 59 67 16
  phoneLocal: '0192596716',
  phonePretty: '01 92 59 67 16',
  phoneIntlPretty: '+229 01 92 59 67 16',
  telHref: 'tel:0192596716',
  whatsappNumber: '2290192596716',
  hoursShort: 'Ouvert · Ferme à 02:00',
  hoursPretty: 'Ouvert · Ferme à 02:00',
  closingTime: '02:00',
  ratingValue: '5,0',
  ratingStars: 5,
  reviewsCount: 1,
  reviewsLabel: '1 avis',
  timezone: 'Africa/Porto-Novo',
  githubVisitUrl: 'https://anthonyservicesgsm.github.io/AnthonyservicesGSM/cafe-delmar-cotonou/',
  mapsViewUrl: 'https://www.google.com/maps/search/?api=1&query=Caf%C3%A9+Delmar+Cotonou+9928%2BJ7+Cotonou',
  mapsDirectionsUrl: 'https://www.google.com/maps/dir/?api=1&destination=9928%2BJ7%20Cotonou',
  mapsReviewUrl: 'https://www.google.com/maps/search/?api=1&query=Caf%C3%A9+Delmar+Cotonou+9928%2BJ7+Cotonou',
  mapsEmbedUrl: 'https://www.google.com/maps?q=Caf%C3%A9+Delmar+Cotonou%209928%2BJ7+Cotonou&output=embed',
  review: {
    author: 'Hermès Savi',
    meta: '4 avis · 4 photos',
    rating: 5,
    time: 'il y a un mois',
    text: 'Belle expérience',
    cuisineScore: 5,
  },
});

export function buildWhatsAppLink(message) {
  // Lien direct vers l'application WhatsApp installée (pas de page web wa.me qui propose de télécharger l'app)
  const base = `whatsapp://send?phone=${RESTAURANT.whatsappNumber}`;
  const text = (message || '').trim();
  return text ? `${base}&text=${encodeURIComponent(text)}` : base;
}

export const DEFAULT_RESERVATION_MESSAGE =
  'Bonjour Café Delmar Cotonou 👋\nJe souhaite réserver une table.\nMerci de me confirmer la disponibilité !';
