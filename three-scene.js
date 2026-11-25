import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const canvas = document.querySelector("#river-scene");
const scrolly = document.querySelector(".scrolly");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance"
});

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#e9f0e6");
scene.fog = new THREE.Fog("#e9f0e6", 24, 44);

const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 100);
const cameraTarget = new THREE.Vector3();
const hemisphere = new THREE.HemisphereLight("#f8ffe9", "#627d67", 1.65);
scene.add(hemisphere);

const sun = new THREE.DirectionalLight("#fff5d8", 2.2);
sun.position.set(-7, 13, 8);
scene.add(sun);

const fillLight = new THREE.DirectionalLight("#c0e8e4", 0.9);
fillLight.position.set(8, 8, -8);
scene.add(fillLight);

const world = new THREE.Group();
world.position.x = 1.6;
scene.add(world);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(25, 27),
  new THREE.MeshStandardMaterial({ color: "#b9cbb2", roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.22;
ground.receiveShadow = true;
world.add(ground);

const groundPatchMaterial = new THREE.MeshStandardMaterial({ color: "#c5d3b8", roughness: 1 });
for (let index = 0; index < 8; index += 1) {
  const patch = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.035, 2.1), groundPatchMaterial);
  patch.position.set(index % 2 ? -7.5 : 7.5, -0.18, -8 + index * 2.3);
  patch.rotation.y = index % 2 ? -0.12 : 0.12;
  world.add(patch);
}

const riverPoints = [
  new THREE.Vector3(-0.2, 0.015, -12),
  new THREE.Vector3(-1.6, 0.015, -8.5),
  new THREE.Vector3(-1.4, 0.015, -5),
  new THREE.Vector3(0.7, 0.015, -2.3),
  new THREE.Vector3(1.45, 0.015, 0.8),
  new THREE.Vector3(0.2, 0.015, 4),
  new THREE.Vector3(-1.35, 0.015, 7.5),
  new THREE.Vector3(-1.6, 0.015, 12)
];
const riverCurve = new THREE.CatmullRomCurve3(riverPoints);
const riverGeometry = new THREE.BufferGeometry();
const riverVertexCount = 300;
const riverPositions = new Float32Array((riverVertexCount + 1) * 2 * 3);
const riverUvs = new Float32Array((riverVertexCount + 1) * 2 * 2);
const riverIndices = [];

for (let step = 0; step <= riverVertexCount; step += 1) {
  const t = step / riverVertexCount;
  const center = riverCurve.getPointAt(t);
  const tangent = riverCurve.getTangentAt(t);
  const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
  for (let edge = 0; edge < 2; edge += 1) {
    const vertex = step * 2 + edge;
    const offset = edge === 0 ? -1.35 : 1.35;
    riverPositions[vertex * 3] = center.x + side.x * offset;
    riverPositions[vertex * 3 + 1] = center.y;
    riverPositions[vertex * 3 + 2] = center.z + side.z * offset;
    riverUvs[vertex * 2] = edge;
    riverUvs[vertex * 2 + 1] = t * 9;
    if (step < riverVertexCount && edge === 0) {
      const current = step * 2;
      riverIndices.push(current, current + 1, current + 2, current + 1, current + 3, current + 2);
    }
  }
}

riverGeometry.setAttribute("position", new THREE.BufferAttribute(riverPositions, 3));
riverGeometry.setAttribute("uv", new THREE.BufferAttribute(riverUvs, 2));
riverGeometry.setIndex(riverIndices);
riverGeometry.computeVertexNormals();

const riverMaterial = new THREE.MeshPhysicalMaterial({
  color: "#629b98",
  roughness: 0.2,
  metalness: 0.08,
  clearcoat: 0.85,
  clearcoatRoughness: 0.16,
  side: THREE.DoubleSide
});
const river = new THREE.Mesh(riverGeometry, riverMaterial);
river.receiveShadow = true;
world.add(river);

const bankMaterial = new THREE.MeshStandardMaterial({ color: "#e5d7af", roughness: 0.8 });
const bankMeshes = [];
for (const side of [-1, 1]) {
  const bankPoints = [];
  for (let step = 0; step <= 120; step += 1) {
    const t = step / 120;
    const center = riverCurve.getPointAt(t);
    const tangent = riverCurve.getTangentAt(t);
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    bankPoints.push(center.clone().addScaledVector(normal, side * 1.42));
  }
  const bank = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bankPoints), 150, 0.075, 7, false),
    bankMaterial
  );
  bank.position.y = 0.005;
  world.add(bank);
  bankMeshes.push(bank);
}

