/**
 * ParticleSystem — Sparks, dust puffs, slash crescent trails, dash afterimages,
 * shockwave rings, ambient embers, and floating combat numbers.
 */
export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.afterimages = [];
    this.slashArcs = [];
    this.texts = [];
    this.embers = [];
  }

  initAmbient(worldW, worldH) {
    this.embers = [];
    for (let i = 0; i < 120; i++) {
      const x = Math.random() * worldW;
      const inCrimson = x > 3600;
      this.embers.push({
        x,
        y: Math.random() * worldH,
        vx: -8 - Math.random() * 14,
        vy: inCrimson ? (-10 - Math.random() * 16) : (-4 - Math.random() * 10),
        size: Math.random() < 0.72 ? 1 : 2,
        alpha: 0.22 + Math.random() * 0.48,
        phase: Math.random() * Math.PI * 2,
        color: inCrimson
          ? (Math.random() < 0.6 ? '#fb7185' : '#c084fc')
          : (Math.random() < 0.68 ? '#93c5fd' : '#fcd34d'),
      });
    }
  }

  burst(x, y, count, opts = {}) {
    const {
      color = '#4de8ff',
      speedMin = 30,
      speedMax = 140,
      angleMin = 0,
      angleMax = Math.PI * 2,
      lifeMin = 0.18,
      lifeMax = 0.45,
      size = 2,
      gravity = 260,
      glow = true,
    } = opts;

    for (let i = 0; i < count; i++) {
      const a = angleMin + Math.random() * (angleMax - angleMin);
      const sp = speedMin + Math.random() * (speedMax - speedMin);
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        size: typeof size === 'function' ? size() : size,
        color: Array.isArray(color) ? color[i % color.length] : color,
        gravity,
        glow,
      });
    }
  }

  dust(x, y, dir = 0, count = 6) {
    for (let i = 0; i < count; i++) {
      const life = 0.2 + Math.random() * 0.22;
      this.particles.push({
        x: x + (Math.random() * 12 - 6),
        y: y - Math.random() * 4,
        vx: dir * (15 + Math.random() * 25) + (Math.random() * 24 - 12),
        vy: -10 - Math.random() * 24,
        life,
        maxLife: life,
        size: Math.random() < 0.5 ? 2 : 3,
        color: '#9aa7c2',
        gravity: 25,
        glow: false,
      });
    }
  }

  ring(x, y, maxR = 36, color = '#fbbf24', life = 0.28, lineWidth = 2.5) {
    this.rings.push({ x, y, r: 4, maxR, color, life, maxLife: life, lineWidth });
  }

  slashArc(x, y, dir, radius, startA, endA, color = '#5cf2ff', life = 0.16, thickness = 6) {
    this.slashArcs.push({
      x,
      y,
      dir,
      radius,
      startA,
      endA,
      color,
      life,
      maxLife: life,
      thickness,
    });
  }

  afterimage(drawFn, x, y, life = 0.2, tint = 'rgba(77, 232, 255, 0.45)') {
    this.afterimages.push({ drawFn, x, y, life, maxLife: life, tint });
  }

  floatingText(x, y, text, color = '#f8fafc', scale = 1) {
    this.texts.push({
      x: x + (Math.random() * 8 - 4),
      y,
      vy: -34,
      text: String(text),
      color,
      scale,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  update(dt, worldW, worldH) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      r.r = 4 + (r.maxR - 4) * (1 - Math.pow(1 - t, 3));
    }

    for (let i = this.slashArcs.length - 1; i >= 0; i--) {
      this.slashArcs[i].life -= dt;
      if (this.slashArcs[i].life <= 0) this.slashArcs.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      t.y += t.vy * dt;
      t.vy *= 0.94;
    }

    for (const e of this.embers) {
      e.phase += dt * 2.2;
      e.x += (e.vx + Math.sin(e.phase) * 6) * dt;
      e.y += e.vy * dt;
      if (e.x < 0) e.x += worldW;
      if (e.y < 0) e.y += worldH;
    }
  }

  renderAmbient(ctx, cam) {
    for (const e of this.embers) {
      const sx = Math.round(e.x - cam.renderX);
      const sy = Math.round(e.y - cam.renderY);
      if (sx < -4 || sx > cam.viewW + 4 || sy < -4 || sy > cam.viewH + 4) continue;
      ctx.globalAlpha = e.alpha * (0.65 + 0.35 * Math.sin(e.phase));
      ctx.fillStyle = e.color;
      ctx.fillRect(sx, sy, e.size, e.size);
    }
    ctx.globalAlpha = 1;
  }

  renderAfterimages(ctx, cam) {
    for (const a of this.afterimages) {
      const ratio = a.life / a.maxLife;
      ctx.save();
      ctx.globalAlpha = ratio * 0.45;
      a.drawFn(ctx, cam, a.x, a.y);
      ctx.restore();
    }
  }

  renderForeground(ctx, cam) {
    const cx = cam.renderX;
    const cy = cam.renderY;

    // Slash crescents
    for (const s of this.slashArcs) {
      const t = s.life / s.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, t * 1.25);
      ctx.translate(Math.round(s.x - cx), Math.round(s.y - cy));
      ctx.scale(s.dir, 1);

      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.thickness * t;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius, s.startA, s.endA);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1, s.thickness * 0.38 * t);
      ctx.beginPath();
      ctx.arc(0, 0, s.radius + 1, s.startA + 0.15, s.endA - 0.1);
      ctx.stroke();
      ctx.restore();
    }

    // Shockwave rings
    for (const r of this.rings) {
      const t = r.life / r.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = t;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1, r.lineWidth * t);
      ctx.beginPath();
      ctx.arc(Math.round(r.x - cx), Math.round(r.y - cy), Math.round(r.r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      ctx.save();
      if (p.glow) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, t * 1.2);
      ctx.fillStyle = p.color;
      const sz = Math.max(1, Math.round(p.size * (0.4 + 0.6 * t)));
      ctx.fillRect(Math.round(p.x - cx - sz * 0.5), Math.round(p.y - cy - sz * 0.5), sz, sz);
      ctx.restore();
    }

    // Floating numbers
    for (const t of this.texts) {
      const alpha = Math.min(1, (t.life / t.maxLife) * 1.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${Math.round(10 * t.scale)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      const px = Math.round(t.x - cx);
      const py = Math.round(t.y - cy);
      ctx.fillStyle = '#070910';
      ctx.fillText(t.text, px + 1, py + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, px, py);
      ctx.restore();
    }
  }
}
