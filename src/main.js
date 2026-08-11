import * as THREE from 'three';
import { initWorld, WORLD, WORLDS, ZONE_LABELS } from './world.js';
import { Input } from './input.js';
import { Vehicle } from './vehicle.js';
import { ChaseCamera } from './camera.js';
import { CARS, CAR_BY_ID } from './cars.js';
import { DRIVERS } from './drivers.js';
import { loadSave, writeSave } from './save.js';
import { renderDriverList, renderCarList, renderWorldList, updateSelectionClass, flashBad, renderBattleHud } from './ui.js';
import { WeatherSystem } from './weather.js';
import { BattleManager } from './battle.js';
import { RaceManager } from './race.js';
import { audio } from './audio.js';

window.addEventListener('keydown', () => audio.unlock(), { once: true });
window.__audio = audio;

const canvas = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 2000);

const { sunLight } = initWorld(scene);
const weather = new WeatherSystem(scene, sunLight);
const battle = new BattleManager(scene);
const race = new RaceManager(scene);

const SPEED_MILESTONES = [
  { kmh: 150, reward: 30 },
  { kmh: 200, reward: 40 },
  { kmh: 250, reward: 50 },
  { kmh: 300, reward: 70 },
  { kmh: 350, reward: 90 },
  { kmh: 400, reward: 120 },
];

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const screens = {
  title: document.getElementById('screen-title'),
  driverSelect: document.getElementById('screen-driver-select'),
  garage: document.getElementById('screen-garage'),
  worldSelect: document.getElementById('screen-world-select'),
  hud: document.getElementById('hud'),
  pause: document.getElementById('screen-pause'),
};
function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.add('hidden'));
  screens[name].classList.remove('hidden');
}

const driverListEl = document.getElementById('driver-list');
const carListEl = document.getElementById('car-list');
const carDetailEl = document.getElementById('car-detail');
const worldListEl = document.getElementById('world-list');
const pauseListEl = document.getElementById('pause-list');
const garageDriverNameEl = document.getElementById('garage-driver-name');
const garageCoinsEl = document.getElementById('garage-coins');
const hudSpeedEl = document.getElementById('hud-speed');
const hudZoneEl = document.getElementById('hud-zone');
const hudCoinsEl = document.getElementById('hud-coins');
const hudDriverEl = document.getElementById('hud-driver');
const hudWeatherEl = document.getElementById('hud-weather');
const hudMuteEl = document.getElementById('hud-mute');
const nitroFillEl = document.getElementById('nitro-fill');
const hudBannerEl = document.getElementById('hud-banner');
const hudBattleEl = document.getElementById('hud-battle');

let bannerTimer = 0;
function showBanner(text, duration = 2.0) {
  hudBannerEl.textContent = text;
  hudBannerEl.classList.remove('hidden');
  hudBannerEl.style.animation = 'none';
  void hudBannerEl.offsetWidth;
  hudBannerEl.style.animation = '';
  bannerTimer = duration;
}

battle.onEvent = (type, data) => {
  if (type === 'start') {
    showBanner('BATTLE!', 1.4);
  } else if (type === 'impact') {
    audio.playImpact(data.strength);
  } else if (type === 'opponentDown') {
    const reward = 40 * data.count;
    save.coins += reward;
    writeSave(currentDriver, save);
    showBanner(`OPPONENT DOWN! +${reward}`, 1.6);
    audio.playCheckpoint();
  } else if (type === 'victory') {
    save.coins += 120;
    save.battlesWon = (save.battlesWon || 0) + 1;
    writeSave(currentDriver, save);
    showBanner('VICTORY! +120', 2.2);
    audio.playVictory();
  } else if (type === 'playerKO') {
    showBanner("KO'D! RESPAWNING...", 1.8);
    audio.playKO();
  }
};

race.onEvent = (type, data) => {
  if (type === 'checkpoint') {
    showBanner(`CHECKPOINT ${data.passed}/${data.total}`, 1.2);
    audio.playCheckpoint();
  } else if (type === 'lapComplete') {
    const prevBest = save.bestLapMs;
    let reward = 60;
    let isBest = false;
    if (prevBest == null || data.timeMs < prevBest) {
      save.bestLapMs = data.timeMs;
      reward += 100;
      isBest = true;
    }
    save.coins += reward;
    writeSave(currentDriver, save);
    const secs = (data.timeMs / 1000).toFixed(1);
    showBanner(isBest ? `NEW BEST! ${secs}s  +${reward}` : `LAP DONE! ${secs}s  +${reward}`, 2.2);
    audio.playLapComplete(isBest);
  }
};

function checkSpeedMilestones() {
  if (player.zone !== 'freeway') return;
  save.topSpeedKmh = Math.max(save.topSpeedKmh || 0, player.speedKmh);
  for (const m of SPEED_MILESTONES) {
    if (player.speedKmh >= m.kmh && !save.speedMilestones[m.kmh]) {
      save.speedMilestones[m.kmh] = true;
      save.coins += m.reward;
      writeSave(currentDriver, save);
      showBanner(`${m.kmh} KM/H! +${m.reward}`, 1.8);
      audio.playCheckpoint();
    }
  }
}

