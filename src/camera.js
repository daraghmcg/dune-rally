import * as THREE from 'three';

const MODES = [
  { dist: 7.5, height: 3.0, lookAhead: 5, damp: 6.0, label: 'CHASE' },
  { dist: 13, height: 6.0, lookAhead: 7, damp: 4.2, label: 'FAR CHASE' },
  { dist: 3.0, height: 1.5, lookAhead: 8, damp: 10, label: 'LOW' },
];

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.mode = 0;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._lookTarget = new THREE.Vector3();
    this._initialized = false;
  }

  cycleMode() {
    this.mode = (this.mode + 1) % MODES.length;
    return MODES[this.mode].label;
  }

  snapTo(vehicle) {
    const m = MODES[this.mode];
    this._fwd.set(Math.sin(vehicle.heading), 0, Math.cos(vehicle.heading));
    this.pos.copy(vehicle.position).addScaledVector(this._fwd, -m.dist).add(new THREE.Vector3(0, m.height, 0));
    this.look.copy(vehicle.position).addScaledVector(this._fwd, m.lookAhead).add(new THREE.Vector3(0, 1.2, 0));
    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    this._initialized = true;
  }

  update(dt, vehicle) {
    if (!this._initialized) {
      this.snapTo(vehicle);
      return;
    }
    const m = MODES[this.mode];
    this._fwd.set(Math.sin(vehicle.heading), 0, Math.cos(vehicle.heading));
    this._desired.copy(vehicle.position).addScaledVector(this._fwd, -m.dist);
    this._desired.y += m.height;
    const t = 1 - Math.exp(-m.damp * dt);
    this.pos.lerp(this._desired, t);
    this.camera.position.copy(this.pos);

    this._lookTarget.copy(vehicle.position).addScaledVector(this._fwd, m.lookAhead);
    this._lookTarget.y += 1.2;
    this.look.lerp(this._lookTarget, t);
    this.camera.lookAt(this.look);
  }
}
