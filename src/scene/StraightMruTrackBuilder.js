import * as THREE from 'three';
import { getTrackAsphaltV4Textures } from './CoasterTrackBuilder.js';

/**
 * Endless-Scroll High-Speed 3-Lane MRU Highway fitted 100% INSIDE the oak desk
 * tabletop (desk X: [-0.55, +0.55], Z: [-0.30, +0.30], Y = 0.0).
 *
 * Instead of shrinking 2,000 m onto a tiny static 92 cm plank, the highway acts
 * as a high-speed scrolling 3D diorama: the kart stays anchored at x = -0.26
 * with full 3-lane steering + vertical jump, while asphalt, curbs, distance
 * gantries, barriers, patrolling drones, shields, bonus rings, and 3-lane
 * holographic MRU math portals rush smoothly toward the player for kilometers!
 */
export const STRAIGHT_TRACK_CONFIG = {
  kartAnchorX: -0.26,
  horizonFrontX: 0.48,
  horizonRearX: -0.48,
  runwayLengthWorld: 0.98, // Spans [-0.49, +0.49] — cleanly inside ±0.55 m oak desk!
  worldPerMeter: 0.0072, // High-speed arcade scale: obstacles & gantries rush briskly at 20..100 m/s!
  roadTopY: 0.036,
  roadThickness: 0.0045,
  roadWidth: 0.036, // 3 crisp 11 mm lanes matching the 1:87 micro-kart!
  laneCenters: [-0.011, 0.0, 0.011], // Lane 0 (left -Z), 1 (center), 2 (right +Z)
  maxLateralOffset: 0.0132,
  centerZ: 0.248,
};

