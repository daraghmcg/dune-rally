import * as THREE from 'three';
import { buildCarMesh } from './cars.js';
import { getGroundInfo, resolveArenaWall, WORLD } from './world.js';

const BASE_TURN_RATE = 2.7;
const COAST_DRAG = 6.5;
const UP = new THREE.Vector3(0, 1, 0);

function surfaceFactor(zone, stats) {
  if (zone === 'dune') return stats.offroad;
  if (zone === 'cobble') return stats.cobble;
  return 1.0;
}

export class Vehicle {
  constructor(carDef, opts = {}) {
    this.car = carDef;
    this.mesh = buildCarMesh(carDef);
    this.position = new THREE.Vector3(opts.x || 0, 0, opts.z || 0);
    this.heading = opts.heading || 0;
    this.drift = 0;
    this.speed = 0;
    this.nitro = 100;
    this.hp = 100;
    this.alive = true;
    this.isPlayer = !!opts.isPlayer;
    this.radius = (this.mesh.userData.length || 4) * 0.5;
    this.zone = 'hub';
    this.topRecordedSpeed = 0;
    this._quat = new THREE.Quaternion();
    this._headingQuat = new THREE.Quaternion();
    this._upAlign = new THREE.Quaternion();
    this._fwd = new THREE.Vector3();
    this._snapToGround();
  }

  _snapToGround() {
    const g = getGroundInfo(this.position.x, this.position.z);
    this.position.y = g.height;
    this.zone = g.zone;
  }

  get speedKmh() {
    return Math.abs(this.speed) * 3.6;
  }

  update(dt, controls, extra = {}) {
    const stats = this.car.stats;
    const weatherGrip = extra.weatherGrip !== undefined ? extra.weatherGrip : 1.0;
    const ground = getGroundInfo(this.position.x, this.position.z);
    this.zone = ground.zone;

    const surf = surfaceFactor(ground.zone, stats);
    let grip = stats.grip * surf * weatherGrip;
    if (controls.handbrake) grip *= 0.32;
    grip = Math.max(0.06, Math.min(1.3, grip));

    const topSpeed = stats.topSpeed * (0.55 + 0.45 * surf) * (0.7 + 0.3 * weatherGrip);

    const throttle = controls.throttle || 0;
    if (throttle > 0.01) {
      this.speed += stats.accel * throttle * dt;
    } else if (throttle < -0.01) {
      if (this.speed > 0.3) {
        this.speed += stats.brake * throttle * dt;
      } else {
        this.speed += stats.accel * 0.5 * throttle * dt;
      }
    } else {
      const drag = Math.sign(this.speed) * COAST_DRAG * dt;
      if (Math.abs(drag) > Math.abs(this.speed)) this.speed = 0;
      else this.speed -= drag;
    }

    if (controls.boost && this.nitro > 1 && this.speed > 0) {
      this.speed += stats.accel * 0.9 * dt;
      this.nitro = Math.max(0, this.nitro - 42 * dt);
    } else {
      const chargeRate = Math.abs(this.drift) > 0.05 ? 20 : 3.2;
      this.nitro = Math.min(100, this.nitro + chargeRate * dt);
    }

    const maxFwd = controls.boost && this.nitro > 0 ? topSpeed * 1.32 : topSpeed;
    this.speed = Math.max(-topSpeed * 0.35, Math.min(maxFwd, this.speed));

    const steer = controls.steer || 0;
    const speedGate = Math.min(1, Math.abs(this.speed) / 4);
    const turnAuthority = BASE_TURN_RATE * stats.turn * (0.15 + 0.85 * speedGate);
    const dir = this.speed >= 0 ? 1 : -1;
    const headingDelta = steer * turnAuthority * dt * dir;
    this.heading += headingDelta;

    const slipTarget = steer * turnAuthority * dt * 5.5 * (1 - grip) * dir;
    this.drift += (slipTarget - this.drift) * Math.min(1, 9 * dt);
    this.drift *= Math.max(0, 1 - grip * 1.6 * dt);
    this.drift = Math.max(-0.9, Math.min(0.9, this.drift));

    const moveHeading = this.heading + this.drift;
    this._fwd.set(Math.sin(moveHeading), 0, Math.cos(moveHeading));

    let nx = this.position.x + this._fwd.x * this.speed * dt;
    let nz = this.position.z + this._fwd.z * this.speed * dt;

    const resolved = resolveArenaWall(nx, nz);
    nx = resolved.x;
    nz = resolved.z;

    const bound = WORLD.half - 8;
    nx = Math.max(-bound, Math.min(bound, nx));
    nz = Math.max(-bound, Math.min(bound, nz));

    this.position.x = nx;
    this.position.z = nz;

    const g2 = getGroundInfo(this.position.x, this.position.z);
    this.position.y = g2.height;

    this.topRecordedSpeed = Math.max(this.topRecordedSpeed, this.speedKmh);

    this._headingQuat.setFromAxisAngle(UP, this.heading);
    this._upAlign.setFromUnitVectors(UP, g2.normal);
    this._quat.copy(this._upAlign).multiply(this._headingQuat);

    this.mesh.position.copy(this.position);
    this.mesh.position.y += this.mesh.userData.wheelR ? 0 : 0;
    this.mesh.quaternion.copy(this._quat);
  }

  applyImpulse(dx, dz) {
    this.position.x += dx;
    this.position.z += dz;
  }
}
