/**
 * Projectiles — Player Rune Waves, Enemy Crossbow Bolts (parry-reflectable!),
 * Boss Crescent Waves, Ground Shockwaves, and Boss Obsidian Spike Eruptions.
 */
export class ProjectileManager {
  constructor() {
    this.items = [];
    this.spikes = [];
  }

  clear() {
    this.items = [];
    this.spikes = [];
  }

  spawnRuneWave(x, y, dir, damage = 28) {
    this.items.push({
      kind: 'runeWave',
      team: 'player',
      x,
      y,
      vx: dir * 340,
      vy: 0,
      w: 22,
      h: 36,
      dir,
      damage,
      pierce: true,
      hitIds: new Set(),
      life: 1.35,
      maxLife: 1.35,
      color: '#4de8ff',
    });
  }

  spawnBolt(x, y, vx, vy, damage = 14) {
    this.items.push({
      kind: 'bolt',
      team: 'enemy',
      x,
      y,
      vx,
      vy,
      w: 14,
      h: 5,
      dir: vx >= 0 ? 1 : -1,
      damage,
      pierce: false,
      parryable: true,
      hitIds: new Set(),
      life: 2.2,
      maxLife: 2.2,
      color: '#ff5277',
    });
  }

  spawnBossCrescent(x, y, dir, speed = 235, damage = 18) {
    this.items.push({
      kind: 'bossCrescent',
      team: 'enemy',
      x,
      y,
      vx: dir * speed,
      vy: 0,
      w: 20,
      h: 42,
      dir,
      damage,
      pierce: true,
      parryable: true,
      hitIds: new Set(),
      life: 2.4,
      maxLife: 2.4,
      color: '#e11d48',
    });
  }

  spawnShockwave(x, y, dir, speed = 250, damage = 16) {
    this.items.push({
      kind: 'shockwave',
      team: 'enemy',
      x,
      y,
      vx: dir * speed,
      vy: 0,
      w: 20,
      h: 20,
      dir,
      damage,
      pierce: true,
      parryable: false,
      hitIds: new Set(),
      life: 1.8,
      maxLife: 1.8,
      color: '#a855f7',
    });
  }

  spawnObsidianSpike(x, groundY, delay = 0.65, damage = 20) {
    this.spikes.push({
      x,
      groundY,
      w: 22,
      h: 54,
      timer: delay,
      activeTimer: 0.35,
      phase: 'warn', // 'warn' -> 'erupt' -> 'done'
      damage,
      hitPlayer: false,
    });
  }

  update(dt, level, particles, audio) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (Math.random() < 0.65) {
        particles.burst(p.x, p.y, 1, {
          color: p.color,
          speedMin: 8,
          speedMax: 28,
          lifeMin: 0.1,
          lifeMax: 0.22,
          size: 2,
          gravity: 0,
        });
      }

      if (p.kind !== 'shockwave' && level.isSolidAt(p.x, p.y)) {
        particles.burst(p.x, p.y, 8, {
          color: p.color,
          speedMin: 30,
          speedMax: 95,
          lifeMin: 0.15,
          lifeMax: 0.3,
        });
        this.items.splice(i, 1);
      }
    }

    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      if (s.phase === 'warn') {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.phase = 'erupt';
          audio.play('bossSlam');
          particles.burst(s.x, s.groundY - 10, 12, {
            color: ['#c084fc', '#f43f5e', '#1e1b4b'],
            speedMin: 40,
            speedMax: 150,
            angleMin: -Math.PI,
            angleMax: 0,
            lifeMin: 0.2,
            lifeMax: 0.45,
          });
        }
      } else if (s.phase === 'erupt') {
        s.activeTimer -= dt;
        if (s.activeTimer <= 0) {
          this.spikes.splice(i, 1);
        }
      }
    }
  }

  render(ctx, cam) {
    const cx = cam.renderX;
    const cy = cam.renderY;

    // Ground warning & erupting obsidian spikes
    for (const s of this.spikes) {
      const sx = Math.round(s.x - cx);
      const sy = Math.round(s.groundY - cy);
      if (s.phase === 'warn') {
        const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.025);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(244, 63, 94, ${0.45 * pulse})`;
        ctx.fillRect(sx - 11, sy - 4, 22, 4);
        ctx.strokeStyle = `rgba(192, 132, 252, ${0.8 * pulse})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx - 9, sy);
        ctx.lineTo(sx, sy - 14 * pulse);
        ctx.lineTo(sx + 9, sy);
        ctx.stroke();
        ctx.restore();
      } else {
        const progress = Math.min(1, (0.35 - s.activeTimer) / 0.09);
        const curH = Math.round(s.h * progress * Math.min(1, s.activeTimer * 5));
        ctx.save();
        ctx.fillStyle = '#18142b';
        ctx.strokeStyle = '#e11d48';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx - 10, sy);
        ctx.lineTo(sx - 2, sy - curH);
        ctx.lineTo(sx + 2, sy - curH * 0.92);
        ctx.lineTo(sx + 10, sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#c084fc';
        ctx.fillRect(sx - 1, sy - Math.max(4, curH - 6), 2, Math.max(2, curH * 0.5));
        ctx.restore();
      }
    }

    // Projectiles
    for (const p of this.items) {
      const sx = Math.round(p.x - cx);
      const sy = Math.round(p.y - cy);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (p.kind === 'runeWave' || p.kind === 'bossCrescent') {
        ctx.translate(sx, sy);
        ctx.scale(p.dir, 1);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-8, 0, p.h * 0.52, -Math.PI * 0.42, Math.PI * 0.42);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-6, 0, p.h * 0.5, -Math.PI * 0.34, Math.PI * 0.34);
        ctx.stroke();
      } else if (p.kind === 'bolt') {
        ctx.translate(sx, sy);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-7, -1, 14, 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(-9, -2, 8, 4);
      } else if (p.kind === 'shockwave') {
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        ctx.moveTo(sx - 10, sy);
        ctx.lineTo(sx, sy - 20);
        ctx.lineTo(sx + 10, sy);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f5d0fe';
        ctx.fillRect(sx - 2, sy - 14, 4, 14);
      }
      ctx.restore();
    }
  }
}
