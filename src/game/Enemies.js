/**
 * Enemies — 4 distinct archetypes with telegraphed attacks, stagger reactions,
 * shield guard mechanics (Obsidian Halberdier), and parry-counter windows.
 */
export class Enemy {
  constructor(type, x, y, patrolMinX, patrolMaxX) {
    this.id = `${type}_${Math.round(x)}_${Math.round(y)}`;
    this.type = type; // 'skeleton' | 'crossbowman' | 'gargoyle' | 'halberdier'
    this.x = x;
    this.y = y;
    this.spawnX = x;
    this.spawnY = y;
    this.patrolMinX = patrolMinX ?? x - 90;
    this.patrolMaxX = patrolMaxX ?? x + 90;

    this.facing = -1;
    this.vx = 0;
    this.vy = 0;
    this.onGround = false;
    this.animTime = Math.random() * 4;
    this.state = 'patrol'; // patrol | chase | windup | attack | recover | hurt | dead
    this.stateTimer = 0;
    this.cooldown = 0.6;
    this.hitFlash = 0;
    this.attackDidHit = false;
    this.deadTimer = 0;

    if (type === 'skeleton') {
      this.name = '骷髅剑兵';
      this.w = 22; this.h = 42; this.spriteH = 48;
      this.maxHp = 50; this.damage = 14; this.speed = 68;
      this.detectRange = 230; this.attackRange = 42;
      this.soulsReward = 35;
    } else if (type === 'crossbowman') {
      this.name = '灰烬弩手';
      this.w = 22; this.h = 44; this.spriteH = 50;
      this.maxHp = 40; this.damage = 14; this.speed = 48;
      this.detectRange = 330; this.attackRange = 280;
      this.soulsReward = 45;
    } else if (type === 'gargoyle') {
      this.name = '幽影石像鬼';
      this.w = 28; this.h = 34; this.spriteH = 46;
      this.maxHp = 45; this.damage = 16; this.speed = 98;
      this.detectRange = 280; this.attackRange = 54;
      this.soulsReward = 55;
      this.hoverY = y;
    } else {
      // halberdier
      this.name = '黑曜重甲卫士';
      this.w = 32; this.h = 56; this.spriteH = 66;
      this.maxHp = 120; this.damage = 22; this.speed = 46;
      this.detectRange = 260; this.attackRange = 64;
      this.soulsReward = 110;
      this.shieldUp = true;
    }
    this.hp = this.maxHp;
  }

  get centerX() { return this.x + this.w * 0.5; }
  get centerY() { return this.y + this.h * 0.5; }
  get footY() { return this.y + this.h; }

  getActiveAttackBox() {
    if (this.state !== 'attack' || this.attackDidHit) return null;
    if (this.type === 'crossbowman') return null; // Fires projectile instead
    const reach = this.type === 'halberdier' ? 56 : this.type === 'gargoyle' ? 32 : 38;
    const bx = this.facing === 1 ? this.x + this.w - 4 : this.x - reach + 4;
    return {
      x: bx,
      y: this.y + 4,
      w: reach,
      h: this.h - 6,
      damage: this.damage,
      parryable: true,
    };
  }

  update(dt, player, level, particles, projectiles, audio) {
    this.animTime += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.state === 'dead') {
      this.deadTimer += dt;
      return;
    }

    const dx = player.centerX - this.centerX;
    const dy = player.centerY - this.centerY;
    const dist = Math.hypot(dx, dy);

