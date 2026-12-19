import * as THREE from '../vendor/three.module.min.js';
import { createGrassTexture, createConcreteTexture } from './textures.js';

const FENCE = { x: 21, halfZ: 15, height: 1.45 };
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function makeSky() {
  const uniforms = {
    uDay: { value: 1 },
    uTwilight: { value: 0 },
    uSunDirection: { value: new THREE.Vector3(0, 1, 0) },
    uTime: { value: 16 }
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vDirection; void main(){ vDirection=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uDay; uniform float uTwilight; uniform vec3 uSunDirection; uniform float uTime;
      varying vec3 vDirection;
      void main(){
        vec3 d=normalize(vDirection); float h=clamp(d.y*.5+.5,0.0,1.0);
        vec3 night=vec3(.025,.045,.095); vec3 zenith=vec3(.22,.48,.72); vec3 horizon=vec3(.79,.83,.78);
        vec3 daySky=mix(horizon,zenith,smoothstep(.02,.95,h));
        vec3 twilight=mix(vec3(.13,.18,.30),vec3(.83,.38,.20),smoothstep(-.25,.55,h));
        vec3 color=mix(night,daySky,uDay); color=mix(color,twilight,uTwilight*.9);
        float sunDot=max(dot(d,normalize(uSunDirection)),0.0);
        color+=vec3(1.0,.68,.38)*pow(sunDot,48.0)*(.7+uTwilight*1.8);
        color+=vec3(1.0,.84,.64)*pow(sunDot,9.0)*.14*uTwilight;
        gl_FragColor=vec4(color,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(120, 36, 20), material);
  dome.name = 'Procedural sky'; dome.frustumCulled = false;
  return { dome, uniforms };
}

function createStars(scene, count = 1200) {
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const y = Math.random() * .98 + .02;
    const radius = Math.sqrt(1 - y * y);
    positions[i * 3] = Math.cos(theta) * radius * 95;
    positions[i * 3 + 1] = y * 95;
    positions[i * 3 + 2] = Math.sin(theta) * radius * 95;
    phases[i] = Math.random() * Math.PI * 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uNight: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `attribute float aPhase; uniform float uTime; varying float vAlpha; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=1.8+1.8*abs(sin(aPhase+uTime*.7)); vAlpha=.55+.45*sin(aPhase+uTime*.7); }`,
    fragmentShader: `uniform float uNight; varying float vAlpha; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p); float a=(1.0-smoothstep(.03,.5,d))*vAlpha*uNight; gl_FragColor=vec4(.78,.86,1.0,a); }`
  });
  const stars = new THREE.Points(geometry, material);
  stars.frustumCulled = false; scene.add(stars);
  return stars;
}

const CLOUD_GEOMETRY = new THREE.IcosahedronGeometry(1, 1);
function makeCloud(scene, index) {
  const cloud = new THREE.Group();
  const lumps = 4 + (index % 3);
  const material = new THREE.MeshStandardMaterial({ color: '#f2eee5', roughness: 1, transparent: true, opacity: .73, flatShading: true });
  const puffs = new THREE.InstancedMesh(CLOUD_GEOMETRY, material, lumps);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < lumps; i += 1) {
    dummy.position.set((i - (lumps - 1) / 2) * .8, Math.random() * .22, (Math.random() - .5) * .4);
    dummy.scale.set((.9 + Math.random() * .55) * 1.25, .48 + Math.random() * .18, .62);
    dummy.updateMatrix(); puffs.setMatrixAt(i, dummy.matrix);
  }
  puffs.instanceMatrix.needsUpdate = true; puffs.castShadow = false; cloud.add(puffs);
  cloud.position.set((Math.random() - .5) * 65, 15 + Math.random() * 11, -20 - Math.random() * 35);
  cloud.userData.speed = .25 + Math.random() * .3;
  scene.add(cloud);
  return cloud;
}