function createRacingCurbTexture() {
  const w = 256;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const stripeW = 32;
  for (let x = 0; x < w; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#ef4444' : '#f8fafc';
    ctx.fillRect(x, 0, stripeW, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 1);
  return tex;
}

function createLaneDashTexture() {
  const w = 128;
  const h = 16;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(226, 240, 255, 0.88)';
  ctx.fillRect(10, 4, 62, 8);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(16, 1);
  return tex;
}

function createHazardStripeTexture(primary = '#f97316', secondary = '#111827') {
  const w = 128;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = primary;
  for (let i = -h; i < w + h; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 12, 0);
    ctx.lineTo(i + 12 - h, h);
    ctx.lineTo(i - h, h);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createBillboardTexture(label, bgHex = '#071022', borderHex = '#38bdf8', textHex = '#f8fafc') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  ctx.font = '800 54px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textHex;
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSignCanvasEntry() {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 168;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex, lastText: '' };
}

function drawSignEntry(
  entry,
  mainText,
  accent = '#38bdf8',
  bg = '#071122',
  textColor = '#f8fafc',
  subText = ''
) {
  const key = `${mainText}|${subText}|${accent}|${bg}|${textColor}`;
  if (entry.lastText === key) return;
  entry.lastText = key;

  const { canvas, ctx, tex } = entry;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top highlight band
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, canvas.width, 10);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (subText) {
    const mainSize = mainText.length > 14 ? 46 : mainText.length > 10 ? 54 : 66;
    ctx.font = `900 ${mainSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = textColor;
    ctx.fillText(mainText, canvas.width / 2, 64);

    const subSize = subText.length > 22 ? 26 : subText.length > 16 ? 30 : 34;
    ctx.font = `800 ${subSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = accent;
    ctx.fillText(subText, canvas.width / 2, 126);
  } else {
    const fontSize = mainText.length > 12 ? 48 : mainText.length > 7 ? 60 : 76;
    ctx.font = `900 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = textColor;
    ctx.fillText(mainText, canvas.width / 2, canvas.height / 2 + 4);
  }
  tex.needsUpdate = true;
}

export function buildStraightMruTrack(renderer) {
  const trackGroup = new THREE.Group();
  trackGroup.name = 'StraightMruTrackGroup';

  const {
    kartAnchorX,
    horizonFrontX,
    horizonRearX,
    runwayLengthWorld,
    worldPerMeter,
    roadTopY,
    roadThickness,
    roadWidth,
    laneCenters,
    centerZ,
  } = STRAIGHT_TRACK_CONFIG;

  const maxAniso =
    renderer && renderer.capabilities ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;

  // 1. Scrolling PBR Asphalt Deck
  const asphalt = getTrackAsphaltV4Textures();
  const roadColorTex = asphalt.trackAsphaltAlbedoTex.clone();
  const roadNormalTex = asphalt.trackAsphaltNormalTex.clone();
  const roadRoughTex = asphalt.trackAsphaltRoughnessTex.clone();
  for (const t of [roadColorTex, roadNormalTex, roadRoughTex]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(12, 1.5);
    t.anisotropy = maxAniso;
    t.needsUpdate = true;
  }

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadColorTex,
    normalMap: roadNormalTex,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: roadRoughTex,
    roughness: 0.78,
    metalness: 0.08,
  });

  const roadGeo = new THREE.BoxGeometry(runwayLengthWorld, roadThickness, roadWidth);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.position.set(0, roadTopY - roadThickness * 0.5, centerZ);
  roadMesh.receiveShadow = true;
  roadMesh.castShadow = true;
  trackGroup.add(roadMesh);

  // Structural anodized aluminum under-girder
  const girderMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.72,
  });
  const girderMesh = new THREE.Mesh(
    new THREE.BoxGeometry(runwayLengthWorld - 0.02, 0.0055, roadWidth * 0.74),
    girderMat
  );
  girderMesh.position.set(0, roadTopY - roadThickness - 0.0026, centerZ);
  girderMesh.castShadow = true;
  girderMesh.receiveShadow = true;
  trackGroup.add(girderMesh);

  // 5 Grounded bridge piers resting flush on oak tabletop (Y = 0.0)
  const pierHeight = Math.max(0.006, roadTopY - roadThickness - 0.004);
  const pierGeo = new THREE.CylinderGeometry(0.0042, 0.0054, pierHeight, 14);
  const footGeo = new THREE.CylinderGeometry(0.0085, 0.0095, 0.0024, 16);
  const footMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.52, metalness: 0.55 });
  for (const px of [-0.43, -0.215, 0.0, 0.215, 0.43]) {
    const pier = new THREE.Mesh(pierGeo, girderMat);
    pier.position.set(px, pierHeight * 0.5 + 0.001, centerZ);
    pier.castShadow = true;
    pier.receiveShadow = true;
    trackGroup.add(pier);

    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.set(px, 0.0012, centerZ);
    foot.receiveShadow = true;
    trackGroup.add(foot);
  }

  // 2. Scrolling F1 Red-and-White Racing Curbs + Guardrails
  const curbTex = createRacingCurbTexture();
  curbTex.anisotropy = maxAniso;
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.55,
    metalness: 0.1,
  });
  const railEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    roughness: 0.28,
    metalness: 0.5,
  });

  const curbGeo = new THREE.BoxGeometry(runwayLengthWorld, 0.0014, 0.0026);
  const railGeo = new THREE.BoxGeometry(runwayLengthWorld, 0.0034, 0.0012);
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.set(0, roadTopY + 0.0005, centerZ + side * (roadWidth * 0.5 - 0.0013));
    trackGroup.add(curb);

    const rail = new THREE.Mesh(railGeo, railEdgeMat);
    rail.position.set(0, roadTopY + 0.002, centerZ + side * (roadWidth * 0.5 + 0.0008));
    trackGroup.add(rail);
  }

  // 3. Scrolling Dashed Lane Dividers
  const dashTex = createLaneDashTexture();
  dashTex.anisotropy = maxAniso;
  const dashMat = new THREE.MeshBasicMaterial({
    map: dashTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dashGeo = new THREE.PlaneGeometry(runwayLengthWorld, 0.0011);
  for (const laneSplitZ of [-0.0055, 0.0055]) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.rotation.x = -Math.PI * 0.5;
    dash.position.set(0, roadTopY + 0.00035, centerZ + laneSplitZ);
    trackGroup.add(dash);
  }

  // 4. Scrolling Side Speed Pylons (InstancedMesh for crisp high-speed parallax)
  const PYLON_COUNT = 36;
  const pylonGeo = new THREE.BoxGeometry(0.0018, 0.0076, 0.0015);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.4,
  });
  const pylonInstanced = new THREE.InstancedMesh(pylonGeo, pylonMat, PYLON_COUNT);
  pylonInstanced.frustumCulled = false;
  trackGroup.add(pylonInstanced);

  // 5. Scrolling Metric Distance Gantries (crisp 2-line signs every 100 m!)
  const GANTRY_POOL_SIZE = 7;
  const gantryPillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.65 });
  const gantryPool = [];
  const gantryPillarGeo = new THREE.BoxGeometry(0.0018, 0.024, 0.0018);
  const gantryBeamGeo = new THREE.BoxGeometry(0.002, 0.0022, roadWidth + 0.009);
  const gantrySignGeo = new THREE.PlaneGeometry(0.0285, 0.0108);

  for (let i = 0; i < GANTRY_POOL_SIZE; i++) {
    const g = new THREE.Group();
    const lp = new THREE.Mesh(gantryPillarGeo, gantryPillarMat);
    lp.position.set(0, 0.012, -(roadWidth * 0.5 + 0.003));
    const rp = new THREE.Mesh(gantryPillarGeo, gantryPillarMat);
    rp.position.set(0, 0.012, roadWidth * 0.5 + 0.003);
    const beam = new THREE.Mesh(gantryBeamGeo, gantryPillarMat);
    beam.position.set(0, 0.0235, 0);

    const signEntry = createSignCanvasEntry();
    signEntry.tex.anisotropy = maxAniso;
    const signMat = new THREE.MeshBasicMaterial({ map: signEntry.tex, side: THREE.DoubleSide });
    const signMesh = new THREE.Mesh(gantrySignGeo, signMat);
    signMesh.position.set(-0.0016, 0.024, 0);
    signMesh.rotation.y = -Math.PI * 0.5;

    g.add(lp, rp, beam, signMesh);
    g.position.set(0, roadTopY, centerZ);
    g.visible = false;
    trackGroup.add(g);
    gantryPool.push({ group: g, signEntry });
  }

  // 6. Pooled 3D Obstacle & Collectible Entities (Zero GC per frame!)
  const dynamicGroup = new THREE.Group();
  trackGroup.add(dynamicGroup);

  const lowHazardTex = createHazardStripeTexture('#ef4444', '#18181b');
  const highHazardTex = createHazardStripeTexture('#f97316', '#0f172a');
  const lowBarrierMat = new THREE.MeshStandardMaterial({
    map: lowHazardTex,
    roughness: 0.42,
    metalness: 0.25,
    emissive: 0x991b1b,
    emissiveIntensity: 0.35,
  });
  const lowLaserMat = new THREE.MeshStandardMaterial({
    color: 0xff3b3b,
    emissive: 0xff2222,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const highWallMat = new THREE.MeshStandardMaterial({
    map: highHazardTex,
    roughness: 0.38,
    metalness: 0.35,
    emissive: 0x7c2d12,
    emissiveIntensity: 0.22,
  });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.72 });

  // Pool A: Low Jumpable Laser Barriers (can dodge OR jump with SPACE!)
  const LOW_BARRIER_POOL = 22;
  const lowBarrierMeshes = [];
  for (let i = 0; i < LOW_BARRIER_POOL; i++) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.0038, 0.0022, 0.0092), lowBarrierMat);
    base.position.y = 0.0011;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.0012, 0.0088), lowLaserMat);
    beam.position.y = 0.003;
    const lp = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0038, 0.0014), postMat);
    lp.position.set(0, 0.0019, -0.0044);
    const rp = new THREE.Mesh(new THREE.BoxGeometry(0.0022, 0.0038, 0.0014), postMat);
    rp.position.set(0, 0.0019, 0.0044);
    g.add(base, beam, lp, rp);
    g.visible = false;
    dynamicGroup.add(g);
    lowBarrierMeshes.push(g);
  }

  // Pool B: High Tall Barrier Walls (too tall to jump — MUST switch lanes!)
  const HIGH_WALL_POOL = 22;
  const highWallMeshes = [];
  const highCapMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  for (let i = 0; i < HIGH_WALL_POOL; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.0052, 0.0095, 0.0094), highWallMat);
    body.position.y = 0.00475;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.0056, 0.0014, 0.0098), highCapMat);
    topBar.position.y = 0.0098;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.0064, 0.0012, 0.0102), postMat);
    foot.position.y = 0.0006;
    g.add(body, topBar, foot);
    g.visible = false;
    dynamicGroup.add(g);
    highWallMeshes.push(g);
  }

  // Pool C: Patrolling Hover Drones (composite 5-part 3D model sliding across lanes!)
  const DRONE_POOL = 12;
  const droneMeshes = [];
  const droneHullMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.85 });
  const droneCoreMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });
  const droneWingMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.35, metalness: 0.55 });
  for (let i = 0; i < DRONE_POOL; i++) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0046, 0.0028, 12), droneHullMat);
    hull.position.y = 0.0044;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 12, 10), droneCoreMat);
    core.position.y = 0.0052;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.0009, 0.003), droneWingMat);
    wingL.position.set(0, 0.0045, -0.0046);
    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.0009, 0.003), droneWingMat);
    wingR.position.set(0, 0.0045, 0.0046);
    const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(0.0038, 0.00045, 8, 18), droneCoreMat);
    hoverRing.rotation.x = Math.PI * 0.5;
    hoverRing.position.y = 0.0022;
    g.add(hull, core, wingL, wingR, hoverRing);
    g.visible = false;
    dynamicGroup.add(g);
    droneMeshes.push(g);
  }

  // Pool D: Spinning Bonus Combo Rings (Cyan/Gold)
  const RING_POOL = 28;
  const ringMeshes = [];
  const ringGeo = new THREE.TorusGeometry(0.0034, 0.00072, 10, 22);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.72,
  });
  for (let i = 0; i < RING_POOL; i++) {
    const m = new THREE.Mesh(ringGeo, ringMat);
    m.visible = false;
    dynamicGroup.add(m);
    ringMeshes.push(m);
  }

  // Pool E: Emerald Shield Recharge Cores
  const SHIELD_POOL = 6;
  const shieldMeshes = [];
  const shieldOctGeo = new THREE.OctahedronGeometry(0.0032, 0);
  const shieldRingGeo = new THREE.TorusGeometry(0.0044, 0.0005, 8, 20);
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    emissive: 0x16a34a,
    emissiveIntensity: 1.7,
    roughness: 0.16,
    metalness: 0.5,
  });
  for (let i = 0; i < SHIELD_POOL; i++) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(shieldOctGeo, shieldMat);
    const halo = new THREE.Mesh(shieldRingGeo, shieldMat);
    g.add(core, halo);
    g.visible = false;
    dynamicGroup.add(g);
    shieldMeshes.push(g);
  }

  // Pool F: Sector Finish / Speed-Up Portal (Glowing Gold/Emerald Arch!)
  const sectorGateGroup = new THREE.Group();
  const sectorFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.7,
  });
  const spL = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.025, 0.0032), sectorFrameMat);
  spL.position.set(0, 0.0125, -(roadWidth * 0.5 + 0.003));
  const spR = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.025, 0.0032), sectorFrameMat);
  spR.position.set(0, 0.0125, roadWidth * 0.5 + 0.003);
  const spTop = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.003, roadWidth + 0.009), sectorFrameMat);
  spTop.position.set(0, 0.0245, 0);
  const sectorBannerEntry = createSignCanvasEntry();
  sectorBannerEntry.tex.anisotropy = maxAniso;
  const sectorBannerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.036, 0.0132),
    new THREE.MeshBasicMaterial({ map: sectorBannerEntry.tex, side: THREE.DoubleSide })
  );
  sectorBannerMesh.position.set(-0.0024, 0.0265, 0);
  sectorBannerMesh.rotation.y = -Math.PI * 0.5;
  const sectorFieldMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const sectorField = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, 0.022), sectorFieldMat);
  sectorField.position.set(0, 0.011, 0);
  sectorField.rotation.y = -Math.PI * 0.5;
  sectorGateGroup.add(spL, spR, spTop, sectorBannerMesh, sectorField);
  sectorGateGroup.position.set(0, roadTopY, centerZ);
  sectorGateGroup.visible = false;
  dynamicGroup.add(sectorGateGroup);

  // -------------------------------------------------------------------------
  // COMPOSITE 3D POLICE INTERCEPTOR CAR (Visible in Modo Persecución!)
  // Multi-part procedural model: black/white chassis, tinted cabin, front push-bar,
  // rear wing, 4 spinning alloy wheels, dual headlights, and flashing red/blue lightbar.
  // -------------------------------------------------------------------------
  const policeCarGroup = new THREE.Group();
  policeCarGroup.name = 'PoliceInterceptor3D';

  const policeBlackMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.24,
    metalness: 0.62,
  });
  const policeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.28,
  });
  const policeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.1,
    metalness: 0.45,
  });
  const policeChromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.92,
  });
  const policeTireMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.85,
    metalness: 0.08,
  });
  const policeRedLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2233,
    emissive: 0xff1122,
    emissiveIntensity: 3.2,
    roughness: 0.12,
    metalness: 0.1,
  });
  const policeBlueLightMat = new THREE.MeshStandardMaterial({
    color: 0x2288ff,
    emissive: 0x0ea5e9,
    emissiveIntensity: 3.2,
    roughness: 0.12,
    metalness: 0.1,
  });
  const policeHeadlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef3c7,
    emissiveIntensity: 2.6,
    roughness: 0.15,
    metalness: 0.1,
  });

  // 1. Primary silhouette: Low interceptor chassis (front + rear matte black, crisp white center doors)
  const pChassisRear = new THREE.Mesh(new THREE.BoxGeometry(0.0068, 0.0032, 0.0094), policeBlackMat);
  pChassisRear.position.set(-0.0066, 0.0029, 0);
  const pChassisMid = new THREE.Mesh(new THREE.BoxGeometry(0.0074, 0.0034, 0.0096), policeWhiteMat);
  pChassisMid.position.set(0.0002, 0.0030, 0);
  const pChassisFront = new THREE.Mesh(new THREE.BoxGeometry(0.0066, 0.0028, 0.0092), policeBlackMat);
  pChassisFront.position.set(0.0070, 0.0027, 0);

  // 2. Secondary read: Sleek tinted cabin greenhouse + white roof cap + rear spoiler + push-bar
  const pCabin = new THREE.Mesh(new THREE.BoxGeometry(0.0086, 0.0028, 0.0076), policeGlassMat);
  pCabin.position.set(-0.0012, 0.0056, 0);
  const pRoof = new THREE.Mesh(new THREE.BoxGeometry(0.0064, 0.0007, 0.0072), policeWhiteMat);
  pRoof.position.set(-0.0014, 0.0072, 0);
  const pSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.0005, 0.0094), policeBlackMat);
  pSpoiler.position.set(-0.0096, 0.0055, 0);
  const pPushBar = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.0018, 0.0072), policeChromeMat);
  pPushBar.position.set(0.0108, 0.0024, 0);

  // 3. Accent details: Rooftop LED lightbar (left Red, right Blue) + dual headlights
  const pBarMount = new THREE.Mesh(new THREE.BoxGeometry(0.0014, 0.0007, 0.0056), policeBlackMat);
  pBarMount.position.set(-0.0006, 0.0078, 0);
  const pLightRed = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.0011, 0.0026), policeRedLightMat);
  pLightRed.position.set(-0.0006, 0.0084, -0.0016);
  const pLightBlue = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.0011, 0.0026), policeBlueLightMat);
  pLightBlue.position.set(-0.0006, 0.0084, 0.0016);

  const pHeadL = new THREE.Mesh(new THREE.BoxGeometry(0.0007, 0.0011, 0.0021), policeHeadlightMat);
  pHeadL.position.set(0.0103, 0.0031, -0.0030);
  const pHeadR = new THREE.Mesh(new THREE.BoxGeometry(0.0007, 0.0011, 0.0021), policeHeadlightMat);
  pHeadR.position.set(0.0103, 0.0031, 0.0030);

  // 4. Four grounded spinning wheels with chrome alloy hubs
  const policeWheels = [];
  const pWheelGeo = new THREE.CylinderGeometry(0.0019, 0.0019, 0.0014, 14);
  pWheelGeo.rotateX(Math.PI * 0.5);
  const pHubGeo = new THREE.CylinderGeometry(0.0010, 0.0010, 0.0015, 10);
  pHubGeo.rotateX(Math.PI * 0.5);
  const wheelCoords = [
    [0.0064, 0.0019, -0.0049],
    [0.0064, 0.0019, 0.0049],
    [-0.0062, 0.0019, -0.0049],
    [-0.0062, 0.0019, 0.0049],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.add(new THREE.Mesh(pWheelGeo, policeTireMat), new THREE.Mesh(pHubGeo, policeChromeMat));
    policeCarGroup.add(wg);
    policeWheels.push(wg);
  }

  // Contact shadow beneath Police Interceptor
  const pShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.023, 0.012),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    })
  );
  pShadow.rotation.x = -Math.PI * 0.5;
  pShadow.position.set(0, 0.00025, 0);

  // Glowing Red / Blue asphalt light pools projected by rooftop strobes (zero heavy point lights!)
  const pGlowRedMat = new THREE.MeshBasicMaterial({
    color: 0xff2233,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pGlowBlueMat = new THREE.MeshBasicMaterial({
    color: 0x2563eb,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pGlowGeo = new THREE.CircleGeometry(0.017, 20);
  const pGlowRed = new THREE.Mesh(pGlowGeo, pGlowRedMat);
  pGlowRed.rotation.x = -Math.PI * 0.5;
  pGlowRed.position.set(0.001, 0.00042, -0.006);
  const pGlowBlue = new THREE.Mesh(pGlowGeo, pGlowBlueMat);
  pGlowBlue.rotation.x = -Math.PI * 0.5;
  pGlowBlue.position.set(0.001, 0.00042, 0.006);

  // Floating 3D holographic "¡ALTO! POLICÍA" rooftop sign (appears when blocking/arresting player!)
  const arrestSignEntry = createSignCanvasEntry();
  drawSignEntry(arrestSignEntry, '¡ALTO! POLICÍA', '#ef4444', '#0b1020', '#ffffff');
  const arrestSignMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.0185, 0.0076),
    new THREE.MeshBasicMaterial({
      map: arrestSignEntry.tex,
      transparent: true,
      side: THREE.DoubleSide,
    })
  );
  arrestSignMesh.position.set(0, 0.0155, 0);
  arrestSignMesh.visible = false;

  policeCarGroup.add(
    pShadow,
    pGlowRed,
    pGlowBlue,
    arrestSignMesh,
    pChassisRear,
    pChassisMid,
    pChassisFront,
    pCabin,
    pRoof,
    pSpoiler,
    pPushBar,
    pBarMount,
    pLightRed,
    pLightBlue,
    pHeadL,
    pHeadR
  );
  policeCarGroup.visible = false;
  dynamicGroup.add(policeCarGroup);

  // Reusable dummy for instanced pylons (zero per-frame GC)
  const _dummy = new THREE.Object3D();

  function distanceToWorldX(entityDistM, currentDistM) {
    return kartAnchorX + (entityDistM - currentDistM) * worldPerMeter;
  }

  /**
   * Synchronizes the endless scrolling highway surface, distance gantries,
   * barriers, patrolling drones, rings, shields, 3-lane MRU formula gates,
   * and sector portals with live physics state every frame!
   */
  function syncFrame(st, elapsedTime, kartScale = 0.38) {
    const distM = st.totalDistanceM || 0;
    const speedMs = st.speedMs || st.targetSpeedMs || 20;
    const safeKartScale = Math.max(0.25, Math.min(1.2, Number(kartScale) || 0.38));

    // 1. Scroll road asphalt, racing curbs, and lane dashes briskly in sync with speed!
    const roadScroll = distM * 0.14;
    roadColorTex.offset.x = roadScroll;
    roadNormalTex.offset.x = roadScroll;
    roadRoughTex.offset.x = roadScroll;
    curbTex.offset.x = distM * 0.19;
    dashTex.offset.x = distM * 0.24;

    // Speed-reactive guardrail & pylon energy color (cyan -> gold -> turbo crimson at 80-100 m/s)
    if (speedMs >= 80) {
      pylonMat.emissive.setHex(0xf97316);
      pylonMat.emissiveIntensity = 1.6;
      railEdgeMat.emissive.setHex(0xea580c);
      railEdgeMat.emissiveIntensity = 1.25;
    } else if (speedMs >= 45) {
      pylonMat.emissive.setHex(0xfbbf24);
      pylonMat.emissiveIntensity = 1.25;
      railEdgeMat.emissive.setHex(0xd97706);
      railEdgeMat.emissiveIntensity = 0.95;
    } else {
      pylonMat.emissive.setHex(0x0284c7);
      pylonMat.emissiveIntensity = 0.9;
      railEdgeMat.emissive.setHex(0x0284c7);
      railEdgeMat.emissiveIntensity = 0.65;
    }

    // 2. Scroll dense side speed pylons (every 12 m on both sides for thrilling peripheral speed!)
    const pylonStepM = 12;
    const basePylonM = Math.floor((distM - 30) / pylonStepM) * pylonStepM;
    let pIdx = 0;
    for (let k = 0; k < 18 && pIdx < PYLON_COUNT - 1; k++) {
      const m = basePylonM + k * pylonStepM;
      const wx = distanceToWorldX(m, distM);
      const visible = wx >= horizonRearX && wx <= horizonFrontX;
      for (const side of [-1, 1]) {
        if (visible) {
          _dummy.position.set(wx, roadTopY + 0.0038, centerZ + side * (roadWidth * 0.5 + 0.0022));
          _dummy.scale.set(1, 1, 1);
        } else {
          _dummy.position.set(0, -10, 0);
          _dummy.scale.set(0.001, 0.001, 0.001);
        }
        _dummy.updateMatrix();
        pylonInstanced.setMatrixAt(pIdx++, _dummy.matrix);
      }
    }
    pylonInstanced.instanceMatrix.needsUpdate = true;

    // 3. Scroll 100m Metric Distance Gantries (crisp whole meters + clean time/speed subtitle!)
    const headStartM = st.chaseMode === 'pursuit' ? Math.round(st.pursuitHeadStartM || 200) : 0;
    const gantryStepM = 100;
    const firstGantryM = Math.max(100, Math.floor((distM - 30) / gantryStepM) * gantryStepM);
    const curV = Math.max(1, Math.round(st.targetSpeedMs || 20));
    const isSoloMode = st.chaseMode !== 'pursuit';
    for (let i = 0; i < GANTRY_POOL_SIZE; i++) {
      const m = firstGantryM + i * gantryStepM;
      const wx = distanceToWorldX(m, distM);
      const entry = gantryPool[i];
      if (wx >= horizonRearX && wx <= horizonFrontX) {
        entry.group.visible = true;
        entry.group.position.set(wx, roadTopY, centerZ);
        const absM = m + headStartM;
        const mainLabel = `${absM} m`;
        let subLabel = '';
        if (isSoloMode && st.learningFocus === 'd') {
          const exactT = m / curV;
          const tStr = Math.abs(exactT - Math.round(exactT)) < 0.05 ? `${Math.round(exactT)} s` : `${exactT.toFixed(1)} s`;
          subLabel = `t = ${tStr} · v = ${curV} m/s`;
        } else if (isSoloMode && st.learningFocus === 'v') {
          const goalM = st.soloBlockDistM || 400;
          subLabel = `META ${goalM} m EN ${st.soloVelTargetTimeS || 10} s`;
        } else if (isSoloMode && st.learningFocus === 't') {
          subLabel = `v = ${curV} m/s`;
        } else {
          subLabel = `TU AUTO: ${curV} m/s`;
        }
        drawSignEntry(entry.signEntry, mainLabel, '#38bdf8', '#061124', '#ffffff', subLabel);
      } else {
        entry.group.visible = false;
      }
    }

    // 4. Position Pooled Obstacles (low_barrier, high_wall, drone)
    let lowIdx = 0;
    let highIdx = 0;
    let droneIdx = 0;
    const obstacles = st.obstacles || [];
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (ob.hit) continue;
      const wx = distanceToWorldX(ob.distM, distM);
      if (wx < horizonRearX || wx > horizonFrontX) continue;
      const wz = centerZ + ob.currentZ;

      if (ob.type === 'low_barrier' && lowIdx < LOW_BARRIER_POOL) {
        const mesh = lowBarrierMeshes[lowIdx++];
        mesh.visible = true;
        mesh.position.set(wx, roadTopY, wz);
      } else if (ob.type === 'high_wall' && highIdx < HIGH_WALL_POOL) {
        const mesh = highWallMeshes[highIdx++];
        mesh.visible = true;
        mesh.position.set(wx, roadTopY, wz);
      } else if (ob.type === 'drone' && droneIdx < DRONE_POOL) {
        const mesh = droneMeshes[droneIdx++];
        mesh.visible = true;
        mesh.position.set(wx, roadTopY + Math.sin(elapsedTime * 7.5 + ob.phase) * 0.0009, wz);
        mesh.rotation.y = elapsedTime * 3.8 + ob.phase;
      }
    }
    for (let i = lowIdx; i < LOW_BARRIER_POOL; i++) lowBarrierMeshes[i].visible = false;
    for (let i = highIdx; i < HIGH_WALL_POOL; i++) highWallMeshes[i].visible = false;
    for (let i = droneIdx; i < DRONE_POOL; i++) droneMeshes[i].visible = false;

    // 5. Position Pooled Combo Rings
    let ringIdx = 0;
    const rings = st.rings || [];
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (r.collected) continue;
      const wx = distanceToWorldX(r.distM, distM);
      if (wx < horizonRearX || wx > horizonFrontX) continue;
      if (ringIdx < RING_POOL) {
        const mesh = ringMeshes[ringIdx++];
        mesh.visible = true;
        mesh.position.set(
          wx,
          roadTopY + 0.0046 + Math.sin(elapsedTime * 4.5 + r.id) * 0.0008,
          centerZ + laneCenters[r.lane]
        );
        mesh.rotation.y = elapsedTime * 3.2 + r.id;
      }
    }
    for (let i = ringIdx; i < RING_POOL; i++) ringMeshes[i].visible = false;

    // 6. Position Pooled Shield Cores
    let shieldIdx = 0;
    const shields = st.shieldPickups || [];
    for (let i = 0; i < shields.length; i++) {
      const sp = shields[i];
      if (sp.collected) continue;
      const wx = distanceToWorldX(sp.distM, distM);
      if (wx < horizonRearX || wx > horizonFrontX) continue;
      if (shieldIdx < SHIELD_POOL) {
        const g = shieldMeshes[shieldIdx++];
        g.visible = true;
        g.position.set(
          wx,
          roadTopY + 0.0054 + Math.sin(elapsedTime * 5.0 + sp.id) * 0.001,
          centerZ + laneCenters[sp.lane]
        );
        g.rotation.y = elapsedTime * 2.8 + sp.id;
      }
    }
    for (let i = shieldIdx; i < SHIELD_POOL; i++) shieldMeshes[i].visible = false;

    // 7. Position Sector / Finish / Capture Target Portal (big crisp 2-line overhead arch!)
    const isPursuitVelChallenge = st.raceModality === 'pursuit_guided' && st.learningFocus === 'v';
    const targetRelCaptureM = isPursuitVelChallenge
      ? Math.max(50, (st.pursuitCaptureTargetM || 400) - headStartM)
      : st.nextSectorEndM || 400;
    const sectorWx = distanceToWorldX(targetRelCaptureM, distM);
    if (sectorWx >= horizonRearX && sectorWx <= horizonFrontX) {
      sectorGateGroup.visible = true;
      sectorGateGroup.position.set(sectorWx, roadTopY, centerZ);
      const nextV = st.nextStageSpeedMs || st.targetSpeedMs || 20;
      const blockLen = st.soloBlockDistM || st.sectorLengthM || 400;
      const nextT = Math.round(blockLen / Math.max(1, nextV));
      let mainText = `${Math.round(targetRelCaptureM + headStartM)} m`;
      let subText = '';
      if (isPursuitVelChallenge) {
        mainText = `META ${st.pursuitCaptureTargetM || 400} m`;
        subText = `ATRAPAR EN t = ${st.pursuitTargetTimeS || 10} s`;
      } else if (st.chaseMode === 'pursuit') {
        mainText = `${Math.round(targetRelCaptureM + headStartM)} m`;
        subText = `POLICÍA: ${Math.round(st.policeSpeedMs || 40)} m/s`;
      } else if (st.learningFocus === 'v') {
        mainText = `META ${blockLen} m`;
        subText = `OBJETIVO: ${st.soloVelTargetTimeS || 10} s`;
      } else if (st.learningFocus === 't') {
        mainText = `BLOQUE ${st.sectorIndex + 1} · ${blockLen} m`;
        subText = `SUBE A ${nextV} m/s (${nextT} s)`;
      } else {
        const exactT = targetRelCaptureM / Math.max(1, curV);
        const tStr = Math.abs(exactT - Math.round(exactT)) < 0.05 ? `${Math.round(exactT)} s` : `${exactT.toFixed(1)} s`;
        mainText = `${Math.round(targetRelCaptureM)} m`;
        subText = `t = ${tStr} · v = ${curV} m/s`;
      }
      drawSignEntry(sectorBannerEntry, mainText, '#fbbf24', '#1c1104', '#ffffff', subText);
    } else {
      sectorGateGroup.visible = false;
    }

    // 8. Position & Animate 3D Police Interceptor Car at EXACT 1:1 Scale & Physical Distance + Arrest Cut-In!
    if (st.chaseMode === 'pursuit') {
      // Match the exact world-space proportion of the player's micro-kart in every camera mode!
      const policeScale = safeKartScale * 0.90;
      policeCarGroup.scale.setScalar(policeScale);
      const carLenWorld = 0.019 * safeKartScale;

      if (st.policeArrestActive) {
        // DRAMATIC ARREST / BOX-IN MANEUVER (1:1 car proportions):
        // Police pulls alongside, cuts diagonally right in front of the player's nose, and locks the roadblock!
        policeCarGroup.visible = true;
        const p = Math.max(0, Math.min(1, st.policeArrestProgress || 0));
        const e1 = 1 - Math.pow(1 - Math.min(1, p / 0.38), 3); // brisk ease-out cut-in (0 -> 1.14 s)
        const side = st.policeArrestSide || 1;
        const playerLat = st.lateralOffset || 0;
        const startZ = centerZ + (st.policeLateralOffset || THREE.MathUtils.clamp(playerLat + side * 0.0062, -0.011, 0.011));
        const blockZ = centerZ + THREE.MathUtils.clamp(playerLat + side * 0.0005, -0.010, 0.010);

        const policeWx = THREE.MathUtils.lerp(kartAnchorX - carLenWorld * 0.18, kartAnchorX + carLenWorld * 1.15, e1);
        const policeWz = THREE.MathUtils.lerp(startZ, blockZ, e1);
        policeCarGroup.position.set(policeWx, roadTopY, policeWz);
        // Classic ~36° diagonal police roadblock yaw angled directly across the player's front bumper!
        policeCarGroup.rotation.y = side * 0.64 * e1;

        // Wheels spin down to a dead stop during the braking phase
        const pSpin = (st.policeDistM || 0) * 2.2 + e1 * 4.2;
        for (let i = 0; i < policeWheels.length; i++) {
          policeWheels[i].rotation.z = -pSpin;
        }

        // Urgent high-contrast Red / Blue rooftop strobes + vivid asphalt light pools!
        const strobePhase = Math.sin(elapsedTime * 28);
        const redOn = strobePhase > 0;
        policeRedLightMat.emissiveIntensity = redOn ? 5.2 : 0.35;
        policeBlueLightMat.emissiveIntensity = redOn ? 0.35 : 5.2;
        pGlowRedMat.opacity = redOn ? 0.62 : 0.08;
        pGlowBlueMat.opacity = redOn ? 0.08 : 0.62;

        // Reveal bobbing "¡ALTO! POLICÍA" rooftop sign facing the arrest camera
        arrestSignMesh.visible = p > 0.18;
        if (arrestSignMesh.visible) {
          arrestSignMesh.position.y = 0.0162 + Math.sin(elapsedTime * 7.5) * 0.0008;
          arrestSignMesh.rotation.y = -policeCarGroup.rotation.y + 0.55;
        }
      } else {
        arrestSignMesh.visible = false;
        policeCarGroup.rotation.y = 0;

        const gapM = Number(st.policeGapM ?? st.pursuitHeadStartM ?? 200);
        // True physical position on the highway: exact same worldPerMeter as obstacles & gantries!
        // With 300 m head start, policeWx = -0.26 - 300*0.0072 = -2.42 (truly far behind, out of sight!).
        // It only appears on the visible highway once gapM <= ~30.5 m and closes at true (v_P - v_J).
        const policeWx = kartAnchorX - gapM * worldPerMeter;
        const isOnVisibleRoad = policeWx >= horizonRearX && policeWx <= horizonFrontX;
        policeCarGroup.visible = isOnVisibleRoad;

        if (isOnVisibleRoad) {
          const policeWz = centerZ + (st.policeLateralOffset || 0);
          policeCarGroup.position.set(policeWx, roadTopY, policeWz);

          // Spin all 4 police wheels smoothly in proportion to police speed
          const pSpin = (st.policeDistM || 0) * 2.2;
          for (let i = 0; i < policeWheels.length; i++) {
            policeWheels[i].rotation.z = -pSpin;
          }

          // Alternating high-contrast Red / Blue rooftop strobe flash + subtle asphalt glow!
          const strobePhase = Math.sin(elapsedTime * 22);
          const redOn = strobePhase > 0;
          policeRedLightMat.emissiveIntensity = redOn ? 4.4 : 0.35;
          policeBlueLightMat.emissiveIntensity = redOn ? 0.35 : 4.4;
          pGlowRedMat.opacity = redOn ? 0.44 : 0.05;
          pGlowBlueMat.opacity = redOn ? 0.05 : 0.44;
        }
      }
    } else {
      policeCarGroup.visible = false;
      arrestSignMesh.visible = false;
      policeCarGroup.rotation.y = 0;
    }
  }

  function setVisible(visible) {
    trackGroup.visible = Boolean(visible);
  }

  // Backward-compatible no-op hooks if anything calls them
  function setTrackDistance() {}
  function setCourseObjects() {}
  function setTargetZone() {}
  function setFinishPortalState() {}

  return {
    trackGroup,
    config: STRAIGHT_TRACK_CONFIG,
    syncFrame,
    setVisible,
    setTrackDistance,
    setCourseObjects,
    setTargetZone,
    setFinishPortalState,
  };
}