    if (this.state === 'hurt') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.05, dt);
      if (this.stateTimer <= 0) {
        this.state = 'chase';
        if (this.type === 'halberdier') this.shieldUp = true;
      }
      this._applyPhysics(dt, level);
      return;
    }

    if (this.state === 'windup') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.04, dt);
      if (this.stateTimer <= 0) {
        this.state = 'attack';
        this.attackDidHit = false;
        if (this.type === 'crossbowman') {
          this.stateTimer = 0.25;
          const aimX = player.centerX - this.centerX;
          const aimY = (player.centerY - 4) - (this.centerY - 4);
          const len = Math.max(1, Math.hypot(aimX, aimY));
          const speed = 285;
          projectiles.spawnBolt(
            this.centerX + this.facing * 14,
            this.centerY - 6,
            (aimX / len) * speed,
            (aimY / len) * speed * 0.35,
            this.damage
          );
          audio.play('crossbowShot');
        } else if (this.type === 'gargoyle') {
          this.stateTimer = 0.24;
          this.vx = this.facing * 240;
          this.vy = Math.max(-60, Math.min(140, dy * 2.2));
        } else if (this.type === 'halberdier') {
          this.shieldUp = false;
          this.stateTimer = 0.24;
          this.vx = this.facing * 125;
          audio.play('slash3');
        } else {
          this.stateTimer = 0.2;
          this.vx = this.facing * 110;
          audio.play('slash1');
        }
      }
      this._applyPhysics(dt, level);
      return;
    }

    if (this.state === 'attack') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.15, dt);
      if (this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer = this.type === 'halberdier' ? 0.65 : 0.45;
        this.cooldown = this.type === 'crossbowman' ? 1.45 : 0.9;
      }
      this._applyPhysics(dt, level);
      return;
    }

    if (this.state === 'recover') {
      this.stateTimer -= dt;
      this.vx *= Math.pow(0.05, dt);
      if (this.stateTimer <= 0) {
        this.state = 'chase';
        if (this.type === 'halberdier') this.shieldUp = true;
      }
      this._applyPhysics(dt, level);
      return;
    }

    // Patrol / Chase AI
    if (dist < this.detectRange && Math.abs(dy) < 150 && player.state !== 'dead') {
      this.state = 'chase';
      this.facing = dx >= 0 ? 1 : -1;

      if (this.type === 'crossbowman') {
        if (Math.abs(dx) < 105) {
          this.vx = -this.facing * this.speed * 0.85;
        } else if (Math.abs(dx) > this.attackRange) {
          this.vx = this.facing * this.speed;
        } else {
          this.vx = 0;
        }
        if (this.cooldown <= 0 && Math.abs(dx) <= this.attackRange && Math.abs(dy) < 85) {
          this.state = 'windup';
          this.stateTimer = 0.56;
        }
      } else if (this.type === 'gargoyle') {
        const targetY = player.y - 8;
        this.vx = this.facing * this.speed;
        this.vy = Math.max(-80, Math.min(80, (targetY - this.y) * 2.4));
        if (this.cooldown <= 0 && dist <= 72) {
          this.state = 'windup';
          this.stateTimer = 0.42;
        }
      } else {
        // Melee ground enemy
        const stopDist = this.attackRange - 8;
        if (Math.abs(dx) > stopDist) {
          // Check cliff before walking off
          const probeX = this.centerX + this.facing * (this.w * 0.6 + 8);
          if (level.hasGroundAhead(probeX, this.footY + 6)) {
            this.vx = this.facing * this.speed;
          } else {
            this.vx = 0;
          }
        } else {
          this.vx = 0;
        }
        if (this.cooldown <= 0 && Math.abs(dx) <= this.attackRange && Math.abs(dy) < 48) {
          this.state = 'windup';
          this.stateTimer = this.type === 'halberdier' ? 0.58 : 0.44;
        }
      }
    } else {
      this.state = 'patrol';
      if (this.type === 'gargoyle') {
        this.vy = Math.sin(this.animTime * 2.5) * 22 + (this.hoverY - this.y) * 1.5;
      }
      if (this.x <= this.patrolMinX) this.facing = 1;
      else if (this.x >= this.patrolMaxX) this.facing = -1;
      this.vx = this.facing * this.speed * 0.52;
    }

    this._applyPhysics(dt, level);
  }

  _applyPhysics(dt, level) {
    if (this.type !== 'gargoyle') {
      this.vy = Math.min(520, this.vy + 940 * dt);
    }
    this.x += this.vx * dt;
    level.resolveHorizontal(this);
    if (this.type !== 'gargoyle') {
      this.onGround = false;
      this.y += this.vy * dt;
      level.resolveVertical(this, false);
    } else {
      this.y += this.vy * dt;
      level.resolveVertical(this, false);
    }
  }

  takeDamage(amount, srcX, heavy, particles, audio, cam, bypassShield = false) {
    if (this.state === 'dead') return false;
    const hitFromRight = srcX > this.centerX;
    const fromFront = (hitFromRight && this.facing === 1) || (!hitFromRight && this.facing === -1);

    // Shielded Halberdier blocks frontal light strikes!
    if (this.type === 'halberdier' && this.shieldUp && fromFront && !heavy && !bypassShield) {
      audio.play('hitArmor');
      particles.burst(this.centerX + this.facing * 12, this.centerY - 4, 10, {
        color: ['#fbbf24', '#ffffff'],
        speedMin: 50,
        speedMax: 130,
      });
      particles.floatingText(this.centerX, this.y - 8, 'GUARDED', '#cbd5e1', 0.85);
      this.vx = (hitFromRight ? -1 : 1) * 40;
      return false;
    }

    if (this.type === 'halberdier' && heavy && fromFront && this.shieldUp) {
      this.shieldUp = false;
      particles.floatingText(this.centerX, this.y - 16, 'SHIELD BREAK!', '#fbbf24', 0.95);
    }

    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 0.14;
    audio.play(this.type === 'halberdier' ? 'hitArmor' : 'hitFlesh');
    particles.burst(this.centerX, this.centerY, 12, {
      color: this.type === 'skeleton' ? ['#e2e8f0', '#94a3b8'] : ['#c084fc', '#f43f5e', '#ffffff'],
      speedMin: 45,
      speedMax: 155,
    });
    particles.floatingText(this.centerX, this.y - 6, amount, heavy ? '#fde047' : '#ffffff', heavy ? 1.1 : 0.95);
    cam.addTrauma(heavy ? 0.24 : 0.14);

    if (this.hp <= 0) {
      this.state = 'dead';
      this.deadTimer = 0;
      particles.burst(this.centerX, this.centerY, 22, {
        color: ['#f43f5e', '#a855f7', '#cbd5e1'],
        speedMin: 40,
        speedMax: 170,
        lifeMin: 0.25,
        lifeMax: 0.65,
      });
      return true;
    }

    if (this.type !== 'halberdier' || heavy) {
      this.state = 'hurt';
      this.stateTimer = 0.22;
      this.vx = (hitFromRight ? -1 : 1) * (heavy ? 150 : 95);
    }
    return true;
  }

  onParried(particles) {
    this.state = 'hurt';
    this.stateTimer = 0.85;
    if (this.type === 'halberdier') this.shieldUp = false;
    this.vx = -this.facing * 120;
    particles.floatingText(this.centerX, this.y - 14, 'STAGGERED', '#fde047', 1.0);
  }

  render(ctx, cam, assets) {
    if (this.state === 'dead' && this.deadTimer > 0.35) return;
    ctx.save();
    if (this.state === 'dead') ctx.globalAlpha = Math.max(0, 1 - this.deadTimer / 0.35);

    const cx = Math.round(this.centerX - cam.renderX);
    const fy = Math.round(this.footY - cam.renderY);

    let bobY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let tilt = 0;

    let key = this.type;
    let hasSpriteAnim = false;

    if (this.state === 'windup' && assets.get(`${this.type}_windup`)) {
      key = `${this.type}_windup`;
      hasSpriteAnim = true;
    } else if (this.state === 'attack' && assets.get(`${this.type}_attack`)) {
      key = `${this.type}_attack`;
      hasSpriteAnim = true;
    } else if (assets.get(`${this.type}_walk_0`)) {
      hasSpriteAnim = true;
      const isMoving = this.type === 'gargoyle' || Math.abs(this.vx) > 6;
      if (isMoving) {
        const idx = Math.floor(this.animTime * (this.type === 'gargoyle' ? 11 : 9)) % 6;
        key = assets.get(`${this.type}_walk_${idx}`) ? `${this.type}_walk_${idx}` : `${this.type}_walk_0`;
      } else {
        key = `${this.type}_walk_0`;
      }
    }

    if (!hasSpriteAnim) {
      if (this.type === 'gargoyle') {
        bobY = Math.sin(this.animTime * 6.5) * 4;
        scaleY = 0.96 + Math.sin(this.animTime * 11) * 0.06;
      } else if (Math.abs(this.vx) > 8) {
        bobY = -Math.abs(Math.sin(this.animTime * 10)) * 2.5;
        tilt = this.facing * 0.05;
      } else {
        scaleY = 1 + Math.sin(this.animTime * 3) * 0.02;
      }
    } else if (this.type === 'gargoyle') {
      bobY = Math.sin(this.animTime * 5.2) * 3;
    }

    if (this.state === 'windup') {
      if (!hasSpriteAnim) tilt = -this.facing * 0.16;
      scaleX = 0.95;
      scaleY = 1.05;
    } else if (this.state === 'attack') {
      if (!hasSpriteAnim) tilt = this.facing * 0.2;
      scaleX = 1.08;
      scaleY = 0.95;
    }

    // Note: extracted enemy sprites face RIGHT canonically
    const flipX = this.facing === -1;
    const img = this.hitFlash > 0
      ? assets.getFlash(key, flipX)
      : (flipX ? assets.getFlipped(key) : assets.get(key));

    if (img) {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      const dw = Math.round(iw * scaleX);
      const dh = Math.round(ih * scaleY);
      ctx.translate(cx, fy + bobY);
      if (tilt !== 0) ctx.rotate(tilt);
      ctx.drawImage(img, Math.round(-dw * 0.5), -dh, dw, dh);
    } else {
      ctx.fillStyle = this.hitFlash > 0 ? '#ffffff' : '#64748b';
      ctx.fillRect(cx - this.w * 0.5, fy - this.h, this.w, this.h);
    }

    // Windup telegraph glint
    if (this.state === 'windup') {
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.6 + 0.4 * Math.sin(this.animTime * 28);
      ctx.fillStyle = `rgba(251, 113, 133, ${pulse})`;
      ctx.beginPath();
      ctx.arc(cx + this.facing * 8, fy - this.h + 10, 5, 0, Math.PI * 2);
      ctx.fill();
      if (this.type === 'crossbowman') {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx + this.facing * 12, fy - 26);
        ctx.lineTo(cx + this.facing * 190, fy - 26);
        ctx.stroke();
      }
    }

    // Enemy HP bar (only when damaged)
    if (this.hp < this.maxHp && this.state !== 'dead') {
      const bw = this.type === 'halberdier' ? 38 : 26;
      const bx = cx - bw * 0.5;
      const by = fy - this.spriteH - 8;
      ctx.fillStyle = 'rgba(7, 9, 16, 0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(bx, by, Math.round(bw * (this.hp / this.maxHp)), 3);
    }

    ctx.restore();
  }
}
