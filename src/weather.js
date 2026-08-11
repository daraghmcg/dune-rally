import * as THREE from 'three';

const STATES = {
  clear: { fogColor: 0xd98a52, fogDensity: 0.0016, grip: 1.0, lightMul: 1.0, label: 'CLEAR', icon: '☀️', kind: 'none' },
  sandstorm: { fogColor: 0xb9814a, fogDensity: 0.01, grip: 0.7, lightMul: 0.5, label: 'SANDSTORM', icon: '\u{1F32A}️', kind: 'sand' },
  rain: { fogColor: 0x565f6e, fogDensity: 0.0042, grip: 0.65, lightMul: 0.55, label: 'RAIN', icon: '\u{1F327}️', kind: 'rain' },
};

const KEYS = ['clear', 'sandstorm', 'rain'];
const PARTICLE_COUNT = 700;
const SAND_COLOR = new THREE.Color(0xe0b26a);
const RAIN_COLOR = new THREE.Color(0xbfd4e6);

export class WeatherSystem {
  constructor(scene, sunLight) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.baseSunIntensity = sunLight.intensity;

    this.currentKey = 'clear';
    this.targetKey = 'clear';
    this.t = 1;
    this.transitionDur = 6;
    this.timer = 0;
    this.nextChangeAt = 60 + Math.random() * 40;

    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const vel = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this._randomizeParticle(positions, vel, i, new THREE.Vector3());
    }
    this.velocities = vel;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.mat = new THREE.PointsMaterial({
      size: 0.4, color: RAIN_COLOR.clone(), transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);

    this.gripMultiplier = 1;
  }

  _randomizeParticle(positions, vel, i, center) {
    const i3 = i * 3;
    positions[i3] = center.x + (Math.random() * 2 - 1) * 60;
    positions[i3 + 1] = Math.random() * 30 + 1;
    positions[i3 + 2] = center.z + (Math.random() * 2 - 1) * 60;
    vel[i3] = (Math.random() * 2 - 1) * 4;
    vel[i3 + 1] = -(6 + Math.random() * 6);
    vel[i3 + 2] = (Math.random() * 2 - 1) * 4;
  }

  _startTransition(key) {
    this.currentKey = this.targetKey;
    this.targetKey = key;
    this.t = 0;
  }

  triggerRandom() {
    const choices = KEYS.filter((k) => k !== this.targetKey);
    const key = choices[Math.floor(Math.random() * choices.length)];
    this._startTransition(key);
  }

  get activeKey() {
    return this.t > 0.5 ? this.targetKey : this.currentKey;
  }

  get label() {
    return STATES[this.activeKey].label;
  }

  get icon() {
    return STATES[this.activeKey].icon;
  }

  get activeKind() {
    return STATES[this.activeKey].kind;
  }

  update(dt, playerPos) {
    this.timer += dt;
    if (this.timer > this.nextChangeAt && this.t >= 1) {
      this.timer = 0;
      this.nextChangeAt = 70 + Math.random() * 50;
      this.triggerRandom();
    }
    if (this.t < 1) this.t = Math.min(1, this.t + dt / this.transitionDur);

    const a = STATES[this.currentKey];
    const b = STATES[this.targetKey];
    const t = this.t;

    if (!this.scene.fog) this.scene.fog = new THREE.FogExp2(a.fogColor, a.fogDensity);
    const fc = new THREE.Color(a.fogColor).lerp(new THREE.Color(b.fogColor), t);
    this.scene.fog.color.copy(fc);
    this.scene.fog.density = a.fogDensity + (b.fogDensity - a.fogDensity) * t;
    this.sunLight.intensity = this.baseSunIntensity * (a.lightMul + (b.lightMul - a.lightMul) * t);
    this.gripMultiplier = a.grip + (b.grip - a.grip) * t;

    const stormWeight = (a.kind === 'none' ? 0 : 1 - t) + (b.kind === 'none' ? 0 : t);
    this.mat.opacity = Math.max(0, Math.min(0.8, stormWeight * 0.8));
    const activeKind = t < 0.5 ? a.kind : b.kind;
    const color = activeKind === 'sand' ? SAND_COLOR : RAIN_COLOR;
    this.mat.color.copy(color);
    this.mat.size = activeKind === 'sand' ? 0.5 : 0.3;

    if (this.mat.opacity > 0.01 && playerPos) {
      const pos = this.points.geometry.attributes.position.array;
      const speedMul = activeKind === 'sand' ? 1.4 : 1.0;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        pos[i3] += this.velocities[i3] * speedMul * dt;
        pos[i3 + 1] += this.velocities[i3 + 1] * speedMul * dt;
        pos[i3 + 2] += this.velocities[i3 + 2] * speedMul * dt;
        const dx = pos[i3] - playerPos.x;
        const dz = pos[i3 + 2] - playerPos.z;
        if (pos[i3 + 1] < 0 || Math.abs(dx) > 65 || Math.abs(dz) > 65) {
          this._randomizeParticle(pos, this.velocities, i, playerPos);
        }
      }
      this.points.geometry.attributes.position.needsUpdate = true;
    }
  }
}
