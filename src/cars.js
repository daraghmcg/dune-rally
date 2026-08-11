import * as THREE from 'three';

const kmh = (v) => v / 3.6;

export const CARS = [
  {
    id: 'citta', name: 'Citta', category: 'City Car', tier: 'starter', cost: 0,
    color: 0xe0523a, accent: 0x241a16, bodyStyle: 'city',
    stats: { topSpeed: kmh(120), accel: 9.0, brake: 11, grip: 0.78, offroad: 0.55, cobble: 0.60, turn: 0.80, mass: 900 },
  },
  {
    id: 'pebble', name: 'Pebble', category: 'Hatchback', tier: 'starter', cost: 150,
    color: 0x4fb3c9, accent: 0x1c2426, bodyStyle: 'hatch',
    stats: { topSpeed: kmh(135), accel: 10.0, brake: 11.5, grip: 0.80, offroad: 0.50, cobble: 0.62, turn: 0.85, mass: 950 },
  },
  {
    id: 'hauler', name: 'Hauler', category: 'Pickup Truck', tier: 'starter', cost: 280,
    color: 0x6b7280, accent: 0x15181c, bodyStyle: 'truck',
    stats: { topSpeed: kmh(130), accel: 8.0, brake: 10, grip: 0.70, offroad: 0.80, cobble: 0.75, turn: 0.55, mass: 1800 },
  },
  {
    id: 'dune-raptor', name: 'Dune Raptor', category: 'Off-Road Truck', tier: 'starter', cost: 520,
    color: 0xe8931f, accent: 0x1a1a1a, bodyStyle: 'offroad',
    stats: { topSpeed: kmh(145), accel: 8.5, brake: 10, grip: 0.68, offroad: 0.95, cobble: 0.85, turn: 0.60, mass: 2100 },
  },
  {
    id: 'rossa-gt', name: 'Rossa GT', category: 'Sports Car', tier: 'hyper', cost: 1300,
    color: 0xd41e2c, accent: 0x0e0e0e, bodyStyle: 'sports',
    stats: { topSpeed: kmh(270), accel: 15.0, brake: 15, grip: 0.92, offroad: 0.35, cobble: 0.40, turn: 0.90, mass: 1450 },
  },
  {
    id: 'toro-verde', name: 'Toro Verde', category: 'Supercar', tier: 'hyper', cost: 2100,
    color: 0x35c46a, accent: 0x101410, bodyStyle: 'super',
    stats: { topSpeed: kmh(305), accel: 16.5, brake: 15.5, grip: 0.88, offroad: 0.30, cobble: 0.35, turn: 0.88, mass: 1500 },
  },
  {
    id: 'velocitre', name: 'Velocitre', category: 'Hypercar', tier: 'hyper', cost: 3300,
    color: 0x2f6fe0, accent: 0x0e1420, bodyStyle: 'hyper',
    stats: { topSpeed: kmh(385), accel: 14.0, brake: 14.5, grip: 0.88, offroad: 0.25, cobble: 0.30, turn: 0.65, mass: 1900 },
  },
  {
    id: 'apex-one', name: 'Apex One', category: 'F1 Car', tier: 'hyper', cost: 5200,
    color: 0xf5cc1b, accent: 0x181818, bodyStyle: 'f1',
    stats: { topSpeed: kmh(345), accel: 22.0, brake: 20, grip: 1.0, offroad: 0.15, cobble: 0.20, turn: 1.0, mass: 750 },
  },
];

export const CAR_BY_ID = Object.fromEntries(CARS.map((c) => [c.id, c]));
export const DEFAULT_OWNED = CARS.filter((c) => c.cost === 0).map((c) => c.id);

