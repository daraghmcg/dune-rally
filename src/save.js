import { DEFAULT_OWNED } from './cars.js';

const KEY_PREFIX = 'dune-rally:';

function defaultSave() {
  return {
    coins: 0,
    ownedCars: [...DEFAULT_OWNED],
    ownedWorlds: ['desert'],
    selectedCarId: DEFAULT_OWNED[0],
    bestLapMs: null,
    topSpeedKmh: 0,
    speedMilestones: {},
    battlesWon: 0,
  };
}

export function loadSave(driverName) {
  const def = defaultSave();
  try {
    const raw = localStorage.getItem(KEY_PREFIX + driverName);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    return {
      ...def,
      ...parsed,
      ownedCars: Array.isArray(parsed.ownedCars) && parsed.ownedCars.length ? parsed.ownedCars : def.ownedCars,
      speedMilestones: parsed.speedMilestones || {},
    };
  } catch (e) {
    return def;
  }
}

export function writeSave(driverName, data) {
  try {
    localStorage.setItem(KEY_PREFIX + driverName, JSON.stringify(data));
  } catch (e) {
    /* storage unavailable; progress just won't persist */
  }
}
