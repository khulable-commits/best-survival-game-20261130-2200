// Pinehollow — keyboard and mouse input. The game reads this once a
// frame; edge-triggered actions (swing, build, eat) are consumed, so one
// key press is exactly one swing even if the frame runs long.
export function createInput(canvas) {
  const input = {
    down: new Set(), // codes currently held
    pressed: new Set(), // codes pressed since the last frame
    mouse: { x: 0, y: 0 },
    clicks: [], // screen points clicked since the last frame
    moveTarget: null, // world point set by a click, drained by main

    // True while the key is held.
    held(code) {
      return this.down.has(code);
    },
    // True once for the frame the key went down; consumes it.
    take(code) {
      if (this.pressed.has(code)) {
        this.pressed.delete(code);
        return true;
      }
      return false;
    },
    // A -1..1 move vector from WASD / arrow keys.
    moveVector() {
      let x = 0;
      let y = 0;
      if (this.down.has('KeyA') || this.down.has('ArrowLeft')) x -= 1;
      if (this.down.has('KeyD') || this.down.has('ArrowRight')) x += 1;
      if (this.down.has('KeyW') || this.down.has('ArrowUp')) y -= 1;
      if (this.down.has('KeyS') || this.down.has('ArrowDown')) y += 1;
      return { x, y };
    },
    // Called at the end of each frame: pressed keys that nobody took
    // are forgotten, so a press never fires twice.
    endFrame() {
      this.pressed.clear();
      this.clicks.length = 0;
    },
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.down.add(e.code);
    input.pressed.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  });
  window.addEventListener('keyup', (e) => {
    input.down.delete(e.code);
  });
  window.addEventListener('blur', () => {
    input.down.clear();
  });
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = e.clientX - rect.left;
    input.mouse.y = e.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    input.mouse.x = x;
    input.mouse.y = y;
    input.clicks.push({ x, y });
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}
