import assert from 'node:assert/strict';

function fakeCanvas() {
  const context = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: (text) => ({ width: String(text).length * 14 }),
    fillText() {}, strokeText() {}
  }, {
    get(target, key) { if (key in target) return target[key]; return () => {}; },
    set(target, key, value) { target[key] = value; return true; }
  });
  return { width: 0, height: 0, getContext: () => context };
}

globalThis.document = { createElement: (tag) => tag === 'canvas' ? fakeCanvas() : ({}) };
const THREE = await import('../js/vendor/three.module.min.js');
const { createTextureSet, createPaperTexture } = await import('../js/scene/textures.js');
const { createEnvironment } = await import('../js/scene/environment.js');
const { createCoffeeContainer } = await import('../js/scene/coffeeContainer.js');
const { PaperSystem } = await import('../js/systems/paperSystem.js');

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#bdc9c3', 24, 62);
const textures = createTextureSet();
const environment = createEnvironment(scene, { time: 16 });
const cafe = createCoffeeContainer(scene, textures);

assert.equal(THREE.REVISION, '171', 'the vendored Three.js runtime should load');
assert.ok(cafe.paperSurfaces.length >= 10, 'model exposes paper-placement surfaces');
assert.ok(cafe.interactables.some((mesh) => mesh.userData.interaction?.kind === 'door'), 'door is an interaction target');
assert.ok(cafe.colliders.length >= 8, 'container shell has collision bounds');
assert.ok(environment.colliders.length >= 3, 'garden fence has collision bounds');
assert.ok(createPaperTexture({ message: 'Un petit mot', style: 'cream', ink: '#273548' }).isCanvasTexture, 'notes produce a CanvasTexture');

cafe.toggleDoor(); cafe.update(.35, true);
assert.ok(cafe.door.angle < -.1, 'door animates toward the open state');
environment.setTime(23); environment.update(1 / 60, 1, 23);
assert.ok(environment.lights.sun.intensity > 0, 'day/night lighting remains active');

const storage = new Map();
globalThis.localStorage = { getItem: (key) => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) };
const camera = new THREE.PerspectiveCamera(70, 1, .1, 20);
camera.position.set(0, 1.7, 3); camera.lookAt(0, 1.7, 0);
const writingSurface = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
writingSurface.position.set(0, 1.7, 0); writingSurface.userData.paperSurface = true; scene.add(writingSurface);
const paperSystem = new PaperSystem({ scene, camera, getSurfaces: () => [writingSurface] });
await paperSystem.ready;
paperSystem.begin({ message: 'Un mot pour le test', style: 'cream', ink: '#273548', font: 'serif' });
paperSystem.update();
assert.ok(paperSystem.commit(), 'raycast can place a paper on a marked surface');
assert.equal(paperSystem.count(), 1, 'placed notes are kept in local storage');
assert.ok(storage.get('coffee-container.notes.v1'), 'notes are persisted under the versioned storage key');
console.log(`Smoke test passed — Three.js ${THREE.REVISION}; ${scene.children.length} scene objects; ${cafe.paperSurfaces.length} writable surfaces; note placement and storage verified.`);
