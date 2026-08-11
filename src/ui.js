import { CARS } from './cars.js';
import { DRIVERS } from './drivers.js';
import { WORLDS } from './world.js';

function hex(n) {
  return '#' + n.toString(16).padStart(6, '0');
}

export function renderDriverList(container, selectedIndex) {
  container.innerHTML = '';
  DRIVERS.forEach((d, i) => {
    const card = document.createElement('div');
    card.className = 'driver-card' + (i === selectedIndex ? ' selected' : '');
    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.style.background = d.color;
    avatar.textContent = d.name[0];
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = d.name;
    card.append(avatar, name);
    container.appendChild(card);
  });
}

const STAT_ROWS = [
  ['topSpeed', 'Top Speed', (v) => v * 3.6, 420],
  ['accel', 'Acceleration', (v) => v, 24],
  ['grip', 'Tarmac Grip', (v) => v * 100, 100],
  ['offroad', 'Offroad', (v) => v * 100, 100],
  ['cobble', 'Cobblestone', (v) => v * 100, 100],
];

export function renderCarList(listContainer, detailContainer, save, selectedIndex) {
  listContainer.innerHTML = '';
  CARS.forEach((c, i) => {
    const owned = save.ownedCars.includes(c.id);
    const card = document.createElement('div');
    card.className =
      'car-card' + (i === selectedIndex ? ' selected' : '') + (owned ? ' owned-tag' : ' locked');
    const swatch = document.createElement('div');
    swatch.className = 'swatch';
    swatch.style.background = hex(c.color);
    const name = document.createElement('div');
    name.className = 'car-name';
    name.textContent = c.name;
    const cat = document.createElement('div');
    cat.className = 'car-cat';
    cat.textContent = c.category;
    card.append(swatch, name, cat);
    if (!owned) {
      const cost = document.createElement('div');
      cost.className = 'car-cost';
      cost.textContent = `\u{1FA99} ${c.cost}`;
      card.appendChild(cost);
    }
    listContainer.appendChild(card);
  });

  const sel = CARS[selectedIndex];
  const owned = save.ownedCars.includes(sel.id);
  detailContainer.innerHTML = '';
  const h3 = document.createElement('h3');
  h3.textContent = sel.name;
  const cat = document.createElement('div');
  cat.className = 'cd-cat';
  cat.textContent = sel.category + (owned ? ' · OWNED' : ` · \u{1FA99} ${sel.cost} to unlock`);
  detailContainer.append(h3, cat);
  for (const [key, label, xform, max] of STAT_ROWS) {
    const row = document.createElement('div');
    row.className = 'stat-row';
    const lab = document.createElement('div');
    lab.className = 'stat-label';
    lab.textContent = label;
    const bar = document.createElement('div');
    bar.className = 'stat-bar';
    const fill = document.createElement('div');
    fill.className = 'stat-fill';
    const val = xform(sel.stats[key]);
    fill.style.width = `${Math.max(4, Math.min(100, (val / max) * 100))}%`;
    bar.appendChild(fill);
    row.append(lab, bar);
    detailContainer.appendChild(row);
  }
}

export function renderWorldList(container, save, selectedIndex) {
  container.innerHTML = '';
  WORLDS.forEach((w, i) => {
    const unlocked = save.ownedWorlds.includes(w.id);
    const card = document.createElement('div');
    card.className = 'world-card' + (i === selectedIndex ? ' selected' : '') + (unlocked ? '' : ' locked');
    const icon = document.createElement('div');
    icon.className = 'world-icon';
    icon.textContent = w.icon;
    const name = document.createElement('div');
    name.className = 'world-name';
    name.textContent = unlocked ? w.name : '???';
    const desc = document.createElement('div');
    desc.className = 'world-desc';
    desc.textContent = w.desc;
    card.append(icon, name, desc);
    container.appendChild(card);
  });
}

export function updateSelectionClass(container, selector, selectedIndex) {
  container.querySelectorAll(selector).forEach((el, i) => {
    el.classList.toggle('selected', i === selectedIndex);
  });
}

export function renderBattleHud(container, player, opponents) {
  container.innerHTML = '';
  const mk = (label, hp) => {
    const chip = document.createElement('div');
    chip.className = 'hp-chip';
    const lab = document.createElement('div');
    lab.textContent = label;
    const bar = document.createElement('div');
    bar.className = 'hp-bar';
    const fill = document.createElement('div');
    fill.className = 'hp-fill';
    fill.style.width = `${Math.max(0, hp)}%`;
    bar.appendChild(fill);
    chip.append(lab, bar);
    return chip;
  };
  container.appendChild(mk('YOU', player.hp));
  opponents.forEach((o) => container.appendChild(mk(o.car.name, o.hp)));
}

export function flashBad(el) {
  el.animate(
    [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }],
    { duration: 220 }
  );
}