const buildingMaterials = ["#d9dfc9", "#c4d2bf", "#b8cdbf", "#e4d8bc", "#bed0c9"].map(
  (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.72 })
);
const windowMaterial = new THREE.MeshStandardMaterial({
  color: "#eff2d9",
  emissive: "#c1d5bc",
  emissiveIntensity: 0.25,
  roughness: 0.3
});
const city = new THREE.Group();
world.add(city);

function addBuilding(x, z, width, depth, height, index) {
  const building = new THREE.Group();
  building.position.set(x, -0.19, z);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    buildingMaterials[index % buildingMaterials.length]
  );
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  building.add(body);

  const faceZ = depth / 2 + 0.009;
  for (let row = 0; row < Math.min(4, Math.floor(height / 0.48)); row += 1) {
    for (let column = 0; column < 2; column += 1) {
      const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(width * 0.13, 0.11, 0.018), windowMaterial);
      windowMesh.position.set((column - 0.5) * width * 0.42, 0.28 + row * 0.34, faceZ);
      building.add(windowMesh);
    }
  }
  city.add(building);
}

const buildingData = [
  [-5.7, -8.4, 1.15, 1.05, 2.5], [-4.3, -6.5, 1.05, 1.15, 1.8],
  [-7.3, -4.8, 1.35, 1.1, 2.7], [-4.9, -3.4, 1.15, 1.2, 1.35],
  [-6.4, -1.1, 1.05, 1.0, 3.5], [-4.2, 1.3, 1.2, 1.15, 1.85],
  [-6.6, 3.3, 1.25, 1.3, 2.6], [-4.7, 5.4, 1.0, 1.0, 1.5],
  [-6.4, 7.6, 1.4, 1.2, 2.1], [-4.5, 9.2, 1.0, 1.0, 1.65],
  [5.1, -8.1, 1.3, 1.3, 2.6], [6.8, -5.9, 1.0, 1.1, 1.5],
  [4.8, -3.9, 1.1, 1.0, 1.9], [6.5, -1.9, 1.4, 1.3, 3.1],
  [4.7, 2.2, 1.2, 1.05, 2.45], [6.5, 4.2, 1.05, 1.2, 1.65],
  [4.8, 6.4, 1.35, 1.15, 2.9], [6.5, 8.5, 1.0, 1.0, 1.6]
];
buildingData.forEach((data, index) => addBuilding(...data, index));

const tower = new THREE.Group();
tower.position.set(5.3, -0.17, 0);
const towerStem = new THREE.Mesh(
  new THREE.CylinderGeometry(0.12, 0.2, 3.6, 12),
  new THREE.MeshStandardMaterial({ color: "#b49a67", metalness: 0.35, roughness: 0.35 })
);
towerStem.position.y = 1.8;
tower.add(towerStem);
const towerCrown = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.75, 2),
  new THREE.MeshPhysicalMaterial({ color: "#e5cc8d", metalness: 0.38, roughness: 0.23, clearcoat: 0.8 })
);
towerCrown.position.y = 3.8;
towerCrown.castShadow = true;
tower.add(towerCrown);
city.add(tower);

const bridge = new THREE.Group();
bridge.position.set(0.8, 0, 0.1);
const bridgeDeckMaterial = new THREE.MeshStandardMaterial({ color: "#e6dec4", roughness: 0.64 });
const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.2, 0.55), bridgeDeckMaterial);
bridgeDeck.position.y = 0.39;
bridgeDeck.castShadow = true;
bridge.add(bridgeDeck);

for (const railZ of [-0.24, 0.24]) {
  const rail = new THREE.Mesh(new THREE.BoxGeometry(4.25, 0.06, 0.045), bridgeDeckMaterial);
  rail.position.set(0, 0.75, railZ);
  bridge.add(rail);
  for (let postIndex = 0; postIndex < 9; postIndex += 1) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.055), bridgeDeckMaterial);
    post.position.set(-1.9 + postIndex * 0.48, 0.55, railZ);
    bridge.add(post);
  }
}
for (const supportX of [-1.25, 1.25]) {
  const support = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.55, 10),
    new THREE.MeshStandardMaterial({ color: "#c6bea6", roughness: 0.9 })
  );
  support.position.set(supportX, 0.1, 0);
  bridge.add(support);
}
world.add(bridge);

const treeGroups = [];
const trunkMaterial = new THREE.MeshStandardMaterial({ color: "#8b785c", roughness: 0.9 });
const leafMaterials = ["#70926d", "#8ba978", "#5f876c"].map(
  (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.83 })
);
const treePositions = [
  [-3.1, -9], [-3.8, -6.7], [-2.9, -4.3], [-3.5, -1.7], [-2.7, 2.3],
  [-3.6, 4.8], [-3, 7.2], [-3.9, 9.2], [3.7, -9.1], [3.2, -6.8],
  [3.8, -4.2], [3.2, -2], [3.7, 2.5], [3.1, 4.8], [3.9, 7.1], [3.1, 9.4]
];

