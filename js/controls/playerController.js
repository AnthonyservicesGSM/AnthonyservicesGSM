import * as THREE from '../vendor/three.module.min.js';

const WALK_SPEED = 2.25;
const RUN_SPEED = 3.7;
const EYE_HEIGHT = 1.7;
const PLAYER_RADIUS = .28;

/** First-person movement with pointer lock, touch look, collision sliding and a mobile stick. */
export class PlayerController {
  constructor({ camera, canvas, getColliders, getTargets, isPlacing, onTarget, onInteract, onPrimary, onPaperRequest, onLightToggle, onLockChange, onMove }) {
    this.camera = camera;
    this.canvas = canvas;
    this.getColliders = getColliders;
    this.getTargets = getTargets;
    this.isPlacing = isPlacing;
    this.onTarget = onTarget;
    this.onInteract = onInteract;
    this.onPrimary = onPrimary;
    this.onPaperRequest = onPaperRequest;
    this.onLightToggle = onLightToggle;
    this.onLockChange = onLockChange;
    this.onMove = onMove;
    this.position = new THREE.Vector3(-1.86, EYE_HEIGHT, 4.05);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -.02;
    this.active = false;
    this.pointerLocked = false;
    this.isTouch = matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 4.4;
    this.target = null;
    this.elapsedWalk = 0;
    this.lookPointer = null;
    this.bindEvents();
    this.camera.position.copy(this.position);
    this.setView();
  }

