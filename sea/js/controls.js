// Keyboard + mouse (pointer lock when the browser allows it, drag otherwise) and a two-thumb touch scheme.
export class Controls {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.dx = this.dy = 0; this.enabled = false; this.stick = null; this.look = null; this.onStick = () => {};
    this.touch = matchMedia('(pointer:coarse)').matches; this.drag = false;
    const on = (t, e, f, o) => t.addEventListener(e, f, o);
    on(window, 'keydown', (e) => { if (this.enabled && /^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.ctrlKey && !e.metaKey) this.keys.add(e.code); });
    on(window, 'keyup', (e) => this.keys.delete(e.code)); on(window, 'blur', () => { this.keys.clear(); this.clear(); });
    on(el, 'pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse') { this.drag = true; try { el.setPointerCapture(e.pointerId); } catch {} this.lock(); return; }
      this.touch = true;
      if (e.clientX < innerWidth * 0.45 && !this.stick) { this.stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }; this.onStick(this.stick); }
      else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { el.setPointerCapture(e.pointerId); } catch {}
    });
    on(el, 'pointermove', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'mouse') { if (this.drag || document.pointerLockElement === el) { this.dx += e.movementX * 0.0022; this.dy += e.movementY * 0.0022; } return; }
      if (this.stick?.id === e.pointerId) { let x = (e.clientX - this.stick.x0) / 52, y = (e.clientY - this.stick.y0) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick.x = x; this.stick.y = y; this.onStick(this.stick); }
      else if (this.look?.id === e.pointerId) { this.dx += (e.clientX - this.look.x) * 0.0052; this.dy += (e.clientY - this.look.y) * 0.0052; this.look.x = e.clientX; this.look.y = e.clientY; }
    });
    const up = (e) => { if (e.pointerType === 'mouse') this.drag = false; if (this.stick?.id === e.pointerId) { this.stick = null; this.onStick(null); } if (this.look?.id === e.pointerId) this.look = null; };
    on(el, 'pointerup', up); on(el, 'pointercancel', up); on(el, 'contextmenu', (e) => e.preventDefault());
  }
  lock() { if (this.touch || document.pointerLockElement === this.el) return; try { this.el.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
  unlock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch {} }
  clear() { this.stick = this.look = null; this.drag = false; this.dx = this.dy = 0; this.onStick(null); }
  move() {
    const k = (...c) => c.some((x) => this.keys.has(x)) ? 1 : 0;
    let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), run = !!k('ShiftLeft', 'ShiftRight');
    if (this.stick) { x = this.stick.x; y = -this.stick.y; run = Math.hypot(x, y) > 0.92; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y, run };
  }
}