treePositions.forEach(([x, z], index) => {
  const tree = new THREE.Group();
  tree.position.set(x, -0.16, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.09, 0.68, 7), trunkMaterial);
  trunk.position.y = 0.34;
  tree.add(trunk);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.44, 1), leafMaterials[index % leafMaterials.length]);
  crown.position.y = 0.86;
  crown.scale.set(1, 1.12, 0.9);
  crown.castShadow = true;
  tree.add(crown);
  tree.scale.setScalar(0.001);
  world.add(tree);
  treeGroups.push(tree);
});

const bottleMaterial = new THREE.MeshPhysicalMaterial({
  color: "#d8eee0",
  roughness: 0.2,
  metalness: 0.05,
  transparent: true,
  opacity: 0.94,
  clearcoat: 1
});
const bottleCapMaterial = new THREE.MeshStandardMaterial({ color: "#e27c5b", roughness: 0.35 });
const litter = [];

function createBottle(x, z, rotation) {
  const bottle = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.66, 14), bottleMaterial);
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.19, 0.18, 14), bottleMaterial);
  shoulder.position.y = 0.42;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.18, 12), bottleMaterial);
  neck.position.y = 0.59;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 12), bottleCapMaterial);
  cap.position.y = 0.72;
  bottle.add(body, shoulder, neck, cap);
  bottle.position.set(x, 0.22, z);
  bottle.rotation.set(0.08, rotation, 1.12);
  bottle.userData.basePosition = bottle.position.clone();
  world.add(bottle);
  litter.push(bottle);
}

createBottle(-0.25, -5.4, 0.5);
createBottle(0.9, 2.9, 1.6);
createBottle(-0.55, 7.1, -0.7);

const people = [];
const personMaterials = [
  new THREE.MeshStandardMaterial({ color: "#d77855", roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: "#e8d28b", roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: "#6d8970", roughness: 0.8 })
];
const skinMaterial = new THREE.MeshStandardMaterial({ color: "#c89772", roughness: 0.9 });
for (let index = 0; index < 3; index += 1) {
  const person = new THREE.Group();
  const x = [-3.3, 3.4, -2.8][index];
  const z = [-0.3, 1.5, 6][index];
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.52, 9), personMaterials[index]);
  body.position.y = 0.46;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), skinMaterial);
  head.position.y = 0.82;
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.18, 0.16), personMaterials[index]);
  legs.position.y = 0.12;
  person.add(body, head, legs);
  person.position.set(x, -0.16, z);
  person.scale.setScalar(0.001);
  world.add(person);
  people.push(person);
}

function createCoinTexture() {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = 512;
  textureCanvas.height = 512;
  const context = textureCanvas.getContext("2d");
  context.fillStyle = "#d9ec9e";
  context.fillRect(0, 0, 512, 512);
  context.strokeStyle = "rgba(54, 91, 61, .38)";
  context.lineWidth = 12;
  context.beginPath();
  context.arc(256, 256, 220, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = "#294838";
  context.textAlign = "center";
  context.font = "700 132px sans-serif";
  context.fillText("+10", 256, 262);
  context.font = "600 34px sans-serif";
  context.fillText("БАЛЛОВ", 256, 320);
  const texture = new THREE.CanvasTexture(textureCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.center.set(0.5, 0.5);
  texture.rotation = Math.PI / 2;
  return texture;
}

const coin = new THREE.Group();
const coinEdge = new THREE.MeshStandardMaterial({ color: "#809453", metalness: 0.55, roughness: 0.28 });
const coinFace = new THREE.MeshStandardMaterial({
  map: createCoinTexture(),
  color: "#f3e5a6",
  metalness: 0.18,
  roughness: 0.28
});
const coinBody = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.93, 0.19, 64), [coinEdge, coinFace, coinFace]);
coinBody.rotation.x = Math.PI / 2;
coinBody.castShadow = true;
coin.add(coinBody);
const coinRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.78, 0.018, 8, 56),
  new THREE.MeshStandardMaterial({ color: "#fff0b5", metalness: 0.48, roughness: 0.25 })
);
coinRing.position.z = 0.11;
coin.add(coinRing);
coin.position.set(2, 5.8, -3.8);
coin.scale.setScalar(0.001);
world.add(coin);

