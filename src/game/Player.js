/**
 * Player — Sir Aldric ("Knight's Blade")
 * Responsive platforming + 3-hit melee combo + plunge + shadow dash + perfect parry + rune wave + sacred flasks.
 */
export class Player {
  constructor(x, y) {
    this.spawnX = x;
    this.spawnY = y;
    this.safeX = x;
    this.safeY = y;
    this.reset(x, y);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.w = 22;
    this.h = 44;
    this.facing = 1;

    this.maxHp = 100;
    this.hp = 100;
    this.displayHp = 100;
    this.maxRunes = 3;
    this.runes = 1;
    this.maxFlasks = 3;
    this.flasks = 3;
    this.baseDamage = 20;
    this.souls = 0;

    this.onGround = false;
    this.coyoteTimer = 0;
    this.dropThroughTimer = 0;

    this.state = 'idle'; // idle, run, jump, fall, dash, attack, plunge, guard, heal, hurt, dead, victory
    this.stateTimer = 0;
    this.animTime = 0;
    this.stepTimer = 0;

    // Combat state
    this.comboStep = 0; // 1, 2, 3
    this.comboWindow = 0;
    this.comboQueued = false;
    this.attackDuration = 0;
    this.attackActiveStart = 0;
    this.attackActiveEnd = 0;
    this.attackHitSet = new Set();

    this.dashCooldown = 0;
    this.invulnTimer = 0;
    this.hitFlash = 0;
    this.parryWindow = 0;
    this.afterimageTick = 0;
    this.parryCount = 0;
    this.damageTaken = 0;
    this.comboCounter = 0;
    this.comboResetTimer = 0;
    this.maxCombo = 0;
  }

  get centerX() {
    return this.x + this.w * 0.5;
  }

  get centerY() {
    return this.y + this.h * 0.5;
  }

  get footY() {
    return this.y + this.h;
  }

  getActiveAttackBox() {
    if (this.state === 'plunge') {
      return {
        x: this.x - 10,
        y: this.y + this.h - 8,
        w: this.w + 20,
        h: 22,
        damage: Math.round(this.baseDamage * 1.35),
        heavy: true,
        id: `plunge_${this.attackHitSet.size}_${Math.floor(this.animTime * 100)}`,
        tag: 'plunge',
      };
    }
    if (this.state !== 'attack') return null;
    const elapsed = this.attackDuration - this.stateTimer;
    if (elapsed < this.attackActiveStart || elapsed > this.attackActiveEnd) return null;

    const reach = this.comboStep === 3 ? 52 : 42;
    const boxH = this.comboStep === 3 ? 44 : 36;
    const bx = this.facing === 1 ? this.x + this.w - 4 : this.x - reach + 4;
    const by = this.y + (this.h - boxH) * 0.4;
    const mult = this.comboStep === 3 ? 1.55 : this.comboStep === 2 ? 1.15 : 1.0;

    return {
      x: bx,
      y: by,
      w: reach,
      h: boxH,
      damage: Math.round(this.baseDamage * mult),
      heavy: this.comboStep === 3,
      tag: `combo${this.comboStep}`,
    };
  }

  restoreAtBonfire(bx, by) {
    this.spawnX = bx;
    this.spawnY = by - this.h;
    this.safeX = this.spawnX;
    this.safeY = this.spawnY;
    this.hp = this.maxHp;
    this.displayHp = this.maxHp;
    this.flasks = this.maxFlasks;
    this.runes = Math.max(this.runes, 1);
  }

  update(dt, input, level, particles, projectiles, audio, cam) {
    this.animTime += dt;
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dropThroughTimer = Math.max(0, this.dropThroughTimer - dt);
    this.parryWindow = Math.max(0, this.parryWindow - dt);
    this.comboWindow = Math.max(0, this.comboWindow - dt);

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboCounter = 0;
    }

    if (this.displayHp > this.hp) {
      this.displayHp = Math.max(this.hp, this.displayHp - dt * 42);
    } else {
      this.displayHp = this.hp;
    }

    if (this.state === 'dead' || this.state === 'victory') {
      this.vx *= 0.85;
      this._moveAndCollide(dt, level);
      return;
    }

