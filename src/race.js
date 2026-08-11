import * as THREE from 'three';
import { getGroundInfo } from './world.js';

export const CHECKPOINTS = [
  { x: 200, z: 0 },
  { x: 140, z: 140 },
  { x: -14, z: 159 },
  { x: -169, z: 62 },
  { x: -161, z: -135 },
  { x: 33, z: -187 },
  { x: 165, z: -95 },
];

const TRIGGER_RADIUS = 12;

export class RaceManager {
  constructor(scene) {
    this.scene = scene;
    this.nextIndex = 0;
    this.lapActive = false;
    this.elapsed = 0;
    this.onEvent = null;

    const torusGeo = new THREE.TorusGeometry(6, 0.55, 10, 24);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x4ad0ff, emissive: 0x1c6fa8, emissiveIntensity: 1.3, roughness: 0.3, metalness: 0.2,
    });
    this.ring = new THREE.Mesh(torusGeo, mat);
    this.ring.rotation.x = Math.PI / 2;
    const glow = new THREE.PointLight(0x4ad0ff, 2.2, 45);
    this.ring.add(glow);
    scene.add(this.ring);
    this._placeRing();
  }

  _placeRing() {
    const cp = CHECKPOINTS[this.nextIndex];
    const g = getGroundInfo(cp.x, cp.z);
    this.ring.position.set(cp.x, g.height + 5.5, cp.z);
  }

  reset() {
    this.nextIndex = 0;
    this.lapActive = false;
    this.elapsed = 0;
    this._placeRing();
  }

  update(dt, player) {
    this.ring.rotation.z += dt * 0.5;

    if (this.lapActive) this.elapsed += dt;

    const cp = CHECKPOINTS[this.nextIndex];
    const dist = Math.hypot(player.position.x - cp.x, player.position.z - cp.z);
    if (dist > TRIGGER_RADIUS) return;

    if (!this.lapActive) {
      this.lapActive = true;
      this.elapsed = 0;
      this.nextIndex = 1;
      this._placeRing();
      if (this.onEvent) this.onEvent('checkpoint', { passed: 1, total: CHECKPOINTS.length });
      return;
    }

    const wasLast = this.nextIndex === CHECKPOINTS.length - 1;
    if (wasLast) {
      const timeMs = this.elapsed * 1000;
      this.lapActive = false;
      this.nextIndex = 0;
      this._placeRing();
      if (this.onEvent) this.onEvent('lapComplete', { timeMs });
    } else {
      this.nextIndex += 1;
      this._placeRing();
      if (this.onEvent) this.onEvent('checkpoint', { passed: this.nextIndex, total: CHECKPOINTS.length });
    }
  }
}
