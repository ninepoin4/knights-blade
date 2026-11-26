/**
 * BossMordred — "黑曜守望者 · 莫德雷德" (Mordred, The Obsidian Warden)
 * Two-phase dark-fantasy boss with dedicated animations across walk, cleaves,
 * shadow lunge, ground-pierce obsidian spears, aerial leap slam, abyssal roar,
 * retreat step counter, parry stagger, and defeated kneeling collapse.
 */
export class BossMordred {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.spawnX = x;
    this.spawnY = y;
    this.w = 38;
    this.h = 68;
    this.spriteH = 82;
    this.facing = -1;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;

    this.maxHp = 520;
    this.hp = 520;
    this.displayHp = 520;
    this.phase = 1;
    this.active = false;
    this.defeated = false;

    this.state = 'dormant'; // dormant | intro | idle | stalk | windup | attack | recover | phaseShift | dead
    this.moveType = 'wideCleave'; // wideCleave | doubleCleave | shadowLunge | obsidianSpears | leapSlam | crescentBarrage | retreatStep
    this.comboSubStep = 0;
    this.stateTimer = 0;
    this.cooldown = 1.0;
    this.animTime = 0;
    this.hitFlash = 0;
    this.attackDidHit = false;
    this.lastMove = '';
    this.deadTimer = 0;
    this.parriedStagger = false;
    this.recoverPose = '';
    this._assetsRef = null;
  }

  reset() {
    this.x = this.spawnX;
    this.y = this.spawnY;
    this.vx = 0;
    this.vy = 0;
    this.facing = -1;
    this.hp = this.maxHp;
    this.displayHp = this.maxHp;
    this.phase = 1;
    this.active = false;
    this.defeated = false;
    this.state = 'dormant';
    this.stateTimer = 0;
    this.cooldown = 0.9;
    this.hitFlash = 0;
    this.attackDidHit = false;
    this.deadTimer = 0;
    this.parriedStagger = false;
    this.recoverPose = '';
    this._assetsRef = null;
  }

  get centerX() { return this.x + this.w * 0.5; }
  get centerY() { return this.y + this.h * 0.5; }
  get footY() { return this.y + this.h; }

  startEncounter(audio, cam) {
    if (this.active || this.defeated) return;
    this.active = true;
    this.state = 'intro';
    this.stateTimer = 1.05;
    audio.play('bossRoar');
    cam.addTrauma(0.35);
  }

  getActiveAttackBox() {
    if (this.state !== 'attack' || this.attackDidHit) return null;
    if (this.moveType === 'obsidianSpears' || this.moveType === 'crescentBarrage' || this.moveType === 'retreatStep') return null;

    if (this.moveType === 'shadowLunge') {
      const lx = this.facing === 1 ? this.x - 4 : this.x - 26;
      return {
        x: lx,
        y: this.y + 12,
        w: this.w + 30,
        h: this.h - 14,
        damage: 22,
        parryable: true,
      };
    }

    if (this.moveType === 'leapSlam') {
      if (!this.onGround) return null;
      return {
        x: this.x - 32,
        y: this.y + 18,
        w: this.w + 64,
        h: this.h - 16,
        damage: 24,
        parryable: false,
      };
    }

    const reach = this.moveType === 'doubleCleave' && this.comboSubStep === 2 ? 82 : 74;
    const bx = this.facing === 1 ? this.x + this.w - 8 : this.x - reach + 8;
    return {
      x: bx,
      y: this.y - 6,
      w: reach,
      h: this.h + 6,
      damage: this.phase === 2 ? 24 : 20,
      parryable: true,
    };
  }

  update(dt, player, level, particles, projectiles, audio, cam) {
    this.animTime += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.displayHp > this.hp) {
      this.displayHp = Math.max(this.hp, this.displayHp - dt * 110);
    }

    if (this.state === 'dead') {
      this.deadTimer += dt;
      if (this.deadTimer < 1.6 && Math.random() < 0.45) {
        particles.burst(
          this.x + Math.random() * this.w,
          this.y + Math.random() * this.h,
          2,
          { color: ['#e11d48', '#a855f7', '#fbbf24'], speedMin: 20, speedMax: 90, gravity: -30 }
        );
      }
      return;
    }

    if (!this.active || this.state === 'dormant') {
      this._applyPhysics(dt, level);
      return;
    }

    if (this.state === 'intro') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.state = 'stalk';
        this.cooldown = 0.55;
      }
      this._applyPhysics(dt, level);
      return;
    }

    if (this.state === 'phaseShift') {
      this.stateTimer -= dt;
      this.vx = 0;
      if (Math.random() < 0.55) {
        particles.burst(this.centerX, this.centerY, 3, {
          color: ['#a855f7', '#e11d48', '#ffffff'],
          speedMin: 60,
          speedMax: 190,
        });
      }
      if (this.stateTimer <= 0) {
        this.state = 'stalk';
        this.cooldown = 0.42;
      }
      this._applyPhysics(dt, level);
      return;
    }

    const dx = player.centerX - this.centerX;
    const dist = Math.abs(dx);

    if (this.state === 'windup') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.05, dt);
      if (this.stateTimer <= 0) {
        this._executeMove(player, particles, projectiles, audio, cam);
      }
      this._applyPhysics(dt, level);
      return;
    }

    if (this.state === 'attack') {
      this.stateTimer -= dt;
      if (this.moveType === 'leapSlam') {
        const wasGround = this.onGround;
        this._applyPhysics(dt, level);
        if (!wasGround && this.onGround) {
          audio.play('bossSlam');
          cam.addTrauma(0.45);
          particles.ring(this.centerX, this.footY - 4, 68, '#a855f7', 0.35, 3);
          particles.burst(this.centerX, this.footY - 6, 22, {
            color: ['#e11d48', '#c084fc', '#ffffff'],
            speedMin: 60,
            speedMax: 215,
            angleMin: -Math.PI,
            angleMax: 0,
          });
          projectiles.spawnShockwave(this.centerX - 18, this.footY, -1, 250, 18);
          projectiles.spawnShockwave(this.centerX + 18, this.footY, 1, 250, 18);
          this.state = 'recover';
          this.parriedStagger = false;
          this.recoverPose = 'slam';
          this.stateTimer = 0.68;
          this.vx = 0;
        }
        return;
      }

      if (this.moveType === 'shadowLunge' || this.moveType === 'retreatStep') {
        if (Math.random() < 0.72) {
          const ghostKey = this.moveType === 'retreatStep' ? 'boss_lunge_windup' : 'boss_lunge';
          const flipX = this.facing === 1;
          const assetsRef = this._assetsRef;
          particles.afterimage((ctx, c, ax, ay) => {
            const gImg = assetsRef && (flipX ? assetsRef.getFlipped(ghostKey) : assetsRef.get(ghostKey));
            if (gImg) {
              ctx.save();
              ctx.globalAlpha *= 0.6;
              ctx.drawImage(gImg, Math.round(ax - c.renderX - gImg.width * 0.5), Math.round(ay - c.renderY - gImg.height));
              ctx.restore();
            } else {
              ctx.fillStyle = 'rgba(168, 85, 247, 0.45)';
              ctx.fillRect(Math.round(ax - c.renderX - 18), Math.round(ay - c.renderY - 54), 36, 54);
            }
          }, this.centerX, this.footY, 0.18);
        }
      } else {
        this.vx *= Math.pow(0.08, dt);
      }

      if (this.stateTimer <= 0) {
        if (this.moveType === 'doubleCleave' && this.comboSubStep === 1) {
          this.comboSubStep = 2;
          this.facing = player.centerX >= this.centerX ? 1 : -1;
          this.state = 'windup';
          this.stateTimer = 0.28;
        } else if (this.moveType === 'retreatStep') {
          this.facing = player.centerX >= this.centerX ? 1 : -1;
          this.moveType = this.phase === 2 ? 'crescentBarrage' : 'shadowLunge';
          this.lastMove = this.moveType;
          this.state = 'windup';
          this.stateTimer = 0.34;
          audio.play('guardBlock');
        } else {
          this.state = 'recover';
          this.parriedStagger = false;
          this.recoverPose = this.moveType === 'obsidianSpears' ? 'slam' : '';
          this.stateTimer = this.phase === 2 ? 0.5 : 0.68;
          this.cooldown = this.phase === 2 ? 0.52 : 0.82;
        }
      }
      this._applyPhysics(dt, level);
      return;
    }

    if (this.state === 'recover') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.05, dt);
      if (this.stateTimer <= 0) {
        this.parriedStagger = false;
        this.recoverPose = '';
        this.state = 'stalk';
      }
      this._applyPhysics(dt, level);
      return;
    }

    // Stalk & Pattern Selection
    this.facing = dx >= 0 ? 1 : -1;
    const stalkSpeed = this.phase === 2 ? 84 : 64;
    if (dist > 64) this.vx = this.facing * stalkSpeed;
    else this.vx = 0;

    if (this.cooldown <= 0 && player.state !== 'dead') {
      this._chooseNextMove(dist, audio);
    }

    this._applyPhysics(dt, level);
  }

  _chooseNextMove(dist, audio) {
    const pool = [];
    if (dist < 105) {
      pool.push(this.phase === 2 ? 'doubleCleave' : 'wideCleave');
      pool.push('obsidianSpears', 'retreatStep');
      if (this.phase === 2) pool.push('leapSlam');
    } else if (dist < 250) {
      pool.push('shadowLunge', 'obsidianSpears');
      if (this.phase === 2) pool.push('leapSlam', 'crescentBarrage', 'retreatStep');
    } else {
      pool.push('shadowLunge', 'obsidianSpears');
      if (this.phase === 2) pool.push('crescentBarrage', 'leapSlam');
    }

    const filtered = pool.filter((m) => m !== this.lastMove);
    const choices = filtered.length ? filtered : pool;
    const picked = choices[Math.floor(Math.random() * choices.length)];
    this.lastMove = picked;
    this.moveType = picked;
    this.comboSubStep = 1;
    this.state = 'windup';
    audio.play('guardBlock');

    if (picked === 'wideCleave' || picked === 'doubleCleave') this.stateTimer = 0.48;
    else if (picked === 'shadowLunge') this.stateTimer = 0.5;
    else if (picked === 'obsidianSpears') this.stateTimer = 0.56;
    else if (picked === 'leapSlam') this.stateTimer = 0.44;
    else if (picked === 'crescentBarrage') this.stateTimer = 0.52;
    else if (picked === 'retreatStep') this.stateTimer = 0.24;
  }

  _executeMove(player, particles, projectiles, audio, cam) {
    this.state = 'attack';
    this.attackDidHit = false;

    if (this.moveType === 'wideCleave' || this.moveType === 'doubleCleave') {
      const isSecond = this.moveType === 'doubleCleave' && this.comboSubStep === 2;
      this.stateTimer = 0.24;
      this.vx = this.facing * (isSecond ? 220 : 170);
      audio.play(isSecond ? 'slash2' : 'slash3');
      particles.slashArc(
        this.centerX + this.facing * 20,
        this.centerY - (isSecond ? -4 : 4),
        this.facing,
        isSecond ? 70 : 62,
        isSecond ? -0.45 : -1.25,
        isSecond ? 0.55 : 1.05,
        isSecond ? '#c084fc' : '#e11d48',
        0.22,
        isSecond ? 10 : 9
      );
      cam.addTrauma(0.2);
    } else if (this.moveType === 'shadowLunge') {
      this.stateTimer = 0.34;
      this.vx = this.facing * 425;
      audio.play('dash');
      particles.burst(this.centerX, this.centerY, 16, {
        color: ['#a855f7', '#e11d48', '#ffffff'],
        speedMin: 45,
        speedMax: 165,
      });
    } else if (this.moveType === 'retreatStep') {
      this.stateTimer = 0.26;
      this.vx = -this.facing * 320;
      audio.play('dash');
      particles.burst(this.centerX, this.footY - 8, 12, {
        color: ['#7e22ce', '#c084fc'],
        speedMin: 35,
        speedMax: 120,
      });
    } else if (this.moveType === 'obsidianSpears') {
      this.stateTimer = 0.34;
      audio.play('bossSlam');
      cam.addTrauma(0.28);
      particles.ring(this.centerX + this.facing * 18, this.footY - 4, 48, '#e11d48', 0.28, 2.5);
      particles.burst(this.centerX + this.facing * 18, this.footY - 4, 14, {
        color: ['#e11d48', '#c084fc', '#f8fafc'],
        speedMin: 40,
        speedMax: 160,
        angleMin: -Math.PI,
        angleMax: 0,
      });
      const count = this.phase === 2 ? 4 : 3;
      const base = player.centerX;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) * 0.5) * 76 + (Math.random() * 24 - 12);
        const sx = Math.max(5580, Math.min(6680, base + offset));
        projectiles.spawnObsidianSpike(sx, 448, 0.65 + i * 0.1, 20);
      }
    } else if (this.moveType === 'leapSlam') {
      this.stateTimer = 1.4;
      this.onGround = false;
      this.vy = -430;
      const dx = player.centerX - this.centerX;
      this.vx = Math.max(-250, Math.min(250, dx * 1.15));
      audio.play('jump');
    } else if (this.moveType === 'crescentBarrage') {
      this.stateTimer = 0.38;
      audio.play('runeWave');
      projectiles.spawnBossCrescent(this.centerX + this.facing * 20, this.footY - 22, this.facing, 235, 18);
      setTimeout(() => {
        if (!this.defeated && this.active) {
          audio.play('slash2');
          projectiles.spawnBossCrescent(this.centerX + this.facing * 20, this.footY - 54, this.facing, 255, 18);
        }
      }, 250);
    }
  }

  _applyPhysics(dt, level) {
    this.vy = Math.min(540, this.vy + 940 * dt);
    this.x += this.vx * dt;
    level.resolveHorizontal(this);
    this.onGround = false;
    this.y += this.vy * dt;
    level.resolveVertical(this, false);
  }

  takeDamage(amount, heavy, particles, audio, cam) {
    if (!this.active || this.defeated || this.state === 'phaseShift') return false;
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 0.12;
    audio.play('hitArmor');
    particles.burst(this.centerX, this.centerY, 12, {
      color: ['#e11d48', '#c084fc', '#ffffff'],
      speedMin: 50,
      speedMax: 165,
    });
    particles.floatingText(this.centerX, this.y - 8, amount, heavy ? '#fde047' : '#f8fafc', heavy ? 1.15 : 1.0);
    cam.addTrauma(heavy ? 0.24 : 0.14);

    if (this.hp <= 0) {
      this.defeated = true;
      this.state = 'dead';
      this.deadTimer = 0;
      this.vx = 0;
      audio.play('bossRoar');
      cam.addTrauma(0.65);
      particles.ring(this.centerX, this.centerY, 88, '#fbbf24', 0.55, 4);
      return true;
    }

    if (this.phase === 1 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.state = 'phaseShift';
      this.stateTimer = 0.95;
      this.vx = 0;
      audio.play('bossRoar');
      cam.addTrauma(0.45);
      particles.ring(this.centerX, this.centerY, 72, '#a855f7', 0.45, 3.5);
      particles.floatingText(this.centerX, this.y - 16, 'ABYSSAL AWAKENING', '#c084fc', 1.1);
    }
    return true;
  }

  onParried(particles) {
    this.state = 'recover';
    this.parriedStagger = true;
    this.recoverPose = '';
    this.stateTimer = 1.05;
    this.vx = -this.facing * 95;
    particles.floatingText(this.centerX, this.y - 18, 'PARRIED!', '#fde047', 1.15);
  }

  _pickSpriteKey(assets) {
    const has = (k) => Boolean(assets.get(k));
    if (this.state === 'dead') {
      return has('boss_kneel') ? 'boss_kneel' : 'boss_idle_0';
    }
    if (this.state === 'intro' || this.state === 'phaseShift') {
      return has('boss_roar') ? 'boss_roar' : 'boss_idle_0';
    }
    if (this.state === 'recover') {
      if (this.parriedStagger && has('boss_stagger')) return 'boss_stagger';
      if (this.recoverPose === 'slam' && this.stateTimer > 0.34 && has('boss_slam')) return 'boss_slam';
    }
    if (this.state === 'windup') {
      if ((this.moveType === 'shadowLunge' || this.moveType === 'retreatStep') && has('boss_lunge_windup')) {
        return 'boss_lunge_windup';
      }
      if ((this.moveType === 'obsidianSpears' || this.moveType === 'leapSlam') && has('boss_slam_windup')) {
        return 'boss_slam_windup';
      }
      return has('boss_windup') ? 'boss_windup' : 'boss_idle_0';
    }
    if (this.state === 'attack') {
      if (this.moveType === 'shadowLunge' && has('boss_lunge')) return 'boss_lunge';
      if (this.moveType === 'retreatStep' && has('boss_lunge_windup')) return 'boss_lunge_windup';
      if (this.moveType === 'obsidianSpears' && has('boss_slam')) return 'boss_slam';
      if (this.moveType === 'leapSlam' && !this.onGround && has('boss_leap')) return 'boss_leap';
      if (this.moveType === 'doubleCleave' && this.comboSubStep === 2 && has('boss_cleave2')) {
        return 'boss_cleave2';
      }
      if (this.moveType === 'crescentBarrage' && has('boss_cleave2')) return 'boss_cleave2';
      return has('boss_attack') ? 'boss_attack' : 'boss_idle_0';
    }
    if (this.state === 'stalk' && Math.abs(this.vx) > 8 && has('boss_walk_0')) {
      const idx = Math.floor(this.animTime * 8) % 6;
      return has(`boss_walk_${idx}`) ? `boss_walk_${idx}` : 'boss_walk_0';
    }
    if (has('boss_idle_1')) {
      const idx = Math.floor(this.animTime * 5.5) % 4;
      return has(`boss_idle_${idx}`) ? `boss_idle_${idx}` : 'boss_idle_0';
    }
    return 'boss_idle_0';
  }

  render(ctx, cam, assets) {
    this._assetsRef = assets;
    if (this.state === 'dead' && this.deadTimer > 1.7) return;
    ctx.save();
    if (this.state === 'dead') {
      ctx.globalAlpha = Math.max(0, 1 - this.deadTimer / 1.7);
    }

    const cx = Math.round(this.centerX - cam.renderX);
    const fy = Math.round(this.footY - cam.renderY);

    // Phase 2 abyssal aura
    if (this.phase === 2 && this.state !== 'dead') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const r = 38 + Math.sin(this.animTime * 9) * 6;
      const g = ctx.createRadialGradient(cx, fy - 34, 4, cx, fy - 34, r);
      g.addColorStop(0, 'rgba(168, 85, 247, 0.38)');
      g.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, fy - 34, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const key = this._pickSpriteKey(assets);
    let tilt = 0;
    let sx = 1;
    let sy = 1;
    if (this.state === 'windup' && key === 'boss_windup') tilt = -this.facing * 0.08;
    else if (this.state === 'attack' && (key === 'boss_attack' || key === 'boss_cleave2')) {
      sx = 1.06;
      sy = 0.97;
    }

    // Canonical boss sprites face LEFT; flipX when facing RIGHT
    const flipX = this.facing === 1;
    const img = this.hitFlash > 0
      ? assets.getFlash(key, flipX)
      : (flipX ? assets.getFlipped(key) : assets.get(key));

    if (img) {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const dw = Math.round(iw * sx);
      const dh = Math.round(ih * sy);
      ctx.translate(cx, fy);
      if (tilt !== 0) ctx.rotate(tilt);
      ctx.drawImage(img, Math.round(-dw * 0.5), -dh, dw, dh);
    } else {
      ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#1e1b4b';
      ctx.fillRect(cx - 19, fy - 68, 38, 68);
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(cx + this.facing * 8 - 3, fy - 58, 6, 4);
    }

    // Telegraph crimson eye flash (only when winding up)
    if (this.state === 'windup') {
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.65 + 0.35 * Math.sin(this.animTime * 32);
      ctx.fillStyle = `rgba(244, 63, 94, ${pulse})`;
      ctx.beginPath();
      ctx.arc(cx + this.facing * 8, fy - 58, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
