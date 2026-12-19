import * as THREE from '../vendor/three.module.min.js';

const DIM = { length: 6.05, depth: 2.44, height: 2.62, front: 1.22, back: -1.22, base: .13, top: 2.62 };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

export function createCoffeeContainer(scene, textures) {
  const root = new THREE.Group(); root.name = 'Coffee Container — 6.05 × 2.44 × 2.62 m'; scene.add(root);
  const metal = new THREE.MeshStandardMaterial({ map: textures.metal, color: '#25292a', roughness: .68, metalness: .74 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#171b1c', roughness: .5, metalness: .78 });
  const frame = new THREE.MeshStandardMaterial({ color: '#171a1b', roughness: .4, metalness: .72 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#d6e2df', roughness: .16, metalness: .08, transparent: true, opacity: .23, transmission: .1, thickness: .08, side: THREE.DoubleSide, depthWrite: false });
  const plaster = new THREE.MeshStandardMaterial({ map: textures.plaster, color: '#eee4d2', roughness: .92 });
  const wood = new THREE.MeshStandardMaterial({ map: textures.wood, color: '#b69670', roughness: .54, metalness: .03 });
  const darkWood = new THREE.MeshStandardMaterial({ map: textures.wood, color: '#75533b', roughness: .51 });
  const tile = new THREE.MeshStandardMaterial({ map: textures.tile, color: '#e8deca', roughness: .7 });
  const white = new THREE.MeshStandardMaterial({ color: '#e9e5dd', roughness: .38 });
  const steel = new THREE.MeshStandardMaterial({ color: '#9da5a4', roughness: .28, metalness: .82 });
  const black = new THREE.MeshStandardMaterial({ color: '#252a29', roughness: .38, metalness: .8 });
  const warm = new THREE.MeshStandardMaterial({ color: '#ffe1a6', emissive: '#ffae49', emissiveIntensity: 1.8, roughness: .25 });
  const colliders = [];
  const interactables = [];
  const paperSurfaces = [];
  const interiorLights = [];
  const groundY = DIM.base;

  function addMesh(geometry, material, position, parent = root, options = {}) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.castShadow = options.castShadow !== false;
    mesh.receiveShadow = options.receiveShadow !== false;
    if (options.name) mesh.name = options.name;
    if (options.rotation) mesh.rotation.set(...options.rotation);
    parent.add(mesh);
    if (options.paperSurface) { mesh.userData.paperSurface = true; paperSurfaces.push(mesh); }
    if (options.interaction) { mesh.userData.interaction = options.interaction; interactables.push(mesh); }
    return mesh;
  }
  function panel(w, h, d, mat, pos, parent = root, options = {}) { return addMesh(box(w, h, d), mat, pos, parent, options); }
  const addCollider = (minX, maxX, minZ, maxZ, minY = 0, maxY = 2.65) => colliders.push({ minX, maxX, minZ, maxZ, minY, maxY });

  // Insulated container shell, industrial edge rails and subtle fasteners.
  panel(DIM.length, .22, DIM.depth, darkMetal, [0, groundY, 0], root, { name: 'Châssis inférieur' });
  panel(DIM.length, .19, DIM.depth, darkMetal, [0, DIM.top - .08, 0], root, { name: 'Lisse de toit' });
  panel(DIM.length, .1, DIM.depth, metal, [0, .24, 0], root, { name: 'Plinthe conteneur' });
  panel(DIM.length, .08, DIM.depth, darkMetal, [0, 2.56, 0], root, { name: 'Linteau conteneur' });
  // Opaque rear wall with a warm interior finish.
  panel(DIM.length - .12, 2.24, .14, metal, [0, 1.42, DIM.back], root, { name: 'Paroi arrière acier' });
  panel(DIM.length - .28, 1.97, .018, plaster, [0, 1.46, DIM.back + .083], root, { name: 'Enduit intérieur', paperSurface: true });
  addCollider(-3.02, 3.02, -1.3, -1.12);

  // Left end wall is broken around the service hatch; the right return is glazed like the reference.
  panel(.15, .75, DIM.depth, metal, [-3.0, .56, 0], root, { name: 'Joue gauche basse' });
  panel(.15, .44, DIM.depth, metal, [-3.0, 2.4, 0], root, { name: 'Joue gauche haute' });
  panel(.15, 1.48, .47, metal, [-3.0, 1.48, -.99], root, { name: 'Joue de passe-plat arrière' });
  panel(.15, 1.48, .47, metal, [-3.0, 1.48, .99], root, { name: 'Joue de passe-plat avant' });
  addCollider(-3.1, -2.9, -1.23, -.76, 0, 2.65);
  addCollider(-3.1, -2.9, .76, 1.23, 0, 2.65);
  // Glazed end cap on the right short side.
  panel(.15, .31, DIM.depth, metal, [3.0, .35, 0], root);
  panel(.15, .28, DIM.depth, metal, [3.0, 2.46, 0], root);
  panel(.15, 1.82, .13, frame, [3.0, 1.47, -.98], root);
  panel(.15, 1.82, .13, frame, [3.0, 1.47, .98], root);
  const endGlass = panel(.025, 1.82, 1.78, glass, [2.91, 1.47, 0], root, { name: 'Baie vitrée latérale', paperSurface: true });
  endGlass.userData.paperSurface = true;
  panel(.075, .08, 1.9, frame, [3.0, .49, 0], root);
  panel(.075, .08, 1.9, frame, [3.0, 2.4, 0], root);
  panel(.13, 1.9, .055, frame, [3.0, 1.45, 0], root);
  addCollider(2.88, 3.1, -1.18, 1.18, .38, 2.45);

  // One instanced batch creates the repeated pressed-metal corrugations cheaply.
  const ribGeometry = new THREE.BoxGeometry(.045, 2.27, .045);
  const ribs = new THREE.InstancedMesh(ribGeometry, darkMetal, 100);
  const ribMatrix = new THREE.Object3D(); let ribIndex = 0;
  const placeRib = (x, y, z) => { ribMatrix.position.set(x, y, z); ribMatrix.updateMatrix(); ribs.setMatrixAt(ribIndex++, ribMatrix.matrix); };
  for (let x = -2.82; x <= 2.83; x += .19) placeRib(x, 1.42, DIM.back - .075);
  for (const sideX of [-3.09, 3.09]) for (let z = -.97; z <= .98; z += .19) {
    if (sideX < 0 && Math.abs(z) < .68) continue;
    if (sideX > 0 && Math.abs(z) < .9) continue;
    placeRib(sideX, 1.43, z);
  }
  ribs.count = ribIndex; ribs.instanceMatrix.needsUpdate = true; ribs.castShadow = false; ribs.receiveShadow = true; ribs.userData.paperSurface = true; ribs.name = 'Nervures métalliques embouties'; root.add(ribs); paperSurfaces.push(ribs);
  // Roof with rolled channels running the container length.
  panel(6.12, .075, 2.48, metal, [0, 2.67, 0], root, { name: 'Toiture nervurée' });
  for (let z = -1.16; z <= 1.17; z += .2) panel(6.08, .035, .036, darkMetal, [0, 2.72, z], root, { castShadow: false });

  // Corner castings and front/rear structural uprights.
  for (const x of [-3.02, 3.02]) for (const z of [-1.25, 1.25]) {
    panel(.18, 2.66, .18, darkMetal, [x, 1.42, z], root, { name: 'Poteau d’angle' });
    for (const y of [.23, 2.61]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(.037, .037, .025, 8), steel);
      bolt.rotation.x = Math.PI / 2; bolt.position.set(x + (x < 0 ? .055 : -.055), y, z + (z < 0 ? .055 : -.055)); root.add(bolt);
    }
  }

  // Front wall: high/low bands, black aluminium mullions and clear door/window openings.
  const front = DIM.front;
  panel(DIM.length, .28, .14, metal, [0, .32, front], root, { name: 'Bande basse façade' });
  panel(DIM.length, .24, .14, metal, [0, 2.52, front], root, { name: 'Bande haute façade' });
  panel(.15, 1.98, .14, frame, [-2.25, 1.45, front], root, { name: 'Montant gauche baie' });
  panel(.15, 1.98, .14, frame, [-1.39, 1.45, front], root, { name: 'Montant baie centrale' });
  panel(.15, 1.98, .14, frame, [2.98, 1.45, front], root, { name: 'Montant droit baie' });
  const mainGlass = panel(4.22, 1.98, .025, glass, [.77, 1.45, front - .04], root, { name: 'Façade vitrée panoramique', paperSurface: true });
  mainGlass.userData.paperSurface = true;
  for (const x of [-.42, .65, 1.72]) {
    panel(.055, 1.98, .06, frame, [x, 1.45, front], root, { name: 'Meneau fin' });
    addCollider(x - .04, x + .04, front - .055, front + .12, .38, 2.43);
  }
  panel(4.26, .07, .07, frame, [.77, .48, front + .015], root);
  panel(4.26, .07, .07, frame, [.77, 2.42, front + .015], root);
  addCollider(-1.34, 2.98, front - .06, front + .12, .35, 2.5);

  // Front entrance door pivots on the left stile; it starts firmly closed.
  const doorWidth = .78, doorHeight = 1.93, doorBase = .39, hingeX = -2.25, hingeZ = front + .015;
  const hinge = new THREE.Group(); hinge.position.set(hingeX, doorBase, hingeZ); root.add(hinge);
  panel(.055, doorHeight, .12, frame, [.026, doorHeight / 2, 0], hinge, { name: 'Cadre de porte' });
  panel(.055, doorHeight, .12, frame, [doorWidth - .026, doorHeight / 2, 0], hinge);
  panel(doorWidth, .055, .12, frame, [doorWidth / 2, .027, 0], hinge);
  panel(doorWidth, .055, .12, frame, [doorWidth / 2, doorHeight - .027, 0], hinge);
  const doorPane = panel(doorWidth - .11, doorHeight - .12, .018, glass, [doorWidth / 2, doorHeight / 2, -.022], hinge, {
    name: 'Porte vitrée interactive', paperSurface: true,
    interaction: { kind: 'door', label: 'Ouvrir / fermer la porte', key: 'E' }
  });
  doorPane.userData.door = true;
  panel(.025, .47, .04, steel, [doorWidth - .13, 1.0, .047], hinge, { name: 'Poignée porte inox' });
  const hingeMaterial = darkMetal;
  for (const y of [.2, .85, 1.52]) {
    const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .12, 12), hingeMaterial); knuckle.position.set(.025, y, .065); hinge.add(knuckle);
  }
  // A small framed drinks board is mounted on the inside face of the door.
  const menuFrame = panel(.36, .57, .035, darkMetal, [doorWidth / 2, 1.28, -.078], hinge, { name: 'Cadre menu' });
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(.315, .52), new THREE.MeshBasicMaterial({ map: textures.menu, side: THREE.DoubleSide }));
  menu.position.set(doorWidth / 2, 1.28, -.101); menu.userData.paperSurface = true; hinge.add(menu); paperSurfaces.push(menu);
  menuFrame.userData.paperSurface = true; paperSurfaces.push(menuFrame);
  const door = { hinge, pane: doorPane, width: doorWidth, height: doorHeight, hingeX, hingeZ, base: doorBase, angle: 0, target: 0, collider: null };
  door.collider = { get bounds() {
    const c = Math.cos(door.angle), s = Math.sin(door.angle);
    const points = [[0, 0], [doorWidth, 0], [0, .12], [doorWidth, .12]].map(([lx, lz]) => ({ x: hingeX + lx * c + lz * s, z: hingeZ - lx * s + lz * c }));
    return { minX: Math.min(...points.map((p) => p.x)) - .045, maxX: Math.max(...points.map((p) => p.x)) + .045, minZ: Math.min(...points.map((p) => p.z)) - .045, maxZ: Math.max(...points.map((p) => p.z)) + .045, minY: 0, maxY: 2.4 };
  } };

  // Side pass-through: steel shelving, espresso machine and a fold-up awning shelf.
  panel(.07, .055, 1.52, frame, [-2.91, 2.16, 0], root, { name: 'Linteau passe-plat' });
  panel(.055, .06, 1.56, frame, [-2.91, .75, 0], root, { name: 'Appui passe-plat' });
  const servingTop = panel(.78, .07, 1.62, white, [-3.36, .78, 0], root, { name: 'Tablette extérieure', paperSurface: true });
  addCollider(-2.83, -2.46, -.68, .68, .72, .88);
  const hatch = panel(.88, .055, 1.53, darkMetal, [-3.38, 2.19, 0], root, { name: 'Auvent relevé' });
  hatch.rotation.z = -.015;
  for (const z of [-.59, .59]) {
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .88, 8), steel);
    brace.position.set(-3.31, 1.76, z); brace.rotation.z = Math.PI / 2.35; root.add(brace);
    const bracket = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .06, 10), darkMetal); bracket.rotation.x = Math.PI / 2; bracket.position.set(-3.02, 2.12, z); root.add(bracket);
  }
  // Shelves and an understated display of coffee supplies behind the hatch.
  panel(.64, .045, 1.22, darkWood, [-2.73, 1.69, 0], root, { name: 'Étagère café', paperSurface: true });
  panel(.64, .045, 1.22, darkWood, [-2.73, 1.96, 0], root, { name: 'Étagère produits', paperSurface: true });
  for (let z = -.47; z <= .48; z += .3) {
    panel(.18, .24, .14, new THREE.MeshStandardMaterial({ color: ['#bd986a','#73806a','#a95d48','#d0b484'][Math.round((z + .5) * 5) % 4], roughness: .7 }), [-2.72, 1.84, z], root);
    panel(.2, .13, .17, white, [-2.7, 2.1, z], root);
  }
  // Espresso machine: satin body, drip tray, group head, cups and grinder.
  panel(.57, .43, .43, steel, [-2.63, 1.08, .1], root, { name: 'Machine espresso', paperSurface: true });
  panel(.59, .055, .47, darkMetal, [-2.63, .84, .1], root);
  panel(.43, .07, .08, frame, [-2.63, 1.28, .325], root);
  for (const z of [-.02, .17]) {
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .025, 20), white); gauge.rotation.x = Math.PI / 2; gauge.position.set(-2.63, 1.19, z + .2); root.add(gauge);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(.065, .052, .09, 14), white); cup.position.set(-2.45, .91, z); root.add(cup);
  }
  const grinder = new THREE.Mesh(new THREE.CylinderGeometry(.12, .14, .36, 18), darkMetal); grinder.position.set(-2.18, 1.02, .02); root.add(grinder);
  const grinderTop = new THREE.Mesh(new THREE.CylinderGeometry(.1, .11, .12, 16), new THREE.MeshStandardMaterial({ color: '#766f5f', roughness: .56, transparent: true, opacity: .8 })); grinderTop.position.set(-2.18, 1.26, .02); root.add(grinderTop);

  // Warm tiled floor, cream walls and trim inside the container.
  const floor = new THREE.Mesh(box(5.78, .07, 2.24), tile); floor.position.set(0, .16, 0); floor.receiveShadow = true; floor.name = 'Carrelage intérieur'; floor.userData.paperSurface = true; root.add(floor); paperSurfaces.push(floor);
  // Decorative wood bar spans the glazed long wall.
  panel(3.28, .52, .17, darkWood, [.63, .79, -.04], root, { name: 'Habillage comptoir' });
  const barTop = panel(3.43, .085, .62, wood, [.63, 1.08, .16], root, { name: 'Plateau comptoir', paperSurface: true });
  panel(3.27, .045, .18, darkWood, [.63, .5, -.04], root);
  for (const x of [-.9, 2.15]) panel(.075, .52, .12, frame, [x, .78, -.04], root);
  addCollider(-1.25, 2.36, -.22, .55, .32, 1.3);
  // Cream back splash in the counter area and a little framed wall art.
  panel(1.0, .62, .025, darkWood, [.95, 1.86, -1.12], root);
  panel(.91, .53, .018, new THREE.MeshStandardMaterial({ color: '#d9c7a8', roughness: .8 }), [.95, 1.86, -1.09], root, { paperSurface: true });
  panel(.018, .3, .025, steel, [1.26, 1.82, -1.06], root);
  panel(.018, .18, .025, steel, [.78, 1.82, -1.06], root);

  // Four high stools, pale seats, foot rests and brushed-steel legs.
  const stoolPositions = [-.75, .1, .95, 1.8];
  for (const x of stoolPositions) {
    const legs = [[-.12,-.13],[.12,-.13],[-.12,.13],[.12,.13]];
    for (const [dx, dz] of legs) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(.018, .025, .68, 10), steel); leg.position.set(x + dx, .66, -.55 + dz); root.add(leg);
    }
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(.19, .2, .085, 24), white); seat.position.set(x, 1.05, -.55); seat.castShadow = true; seat.userData.paperSurface = true; root.add(seat); paperSurfaces.push(seat);
    const foot = new THREE.Mesh(new THREE.TorusGeometry(.14, .014, 6, 18), steel); foot.rotation.x = Math.PI / 2; foot.position.set(x, .51, -.55); root.add(foot);
    addCollider(x - .18, x + .18, -.72, -.36, .3, 1.15);
  }

  // Four silver pendants with warm emissive filaments and independent point lights.
  const pendants = [];
  for (const x of [-.9, .05, 1, 1.95]) {
    const fixture = new THREE.Group(); fixture.position.set(x, 2.42, .12); root.add(fixture);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .34, 8), darkMetal); cable.position.y = .17; fixture.add(cable);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(.12, .26, .17, 24, 1, true), steel); hood.position.y = -.03; hood.rotation.x = Math.PI; fixture.add(hood);
    const underside = new THREE.Mesh(new THREE.CircleGeometry(.21, 22), new THREE.MeshStandardMaterial({ color: '#f4d8a5', emissive: '#ffb64e', emissiveIntensity: 1.1, side: THREE.DoubleSide })); underside.rotation.x = -Math.PI / 2; underside.position.y = -.11; fixture.add(underside);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.052, 12, 10), warm); bulb.position.y = -.19; fixture.add(bulb);
    const light = new THREE.PointLight('#ffc783', .82, 4.3, 2); light.position.y = -.22; light.castShadow = false; fixture.add(light); interiorLights.push(light);
    pendants.push({ fixture, hood, underside });
  }

  // Vitrines carry the hand-lettered brand from the supplied image.
  const logoMaterial = new THREE.MeshBasicMaterial({ map: textures.logo, transparent: true, opacity: .94, side: THREE.DoubleSide, depthWrite: false });
  for (const x of [-.65, 1.45]) {
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(.98, .35), logoMaterial);
    logo.position.set(x, 1.29, front + .012); root.add(logo);
  }
  const latch = new THREE.Mesh(new THREE.SphereGeometry(.035, 12, 10), new THREE.MeshStandardMaterial({ color: '#d1b281', metalness: .68, roughness: .3 })); latch.position.set(hingeX + doorWidth - .12, 1.37, front + .14); root.add(latch);

  // A slim service bar outside the pass-through plus industrial fastening details.
  for (const z of [-.68, .68]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(.03, .28, .035), frame); bracket.position.set(-3.33, .61, z); root.add(bracket);
  }
  servingTop.userData.paperSurface = true;
  // A compact exterior planter softens the hard geometry without obscuring the façade.
  const planterMat = new THREE.MeshStandardMaterial({ color: '#282d2b', roughness: .76 });
  panel(.56, .38, .42, planterMat, [3.55, .2, 1.7], root, { name: 'Jardinière' });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#617a51', roughness: .9 });
  for (let i = 0; i < 5; i += 1) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(.08, .48 + Math.random() * .22, 5), leafMat);
    leaf.position.set(3.35 + Math.random() * .4, .55, 1.55 + Math.random() * .3); leaf.rotation.z = (Math.random() - .5) * .45; root.add(leaf);
  }

  const userFacingSurfaceList = paperSurfaces;
  const emissiveMeshes = [];
  root.traverse((object) => { if (object.isMesh && object.material?.emissive && object.material.emissive.getHex() !== 0) emissiveMeshes.push(object); });
  let emittedPower = 1.4;
  function toggleDoor() { door.target = door.target < .1 ? -1.22 : 0; return door.target !== 0; }
  function update(delta, lightsOn = true) {
    door.angle = THREE.MathUtils.damp(door.angle, door.target, 5.2, delta);
    hinge.rotation.y = door.angle;
    door.pane.userData.open = Math.abs(door.angle) > .56;
    const lightPower = lightsOn ? .82 : 0;
    interiorLights.forEach((light) => { light.intensity = THREE.MathUtils.damp(light.intensity, lightPower, 7, delta); });
    const targetPower = lightsOn ? 1.4 : .025;
    emittedPower = THREE.MathUtils.damp(emittedPower, targetPower, 5, delta);
    for (const mesh of emissiveMeshes) mesh.material.emissiveIntensity = emittedPower;
  }
  return {
    root, door, colliders, interactables, paperSurfaces: userFacingSurfaceList, interiorLights,
    get collisionList() { return [...colliders, door.collider]; },
    toggleDoor, update,
    setLights(enabled) { interiorLights.forEach((light) => { light.userData.requestedIntensity = enabled ? .82 : 0; }); }
  };
}