const sparkleMaterial = new THREE.MeshBasicMaterial({ color: "#f6e2a5" });
const sparkles = [];
for (let index = 0; index < 18; index += 1) {
  const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.035 + (index % 3) * 0.012, 8, 8), sparkleMaterial);
  sparkle.position.set(
    Math.sin(index * 17.3) * 5,
    0.15 + (index % 4) * 0.18,
    Math.cos(index * 13.7) * 8
  );
  sparkle.userData.phase = index * 0.8;
  world.add(sparkle);
  sparkles.push(sparkle);
}

const dirtyWater = new THREE.Color("#658d8b");
const cleanWater = new THREE.Color("#4aa4a0");
let scrollProgress = window.riverSceneProgress || 0;
const smoothStep = (start, end, value) => {
  const x = THREE.MathUtils.clamp((value - start) / (end - start), 0, 1);
  return x * x * (3 - 2 * x);
};

window.addEventListener("river-scene-progress", (event) => {
  scrollProgress = event.detail.progress;
});

let mainSceneVisible = true;
let mainSceneFrame = 0;
function scheduleMainScene() {
  if (mainSceneVisible && !mainSceneFrame) {
    mainSceneFrame = window.requestAnimationFrame(renderScene);
  }
}
const mainSceneObserver = new IntersectionObserver(([entry]) => {
  mainSceneVisible = entry.isIntersecting;
  if (mainSceneVisible) scheduleMainScene();
  else if (mainSceneFrame) {
    window.cancelAnimationFrame(mainSceneFrame);
    mainSceneFrame = 0;
  }
});
mainSceneObserver.observe(scrolly);

function resizeScene() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

window.addEventListener("resize", resizeScene);

const clock = new THREE.Clock();
function renderScene() {
  mainSceneFrame = 0;
  if (!mainSceneVisible) return;

  const elapsed = reducedMotion ? 0 : clock.getElapsedTime();
  const progress = scrollProgress;
  const cleanup = smoothStep(0.22, 0.58, progress);
  const reward = smoothStep(0.67, 0.94, progress);
  const radius = THREE.MathUtils.lerp(18.5, 15.5, smoothStep(0, 0.65, progress));
  const orbit = progress * 2.15;
  const mobileZoom = camera.aspect < 0.78 ? 1.28 : 1;

  camera.position.set(
    Math.sin(orbit) * radius * mobileZoom,
    (15.8 - progress * 2.5) * mobileZoom,
    Math.cos(orbit) * radius * mobileZoom
  );
  cameraTarget.set(0.3 + progress * 1.5, 0.1 + reward * 0.7, 0);
  camera.lookAt(cameraTarget);

  world.rotation.y = Math.sin(progress * Math.PI) * 0.045;
  riverMaterial.color.lerpColors(dirtyWater, cleanWater, cleanup);
  riverMaterial.roughness = THREE.MathUtils.lerp(0.27, 0.15, cleanup);

  const positions = riverGeometry.attributes.position;
  for (let vertex = 0; vertex < positions.count; vertex += 1) {
    const x = positions.getX(vertex);
    const z = positions.getZ(vertex);
    const wave = reducedMotion ? 0 : Math.sin(z * 1.3 + elapsed * 1.2 + x * 0.7) * 0.018;
    positions.setY(vertex, 0.015 + wave);
  }
  positions.needsUpdate = true;
  riverGeometry.computeVertexNormals();

  litter.forEach((bottle, index) => {
    const fade = 1 - cleanup;
    bottle.visible = fade > 0.025;
    bottle.scale.setScalar(fade);
    bottle.position.y = bottle.userData.basePosition.y + Math.sin(elapsed * 1.4 + index) * 0.09;
    bottle.rotation.y += reducedMotion ? 0 : 0.002;
  });

  const treeGrowth = smoothStep(0.28, 0.7, progress);
  treeGroups.forEach((tree, index) => {
    const growth = Math.max(0.001, treeGrowth + Math.sin(index * 12.5) * 0.025 * treeGrowth);
    tree.scale.setScalar(growth);
  });

  const teamGrowth = smoothStep(0.45, 0.74, progress);
  people.forEach((person) => person.scale.setScalar(Math.max(0.001, teamGrowth)));

  const coinScale = 0.001 + reward;
  coin.scale.setScalar(coinScale);
  coin.quaternion.copy(camera.quaternion);
  coin.rotateZ(Math.sin(elapsed * 0.5) * 0.08);
  coin.position.y = 5.8 + Math.sin(elapsed * 0.8) * 0.16;
  sparkles.forEach((sparkle) => {
    sparkle.visible = reward > 0.05;
    sparkle.position.y = 0.15 + Math.abs(Math.sin(elapsed + sparkle.userData.phase)) * reward * 0.7;
  });

  renderer.render(scene, camera);
  scheduleMainScene();
}

resizeScene();
scheduleMainScene();

