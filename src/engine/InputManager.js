/**
 * InputManager — Dual-layout keyboard + virtual touch controls + action buffering.
 * Supports WASD+JKL/U and ArrowKeys+ZXC/V seamlessly.
 */
export class InputManager {
  constructor() {
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.virtualDown = new Set();
    this.virtualPressed = new Set();

    this.jumpBuffer = 0;
    this.attackBuffer = 0;
    this.parryBuffer = 0;
    this.dashBuffer = 0;
    this.waveBuffer = 0;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
  }

  _mapCode(code) {
    switch (code) {
      case 'KeyA':
      case 'ArrowLeft':
        return 'left';
      case 'KeyD':
      case 'ArrowRight':
        return 'right';
      case 'KeyS':
      case 'ArrowDown':
        return 'down';
      case 'KeyW':
      case 'ArrowUp':
      case 'Space':
        return 'jump';
      case 'KeyJ':
      case 'KeyZ':
        return 'attack';
      case 'KeyK':
      case 'KeyX':
      case 'ShiftLeft':
      case 'ShiftRight':
        return 'dash';
      case 'KeyL':
      case 'KeyC':
        return 'parry';
      case 'KeyU':
      case 'KeyV':
        return 'wave';
      case 'KeyH':
      case 'KeyQ':
        return 'heal';
      case 'KeyE':
        return 'interact';
      case 'Escape':
      case 'KeyP':
        return 'pause';
      default:
        return null;
    }
  }

  _onKeyDown(e) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    const act = this._mapCode(e.code);
    if (!act) return;
    if (!this.down.has(act)) {
      this.pressed.add(act);
      this._bufferAction(act);
    }
    this.down.add(act);
  }

  _onKeyUp(e) {
    const act = this._mapCode(e.code);
    if (!act) return;
    this.down.delete(act);
    this.released.add(act);
  }

  setVirtual(act, isDown) {
    if (isDown) {
      if (!this.virtualDown.has(act)) {
        this.virtualPressed.add(act);
        this._bufferAction(act);
      }
      this.virtualDown.add(act);
    } else {
      this.virtualDown.delete(act);
      this.released.add(act);
    }
  }

  _bufferAction(act) {
    if (act === 'jump') this.jumpBuffer = 0.13;
    if (act === 'attack') this.attackBuffer = 0.18;
    if (act === 'parry') this.parryBuffer = 0.14;
    if (act === 'dash') this.dashBuffer = 0.12;
    if (act === 'wave') this.waveBuffer = 0.14;
  }

  isDown(act) {
    return this.down.has(act) || this.virtualDown.has(act);
  }

  justPressed(act) {
    return this.pressed.has(act) || this.virtualPressed.has(act);
  }

  justReleased(act) {
    return this.released.has(act);
  }

  consumeJump() {
    if (this.jumpBuffer > 0) {
      this.jumpBuffer = 0;
      return true;
    }
    return false;
  }

  consumeAttack() {
    if (this.attackBuffer > 0) {
      this.attackBuffer = 0;
      return true;
    }
    return false;
  }

  consumeParry() {
    if (this.parryBuffer > 0) {
      this.parryBuffer = 0;
      return true;
    }
    return false;
  }

  consumeDash() {
    if (this.dashBuffer > 0) {
      this.dashBuffer = 0;
      return true;
    }
    return false;
  }

  consumeWave() {
    if (this.waveBuffer > 0) {
      this.waveBuffer = 0;
      return true;
    }
    return false;
  }

  tick(dt) {
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.attackBuffer = Math.max(0, this.attackBuffer - dt);
    this.parryBuffer = Math.max(0, this.parryBuffer - dt);
    this.dashBuffer = Math.max(0, this.dashBuffer - dt);
    this.waveBuffer = Math.max(0, this.waveBuffer - dt);
    this.pressed.clear();
    this.virtualPressed.clear();
    this.released.clear();
  }
}
