import * as THREE from '../vendor/three.module.min.js';
import { createPaperTexture } from '../scene/textures.js';

const STORE_KEY = 'coffee-container.notes.v1';
const PAPER_W = .39;
const PAPER_H = .49;

/** Local-first repository. Replace the two methods with Firestore/Supabase calls when a backend exists. */
export class PaperRepository {
  async load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); }
    catch (error) { console.warn('Les notes locales n’ont pas pu être lues.', error); return []; }
  }
  async save(notes) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(notes)); return true; }
    catch (error) { console.warn('Les notes locales n’ont pas pu être enregistrées.', error); return false; }
  }
}

export class PaperSystem {
  constructor({ scene, camera, getSurfaces, onState, onRead, repository = new PaperRepository() }) {
    this.scene = scene;
    this.camera = camera;
    this.getSurfaces = getSurfaces;
    this.onState = onState;
    this.onRead = onRead;
    this.repository = repository;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 9;
    this.preview = null;
    this.currentHit = null;
    this.draft = null;
    this.notes = [];
    this.noteMeshes = [];
    this.isPlacing = false;
    this.ready = this.restore();
  }

  async restore() {
    const rows = await this.repository.load();
    this.notes = Array.isArray(rows) ? rows.filter((row) => row && row.id && row.position && row.normal && typeof row.message === 'string').slice(0, 500) : [];
    for (const note of this.notes) this.mountNote(note, false);
    return this.notes.length;
  }

  createNoteMesh(note, opacity = 1) {
    const texture = createPaperTexture(note);
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: .93, metalness: 0, side: THREE.DoubleSide, transparent: opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(PAPER_W, PAPER_H), material);
    mesh.castShadow = false; mesh.receiveShadow = false; mesh.userData.note = note; mesh.name = `Mot laissé — ${note.id}`;
    return mesh;
  }

  orientationFromNormal(normal, angle = 0) {
    const normalVector = Array.isArray(normal) ? new THREE.Vector3(...normal) : normal.clone();
    const base = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normalVector.normalize());
    const twist = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), angle);
    return base.multiply(twist);
  }

  mountNote(note, save = true) {
    const mesh = this.createNoteMesh(note);
    mesh.position.fromArray(note.position);
    mesh.quaternion.copy(this.orientationFromNormal(note.normal, note.rotation || 0));
    this.scene.add(mesh); this.noteMeshes.push(mesh);
    if (save) {
      this.notes.push(note);
      this.persist();
    }
    return mesh;
  }

  async persist() {
    const ok = await this.repository.save(this.notes);
    if (!ok) this.onState?.('error', 'La mémoire de cet appareil est pleine ; le mot reste visible pour cette visite.');
  }

  begin(note) {
    this.cancel();
    this.draft = { ...note, id: crypto.randomUUID?.() || `note-${Date.now()}-${Math.floor(Math.random() * 99999)}`, createdAt: new Date().toISOString() };
    this.preview = this.createNoteMesh(this.draft, .66);
    this.preview.renderOrder = 8;
    this.scene.add(this.preview);
    this.isPlacing = true;
    this.onState?.('placing', 'Visez une surface puis cliquez pour coller.');
  }

  update() {
    if (!this.isPlacing || !this.preview) return;
    this.scene.updateMatrixWorld(true);
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const surfaces = (this.getSurfaces?.() || []).filter((item) => item?.visible !== false);
    const hit = this.raycaster.intersectObjects(surfaces, true).find((intersection) => {
      let object = intersection.object;
      while (object && !object.userData.paperSurface) object = object.parent;
      return Boolean(object);
    });
    if (!hit) {
      this.currentHit = null;
      this.preview.visible = false;
      this.onState?.('invalid', 'Visez une surface adaptée pour poser le mot.');
      return;
    }
    let surface = hit.object;
    while (surface && !surface.userData.paperSurface) surface = surface.parent;
    if (!surface) { this.currentHit = null; this.preview.visible = false; return; }
    const normal = hit.face?.normal?.clone().transformDirection(hit.object.matrixWorld).normalize() || new THREE.Vector3(0, 0, 1);
    this.currentHit = { point: hit.point.clone(), normal, object: surface };
    this.preview.visible = true;
    this.preview.position.copy(hit.point).addScaledVector(normal, .006);
    this.preview.quaternion.copy(this.orientationFromNormal(normal));
  }

  commit() {
    if (!this.isPlacing || !this.currentHit || !this.draft) return false;
    const hit = this.currentHit;
    const note = {
      ...this.draft,
      position: hit.point.clone().addScaledVector(hit.normal, .009).toArray(),
      normal: hit.normal.toArray(),
      rotation: (Math.random() - .5) * .07,
      surface: hit.object.name || 'surface'
    };
    this.cancel();
    this.mountNote(note, true);
    this.onState?.('placed', 'Votre mot est posé ici. Merci de l’avoir partagé.');
    return true;
  }

  cancel() {
    if (this.preview) {
      this.scene.remove(this.preview);
      this.preview.geometry.dispose();
      this.preview.material.map?.dispose(); this.preview.material.dispose();
      this.preview = null;
    }
    this.currentHit = null; this.draft = null; this.isPlacing = false;
    this.onState?.('idle');
  }

  getInteractiveNotes() { return this.noteMeshes; }

  read(mesh) {
    if (!mesh?.userData.note) return;
    this.onRead?.(mesh.userData.note);
  }

  count() { return this.notes.length; }
}
