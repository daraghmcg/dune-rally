import * as THREE from 'three';
import { mulberry32, makeValueNoise2D, fbm2D } from './noise.js';

export const WORLD = {
  size: 1000,
  half: 500,
  duneHeight: 40,
  hub: { cx: 0, cz: 0, r: 42, margin: 40 },
  freeway: { cx: 0, cz: 260, halfW: 340, halfH: 17, margin: 40 },
  cobble: { cx: -260, cz: -180, r: 52, margin: 36 },
  arena: {
    cx: 260, cz: -200, r: 46, margin: 36,
    wallHeight: 2.4, wallThickness: 5, gateHalfWidth: 0.42,
  },
  spawn: { x: 0, z: 14, heading: Math.PI },
};
WORLD.arena.gateAngle = Math.atan2(0 - WORLD.arena.cz, 0 - WORLD.arena.cx);

export const WORLDS = [
  { id: 'desert', name: 'Desert Dunes', icon: '\u{1F3DC}️', cost: 0, desc: 'Dunes, a freeway, cobblestones and a battle arena.' },
  { id: 'coming-soon', name: '???', icon: '\u{1F512}', cost: null, desc: 'A new world is on the way. Keep racing!' },
];

export const ZONE_LABELS = {
  dune: 'DUNES',
  freeway: 'FREEWAY',
  cobble: 'COBBLESTONES',
  arena: 'BATTLE ARENA',
  hub: 'BASE CAMP',
};

const noise = makeValueNoise2D(20260810);