let state = 'title';
let driverIndex = 0;
let carIndex = 0;
let worldIndex = 0;
let pauseIndex = 0;
let currentDriver = null;
let save = null;
let player = null;
let chaseCam = null;

function startDriverSelect() {
  driverIndex = 0;
  renderDriverList(driverListEl, driverIndex);
  showScreen('driverSelect');
  state = 'driverSelect';
}

function enterGarage() {
  battle.reset();
  if (!save) {
    currentDriver = DRIVERS[driverIndex].name;
    save = loadSave(currentDriver);
  }
  const idx = CARS.findIndex((c) => c.id === save.selectedCarId);
  carIndex = idx >= 0 ? idx : 0;
  garageDriverNameEl.textContent = currentDriver.toUpperCase();
  refreshGarage();
  showScreen('garage');
  state = 'garage';
}

function refreshGarage() {
  garageCoinsEl.textContent = save.coins;
  renderCarList(carListEl, carDetailEl, save, carIndex);
}

function enterWorldSelect() {
  battle.reset();
  worldIndex = 0;
  renderWorldList(worldListEl, save, worldIndex);
  showScreen('worldSelect');
  state = 'worldSelect';
}

function startDriving() {
  battle.reset();
  race.reset();
  const carDef = CAR_BY_ID[save.selectedCarId];
  if (player) scene.remove(player.mesh);
  player = new Vehicle(carDef, {
    x: WORLD.spawn.x, z: WORLD.spawn.z, heading: WORLD.spawn.heading, isPlayer: true,
  });
  scene.add(player.mesh);
  if (!chaseCam) chaseCam = new ChaseCamera(camera);
  chaseCam.snapTo(player);
  hudDriverEl.textContent = currentDriver.toUpperCase();
  hudCoinsEl.textContent = save.coins;
  showScreen('hud');
  state = 'playing';
  window.__debug = { player, camera, chaseCam, scene, Input, renderer, CARS, CAR_BY_ID, save, weather, battle, race, audio };
}

function pauseGame() {
  pauseIndex = 0;
  updateSelectionClass(pauseListEl, '.pause-item', pauseIndex);
  showScreen('pause');
  state = 'paused';
}

function resumeGame() {
  showScreen('hud');
  state = 'playing';
}

function respawnPlayer() {
  player.position.set(WORLD.spawn.x, 0, WORLD.spawn.z);
  player.heading = WORLD.spawn.heading;
  player.speed = 0;
  player.drift = 0;
  player._snapToGround();
}

function handleMenuInput() {
  if (state === 'title') {
    if (Input.pressed('Enter')) {
      startDriverSelect();
      audio.playMenuConfirm();
    }
    return;
  }
  if (state === 'driverSelect') {
    if (Input.pressed('ArrowRight') || Input.pressed('KeyD')) {
      driverIndex = (driverIndex + 1) % DRIVERS.length;
      renderDriverList(driverListEl, driverIndex);
      audio.playMenuMove();
    }
    if (Input.pressed('ArrowLeft') || Input.pressed('KeyA')) {
      driverIndex = (driverIndex - 1 + DRIVERS.length) % DRIVERS.length;
      renderDriverList(driverListEl, driverIndex);
      audio.playMenuMove();
    }
    if (Input.pressed('Enter')) {
      save = null;
      enterGarage();
      audio.playMenuConfirm();
    }
    if (Input.pressed('Escape')) {
      showScreen('title');
      state = 'title';
    }
    return;
  }
  if (state === 'garage') {
    if (Input.pressed('ArrowRight') || Input.pressed('KeyD')) {
      carIndex = (carIndex + 1) % CARS.length;
      refreshGarage();
      audio.playMenuMove();
    }
    if (Input.pressed('ArrowLeft') || Input.pressed('KeyA')) {
      carIndex = (carIndex - 1 + CARS.length) % CARS.length;
      refreshGarage();
      audio.playMenuMove();
    }
    if (Input.pressed('Enter')) {
      const c = CARS[carIndex];
      const owned = save.ownedCars.includes(c.id);
      if (owned) {
        save.selectedCarId = c.id;
        writeSave(currentDriver, save);
        enterWorldSelect();
        audio.playMenuConfirm();
      } else if (save.coins >= c.cost) {
        save.coins -= c.cost;
        save.ownedCars.push(c.id);
        save.selectedCarId = c.id;
        writeSave(currentDriver, save);
        refreshGarage();
        audio.playMenuConfirm();
      } else {
        flashBad(document.querySelector('#screen-garage .coin-pill'));
        audio.playMenuDeny();
      }
    }
    if (Input.pressed('Escape')) startDriverSelect();
    return;
  }
  if (state === 'worldSelect') {
    if (Input.pressed('ArrowRight') || Input.pressed('KeyD')) {
      worldIndex = (worldIndex + 1) % WORLDS.length;
      renderWorldList(worldListEl, save, worldIndex);
      audio.playMenuMove();
    }
    if (Input.pressed('ArrowLeft') || Input.pressed('KeyA')) {
      worldIndex = (worldIndex - 1 + WORLDS.length) % WORLDS.length;
      renderWorldList(worldListEl, save, worldIndex);
      audio.playMenuMove();
    }
    if (Input.pressed('Enter')) {
      const w = WORLDS[worldIndex];
      if (save.ownedWorlds.includes(w.id)) {
        startDriving();
        audio.playMenuConfirm();
      } else {
        flashBad(worldListEl.children[worldIndex]);
        audio.playMenuDeny();
      }
    }
    if (Input.pressed('Escape')) enterGarage();
    return;
  }
  if (state === 'playing') {
    if (Input.pressed('Escape')) pauseGame();
    return;
  }
  if (state === 'paused') {
    if (Input.pressed('ArrowDown') || Input.pressed('KeyS')) {
      pauseIndex = (pauseIndex + 1) % 3;
      updateSelectionClass(pauseListEl, '.pause-item', pauseIndex);
      audio.playMenuMove();
    }
    if (Input.pressed('ArrowUp') || Input.pressed('KeyW')) {
      pauseIndex = (pauseIndex - 1 + 3) % 3;
      updateSelectionClass(pauseListEl, '.pause-item', pauseIndex);
      audio.playMenuMove();
    }
    if (Input.pressed('Enter')) {
      if (pauseIndex === 0) resumeGame();
      else if (pauseIndex === 1) enterGarage();
      else enterWorldSelect();
      audio.playMenuConfirm();
    }
    if (Input.pressed('Escape')) resumeGame();
    return;
  }
}