  bindEvents() {
    this.handleKeyDown = (event) => {
      if (event.repeat || document.querySelector('dialog[open]')) return;
      if (['KeyW','KeyA','KeyS','KeyD','KeyZ','KeyQ','ShiftLeft','ShiftRight','KeyE','KeyL','KeyP'].includes(event.code)) event.preventDefault();
      if (event.code === 'Escape') {
        if (!document.querySelector('dialog[open]')) document.exitPointerLock?.();
        this.onLockChange?.(false);
        return;
      }
      if (event.code === 'KeyE') this.interact();
      if (event.code === 'KeyL') this.onLightToggle?.();
      if (event.code === 'KeyP') this.onPaperRequest?.();
      this.keys.add(event.code);
    };
    this.handleKeyUp = (event) => this.keys.delete(event.code);
    this.handleMouseMove = (event) => {
      if (!this.pointerLocked) return;
      this.rotate(event.movementX * .0022, event.movementY * .0022);
    };
    this.handleLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.pointerLocked) this.active = true;
      this.onLockChange?.(this.pointerLocked);
    };
    this.handleCanvasClick = (event) => {
      if (!this.active) return;
      if (!this.isTouch && !this.pointerLocked) {
        // The first click after closing the note editor should still place the paper.
        if (this.isPlacing?.() && event.button === 0) this.primary();
        this.requestPointerLock();
        return;
      }
      if (!this.isTouch && event.button === 0) this.primary();
    };
    this.handlePointerDown = (event) => {
      if (!this.isTouch || event.target.closest('button, input, textarea, select, .modal')) return;
      this.lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      this.canvas.setPointerCapture?.(event.pointerId);
    };
    this.handlePointerMove = (event) => {
      if (!this.isTouch || !this.lookPointer || event.pointerId !== this.lookPointer.id) return;
      const dx = event.clientX - this.lookPointer.x, dy = event.clientY - this.lookPointer.y;
      this.lookPointer.x = event.clientX; this.lookPointer.y = event.clientY;
      this.rotate(dx * .0042, dy * .0042);
    };
    this.handlePointerUp = (event) => { if (this.lookPointer?.id === event.pointerId) this.lookPointer = null; };
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    document.addEventListener('mousemove', this.handleMouseMove);
    document.addEventListener('pointerlockchange', this.handleLockChange);
    this.canvas.addEventListener('click', this.handleCanvasClick);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.keys.clear(); });
    this.bindJoystick();
    document.getElementById('touch-interact')?.addEventListener('click', () => this.interact());
  }

  bindJoystick() {
    const joystick = document.getElementById('joystick');
    const knob = document.getElementById('joystick-knob');
    if (!joystick || !knob) return;
    let pointer = null;
    const update = (event) => {
      const rect = joystick.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2, centerY = rect.top + rect.height / 2;
      const max = Math.min(rect.width, rect.height) * .34;
      let dx = event.clientX - centerX, dy = event.clientY - centerY;
      const length = Math.hypot(dx, dy);
      if (length > max) { dx *= max / length; dy *= max / length; }
      this.stick.x = dx / max;
      this.stick.y = -dy / max;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    joystick.addEventListener('pointerdown', (event) => { event.preventDefault(); pointer = event.pointerId; joystick.setPointerCapture(pointer); update(event); });
    joystick.addEventListener('pointermove', (event) => { if (pointer === event.pointerId) update(event); });
    const release = (event) => {
      if (pointer !== event.pointerId) return;
      pointer = null; this.stick.x = 0; this.stick.y = 0; knob.style.transform = '';
    };
    joystick.addEventListener('pointerup', release);
    joystick.addEventListener('pointercancel', release);
  }

  activate() {
    this.active = true;
    if (!this.isTouch) this.requestPointerLock();
    this.canvas.focus?.({ preventScroll: true });
  }

  requestPointerLock() {
    const result = this.canvas.requestPointerLock?.();
    if (result?.catch) result.catch(() => this.onLockChange?.(false));
  }

  rotate(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.35, 1.35);
    this.setView();
  }

  setView() {
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z = 0;
    this.camera.updateMatrixWorld(true);
  }

  setTarget() {
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const candidates = this.getTargets?.() || [];
    const hits = this.raycaster.intersectObjects(candidates, true);
    this.target = hits.find((hit) => hit.object.userData.interaction || hit.object.userData.note)?.object || null;
    this.onTarget?.(this.target, hits[0] || null);
    return this.target;
  }

  interact() {
    if (!this.active) return;
    if (this.isPlacing?.()) { this.onPrimary?.(this.setTarget(), 'place'); return; }
    const target = this.setTarget();
    if (target?.userData.note) this.onPrimary?.(target, 'read');
    else if (target?.userData.interaction) this.onInteract?.(target.userData.interaction, target);
    else this.onMove?.('nothing');
  }

  primary() {
    if (!this.active) return;
    this.onPrimary?.(this.setTarget(), 'click');
  }

  moveAxis(axis, value, radius, colliders) {
    if (Math.abs(value) < 1e-6) return;
    const next = this.position.clone(); next[axis] += value;
    const bodyBottom = .08, bodyTop = 1.83;
    for (const entry of colliders) {
      const collider = entry?.bounds || entry;
      if (!collider || (collider.maxY ?? 3) < bodyBottom || (collider.minY ?? 0) > bodyTop) continue;
      const overlaps = next.x + radius > collider.minX && next.x - radius < collider.maxX && next.z + radius > collider.minZ && next.z - radius < collider.maxZ;
      if (overlaps) return;
    }
    this.position[axis] = next[axis];
  }

  update(delta, placing = false) {
    const dt = Math.min(delta, .045);
    if (this.active && (!this.isTouch ? this.pointerLocked : true) && !placing) {
      let forward = (this.keys.has('KeyW') || this.keys.has('KeyZ') || this.stick.y > .08 ? 1 : 0) - (this.keys.has('KeyS') || this.stick.y < -.08 ? 1 : 0);
      let strafe = (this.keys.has('KeyD') || this.stick.x > .08 ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('KeyQ') || this.stick.x < -.08 ? 1 : 0);
      if (this.isTouch) { forward = this.stick.y; strafe = this.stick.x; }
      const inputLength = Math.hypot(forward, strafe);
      if (inputLength > 1) { forward /= inputLength; strafe /= inputLength; }
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = this.isTouch ? WALK_SPEED : (sprint ? RUN_SPEED : WALK_SPEED);
      const desiredX = (Math.sin(this.yaw) * forward + Math.cos(this.yaw) * strafe) * speed;
      const desiredZ = (-Math.cos(this.yaw) * forward + Math.sin(this.yaw) * strafe) * speed;
      const blend = 1 - Math.exp(-9.5 * dt);
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, desiredX, blend);
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, desiredZ, blend);
      const moving = inputLength > .08;
      if (moving) this.elapsedWalk += dt * (sprint ? 12 : 9);
      else this.elapsedWalk = THREE.MathUtils.damp(this.elapsedWalk, 0, 3, dt);
      const colliders = this.getColliders?.() || [];
      this.moveAxis('x', this.velocity.x * dt, PLAYER_RADIUS, colliders);
      this.moveAxis('z', this.velocity.z * dt, PLAYER_RADIUS, colliders);
      this.camera.position.set(this.position.x, EYE_HEIGHT + (moving ? Math.sin(this.elapsedWalk) * .018 : 0), this.position.z);
    }
    this.setView();
    this.setTarget();
  }

  dispose() {
    document.removeEventListener('mousemove', this.handleMouseMove);
    document.removeEventListener('pointerlockchange', this.handleLockChange);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('click', this.handleCanvasClick);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
  }
}
