/**
 * Camera — Smooth pixel-locked 2D follow camera with directional lookahead,
 * trauma-based screen shake, and boss arena framing transitions.
 */
export class Camera {
  constructor(viewW = 640, viewH = 360) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.x = 0;
    this.y = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.worldW = 7200;
    this.worldH = 960;

    this.trauma = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.lookaheadX = 0;

    this.lockBounds = null; // { minX, maxX, minY, maxY } when in boss arena
  }

  setWorldBounds(w, h) {
    this.worldW = w;
    this.worldH = h;
  }

  setLockBounds(bounds) {
    this.lockBounds = bounds;
  }

  snapTo(focusX, focusY) {
    this.x = this._clampX(focusX - this.viewW * 0.5);
    this.y = this._clampY(focusY - this.viewH * 0.72);
  }

  addTrauma(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt, focusX, focusY, facing = 1, settings = { shakeScale: 1 }) {
    const desiredLook = facing * 42;
    this.lookaheadX += (desiredLook - this.lookaheadX) * Math.min(1, dt * 4.5);

    this.targetX = this._clampX(focusX + this.lookaheadX - this.viewW * 0.5);
    this.targetY = this._clampY(focusY - this.viewH * 0.72);

    const smoothX = 1 - Math.exp(-8.5 * dt);
    const smoothY = 1 - Math.exp(-6.0 * dt);
    this.x += (this.targetX - this.x) * smoothX;
    this.y += (this.targetY - this.y) * smoothY;

    if (this.trauma > 0) {
      const shake = this.trauma * this.trauma * 9 * (settings.shakeScale ?? 1);
      this.shakeX = (Math.random() * 2 - 1) * shake;
      this.shakeY = (Math.random() * 2 - 1) * shake;
      this.trauma = Math.max(0, this.trauma - dt * 2.4);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  get renderX() {
    return Math.round(this.x + this.shakeX);
  }

  get renderY() {
    return Math.round(this.y + this.shakeY);
  }

  _clampX(x) {
    const minX = this.lockBounds ? this.lockBounds.minX : 0;
    const maxX = this.lockBounds
      ? Math.max(minX, this.lockBounds.maxX - this.viewW)
      : Math.max(0, this.worldW - this.viewW);
    return Math.max(minX, Math.min(maxX, x));
  }

  _clampY(y) {
    const minY = this.lockBounds ? this.lockBounds.minY : 0;
    const maxY = this.lockBounds
      ? Math.max(minY, this.lockBounds.maxY - this.viewH)
      : Math.max(0, this.worldH - this.viewH);
    return Math.max(minY, Math.min(maxY, y));
  }
}
