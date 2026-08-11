const keys = new Set();
const justPressed = new Set();

const PREVENT_DEFAULT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Enter', 'Escape', 'KeyC', 'KeyR', 'KeyM',
]);

window.addEventListener('keydown', (e) => {
  if (!keys.has(e.code)) justPressed.add(e.code);
  keys.add(e.code);
  if (PREVENT_DEFAULT.has(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});
window.addEventListener('blur', () => {
  keys.clear();
});

export const Input = {
  isDown(code) {
    return keys.has(code);
  },
  pressed(code) {
    return justPressed.has(code);
  },
  endFrame() {
    justPressed.clear();
  },
};