function smoothstep(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

function circleInfluence(x, z, zone) {
  const d = Math.hypot(x - zone.cx, z - zone.cz) - zone.r;
  return smoothstep(1 - Math.max(d, 0) / zone.margin);
}

function rectInfluence(x, z, zone) {
  const dx = Math.max(Math.abs(x - zone.cx) - zone.halfW, 0);
  const dz = Math.max(Math.abs(z - zone.cz) - zone.halfH, 0);
  const d = Math.hypot(dx, dz);
  return smoothstep(1 - d / zone.margin);
}

export function zoneInfluences(x, z) {
  return {
    hub: circleInfluence(x, z, WORLD.hub),
    freeway: rectInfluence(x, z, WORLD.freeway),
    cobble: circleInfluence(x, z, WORLD.cobble),
    arena: circleInfluence(x, z, WORLD.arena),
  };
}

export function dominantZone(x, z) {
  const inf = zoneInfluences(x, z);
  let best = 'dune';
  let bestV = 0.12;
  for (const k of ['hub', 'freeway', 'cobble', 'arena']) {
    if (inf[k] > bestV) {
      bestV = inf[k];
      best = k;
    }
  }
  return best;
}

function duneField(x, z) {
  const macro = fbm2D(noise, x * 0.0032, z * 0.0032, { octaves: 4, gain: 0.55, lacunarity: 2.1 });
  let h = macro * 0.5 + 0.5;
  h = Math.pow(h, 1.6);
  const ridgeRaw = fbm2D(noise, x * 0.0062 + 500, z * 0.0062 + 500, { octaves: 3, gain: 0.5, lacunarity: 2.2 });
  const ridge = Math.pow(1 - Math.abs(ridgeRaw), 3.2);
  const detail = fbm2D(noise, x * 0.028, z * 0.028, { octaves: 3, gain: 0.5, lacunarity: 2.1 });
  return (
    h * WORLD.duneHeight * 0.68 +
    ridge * WORLD.duneHeight * 0.55 +
    detail * WORLD.duneHeight * 0.1
  );
}

function cobbleBump(x, z) {
  return (noise(x * 0.9, z * 0.9) * 0.5 + noise(x * 2.3 + 91, z * 2.3 + 17) * 0.5) * 0.16;
}

export function terrainHeight(x, z) {
  const inf = zoneInfluences(x, z);
  const flattenInfluence = Math.max(inf.hub, inf.freeway, inf.cobble, inf.arena);
  let height = duneField(x, z) * (1 - flattenInfluence);
  if (inf.cobble > 0.05) height += cobbleBump(x, z) * inf.cobble;
  return height;
}

const _n = new THREE.Vector3();
export function getGroundInfo(x, z) {
  const e = 0.6;
  const h = terrainHeight(x, z);
  const hx1 = terrainHeight(x + e, z);
  const hz1 = terrainHeight(x, z + e);
  _n.set(-(hx1 - h) / e, 1, -(hz1 - h) / e).normalize();
  return {
    height: h,
    normal: _n.clone(),
    zone: dominantZone(x, z),
  };
}

export function resolveArenaWall(x, z) {
  const a = WORLD.arena;
  const dx = x - a.cx;
  const dz = z - a.cz;
  const dist = Math.hypot(dx, dz);
  const angle = Math.atan2(dz, dx);
  const diff = Math.atan2(Math.sin(angle - a.gateAngle), Math.cos(angle - a.gateAngle));
  const inGate = Math.abs(diff) < a.gateHalfWidth;
  if (inGate) return { x, z };
  if (Math.abs(dist - a.r) < a.wallThickness) {
    const side = dist < a.r ? -1 : 1;
    const newDist = a.r + side * a.wallThickness;
    return {
      x: a.cx + Math.cos(angle) * newDist,
      z: a.cz + Math.sin(angle) * newDist,
    };
  }
  return { x, z };
}

function buildTerrain() {
  const seg = 220;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const lowColor = new THREE.Color(0xb9793f);
  const highColor = new THREE.Color(0xf0d49a);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    const t = Math.max(0, Math.min(1, h / WORLD.duneHeight));
    tmp.copy(lowColor).lerp(highColor, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  return new THREE.Mesh(geo, mat);
}

function makeCanvasTexture(draw, size = 256) {
  const cnv = document.createElement('canvas');
  cnv.width = size;
  cnv.height = size;
  const ctx = cnv.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(cnv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFreeway() {
  const z = WORLD.freeway;
  const w = z.halfW * 2;
  const h = z.halfH * 2;
  const tex = makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = '#34383e';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const v = 40 + Math.random() * 24;
      ctx.fillStyle = `rgba(${v},${v},${v + 4},0.5)`;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.strokeStyle = '#ecc85f';
    ctx.lineWidth = 6;
    ctx.setLineDash([28, 22]);
    ctx.beginPath();
    ctx.moveTo(0, s / 2);
    ctx.lineTo(s, s / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(s, 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, s - 14);
    ctx.lineTo(s, s - 14);
    ctx.stroke();
  });
  tex.repeat.set(Math.round(w / 16), 1);
  const geo = new THREE.PlaneGeometry(w, h);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(z.cx, 0.05, z.cz);
  return mesh;
}

function buildCobble() {
  const z = WORLD.cobble;
  const tex = makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = '#8b8378';
    ctx.fillRect(0, 0, s, s);
    const cell = 16;
    for (let gy = 0; gy < s / cell; gy++) {
      for (let gx = 0; gx < s / cell; gx++) {
        const ox = (Math.random() - 0.5) * 3;
        const oy = (Math.random() - 0.5) * 3;
        const cx = gx * cell + cell / 2 + ox;
        const cy = gy * cell + cell / 2 + oy;
        const r = cell / 2 - 1.5;
        const v = 120 + Math.random() * 60;
        ctx.fillStyle = `rgb(${v},${v - 8},${v - 20})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.85, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(30,25,20,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  });
  tex.repeat.set(Math.round((z.r * 2) / 6), Math.round((z.r * 2) / 6));
  const geo = new THREE.CircleGeometry(z.r + 4, 40);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(z.cx, 0.32, z.cz);
  return mesh;
}

function buildArena(scene) {
  const a = WORLD.arena;
  const group = new THREE.Group();

  const floorTex = makeCanvasTexture((ctx, s) => {
    ctx.fillStyle = '#3c3430';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(236,200,95,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 500; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const v = 50 + Math.random() * 20;
      ctx.fillStyle = `rgba(${v},${v - 4},${v - 8},0.4)`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  });
  const floorGeo = new THREE.CircleGeometry(a.r + 2, 40);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.95 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.set(a.cx, 0.05, a.cz);
  group.add(floor);

  const segments = 32;
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 1 });
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const diff = Math.atan2(Math.sin(angle - a.gateAngle), Math.cos(angle - a.gateAngle));
    if (Math.abs(diff) < a.gateHalfWidth + 0.06) continue;
    const segLen = ((2 * Math.PI * a.r) / segments) * 1.08;
    const geo = new THREE.BoxGeometry(segLen, a.wallHeight, 1.6);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(a.cx + Math.cos(angle) * a.r, a.wallHeight / 2, a.cz + Math.sin(angle) * a.r);
    mesh.rotation.y = Math.PI / 2 - angle;
    group.add(mesh);
  }

  scene.add(group);
  return group;
}

function scatterProps(scene) {
  const rand = mulberry32(99);
  const dummy = new THREE.Object3D();

  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1, flatShading: true });
  const rockCount = 240;
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let placed = 0;
  let attempts = 0;
  while (placed < rockCount && attempts < rockCount * 8) {
    attempts++;
    const x = (rand() * 2 - 1) * WORLD.half * 0.94;
    const z = (rand() * 2 - 1) * WORLD.half * 0.94;
    const inf = zoneInfluences(x, z);
    if (Math.max(inf.hub, inf.freeway, inf.cobble, inf.arena) > 0.08) continue;
    const y = terrainHeight(x, z);
    const s = 0.5 + rand() * 1.9;
    dummy.position.set(x, y + s * 0.28, z);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(s, s * (0.7 + rand() * 0.6), s);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  rockMesh.count = placed;
  scene.add(rockMesh);

  const cactusGeo = new THREE.CylinderGeometry(0.22, 0.4, 3, 6);
  const cactusMat = new THREE.MeshStandardMaterial({ color: 0x4c7a52, roughness: 1, flatShading: true });
  const cactusCount = 70;
  const cactusMesh = new THREE.InstancedMesh(cactusGeo, cactusMat, cactusCount);
  placed = 0;
  attempts = 0;
  while (placed < cactusCount && attempts < cactusCount * 10) {
    attempts++;
    const x = (rand() * 2 - 1) * WORLD.half * 0.88;
    const z = (rand() * 2 - 1) * WORLD.half * 0.88;
    const inf = zoneInfluences(x, z);
    if (Math.max(inf.hub, inf.freeway, inf.cobble, inf.arena) > 0.08) continue;
    const y = terrainHeight(x, z);
    const s = 0.7 + rand() * 1.2;
    dummy.position.set(x, y + 1.5 * s, z);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    cactusMesh.setMatrixAt(placed, dummy.matrix);
    placed++;
  }
  cactusMesh.count = placed;
  scene.add(cactusMesh);
}

function buildSky(scene) {
  const geo = new THREE.SphereGeometry(720, 24, 16);
  const topColor = new THREE.Color(0x2b1856);
  const bottomColor = new THREE.Color(0xff9d5c);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const ny = pos.getY(i) / 720;
    const t = Math.pow(Math.max(ny, 0), 0.55);
    tmp.copy(bottomColor).lerp(topColor, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false });
  const sky = new THREE.Mesh(geo, mat);
  scene.add(sky);

  const sunTex = makeCanvasTexture((ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,244,214,1)');
    g.addColorStop(0.35, 'rgba(255,210,140,0.8)');
    g.addColorStop(1, 'rgba(255,180,100,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, 128);
  const sunMat = new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false });
  const sun = new THREE.Sprite(sunMat);
  sun.scale.set(220, 220, 1);
  sun.position.set(-260, 160, -520);
  scene.add(sun);
}

export function initWorld(scene) {
  buildSky(scene);

  const hemi = new THREE.HemisphereLight(0xfff2d0, 0x3a2410, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe9c0, 1.3);
  sun.position.set(-260, 220, -520);
  scene.add(sun);
  scene.add(sun.target);

  scene.fog = new THREE.FogExp2(0xd98a52, 0.0016);

  const terrain = buildTerrain();
  scene.add(terrain);

  const freeway = buildFreeway();
  scene.add(freeway);

  const cobble = buildCobble();
  scene.add(cobble);

  buildArena(scene);
  scatterProps(scene);

  return {
    terrain,
    sunLight: sun,
    spawn: WORLD.spawn,
  };
}