function createSectionLights(targetScene, dark = false) {
  targetScene.add(new THREE.HemisphereLight(dark ? "#f5f4d8" : "#f5ffe7", "#526d61", 1.7));
  const keyLight = new THREE.DirectionalLight(dark ? "#ffe8b5" : "#fff3d4", 2);
  keyLight.position.set(-5, 9, 7);
  targetScene.add(keyLight);
  const fill = new THREE.DirectionalLight("#b5e3db", 0.8);
  fill.position.set(6, 5, -5);
  targetScene.add(fill);
}

function createRibbonGeometry(curve, width, segments = 120) {
  const vertices = new Float32Array((segments + 1) * 6);
  const indices = [];
  for (let step = 0; step <= segments; step += 1) {
    const t = step / segments;
    const center = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
    for (let edge = 0; edge < 2; edge += 1) {
      const vertex = step * 2 + edge;
      const offset = (edge === 0 ? -0.5 : 0.5) * width;
      vertices[vertex * 3] = center.x + side.x * offset;
      vertices[vertex * 3 + 1] = center.y;
      vertices[vertex * 3 + 2] = center.z + side.z * offset;
      if (step < segments && edge === 0) {
        const current = step * 2;
        indices.push(current, current + 1, current + 2, current + 1, current + 3, current + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function mountSectionScene(canvasElement, createScene) {
  const section = canvasElement.closest("section");
  const sectionScene = new THREE.Scene();
  const sectionCamera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
  const sectionRenderer = new THREE.WebGLRenderer({
    canvas: canvasElement,
    alpha: true,
    antialias: true,
    powerPreference: "low-power"
  });
  sectionRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
  sectionRenderer.setClearColor(0x000000, 0);
  sectionRenderer.outputColorSpace = THREE.SRGBColorSpace;
  sectionRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  sectionRenderer.toneMappingExposure = 1.05;

  const sceneState = createScene(sectionScene, sectionCamera);
  const sectionClock = new THREE.Clock();
  let visible = false;
  let frame = 0;

  function resize() {
    const bounds = canvasElement.getBoundingClientRect();
    if (bounds.width < 1 || bounds.height < 1) return;
    sectionRenderer.setSize(bounds.width, bounds.height, false);
    sectionCamera.aspect = bounds.width / bounds.height;
    if (sceneState.resize) sceneState.resize(bounds.width, bounds.height);
    sectionCamera.updateProjectionMatrix();
  }

  function draw() {
    frame = 0;
    if (!visible) return;
    const bounds = section.getBoundingClientRect();
    const progress = THREE.MathUtils.clamp(
      (window.innerHeight - bounds.top) / (window.innerHeight + bounds.height),
      0,
      1
    );
    sceneState.update(reducedMotion ? 0 : sectionClock.getElapsedTime(), progress);
    sectionRenderer.render(sectionScene, sectionCamera);
    frame = window.requestAnimationFrame(draw);
  }

  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !frame) frame = window.requestAnimationFrame(draw);
    if (!visible && frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  }, { rootMargin: "80px 0px" });
  visibilityObserver.observe(section);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvasElement);
  window.addEventListener("resize", resize);
  resize();
}

function addMiniTree(target, x, z, size = 1) {
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055 * size, 0.085 * size, 0.55 * size, 7),
    new THREE.MeshStandardMaterial({ color: "#887258", roughness: 0.9 })
  );
  trunk.position.y = 0.275 * size;
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.4 * size, 1),
    new THREE.MeshStandardMaterial({ color: "#668e6c", roughness: 0.85 })
  );
  crown.position.y = 0.72 * size;
  crown.scale.y = 1.2;
  tree.position.set(x, 0, z);
  tree.add(trunk, crown);
  target.add(tree);
  return tree;
}

