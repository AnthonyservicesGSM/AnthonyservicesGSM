import * as THREE from './vendor/three.module.min.js';
import { createTextureSet } from './scene/textures.js';
import { createEnvironment } from './scene/environment.js';
import { createCoffeeContainer } from './scene/coffeeContainer.js';
import { PlayerController } from './controls/playerController.js';
import { PaperSystem } from './systems/paperSystem.js';
import { AudioSystem } from './systems/audioSystem.js';
import { HUDManager } from './ui/hudManager.js';

const canvas = document.getElementById('scene-canvas');
const hud = new HUDManager();
const audio = new AudioSystem();
const clock = new THREE.Clock();
const camera = new THREE.PerspectiveCamera(73, window.innerWidth / window.innerHeight, .06, 180);
let scene;
let renderer;
let environment;
let cafe;
let player;
let papers;
let hour = 16;
let automaticCycle = true;
let manualLightOverride = null;
let elapsed = 0;
let disposed = false;
let lastStepAt = 0;

function mobilePerformanceMode() { return matchMedia('(pointer: coarse)').matches || window.innerWidth < 760; }

function setupRenderer() {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobilePerformanceMode(), alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobilePerformanceMode() ? 1.45 : 1.8));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor('#9aadb1');
}

function effectiveInteriorLights() {
  if (manualLightOverride !== null) return manualLightOverride;
  return hour >= 18.4 || hour < 6.25;
}

function getAllColliders() {
  return [...(cafe?.collisionList || []), ...(environment?.colliders || [])];
}

function getTargets() {
  return [...(cafe?.interactables || []), ...(papers?.getInteractiveNotes() || [])];
}

function handlePaperState(state, message) {
  const placementMessage = player?.isTouch ? 'Visez une surface puis touchez E pour coller.' : message;
  if (state === 'placing') hud.setPlacementActive(true, placementMessage);
  else if (state === 'invalid') hud.setPlacementActive(true, placementMessage);
  else if (state === 'placed') {
    hud.setPlacementActive(false); hud.showToast(message); audio.playPaper(); audio.playChime();
  } else if (state === 'error') hud.showToast(message, 4800);
  else if (state === 'idle') hud.setPlacementActive(false);
}

function onInteract(interaction) {
  if (interaction.kind === 'door') {
    const isOpen = cafe.toggleDoor();
    audio.playDoor(isOpen);
    hud.showToast(isOpen ? 'La porte s’ouvre…' : 'La porte se referme doucement.', 1400);
  }
}

function onPrimary(target) {
  if (papers?.isPlacing) {
    if (!papers.commit()) hud.showToast('Visez un mur, une vitre, le comptoir ou une surface plane.');
    return;
  }
  if (target?.userData?.note) { papers.read(target); audio.playChime(); return; }
  if (target?.userData?.interaction) onInteract(target.userData.interaction, target);
}

function installHudCallbacks() {
  hud.setCallbacks({
    onStart: () => { audio.unlock(); player?.activate(); },
    onTime: (value) => { hour = value; automaticCycle = false; },
    onAuto: (enabled) => { automaticCycle = enabled; },
    onLights: (enabled) => { manualLightOverride = enabled; },
    onSound: (kind) => { if (kind === 'switch') audio.playChime(); },
    onCreateNote: (draft) => { papers.begin(draft); audio.playPaper(); },
    onCancelPlacement: () => papers.cancel(),
    onModalState: (open) => { if (open && document.pointerLockElement) document.exitPointerLock?.(); }
  });
  hud.setAuto(automaticCycle);
  hud.setDisplayedTime(hour);
  hud.markPreset(hour);
  hud.setLights(false);
}

function onResize() {
  if (!renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobilePerformanceMode() ? 1.45 : 1.8));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}

function animate() {
  if (disposed || !renderer || !scene) return;
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), .045);
  elapsed += delta;
  if (automaticCycle) {
    hour = (hour + delta * .025) % 24;
    if (Math.floor(elapsed) !== Math.floor(elapsed - delta)) {
      hud.setDisplayedTime(hour);
      hud.markPreset(hour);
    }
  }
  environment.update(delta, elapsed, hour);
  cafe.update(delta, effectiveInteriorLights());
  player.update(delta, papers.isPlacing || hud.isModalOpen());
  papers.update();
  audio.setAmbience(hour);
  if (player.velocity.length() > .6 && elapsed - lastStepAt > .34) {
    audio.playFootstep(); lastStepAt = elapsed;
  }
  renderer.render(scene, camera);
}

async function initialize() {
  try {
    hud.setProgress(9, 'Ouverture des portes du café…');
    setupRenderer();
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#bdc9c3', 24, 62);
    scene.background = new THREE.Color('#9aadb1');
    hud.setProgress(24, 'Création des matériaux et des lumières…');
    const textures = createTextureSet();
    environment = createEnvironment(scene, { time: hour });
    cafe = createCoffeeContainer(scene, textures);
    hud.setProgress(67, 'Installation du comptoir et des vitrines…');
    papers = new PaperSystem({
      scene, camera,
      getSurfaces: () => cafe.paperSurfaces,
      onState: handlePaperState,
      onRead: (note) => hud.showRead(note)
    });
    await papers.ready;
    player = new PlayerController({
      camera, canvas, getColliders: getAllColliders, getTargets,
      isPlacing: () => papers.isPlacing,
      onTarget: (target) => hud.setTarget(target, papers.isPlacing),
      onInteract, onPrimary,
      onPaperRequest: () => hud.openEditor(),
      onLightToggle: () => hud.toggleLights(),
      onLockChange: (locked) => hud.setPointerState(locked, player?.isTouch, player?.active)
    });
    installHudCallbacks();
    hud.setPointerState(false, player.isTouch, player.active);
    hud.setProgress(88, papers.count() ? `${papers.count()} petit${papers.count() > 1 ? 's' : ''} mot${papers.count() > 1 ? 's' : ''} retrouvé${papers.count() > 1 ? 's' : ''}…` : 'La lumière se pose sur le café…');
    window.setTimeout(() => hud.setReady(), 240);
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('pagehide', () => { disposed = true; player.dispose(); audio.dispose(); renderer.dispose(); }, { once: true });
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && papers.isPlacing && !hud.isModalOpen()) papers.cancel();
    });
    animate();
  } catch (error) {
    console.error('Impossible de créer la visite 3D.', error);
    document.getElementById('scene-status').textContent = 'La scène 3D n’a pas pu démarrer';
    document.getElementById('loading-screen').classList.add('is-done');
    hud.showToast('La visite 3D a besoin d’un navigateur avec WebGL. Essayez Chrome, Safari ou Firefox à jour.', 7000);
    canvas.style.background = 'center / contain no-repeat url("assets/container-reference.jpeg"), linear-gradient(145deg,#26332f,#111922)';
  }
}

initialize();
