export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeValueNoise2D(seed = 1337) {
  const rand = mulberry32(seed);
  const gridSize = 256;
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) grid[i] = rand() * 2 - 1;

  function sample(xi, yi) {
    xi = ((xi % gridSize) + gridSize) % gridSize;
    yi = ((yi % gridSize) + gridSize) % gridSize;
    return grid[yi * gridSize + xi];
  }

  function smooth(t) {
    return t * t * (3 - 2 * t);
  }

  return function noise2D(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const v00 = sample(xi, yi);
    const v10 = sample(xi + 1, yi);
    const v01 = sample(xi, yi + 1);
    const v11 = sample(xi + 1, yi + 1);
    const u = smooth(xf);
    const v = smooth(yf);
    const a = v00 + (v10 - v00) * u;
    const b = v01 + (v11 - v01) * u;
    return a + (b - a) * v;
  };
}

export function fbm2D(noise2D, x, y, opts = {}) {
  const { octaves = 4, lacunarity = 2, gain = 0.5, freq = 1 } = opts;
  let amp = 1;
  let f = freq;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2D(x * f, y * f) * amp;
    norm += amp;
    amp *= gain;
    f *= lacunarity;
  }
  return sum / norm;
}