const ideaCanvas = document.querySelector("#idea-scene");
mountSectionScene(ideaCanvas, (ideaScene, ideaCamera) => {
  createSectionLights(ideaScene);
  ideaCamera.position.set(0, 0.1, 6.6);
  ideaCamera.lookAt(0, 0, 0);

  const globe = new THREE.Group();
  globe.position.x = 0.2;
  ideaScene.add(globe);
  const ocean = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 48, 36),
    new THREE.MeshPhysicalMaterial({ color: "#5da7a2", roughness: 0.26, metalness: 0.08, clearcoat: 0.9 })
  );
  globe.add(ocean);

  const landMaterial = new THREE.MeshStandardMaterial({ color: "#b5d88b", roughness: 0.8 });
  const landPoints = [
    [-0.62, 0.5, 0.62], [-0.15, 0.77, 0.46], [0.46, 0.56, 0.7],
    [0.72, 0.18, 0.58], [-0.68, -0.12, 0.72], [-0.3, -0.52, 0.76],
    [0.2, -0.42, 0.85], [0.65, -0.22, 0.7], [-0.25, 0.34, -0.9],
    [0.5, 0.52, -0.7], [0.76, -0.15, -0.63], [-0.6, -0.52, -0.62]
  ];
  landPoints.forEach(([x, y, z], index) => {
    const normal = new THREE.Vector3(x, y, z).normalize();
    const land = new THREE.Mesh(new THREE.IcosahedronGeometry(0.29 + (index % 3) * 0.06, 1), landMaterial);
    land.position.copy(normal.multiplyScalar(1.31));
    land.scale.set(1.2, 0.34, 0.7);
    land.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);
    globe.add(land);
  });

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.48, 32, 24),
    new THREE.MeshBasicMaterial({ color: "#b5e4d8", transparent: true, opacity: 0.18, side: THREE.BackSide })
  );
  globe.add(atmosphere);
  const orbit = new THREE.Mesh(
    new THREE.TorusGeometry(1.78, 0.018, 8, 120),
    new THREE.MeshStandardMaterial({ color: "#d2b87e", metalness: 0.5, roughness: 0.35 })
  );
  orbit.rotation.set(0.95, 0.25, -0.35);
  globe.add(orbit);

  const satellite = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.16, 1),
    new THREE.MeshStandardMaterial({ color: "#e7d19a", metalness: 0.35, roughness: 0.28 })
  );
  ideaScene.add(satellite);

  return {
    update(elapsed, progress) {
      globe.rotation.y = -0.45 + progress * 1.45 + elapsed * 0.08;
      globe.rotation.x = 0.08 + Math.sin(progress * Math.PI) * 0.18;
      const angle = progress * Math.PI * 3 + elapsed * 0.3;
      satellite.position.set(0.2 + Math.cos(angle) * 2.05, Math.sin(angle) * 0.52, Math.sin(angle) * 0.75);
    }
  };
});

const storyCanvas = document.querySelector("#story-scene");
mountSectionScene(storyCanvas, (storyScene, storyCamera) => {
  storyScene.background = new THREE.Color("#91b4a5");
  storyScene.fog = new THREE.Fog("#91b4a5", 18, 38);
  createSectionLights(storyScene, true);
  storyCamera.position.set(0, 8, 15);
  storyCamera.lookAt(0, 0, 0);

  const landscape = new THREE.Group();
  storyScene.add(landscape);
  const groundMaterial = new THREE.MeshStandardMaterial({ color: "#819b78", roughness: 1 });
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(28, 26), groundMaterial);
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = -0.2;
  landscape.add(terrain);

  const riverPoints = [
    new THREE.Vector3(-0.2, 0, -12), new THREE.Vector3(-2.2, 0, -7),
    new THREE.Vector3(-1.4, 0, -3), new THREE.Vector3(1.3, 0, 1),
    new THREE.Vector3(2.2, 0, 5), new THREE.Vector3(-0.5, 0, 12)
  ];
  const path = new THREE.CatmullRomCurve3(riverPoints);
  const water = new THREE.Mesh(
    createRibbonGeometry(path, 3.8, 160),
    new THREE.MeshPhysicalMaterial({ color: "#42878a", roughness: 0.18, metalness: 0.12, clearcoat: 0.85, side: THREE.DoubleSide })
  );
  water.position.y = 0.02;
  landscape.add(water);

  const sand = new THREE.MeshStandardMaterial({ color: "#dfd3a9", roughness: 0.9 });
  for (const side of [-1, 1]) {
    const points = [];
    for (let index = 0; index <= 100; index += 1) {
      const center = path.getPointAt(index / 100);
      const tangent = path.getTangentAt(index / 100);
      points.push(center.clone().add(new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(side * 1.95)));
    }
    landscape.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 120, 0.08, 7), sand));
  }

  const hillMaterial = new THREE.MeshStandardMaterial({ color: "#6d927c", roughness: 1 });
  [[-7, 1, -6, 2.9, 1.4, 3.8], [7, 1, -8, 3.2, 1.4, 3.8], [-8, 1, 8, 2.8, 1.3, 3.2]].forEach(
    ([x, y, z, sx, sy, sz]) => {
      const hill = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), hillMaterial);
      hill.position.set(x, y, z);
      hill.scale.set(sx, sy, sz);
      landscape.add(hill);
    }
  );

  const trees = [
    addMiniTree(landscape, -3.2, -5, 1.3), addMiniTree(landscape, 3.8, -6, 1.1),
    addMiniTree(landscape, -3.4, 2.6, 1.2), addMiniTree(landscape, 4.1, 6.8, 1.35),
    addMiniTree(landscape, -2.7, 9, 1)
  ];
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 24, 20),
    new THREE.MeshBasicMaterial({ color: "#f0d7a0" })
  );
  sunDisc.position.set(5.5, 5.8, -8);
  landscape.add(sunDisc);

  return {
    update(elapsed, progress) {
      storyCamera.position.set(Math.sin(progress * 1.2) * 5.5, 11 - progress * 1.2, 21 - progress * 3.5);
      storyCamera.lookAt(Math.sin(progress * 1.4) * 1.1, 0, 0);
      landscape.rotation.y = Math.sin(progress * Math.PI) * 0.07;
      trees.forEach((tree, index) => {
        tree.rotation.y = Math.sin(elapsed * 0.35 + index) * 0.08;
      });
    }
  };
});