function readControls() {
  const throttle =
    (Input.isDown('KeyW') || Input.isDown('ArrowUp') ? 1 : 0) -
    (Input.isDown('KeyS') || Input.isDown('ArrowDown') ? 1 : 0);
  const steer =
    (Input.isDown('KeyA') || Input.isDown('ArrowLeft') ? 1 : 0) -
    (Input.isDown('KeyD') || Input.isDown('ArrowRight') ? 1 : 0);
  const handbrake = Input.isDown('Space');
  const boost = Input.isDown('ShiftLeft') || Input.isDown('ShiftRight');
  return { throttle, steer, handbrake, boost };
}

function updateHud() {
  hudSpeedEl.textContent = Math.round(player.speedKmh);
  hudZoneEl.textContent = ZONE_LABELS[player.zone] || 'DUNES';
  nitroFillEl.style.width = `${player.nitro}%`;
  hudCoinsEl.textContent = save.coins;
  hudWeatherEl.textContent = `${weather.icon} ${weather.label}`;
}

let wasBoosting = false;
function updateAudio(dt, controls) {
  audio.setEngineRunning(state === 'playing');
  if (state !== 'playing' || !player) return;
  const speedRatio = Math.abs(player.speed) / Math.max(player.car.stats.topSpeed, 1);
  audio.setEngine(speedRatio, controls.throttle > 0.01);
  audio.setDrift(player.drift);
  audio.setWeather(weather.activeKind, weather.mat.opacity);
  const boosting = controls.boost && player.nitro > 0 && player.speed > 0;
  if (boosting && !wasBoosting) audio.playBoost();
  wasBoosting = boosting;
}

if (hudMuteEl) {
  hudMuteEl.textContent = audio.muted ? '\u{1F507}' : '\u{1F50A}';
}

let lastTime = performance.now();
function tick() {
  const now = performance.now();
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  dt = Math.min(dt, 0.05);

  handleMenuInput();
  weather.update(dt, player ? player.position : null);

  if (Input.pressed('KeyM')) {
    const muted = audio.toggleMute();
    if (hudMuteEl) hudMuteEl.textContent = muted ? '\u{1F507}' : '\u{1F50A}';
  }

  let controls = { throttle: 0, steer: 0, handbrake: false, boost: false };
  if (state === 'playing' && player) {
    controls = readControls();
    player.update(dt, controls, { weatherGrip: weather.gripMultiplier });
    chaseCam.update(dt, player);
    battle.update(dt, player);
    if (battle.active) {
      hudBattleEl.classList.remove('hidden');
      renderBattleHud(hudBattleEl, player, battle.opponents);
    } else {
      hudBattleEl.classList.add('hidden');
    }
    race.update(dt, player);
    checkSpeedMilestones();
    if (Input.pressed('KeyC')) chaseCam.cycleMode();
    if (Input.pressed('KeyR')) respawnPlayer();
    updateHud();
  }
  updateAudio(dt, controls);

  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) hudBannerEl.classList.add('hidden');
  }

  Input.endFrame();
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
tick();

document.getElementById('loading').classList.add('hidden');