function createGround(scene) {
  const grassTexture = createGrassTexture();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(100, 90), new THREE.MeshStandardMaterial({ map: grassTexture, roughness: 1, color: '#bdc8ad' }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -.04, -6); ground.receiveShadow = true; ground.name = 'Pelouse'; scene.add(ground);
  const concreteMap = createConcreteTexture();
  const path = new THREE.Mesh(new THREE.BoxGeometry(4.2, .08, 17), new THREE.MeshStandardMaterial({ map: concreteMap, color: '#d2d0c8', roughness: .86 }));
  path.position.set(-1.3, .015, 9.3); path.receiveShadow = true; path.castShadow = true; path.name = 'Allée en béton'; scene.add(path);
  const borderMat = new THREE.MeshStandardMaterial({ color: '#77796f', roughness: .78 });
  for (const side of [-1, 1]) {
    const edging = new THREE.Mesh(new THREE.BoxGeometry(.1, .11, 16.7), borderMat);
    edging.position.set(-1.3 + side * 2.16, .055, 9.3); edging.castShadow = true; edging.receiveShadow = true; scene.add(edging);
  }
  const green = new THREE.MeshStandardMaterial({ color: '#8b9d68', roughness: 1 });
  // Repeated low plants are instanced to keep the lawn inexpensive on mobile.
  const plantGeometry = new THREE.ConeGeometry(.07, .28, 4);
  const plants = new THREE.InstancedMesh(plantGeometry, green, 460);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 460; i += 1) {
    let x = (Math.random() - .5) * 42, z = (Math.random() - .5) * 34;
    if (Math.abs(x + 1.3) < 2.6 && z > 0 && z < 19) { x += 5; }
    dummy.position.set(x, .11, z - 6); dummy.rotation.y = Math.random() * Math.PI; dummy.scale.setScalar(.35 + Math.random() * .75); dummy.updateMatrix(); plants.setMatrixAt(i, dummy.matrix);
  }
  plants.instanceMatrix.needsUpdate = true; plants.receiveShadow = true; scene.add(plants);
}

function createFence(scene) {
  const black = new THREE.MeshStandardMaterial({ color: '#171c1d', roughness: .44, metalness: .68 });
  const post = new THREE.BoxGeometry(.105, FENCE.height, .105);
  const railX = new THREE.BoxGeometry(1, .07, .07);
  const railZ = new THREE.BoxGeometry(.07, .07, 1);
  const fenceZ = -FENCE.halfZ;
  const colliders = [];
  const addPost = (x, z) => {
    const mesh = new THREE.Mesh(post, black); mesh.position.set(x, FENCE.height / 2, z); mesh.castShadow = true; scene.add(mesh);
  };
  // Back and side fence runs, with a wide welcoming opening at the front.
  for (let x = -FENCE.x; x <= FENCE.x; x += 2.1) addPost(x, fenceZ);
  for (const x of [-FENCE.x, FENCE.x]) for (let z = -FENCE.halfZ; z <= 12; z += 2.1) addPost(x, z);
  const addRail = (geometry, position, scale) => { const mesh = new THREE.Mesh(geometry, black); mesh.position.copy(position); mesh.scale.copy(scale); mesh.castShadow = true; scene.add(mesh); };
  for (const y of [.42, 1.12]) {
    addRail(railX, new THREE.Vector3(0, y, fenceZ), new THREE.Vector3(FENCE.x * 2, 1, 1));
    for (const x of [-FENCE.x, FENCE.x]) addRail(railZ, new THREE.Vector3(x, y, -1.5), new THREE.Vector3(1, 1, 27));
  }
  // One instanced draw call carries all the closely spaced fence pickets.
  const picketGeometry = new THREE.BoxGeometry(.035, FENCE.height - .06, .035);
  const pickets = new THREE.InstancedMesh(picketGeometry, black, 360);
  const picketMatrix = new THREE.Object3D(); let picketIndex = 0;
  const putPicket = (x, z) => {
    picketMatrix.position.set(x, FENCE.height / 2, z); picketMatrix.rotation.set(0, 0, 0); picketMatrix.updateMatrix();
    pickets.setMatrixAt(picketIndex++, picketMatrix.matrix);
  };
  for (let x = -FENCE.x + .95; x < FENCE.x; x += .46) {
    putPicket(x, fenceZ);
    if (Math.abs(x) > 2.6) putPicket(x, 12);
  }
  for (let z = -FENCE.halfZ + .95; z < 12; z += .48) for (const x of [-FENCE.x, FENCE.x]) putPicket(x, z);
  pickets.count = picketIndex; pickets.instanceMatrix.needsUpdate = true; pickets.castShadow = true; pickets.receiveShadow = true; scene.add(pickets);
  colliders.push({ minX: -FENCE.x - .08, maxX: -FENCE.x + .08, minZ: -FENCE.halfZ, maxZ: 12 });
  colliders.push({ minX: FENCE.x - .08, maxX: FENCE.x + .08, minZ: -FENCE.halfZ, maxZ: 12 });
  colliders.push({ minX: -FENCE.x, maxX: FENCE.x, minZ: fenceZ - .08, maxZ: fenceZ + .08 });
  return colliders;
}

