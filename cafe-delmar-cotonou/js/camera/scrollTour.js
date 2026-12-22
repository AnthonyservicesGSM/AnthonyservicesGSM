import * as THREE from '../vendor/three.module.min.js';
import { CHAPTER_KEYFRAMES } from './keyframes.js';

// Avance régulière en secondes réelles (jusqu'à 1,5 s) même lorsque le GPU logiciel produit peu d'images/seconde.
function tourStepDt(rawFrameDt) {
  return Math.min(1.5, Math.max(0.005, rawFrameDt));
}


/**
 * Pilote la caméra de la visite guidée grâce au défilement naturel de la page.
 * Le visiteur scrolle sur mobile, tablette ou ordinateur, et le décor défile devant lui
 * tout en laissant la possibilité de regarder autour de lui à la souris ou au tactile.
 */
export class ScrollTour {
  constructor({ camera, canvas, sections, onChapterChange, onProgress, onPhotoClick }) {
    this.camera = camera;
    this.canvas = canvas;
    this.sections = sections; // tableau des 6 <section class="tour-chapter">
    this.keyframes = CHAPTER_KEYFRAMES;
    this.onChapterChange = onChapterChange || (() => {});
    this.onProgress = onProgress || (() => {});
    this.onPhotoClick = onPhotoClick || (() => {});

    this.segmentCurves = [];
    for (let i = 0; i < this.keyframes.length - 1; i++) {
      const pts = [new THREE.Vector3(...this.keyframes[i].position)];
      for (const wp of (this.keyframes[i].path || [])) pts.push(new THREE.Vector3(...wp));
      pts.push(new THREE.Vector3(...this.keyframes[i + 1].position));
      this.segmentCurves.push(new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5));
    }
    // Cibles interpolées PAR SEGMENT (exactement kf[i].target à p = i, synchronisé avec segmentCurves)
    this.targetSegments = [];
    for (let i = 0; i < this.keyframes.length - 1; i++) {
      this.targetSegments.push([
        new THREE.Vector3(...this.keyframes[i].target),
        new THREE.Vector3(...this.keyframes[i + 1].target),
      ]);
    }

    this.anchors = [0, 1, 2, 3, 4, 5];
    this.pTarget = 0;
    this.pCurrent = 0;
    this.moodCurrent = this.keyframes[0].mood;
    this.moodOverride = null; // null = Auto (suit le défilé), sinon valeur de mood cible
    this.activeChapter = 0;
    this.progress = 0;
    this.enabled = true;
    this.autoPlay = false;
    this.tourActive = true;

    // Décalages de regard libres (glisser-déposer sur la scène)
    this.dragYaw = 0;
    this.dragPitch = 0;
    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;
    this.lastDragTime = -10;
    this.isDragging = false;
    this._downX = 0;
    this._downY = 0;
    this._lastX = 0;
    this._lastY = 0;
    this._pointerDownTime = 0;

    // Pré-calculs de positions cibles du lookAt pour éviter allocations
    this._camPos = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._focusPoint = new THREE.Vector3();
    this.reducedMotion = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;