const BODY_DIMS = {
  city: { length: 3.0, width: 1.5, height: 1.22, wheelR: 0.32, wheelW: 0.24, track: 0.68, wbFront: 0.95, wbRear: -0.95 },
  hatch: { length: 3.4, width: 1.6, height: 1.28, wheelR: 0.34, wheelW: 0.26, track: 0.72, wbFront: 1.05, wbRear: -1.05 },
  truck: { length: 4.4, width: 1.8, height: 1.5, wheelR: 0.42, wheelW: 0.3, track: 0.80, wbFront: 1.35, wbRear: -1.25 },
  offroad: { length: 4.6, width: 1.95, height: 1.7, wheelR: 0.52, wheelW: 0.34, track: 0.84, wbFront: 1.4, wbRear: -1.3 },
  sports: { length: 4.0, width: 1.85, height: 1.02, wheelR: 0.36, wheelW: 0.3, track: 0.80, wbFront: 1.2, wbRear: -1.2 },
  super: { length: 4.2, width: 1.95, height: 0.95, wheelR: 0.38, wheelW: 0.32, track: 0.82, wbFront: 1.28, wbRear: -1.28 },
  hyper: { length: 4.5, width: 2.0, height: 0.98, wheelR: 0.4, wheelW: 0.34, track: 0.84, wbFront: 1.4, wbRear: -1.35 },
  f1: { length: 4.6, width: 1.9, height: 0.8, wheelR: 0.28, wheelW: 0.26, track: 0.78, wbFront: 1.55, wbRear: -1.45 },
};

function box(mat, sx, sy, sz, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  return m;
}

function buildWheelSet(dims, tireMat, rimMat) {
  const set = new THREE.Group();
  const positions = [
    [dims.track, dims.wbFront], [-dims.track, dims.wbFront],
    [dims.track, dims.wbRear], [-dims.track, dims.wbRear],
  ];
  for (const [x, z] of positions) {
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(dims.wheelR, dims.wheelR, dims.wheelW, 14), tireMat);
    tire.rotation.x = Math.PI / 2;
    wheel.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(dims.wheelR * 0.52, dims.wheelR * 0.52, dims.wheelW + 0.03, 8), rimMat);
    rim.rotation.x = Math.PI / 2;
    wheel.add(rim);
    wheel.position.set(x, dims.wheelR, z);
    set.add(wheel);
  }
  return set;
}