export function createEnvironment(scene, { time = 16 } = {}) {
  const { dome, uniforms } = makeSky(); scene.add(dome);
  createGround(scene);
  const fenceColliders = createFence(scene);
  const hemisphere = new THREE.HemisphereLight('#dae8f3', '#6c7056', 1.15); scene.add(hemisphere);
  const ambient = new THREE.AmbientLight('#fff2dc', .2); scene.add(ambient);
  const sun = new THREE.DirectionalLight('#ffe6bf', 3.1);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -16; sun.shadow.camera.right = 16; sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14; sun.shadow.camera.near = .5; sun.shadow.camera.far = 90; sun.shadow.bias = -.00025; sun.shadow.normalBias = .035; sun.shadow.radius = 3; sun.position.set(-10, 18, 10); scene.add(sun); scene.add(sun.target);
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(1.1, 20, 14), new THREE.MeshBasicMaterial({ color: '#ffdfad', toneMapped: false })); scene.add(sunBall);
  const moonBall = new THREE.Mesh(new THREE.SphereGeometry(.72, 16, 12), new THREE.MeshBasicMaterial({ color: '#cedcf1', toneMapped: false })); scene.add(moonBall);
  const stars = createStars(scene);
  const clouds = Array.from({ length: 7 }, (_, i) => makeCloud(scene, i));
  const warmFill = new THREE.PointLight('#ffc47c', .25, 10, 2); warmFill.position.set(0, 2.4, 0); scene.add(warmFill);
  let lastAppliedTime = -1;

  function setTime(hour) {
    const normalized = ((hour % 24) + 24) % 24;
    const solarAngle = ((normalized - 6) / 24) * Math.PI * 2;
    const vertical = Math.sin(solarAngle);
    const daylight = smooth(-.16, .2, vertical);
    const twilight = Math.max(smooth(-.22, .02, vertical) * (1 - smooth(.03, .38, vertical)), smooth(.38, .02, vertical) * smooth(-.16, .04, vertical));
    const sunVector = new THREE.Vector3(Math.cos(solarAngle) * 52, Math.max(-.16, vertical) * 52, 16).normalize();
    sun.position.copy(sunVector).multiplyScalar(56); sun.target.position.set(0, 0, 0);
    sun.intensity = .08 + daylight * 3.0 + twilight * .5;
    sun.color.setRGB(1, .83 + daylight * .11, .67 + daylight * .22);
    hemisphere.intensity = .22 + daylight * 1.05;
    ambient.intensity = .12 + daylight * .28;
    warmFill.intensity = .18 + (1 - daylight) * .22;
    sunBall.position.copy(sunVector).multiplyScalar(80); sunBall.visible = vertical > -.05;
    const moonVector = sunVector.clone().multiplyScalar(-1); moonVector.y = Math.abs(moonVector.y) + .12;
    moonBall.position.copy(moonVector.normalize()).multiplyScalar(76); moonBall.visible = daylight < .2;
    uniforms.uDay.value = daylight; uniforms.uTwilight.value = twilight; uniforms.uSunDirection.value.copy(sunVector); uniforms.uTime.value = normalized;
    stars.material.uniforms.uNight.value = 1 - smooth(.01, .3, vertical);
    const fogDay = new THREE.Color('#bdc9c3'), fogNight = new THREE.Color('#111b28'), fogDusk = new THREE.Color('#b47a61');
    const fog = fogNight.clone().lerp(fogDay, daylight).lerp(fogDusk, twilight * .7);
    scene.fog.color.copy(fog); scene.background = fog;
    clouds.forEach((cloud) => cloud.children.forEach((puff) => { puff.material.opacity = .12 + daylight * .64; }));
    lastAppliedTime = normalized;
    return { hour: normalized, daylight, twilight };
  }

  const initial = setTime(time);
  return {
    colliders: fenceColliders,
    update(delta, elapsed, hour = initial.hour) {
      const timeDifference = Math.abs(((hour - lastAppliedTime + 36) % 24) - 12);
      if (lastAppliedTime < 0 || timeDifference > .025) setTime(hour);
      stars.material.uniforms.uTime.value = elapsed;
      clouds.forEach((cloud) => {
        cloud.position.x += delta * cloud.userData.speed;
        if (cloud.position.x > 48) cloud.position.x = -48;
      });
    },
    setTime,
    lights: { sun, hemisphere, ambient, warmFill }
  };
}