const howCanvas = document.querySelector("#how-scene");
mountSectionScene(howCanvas, (howScene, howCamera) => {
  createSectionLights(howScene);
  howCamera.position.set(0, 4.8, 12.5);
  howCamera.lookAt(0, 0.45, 0);

  const pedestalMaterial = new THREE.MeshStandardMaterial({ color: "#c2d5b8", roughness: 0.68 });
  const modelGroups = [];
  const pedestals = [];
  const locations = [-3.6, 0, 3.6];
  locations.forEach((x, index) => {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.28, 48), pedestalMaterial);
    pedestal.position.set(x, -0.23, 0);
    howScene.add(pedestal);
    pedestals.push(pedestal);
    const model = new THREE.Group();
    model.position.set(x, 0.35, 0);
    howScene.add(model);
    modelGroups.push(model);

    if (index === 0) {
      const pin = new THREE.Mesh(
        new THREE.ConeGeometry(0.43, 0.85, 32),
        new THREE.MeshStandardMaterial({ color: "#598368", roughness: 0.42, metalness: 0.12 })
      );
      pin.rotation.z = Math.PI;
      pin.position.y = 0.1;
      model.add(pin);
      const pinTop = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 32, 24),
        new THREE.MeshPhysicalMaterial({ color: "#89b984", roughness: 0.22, clearcoat: 0.8 })
      );
      pinTop.position.y = 0.5;
      model.add(pinTop);
      const center = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 16, 12),
        new THREE.MeshBasicMaterial({ color: "#f2f4dc" })
      );
      center.position.y = 0.51;
      model.add(center);
    } else if (index === 1) {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.72, 0.48),
        new THREE.MeshStandardMaterial({ color: "#d4dfc3", roughness: 0.4, metalness: 0.08 })
      );
      body.position.y = 0.3;
      model.add(body);
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(0.27, 0.3, 0.28, 32),
        new THREE.MeshStandardMaterial({ color: "#629b98", metalness: 0.45, roughness: 0.25 })
      );
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.32, 0.36);
      model.add(lens);
      const flash = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.12, 0.1),
        new THREE.MeshStandardMaterial({ color: "#f0d99d", roughness: 0.32 })
      );
      flash.position.set(-0.3, 0.77, 0.02);
      model.add(flash);
    } else {
      const tokenMaterial = new THREE.MeshStandardMaterial({ color: "#d9ec9e", metalness: 0.34, roughness: 0.22 });
      const token = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.16, 48), tokenMaterial);
      token.rotation.x = Math.PI / 2;
      model.add(token);
      const tokenRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.035, 8, 48),
        new THREE.MeshStandardMaterial({ color: "#fff0b5", metalness: 0.45, roughness: 0.24 })
      );
      tokenRing.position.z = 0.1;
      model.add(tokenRing);
    }
  });

  return {
    resize(width, height) {
      const spread = (width / height) * 2.4;
      modelGroups.forEach((model, index) => {
        const x = (index - 1) * spread;
        model.position.x = x;
        pedestals[index].position.x = x;
      });
    },
    update(elapsed, progress) {
      modelGroups.forEach((model, index) => {
        const phase = progress * 1.4 + index * 0.85;
        model.position.y = 0.35 + Math.sin(elapsed * 0.8 + index) * 0.12 + Math.sin(phase) * 0.08;
        model.rotation.y = Math.sin(elapsed * 0.25 + index) * 0.16 + progress * 0.45;
        model.scale.setScalar(0.94 + Math.sin(progress * Math.PI) * 0.08);
      });
    }
  };
});