export function buildCarMesh(def) {
  const dims = BODY_DIMS[def.bodyStyle] || BODY_DIMS.hatch;
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.42, metalness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({ color: def.accent, roughness: 0.55, metalness: 0.2 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.12, metalness: 0.6 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd6d6d6, roughness: 0.35, metalness: 0.65 });

  const wheels = buildWheelSet(dims, tireMat, rimMat);
  group.add(wheels);

  const baseY = dims.wheelR + dims.height * 0.36;

  if (def.bodyStyle === 'city' || def.bodyStyle === 'hatch') {
    group.add(box(bodyMat, dims.width, dims.height * 0.62, dims.length, 0, baseY, 0));
    const cabinLen = dims.length * (def.bodyStyle === 'hatch' ? 0.66 : 0.56);
    group.add(box(glassMat, dims.width * 0.82, dims.height * 0.55, cabinLen, 0, baseY + dims.height * 0.53, -dims.length * 0.04));
    group.add(box(accentMat, dims.width * 1.02, 0.14, dims.length * 0.18, 0, dims.wheelR * 0.55, dims.length * 0.47));
  } else if (def.bodyStyle === 'truck' || def.bodyStyle === 'offroad') {
    const cabLen = dims.length * 0.42;
    group.add(box(bodyMat, dims.width, dims.height * 0.62, cabLen, 0, baseY, dims.length * 0.24));
    group.add(box(glassMat, dims.width * 0.84, dims.height * 0.48, cabLen * 0.72, 0, baseY + dims.height * 0.5, dims.length * 0.24));
    const bedLen = dims.length * 0.5;
    group.add(box(accentMat, dims.width * 0.98, dims.height * 0.32, bedLen, 0, baseY - dims.height * 0.12, -dims.length * 0.22));
    const railY = baseY + dims.height * 0.1;
    group.add(box(accentMat, dims.width * 0.98, 0.1, 0.08, 0, railY, -dims.length * 0.46));
    if (def.bodyStyle === 'offroad') {
      group.add(box(accentMat, dims.width * 0.9, 0.08, 0.08, 0, baseY + dims.height * 0.82, dims.length * 0.24));
      group.add(box(accentMat, dims.width * 1.05, 0.18, 0.14, 0, dims.wheelR * 1.5, dims.length * 0.52));
    }
  } else if (def.bodyStyle === 'sports' || def.bodyStyle === 'super' || def.bodyStyle === 'hyper') {
    group.add(box(bodyMat, dims.width, dims.height * 0.5, dims.length, 0, baseY - dims.height * 0.05, 0));
    group.add(box(bodyMat, dims.width * 0.94, dims.height * 0.22, dims.length * 0.26, 0, baseY - dims.height * 0.2, dims.length * 0.38, 0));
    const cabinLen = dims.length * 0.4;
    const cabin = box(glassMat, dims.width * 0.7, dims.height * 0.4, cabinLen, 0, baseY + dims.height * 0.34, -dims.length * 0.06);
    group.add(cabin);
    if (def.bodyStyle === 'super') {
      const wingY = baseY + dims.height * 0.55;
      group.add(box(accentMat, dims.width * 0.9, 0.06, 0.36, 0, wingY, -dims.length * 0.46));
      group.add(box(accentMat, 0.06, dims.height * 0.35, 0.3, dims.width * 0.36, wingY - dims.height * 0.18, -dims.length * 0.44));
      group.add(box(accentMat, 0.06, dims.height * 0.35, 0.3, -dims.width * 0.36, wingY - dims.height * 0.18, -dims.length * 0.44));
    } else {
      group.add(box(accentMat, dims.width * 0.96, 0.1, 0.22, 0, baseY + dims.height * 0.28, -dims.length * 0.48));
    }
  } else if (def.bodyStyle === 'f1') {
    const bodyH = dims.height * 0.46;
    const bodyW = dims.width * 0.32;
    const bodyL = dims.length * 0.62;
    const bodyTop = baseY + bodyH * 0.5;
    group.add(box(bodyMat, bodyW, bodyH, bodyL, 0, baseY, 0));

    const podH = dims.height * 0.3;
    const podW = dims.width * 0.22;
    const podL = dims.length * 0.22;
    group.add(box(accentMat, podW, podH, podL, 0, bodyTop + podH * 0.5, dims.length * 0.03));

    const noseW = bodyW * 0.58;
    const noseH = bodyH * 0.7;
    group.add(box(bodyMat, noseW, noseH, dims.length * 0.16, 0, baseY - bodyH * 0.12, dims.length * 0.38));

    group.add(box(accentMat, dims.width * 0.88, dims.height * 0.05, dims.length * 0.09, 0, dims.wheelR * 0.4, dims.length * 0.46));

    const wingY = bodyTop + dims.height * 0.5;
    const pillarH = wingY - bodyTop;
    group.add(box(accentMat, dims.width * 0.76, dims.height * 0.05, dims.length * 0.08, 0, wingY, -dims.length * 0.44));
    group.add(box(accentMat, 0.045, pillarH, 0.045, dims.width * 0.26, bodyTop + pillarH * 0.5, -dims.length * 0.44));
    group.add(box(accentMat, 0.045, pillarH, 0.045, -dims.width * 0.26, bodyTop + pillarH * 0.5, -dims.length * 0.44));

    group.add(box(bodyMat, bodyW * 0.7, bodyH * 0.55, dims.length * 0.1, 0, baseY - bodyH * 0.05, -dims.length * 0.34));
  }

  group.userData.wheelR = dims.wheelR;
  group.userData.length = dims.length;
  return group;
}