    this.measure();
    this._bindInput();
  }

  measure() {
    if (typeof window === 'undefined') return;
    const scrollTop = window.scrollY || window.pageYOffset || 0;
    this.anchors = this.sections.map((el) => {
      const rect = el.getBoundingClientRect();
      return rect.top + scrollTop;
    });
  }

  _computeTargetFromScroll(scrollY) {
    const a = this.anchors;
    const last = a.length - 1;
    if (scrollY <= a[0]) return 0;
    for (let i = 0; i < last; i++) {
      if (scrollY < a[i + 1]) {
        const span = Math.max(1, a[i + 1] - a[i]);
        const u = (scrollY - a[i]) / span;
        // Léger adoucissement de départ/arrivée pour rester posé un instant sur chaque scène
        const eased = u * u * (3 - 2 * u) * 0.55 + u * 0.45;
        return i + eased;
      }
    }
    return last;
  }

  _bindInput() {
    if (!this.canvas || typeof window === 'undefined') return;

    this._onResize = () => {
      this.measure();
    };
    window.addEventListener('resize', this._onResize, { passive: true });

    // Arrêter la visite automatique dès que l'utilisateur scrolle manuellement
    this._onWheel = (e) => {
      if (this.autoPlay && !e.__delmarAuto) this.setAutoPlay(false);
    };
    window.addEventListener('wheel', this._onWheel, { passive: true });

    this._onTouchMove = () => {
      if (this.autoPlay) this.setAutoPlay(false);
    };
    window.addEventListener('touchmove', this._onTouchMove, { passive: true });

    // Glisser pour regarder autour de soi directement dans l'espace 3D
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      this.isDragging = true;
      this._downX = this._lastX = e.clientX;
      this._downY = this._lastY = e.clientY;
      this._pointerDownTime = performance.now();
      this.canvas.classList.add('is-grabbing');
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this.dragYawTarget = Math.max(-1.25, Math.min(1.25, this.dragYawTarget - dx * 0.0042));
      this.dragPitchTarget = Math.max(-0.5, Math.min(0.55, this.dragPitchTarget - dy * 0.0034));
      this.lastDragTime = performance.now() / 1000;
    });

    const endDrag = (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      this.canvas.classList.remove('is-grabbing');
      const moved = Math.hypot(e.clientX - this._downX, e.clientY - this._downY);
      if (moved < 7 && performance.now() - this._pointerDownTime < 600) {
        this._handleSceneClick(e);
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', () => {
      this.isDragging = false;
      this.canvas.classList.remove('is-grabbing');
    });

    this.canvas.addEventListener('dblclick', () => {
      this.dragYawTarget = 0;
      this.dragPitchTarget = 0;
    });
  }

  /** Raycast simple fourni par main.js via setter (évite de dupliquer le raycaster ici). */
  setSceneClickHandler(fn) {
    this._raycastHandler = fn;
  }

  _handleSceneClick(e) {
    if (this._raycastHandler) this._raycastHandler(e.clientX, e.clientY);
  }

  setMoodOverride(mood) {
    this.moodOverride = mood; // null = auto
  }

  resetViewOffset() {
    this.dragYawTarget = 0;
    this.dragPitchTarget = 0;
  }

  setAutoPlay(on) {
    this.autoPlay = Boolean(on);
    if (this.onAutoPlayChange) this.onAutoPlayChange(this.autoPlay);
  }

  /** Amène directement à un chapitre de la visite en scrollant doucement. */
  goToChapter(index) {
    const i = Math.max(0, Math.min(this.sections.length - 1, index));
    this.measure();
    const y = Math.max(0, this.anchors[i]);
    // Aller directement au chapitre demandé ; la caméra 3D (pCurrent -> pTarget) poursuit un vol lissé fluide
    // et l'utilisateur voit immédiatement la carte correspondante sans traverser 5 000 px d'un smooth-scroll natif.
    const root = document.documentElement;
    const prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, y);
    root.style.scrollBehavior = prev;
    window.dispatchEvent(new Event('scroll'));
  }

  /** Calcule p (0..5) à partir des chapitres courants et met à jour la caméra 3D. */
  update(dt, elapsed) {
    if (!this.enabled || typeof window === 'undefined') return;

    this.measureSoftThrottle = (this.measureSoftThrottle || 0) + dt;
    if (this.measureSoftThrottle > 0.5) {
      this.measureSoftThrottle = 0;
      this.measure();
    }

    const scrollY = window.scrollY || window.pageYOffset || 0;
    this.pTarget = this._computeTargetFromScroll(scrollY);

    // Progression totale sur la zone de visite (barre de progression)
    const lastAnchor = this.anchors[this.anchors.length - 1] || 1;
    const totalSpan = Math.max(1, lastAnchor + window.innerHeight * 0.7);
    this.progress = Math.max(0, Math.min(1, scrollY / totalSpan));

    // Active seulement quand le décor 3D est visible (avant le menu, ou si on revient en haut)
    const tourEndScroll = lastAnchor + window.innerHeight * 0.92;
    this.tourActive = scrollY < tourEndScroll;

    if (this.autoPlay) {
      const nextY = scrollY + 96 * tourStepDt(dt);
      const root = document.documentElement;
      const prev = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, nextY);
      root.style.scrollBehavior = prev;
      if (nextY >= tourEndScroll - 12) this.setAutoPlay(false);
    }

    // Lissage fluide de la position le long de la courbe
    const factor = this.reducedMotion ? 1 : (1 - Math.exp(-dt * 5.2));
    this.pCurrent += (this.pTarget - this.pCurrent) * factor;

    const maxP = this.keyframes.length - 1;
    const pClamped = Math.max(0, Math.min(maxP, this.pCurrent));
    const u = pClamped / maxP;

    if (pClamped >= maxP - 0.00001) {
      this._camPos.set(...this.keyframes[maxP].position);
    } else {
      const seg = Math.min(maxP - 1, Math.max(0, Math.floor(pClamped)));
      this.segmentCurves[seg].getPoint(pClamped - seg, this._camPos);
    }
    if (pClamped >= maxP - 0.00001) {
      this._lookTarget.set(...this.keyframes[maxP].target);
    } else {
      const segT = Math.min(maxP - 1, Math.max(0, Math.floor(pClamped)));
      const uSeg = pClamped - segT;
      const sT = uSeg * uSeg * (3 - 2 * uSeg) * 0.45 + uSeg * 0.55;
      const [ta, tb] = this.targetSegments[segT];
      this._lookTarget.lerpVectors(ta, tb, sT);
    }

    // Petite respiration organique de la caméra (sauf reduced-motion)
    const sway = this.reducedMotion || this.isDragging ? 0 : Math.sin(elapsed * 0.85) * 0.018;
    this.camera.position.set(this._camPos.x, this._camPos.y + sway, this._camPos.z);

    // Positionné le point focus pour les ombres et effets lumineux
    this._focusPoint.copy(this._lookTarget);
    this.camera.lookAt(this._lookTarget);

    // Composition par rapport à la place des cartes sur écran
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const isMobile = vw < 900;
    let yawOffset = 0;
    let pitchOffset = 0;

    if (isMobile) {
      // Sur téléphone : la carte est en bas -> dégager la moitié haute de l'écran (angle calibré par chapitre)
      const i0m = Math.floor(pClamped);
      const i1m = Math.min(maxP, i0m + 1);
      const fracm = pClamped - i0m;
      const km0 = this.keyframes[i0m];
      const km1 = this.keyframes[i1m];
      const my0 = typeof km0.mobileYaw === 'number' ? km0.mobileYaw : 0.04;
      const my1 = typeof km1.mobileYaw === 'number' ? km1.mobileYaw : 0.04;
      const mp0 = typeof km0.mobilePitch === 'number' ? km0.mobilePitch : -0.22;
      const mp1 = typeof km1.mobilePitch === 'number' ? km1.mobilePitch : -0.22;
      yawOffset = my0 * (1 - fracm) + my1 * fracm;
      pitchOffset = mp0 * (1 - fracm) + mp1 * fracm;
    } else {
      // Sur ordinateur : décaler légèrement le point d'intérêt à l'opposé de la carte
      const i0 = Math.floor(pClamped);
      const i1 = Math.min(maxP, i0 + 1);
      const frac = pClamped - i0;
      const sideVal = (side) => (side === 'left' ? 0.2 : -0.19);
      const baseYaw = sideVal(this.keyframes[i0].side) * (1 - frac) + sideVal(this.keyframes[i1].side) * frac;
      yawOffset = baseYaw * (vw < 1150 ? 0.65 : 1);
      pitchOffset = 0;
    }

    // Rappel doux de l'angle libre après 4s sans glisser (revient à la composition idéale)
    if (!this.isDragging && performance.now() / 1000 - this.lastDragTime > 4) {
      const decay = Math.exp(-dt * 0.85);
      this.dragYawTarget *= decay;
      this.dragPitchTarget *= decay;
    }
    const dragEase = this.reducedMotion ? 1 : 1 - Math.exp(-dt * 11);
    this.dragYaw += (this.dragYawTarget - this.dragYaw) * dragEase;
    this.dragPitch += (this.dragPitchTarget - this.dragPitch) * dragEase;

    this.camera.rotateY(yawOffset + this.dragYaw);
    this.camera.rotateX(pitchOffset + this.dragPitch);

    // Écart focal plus ouvert sur mobile pour voir largeur de la paillote
    const targetFov = isMobile ? 60 : 50;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    // Ambiance lumineuse (auto suivant défilement, ou choisie par le bouton Jour / Crépuscule / Nuit)
    const i0 = Math.floor(pClamped);
    const i1 = Math.min(maxP, i0 + 1);
    const frac = pClamped - i0;
    const autoMood = this.keyframes[i0].mood * (1 - frac) + this.keyframes[i1].mood * frac;
    const desiredMood = this.moodOverride !== null ? this.moodOverride : autoMood;
    this.moodCurrent += (desiredMood - this.moodCurrent) * (this.reducedMotion ? 1 : (1 - Math.exp(-dt * 2.6)));

    // Chapitre actif (pour pastilles et indicateur)
    const newActive = Math.max(0, Math.min(maxP, Math.round(pClamped)));
    if (newActive !== this.activeChapter) {
      this.activeChapter = newActive;
      this.onChapterChange(newActive);
    }
    this.onProgress(this.progress, pClamped, this.tourActive, this.moodCurrent, this.camera.position, this._focusPoint);
  }
}
