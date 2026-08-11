import { Vehicle } from './vehicle.js';
import { WORLD } from './world.js';
import { CARS } from './cars.js';

const AI_CAR_POOL = ['citta', 'pebble', 'hauler', 'dune-raptor'];

export class BattleManager {
  constructor(scene) {
    this.scene = scene;
    this.opponents = [];
    this.active = false;
    this.playerInvuln = 0;
    this.pendingRestart = 0;
    this.onEvent = null;
  }

  isInArena(pos) {
    const dx = pos.x - WORLD.arena.cx;
    const dz = pos.z - WORLD.arena.cz;
    return Math.hypot(dx, dz) < WORLD.arena.r + 6;
  }

  startRound(count = 2) {
    this.clearOpponents();
    for (let i = 0; i < count; i++) {
      const id = AI_CAR_POOL[Math.floor(Math.random() * AI_CAR_POOL.length)];
      const def = CARS.find((c) => c.id === id);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const r = WORLD.arena.r * 0.55;
      const x = WORLD.arena.cx + Math.cos(angle) * r;
      const z = WORLD.arena.cz + Math.sin(angle) * r;
      const v = new Vehicle(def, { x, z, heading: Math.random() * Math.PI * 2 });
      v.hp = 100;
      this.scene.add(v.mesh);
      this.opponents.push(v);
    }
  }

  clearOpponents() {
    for (const o of this.opponents) this.scene.remove(o.mesh);
    this.opponents = [];
  }

  reset() {
    this.active = false;
    this.pendingRestart = 0;
    this.clearOpponents();
  }

  update(dt, player) {
    const inArena = this.isInArena(player.position);
    if (!inArena) {
      if (this.active) this.reset();
      return;
    }
    if (!this.active) {
      this.active = true;
      player.hp = 100;
      this.startRound();
      if (this.onEvent) this.onEvent('start');
    }

    if (this.playerInvuln > 0) this.playerInvuln = Math.max(0, this.playerInvuln - dt);

    for (const o of this.opponents) {
      const dx = player.position.x - o.position.x;
      const dz = player.position.z - o.position.z;
      const dist = Math.hypot(dx, dz);
      const targetHeading = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(targetHeading - o.heading), Math.cos(targetHeading - o.heading));
      const steer = Math.max(-1, Math.min(1, diff * 1.6));
      const throttle = dist > 4 ? 1 : 0.45;
      o.update(dt, { throttle, steer, handbrake: false, boost: false });
    }

    this._resolveCollisions(player);

    const defeated = this.opponents.filter((o) => o.hp <= 0);
    if (defeated.length) {
      for (const o of defeated) this.scene.remove(o.mesh);
      this.opponents = this.opponents.filter((o) => o.hp > 0);
      if (this.onEvent) this.onEvent('opponentDown', { count: defeated.length });
    }

    if (this.opponents.length === 0 && this.active && this.pendingRestart <= 0) {
      this.pendingRestart = 2.5;
      if (this.onEvent) this.onEvent('victory');
    }
    if (this.pendingRestart > 0) {
      this.pendingRestart -= dt;
      if (this.pendingRestart <= 0 && this.active) {
        this.startRound();
        if (this.onEvent) this.onEvent('start');
      }
    }
  }

  _resolveCollisions(player) {
    const all = [player, ...this.opponents];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const dist = Math.hypot(dx, dz);
        const minDist = (a.radius + b.radius) * 0.72;
        if (dist < minDist && dist > 0.0001) {
          const nx = dx / dist;
          const nz = dz / dist;
          const overlap = minDist - dist;
          a.position.x -= nx * overlap * 0.5;
          a.position.z -= nz * overlap * 0.5;
          b.position.x += nx * overlap * 0.5;
          b.position.z += nz * overlap * 0.5;

          const relSpeed = Math.abs(a.speed) + Math.abs(b.speed);
          const dmg = Math.min(34, relSpeed * 0.8);
          if (dmg > 2) {
            if (this.onEvent) this.onEvent('impact', { strength: dmg / 34 });
            if (a === player) {
              if (this.playerInvuln <= 0) this._damagePlayer(player, dmg);
              this._damageAI(b, dmg);
            } else if (b === player) {
              if (this.playerInvuln <= 0) this._damagePlayer(player, dmg);
              this._damageAI(a, dmg);
            } else {
              this._damageAI(a, dmg * 0.6);
              this._damageAI(b, dmg * 0.6);
            }
          }
          a.speed *= 0.55;
          b.speed *= 0.55;
        }
      }
    }
  }

  _damagePlayer(p, dmg) {
    p.hp = Math.max(0, p.hp - dmg);
    if (p.hp <= 0) this._koPlayer(p);
  }

  _damageAI(o, dmg) {
    o.hp = Math.max(0, o.hp - dmg);
  }

  _koPlayer(p) {
    p.position.set(WORLD.arena.cx, 0, WORLD.arena.cz);
    p.heading = 0;
    p.speed = 0;
    p.drift = 0;
    p._snapToGround();
    p.hp = 100;
    this.playerInvuln = 2.5;
    if (this.onEvent) this.onEvent('playerKO');
  }
}