const rewardsCanvas = document.querySelector("#rewards-scene");
mountSectionScene(rewardsCanvas, (rewardScene, rewardCamera) => {
  createSectionLights(rewardScene);
  rewardCamera.position.set(0, 0, 5.4);
  rewardCamera.lookAt(0, 0, 0);

  const rewardCoin = new THREE.Group();
  rewardScene.add(rewardCoin);
  const rim = new THREE.MeshStandardMaterial({ color: "#768c4e", metalness: 0.55, roughness: 0.23 });
  const face = new THREE.MeshStandardMaterial({
    map: createCoinTexture(),
    color: "#f3e5a6",
    metalness: 0.2,
    roughness: 0.25
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.17, 56), [rim, face, face]);
  disc.rotation.x = Math.PI / 2;
  rewardCoin.add(disc);
  const border = new THREE.Mesh(
    new THREE.TorusGeometry(0.76, 0.025, 8, 56),
    new THREE.MeshStandardMaterial({ color: "#fff0b5", metalness: 0.5, roughness: 0.2 })
  );
  border.position.z = 0.1;
  rewardCoin.add(border);
  const lock = new THREE.Group();
  const lockBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.34, 0.14),
    new THREE.MeshStandardMaterial({ color: "#809453", roughness: 0.36, metalness: 0.18 })
  );
  const lockLoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.045, 8, 24, Math.PI),
    new THREE.MeshStandardMaterial({ color: "#809453", roughness: 0.36, metalness: 0.18 })
  );
  lockLoop.position.y = 0.18;
  lockBody.position.y = -0.08;
  lock.add(lockBody, lockLoop);
  lock.position.set(0.65, 0.65, 0.2);
  rewardScene.add(lock);

  return {
    update(elapsed, progress) {
      const reveal = smoothStep(0.08, 0.55, progress);
      rewardCoin.scale.setScalar(0.58 + reveal * 0.12);
      rewardCoin.quaternion.copy(rewardCamera.quaternion);
      rewardCoin.rotateZ(Math.sin(elapsed * 0.65 + progress) * 0.1);
      rewardCoin.position.set(0.35, Math.sin(elapsed * 0.8) * 0.12, 0);
      lock.rotation.z = Math.sin(elapsed * 0.45) * 0.1;
      lock.position.y = 0.65 + reveal * 0.16 + Math.sin(elapsed * 0.75) * 0.08;
    }
  };
});

const joinCanvas = document.querySelector("#join-scene");
mountSectionScene(joinCanvas, (joinScene, joinCamera) => {
  createSectionLights(joinScene);
  joinCamera.position.set(0, 0.2, 8);
  joinCamera.lookAt(0, 0, 0);

  const waterDrop = new THREE.Group();
  joinScene.add(waterDrop);
  const dropPoints = [
    new THREE.Vector2(0, -1.25), new THREE.Vector2(0.36, -1.03),
    new THREE.Vector2(0.63, -0.42), new THREE.Vector2(0.56, 0.2),
    new THREE.Vector2(0.31, 0.82), new THREE.Vector2(0, 1.55)
  ];
  const drop = new THREE.Mesh(
    new THREE.LatheGeometry(dropPoints, 40),
    new THREE.MeshPhysicalMaterial({ color: "#5ba5a1", roughness: 0.18, metalness: 0.1, clearcoat: 1, transparent: true, opacity: 0.9 })
  );
  waterDrop.add(drop);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(1.32, 0.022, 8, 80),
    new THREE.MeshStandardMaterial({ color: "#c9b57d", metalness: 0.4, roughness: 0.3 })
  );
  halo.rotation.x = 0.9;
  waterDrop.add(halo);

  const leafMaterial = new THREE.MeshStandardMaterial({ color: "#85a96f", roughness: 0.7 });
  const leaves = [];
  for (let index = 0; index < 3; index += 1) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), leafMaterial);
    leaf.scale.set(0.45, 1, 0.12);
    leaf.position.set(-0.42 + index * 0.4, -0.92 + index * 0.06, 0.35);
    leaf.rotation.z = -0.65 + index * 0.65;
    waterDrop.add(leaf);
    leaves.push(leaf);
  }

  return {
    update(elapsed, progress) {
      const compact = joinCamera.aspect < 0.78;
      waterDrop.scale.setScalar(compact ? 0.62 : 0.85);
      waterDrop.position.x = compact ? 1.25 : 3.5;
      waterDrop.rotation.y = -0.35 + progress * 1.2 + elapsed * 0.06;
      waterDrop.rotation.z = Math.sin(elapsed * 0.5 + progress) * 0.06;
      waterDrop.position.y = 0.25 + Math.sin(elapsed * 0.7) * 0.16;
      halo.rotation.z = elapsed * 0.12 + progress * 0.6;
      leaves.forEach((leaf, index) => {
        leaf.rotation.z = -0.65 + index * 0.65 + Math.sin(elapsed * 0.5 + index) * 0.08;
      });
    }
  };
});