    const moveDir = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);

    // State timers
    if (this.state === 'hurt') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.08, dt);
      if (this.stateTimer <= 0) this.state = this.onGround ? 'idle' : 'fall';
      this._moveAndCollide(dt, level);
      return;
    }

    if (this.state === 'heal') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.04, dt);
      if (this.stateTimer <= 0) this.state = this.onGround ? 'idle' : 'fall';
      this._moveAndCollide(dt, level);
      return;
    }

    if (this.state === 'dash') {
      this.stateTimer -= dt;
      this.afterimageTick -= dt;
      if (this.afterimageTick <= 0) {
        this.afterimageTick = 0.032;
        particles.afterimage((ctx, c, ax, ay) => {
          ctx.fillStyle = '#4de8ff';
          ctx.fillRect(Math.round(ax - c.renderX), Math.round(ay - c.renderY), this.w, this.h);
        }, this.x, this.y, 0.16);
      }
      this.vy = 0;
      if (this.stateTimer <= 0) {
        this.vx = this.facing * 95;
        this.state = this.onGround ? 'idle' : 'fall';
      }
      this._moveAndCollide(dt, level, true);
      return;
    }

    // Dash cancel from idle/run/jump/fall/attack recovery/guard
    if (this.dashCooldown <= 0 && input.consumeDash()) {
      if (moveDir !== 0) this.facing = moveDir;
      this.state = 'dash';
      this.stateTimer = 0.17;
      this.dashCooldown = 0.42;
      this.invulnTimer = Math.max(this.invulnTimer, 0.2);
      this.vx = this.facing * 430;
      this.vy = 0;
      audio.play('dash');
      particles.dust(this.centerX, this.footY, -this.facing, 8);
      this._moveAndCollide(dt, level, true);
      return;
    }

    // Heal Flask
    if (this.onGround && input.justPressed('heal') && this.flasks > 0 && this.hp < this.maxHp && this.state !== 'attack') {
      this.flasks -= 1;
      this.hp = Math.min(this.maxHp, this.hp + 42);
      this.state = 'heal';
      this.stateTimer = 0.34;
      this.vx = 0;
      audio.play('healFlask');
      particles.burst(this.centerX, this.centerY, 18, {
        color: ['#fde047', '#fbbf24', '#ffffff'],
        speedMin: 25,
        speedMax: 90,
        angleMin: -Math.PI,
        angleMax: 0,
        gravity: -25,
        lifeMin: 0.3,
        lifeMax: 0.6,
      });
      particles.floatingText(this.centerX, this.y - 6, '+42 HP', '#fde047', 1.05);
      return;
    }

    // Guard / Parry
    if (this.onGround && input.isDown('parry') && this.state !== 'attack') {
      if (this.state !== 'guard') {
        this.state = 'guard';
        this.parryWindow = 0.21;
        this.vx *= 0.2;
      }
      if (moveDir !== 0) this.facing = moveDir;
      this.vx *= Math.pow(0.05, dt);
      this._moveAndCollide(dt, level);
      return;
    } else if (this.state === 'guard') {
      this.state = 'idle';
    }

    // Rune Wave ranged ability
    if (this.runes >= 1 && this.state !== 'attack' && input.consumeWave()) {
      this.runes -= 1;
      if (moveDir !== 0) this.facing = moveDir;
      this._startAttack(1, particles, audio);
      this.vx = this.facing * 40;
      projectiles.spawnRuneWave(this.centerX + this.facing * 18, this.centerY - 2, this.facing, Math.round(this.baseDamage * 1.45));
      audio.play('runeWave');
      cam.addTrauma(0.18);
      this._moveAndCollide(dt, level);
      return;
    }

    // Air Plunge attack (Down + Attack in midair)
    if (!this.onGround && input.isDown('down') && this.state !== 'plunge' && input.consumeAttack()) {
      this.state = 'plunge';
      this.vy = 470;
      this.vx *= 0.4;
      this.attackHitSet.clear();
      audio.play('plunge');
      this._moveAndCollide(dt, level);
      return;
    }

    // Melee 3-Hit Combo
    if (this.state === 'attack') {
      this.stateTimer -= dt;
      if (input.consumeAttack() && this.comboStep < 3) {
        this.comboQueued = true;
      }
      const friction = this.onGround ? 0.004 : 0.15;
      this.vx *= Math.pow(friction, dt);

      if (this.stateTimer <= 0) {
        if (this.comboQueued && this.comboStep < 3) {
          this.comboQueued = false;
          if (moveDir !== 0) this.facing = moveDir;
          this._startAttack(this.comboStep + 1, particles, audio);
        } else {
          this.comboWindow = 0.34;
          this.state = this.onGround ? 'idle' : 'fall';
        }
      }
      this._moveAndCollide(dt, level);
      return;
    }

    if (this.state === 'plunge') {
      if (moveDir !== 0) this.vx += moveDir * 360 * dt;
      this._moveAndCollide(dt, level);
      if (this.onGround) {
        audio.play('land');
        particles.dust(this.centerX, this.footY, 0, 12);
        particles.ring(this.centerX, this.footY - 4, 38, '#4de8ff', 0.24, 2.5);
        cam.addTrauma(0.24);
        this.state = 'idle';
      }
      return;
    }

    if (input.consumeAttack()) {
      if (moveDir !== 0) this.facing = moveDir;
      const nextStep = this.comboWindow > 0 && this.comboStep < 3 ? this.comboStep + 1 : 1;
      this._startAttack(nextStep, particles, audio);
      this._moveAndCollide(dt, level);
      return;
    }

    // Horizontal locomotion
    const maxSpeed = 182;
    const accel = this.onGround ? 1550 : 980;
    if (moveDir !== 0) {
      this.facing = moveDir;
      this.vx += moveDir * accel * dt;
      if (Math.abs(this.vx) > maxSpeed) this.vx = moveDir * maxSpeed;
    } else {
      const decel = this.onGround ? 1650 : 520;
      if (Math.abs(this.vx) <= decel * dt) this.vx = 0;
      else this.vx -= Math.sign(this.vx) * decel * dt;
    }

    // Jump & One-way Drop-through
    if (this.onGround) this.coyoteTimer = 0.11;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (input.isDown('down') && input.justPressed('jump') && this.onGround && level.isOnOneWayPlatform(this)) {
      this.dropThroughTimer = 0.2;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.y += 4;
      input.consumeJump();
    } else if (this.coyoteTimer > 0 && input.consumeJump()) {
      this.vy = -345;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.state = 'jump';
      audio.play('jump');
      particles.dust(this.centerX, this.footY, 0, 6);
    }

    if (input.justReleased('jump') && this.vy < -120) {
      this.vy *= 0.52;
    }

    const prevOnGround = this.onGround;
    this._moveAndCollide(dt, level);

    if (!prevOnGround && this.onGround) {
      audio.play('land');
      particles.dust(this.centerX, this.footY, 0, 6);
    }

    // Locomotion state & footsteps
    if (!this.onGround) {
      this.state = this.vy < 0 ? 'jump' : 'fall';
    } else if (Math.abs(this.vx) > 22) {
      this.state = 'run';
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.24;
        audio.play('step');
        particles.dust(this.centerX - this.facing * 4, this.footY, -this.facing, 2);
      }
    } else {
      this.state = 'idle';
    }
  }

  _startAttack(step, particles, audio) {
    this.state = 'attack';
    this.comboStep = step;
    this.comboQueued = false;
    this.attackHitSet.clear();

    if (step === 1) {
      this.attackDuration = 0.27;
      this.attackActiveStart = 0.06;
      this.attackActiveEnd = 0.18;
      this.vx = this.facing * (this.onGround ? 120 : 65);
      audio.play('slash1');
      particles.slashArc(this.centerX + this.facing * 12, this.centerY - 2, this.facing, 34, -0.95, 0.85, '#4de8ff', 0.15, 6);
    } else if (step === 2) {
      this.attackDuration = 0.27;
      this.attackActiveStart = 0.05;
      this.attackActiveEnd = 0.18;
      this.vx = this.facing * (this.onGround ? 135 : 75);
      audio.play('slash2');
      particles.slashArc(this.centerX + this.facing * 14, this.centerY - 4, this.facing, 36, 0.9, -1.05, '#7dd3fc', 0.15, 6);
    } else {
      this.attackDuration = 0.39;
      this.attackActiveStart = 0.10;
      this.attackActiveEnd = 0.26;
      this.vx = this.facing * (this.onGround ? 195 : 95);
      audio.play('slash3');
      particles.slashArc(this.centerX + this.facing * 18, this.centerY - 2, this.facing, 45, -1.35, 1.05, '#38bdf8', 0.2, 8);
    }
    this.stateTimer = this.attackDuration;
  }

  _moveAndCollide(dt, level, zeroGravity = false) {
    if (!zeroGravity) {
      this.vy = Math.min(540, this.vy + 960 * dt);
    }

    // Horizontal
    this.x += this.vx * dt;
    level.resolveHorizontal(this);

    // Vertical
    const wasGround = this.onGround;
    this.onGround = false;
    this.y += this.vy * dt;
    level.resolveVertical(this, this.dropThroughTimer > 0);

    // Track last safe ground away from hazards
    if (this.onGround && !wasGround && level.isSafeStandSpot(this)) {
      this.safeX = this.x;
      this.safeY = this.y;
    } else if (this.onGround && level.isSafeStandSpot(this)) {
      this.safeX = this.x;
      this.safeY = this.y;
    }
  }

  receiveAttack(amount, srcX, particles, audio, cam, isHazard = false) {
    if (this.state === 'dead' || this.state === 'victory') return 'ignored';
    if (!isHazard && this.invulnTimer > 0) return 'ignored';

    const hitFromDir = srcX >= this.centerX ? 1 : -1;

    // Check Perfect Parry & Guard
    if (!isHazard && this.state === 'guard' && hitFromDir === this.facing) {
      if (this.parryWindow > 0) {
        this.parryCount += 1;
        this.runes = Math.min(this.maxRunes, this.runes + 1);
        this.invulnTimer = 0.35;
        audio.play('parrySuccess');
        particles.burst(this.centerX + this.facing * 12, this.centerY - 4, 22, {
          color: ['#fde047', '#ffffff', '#4de8ff'],
          speedMin: 80,
          speedMax: 220,
          lifeMin: 0.2,
          lifeMax: 0.45,
        });
        particles.ring(this.centerX + this.facing * 12, this.centerY - 4, 42, '#fde047', 0.26, 3);
        particles.floatingText(this.centerX, this.y - 10, 'PARRY!', '#fde047', 1.15);
        cam.addTrauma(0.32);
        return 'parried';
      } else {
        const chip = Math.max(2, Math.round(amount * 0.25));
        this.hp = Math.max(0, this.hp - chip);
        this.damageTaken += chip;
        this.vx = -hitFromDir * 140;
        this.invulnTimer = 0.22;
        audio.play('guardBlock');
        particles.burst(this.centerX + this.facing * 10, this.centerY - 4, 10, {
          color: ['#94a3b8', '#ffffff'],
          speedMin: 40,
          speedMax: 120,
        });
        particles.floatingText(this.centerX, this.y - 8, `BLOCK -${chip}`, '#94a3b8', 0.9);
        if (this.hp <= 0) this._die(particles);
        return 'blocked';
      }
    }

    this.hp = Math.max(0, this.hp - amount);
    this.damageTaken += amount;
    this.comboCounter = 0;
    this.hitFlash = 0.16;
    this.invulnTimer = isHazard ? 1.15 : 0.78;
    audio.play('playerHurt');
    cam.addTrauma(0.38);

    particles.burst(this.centerX, this.centerY, 16, {
      color: ['#f43f5e', '#fb7185', '#ffffff'],
      speedMin: 60,
      speedMax: 180,
    });
    particles.floatingText(this.centerX, this.y - 8, `-${amount}`, '#fb7185', 1.05);

    if (this.hp <= 0) {
      this._die(particles);
      return 'killed';
    }

    if (isHazard) {
      this.x = this.safeX;
      this.y = this.safeY - 4;
      this.vx = 0;
      this.vy = 0;
      this.state = 'idle';
      particles.ring(this.centerX, this.centerY, 32, '#4de8ff', 0.25, 2);
    } else {
      this.state = 'hurt';
      this.stateTimer = 0.24;
      this.vx = -hitFromDir * 175;
      this.vy = -125;
    }
    return 'hit';
  }

  _die(particles) {
    this.state = 'dead';
    this.vx = 0;
    particles.burst(this.centerX, this.centerY, 28, {
      color: ['#f43f5e', '#4de8ff', '#cbd5e1'],
      speedMin: 40,
      speedMax: 190,
      lifeMin: 0.4,
      lifeMax: 0.9,
    });
  }

  registerComboHit() {
    this.comboCounter += 1;
    this.comboResetTimer = 2.6;
    if (this.comboCounter > this.maxCombo) this.maxCombo = this.comboCounter;
  }

  render(ctx, cam, assets) {
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 24) % 2 === 0 && this.state !== 'dash' && this.state !== 'dead') {
      ctx.save();
      ctx.globalAlpha = 0.45;
    } else {
      ctx.save();
    }

    const cx = Math.round(this.centerX - cam.renderX);
    const fy = Math.round(this.footY - cam.renderY);

    let key = 'knight_idle';
    let bobY = 0;
    let tilt = 0;
    let squashX = 1;
    let squashY = 1;

    if (this.state === 'run') {
      const hasRun = assets.get('knight_run_0');
      if (hasRun) {
        const idx = Math.floor(this.animTime * 13) % 8;
        key = `knight_run_${idx}`;
      } else {
        bobY = Math.abs(Math.sin(this.animTime * 15)) * -3;
        tilt = 0.08 * this.facing;
      }
    } else if (this.state === 'attack' || this.state === 'plunge') {
      const slashKey = `knight_slash_${this.state === 'plunge' ? 3 : this.comboStep}`;
      key = assets.get(slashKey) ? slashKey : 'knight_idle';
      squashX = 1.07;
      squashY = 0.96;
      tilt = this.facing * (this.comboStep === 2 ? -0.1 : 0.12);
    } else if (this.state === 'jump' || this.state === 'fall') {
      key = assets.get('knight_jump') ? 'knight_jump' : 'knight_idle';
      squashX = 0.95;
      squashY = 1.06;
      tilt = this.facing * (this.vy < 0 ? -0.05 : 0.06);
    } else if (this.state === 'dash') {
      key = assets.get('knight_dash') ? 'knight_dash' : (assets.get('knight_run_2') ? 'knight_run_2' : 'knight_idle');
      squashX = 1.15;
      squashY = 0.88;
      tilt = this.facing * 0.22;
    } else if (this.state === 'guard') {
      key = assets.get('knight_guard') ? 'knight_guard' : 'knight_idle';
      squashX = 1.03;
      squashY = 0.96;
    } else if (this.state === 'idle') {
      if (assets.get('knight_idle_0')) {
        const idleSeq = [0, 1, 2, 3];
        const idx = idleSeq[Math.floor(this.animTime * 4) % idleSeq.length];
        key = `knight_idle_${idx}`;
      }
      bobY = 0;
    } else if (this.state === 'dead') {
      ctx.globalAlpha = 0.65;
      bobY = -14;
      tilt = -this.facing * 1.45;
    }

    const flipX = this.facing === -1;
    const img = this.hitFlash > 0
      ? assets.getFlash(key, flipX)
      : (flipX ? assets.getFlipped(key) : assets.get(key));

    if (img) {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const drawW = Math.round(iw * squashX);
      const drawH = Math.round(ih * squashY);

      ctx.translate(cx, fy + bobY);
      if (tilt !== 0) ctx.rotate(tilt);
      ctx.drawImage(img, Math.round(-drawW * 0.5), -drawH, drawW, drawH);
    } else {
      // Crisp fallback silhouette if image unavailable
      ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#94a3b8';
      ctx.fillRect(cx - 10, fy - 42 + bobY, 20, 42);
      ctx.fillStyle = '#4de8ff';
      ctx.fillRect(cx + (this.facing * 4) - 2, fy - 36 + bobY, 6, 3);
    }

    // Active Parry / Guard shield aura
    if (this.state === 'guard') {
      ctx.globalCompositeOperation = 'lighter';
      const isParryWin = this.parryWindow > 0;
      ctx.strokeStyle = isParryWin ? '#fde047' : '#38bdf8';
      ctx.lineWidth = isParryWin ? 3 : 2;
      ctx.beginPath();
      ctx.arc(cx + this.facing * 10, fy - 24, 20, -Math.PI * 0.42, Math.PI * 0.42, this.facing === -1);
      ctx.stroke();
    }

    ctx.restore();
  }
}
