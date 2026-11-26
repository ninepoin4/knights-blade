/**
 * LevelRenderer — Multi-layer 16/32-bit dark-fantasy renderer:
 * - Seamless dual-horizon parallax panoramas (Moonlit Citadel -> Crimson Sanctuary)
 * - Zone-distinct midground gothic architecture (courtyard ruins, viaduct & bell tower, shrine, cloister, throne nave)
 * - Multi-variant chiseled masonry tiles, context-aware cliff bevels, strutted timber bridges, forged iron gates
 * - Pixel-art environment props & landmarks + near-camera foreground silhouette parallax
 */
import { TILE, COLS, ROWS, T_STONE, T_ONEWAY, T_SPIKE, T_GATE } from './SanctumLevel.js';

function tileHash(c, r) {
  let n = Math.imul(c, 73856093) ^ Math.imul(r, 19349663);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

export class LevelRenderer {
  constructor() {
    this.stoneVariants = [0, 1, 2, 3].map((v) => this._buildStoneTile(false, v, false));
    this.stoneTopMoon = [0, 1].map((v) => this._buildStoneTile(true, v, false));
    this.stoneTopCrimson = [0, 1].map((v) => this._buildStoneTile(true, v, true));
    this.stoneDeepTiles = [0, 1].map((v) => this._buildDeepStoneTile(v));
    this.oneWayTile = this._buildOneWayTile();
    this.spikeTile = this._buildSpikeTile();
    this.gateTile = this._buildGateTile();
    this.fallbackSky = this._buildFallbackSky();
    this._seamlessBgCache = new Map();
  }

  _buildDeepStoneTile(variant) {
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0a0d16';
    ctx.fillRect(0, 0, TILE, TILE);
    ctx.fillStyle = variant === 0 ? '#111624' : '#141a2b';
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillRect(17, 1, 14, 14);
    ctx.fillRect(9, 17, 14, 14);
    ctx.fillRect(0, 17, 7, 14);
    ctx.fillRect(25, 17, 7, 14);
    ctx.fillStyle = '#192136';
    ctx.fillRect(2, 1, 12, 1);
    ctx.fillRect(18, 1, 12, 1);
    if (variant === 1) {
      ctx.fillStyle = '#070910';
      ctx.fillRect(11, 20, 2, 7);
      ctx.fillRect(13, 25, 3, 2);
    }
    return c;
  }

  _buildStoneTile(isTop, variant, crimsonZone) {
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#0f131f';
    ctx.fillRect(0, 0, TILE, TILE);

    const bricks = variant % 2 === 0
      ? [[1, 1, 14, 14], [17, 1, 14, 14], [0, 17, 7, 14], [9, 17, 14, 14], [25, 17, 7, 14]]
      : [[0, 1, 9, 14], [11, 1, 13, 14], [26, 1, 6, 14], [1, 17, 15, 14], [18, 17, 13, 14]];

    for (let i = 0; i < bricks.length; i++) {
      const [bx, by, bw, bh] = bricks[i];
      ctx.fillStyle = (i + variant) % 3 === 0 ? '#1e2538' : '#242d44';
      ctx.fillRect(bx, by, bw, bh);
      // Top bevel highlight & bottom mortar recess
      ctx.fillStyle = '#323f5e';
      ctx.fillRect(bx, by, bw, 2);
      ctx.fillRect(bx, by, 1, bh);
      ctx.fillStyle = '#151a28';
      ctx.fillRect(bx, by + bh - 2, bw, 2);
      ctx.fillStyle = '#2b3652';
      ctx.fillRect(bx + 3, by + 4, Math.max(2, bw - 8), 2);
    }

    // Chiseled cracks & reliefs on variants 1..3
    if (variant === 1) {
      ctx.fillStyle = '#0d101b';
      ctx.fillRect(6, 4, 1, 6);
      ctx.fillRect(7, 9, 3, 2);
      ctx.fillRect(21, 19, 2, 8);
    } else if (variant === 2) {
      ctx.fillStyle = '#161c2d';
      ctx.fillRect(12, 19, 8, 9);
      ctx.fillStyle = '#37486e';
      ctx.fillRect(14, 21, 4, 1);
      ctx.fillRect(15, 22, 2, 4);
    } else if (variant === 3) {
      ctx.fillStyle = '#244a43';
      ctx.fillRect(14, 13, 5, 3);
      ctx.fillRect(2, 16, 4, 2);
    }

    if (isTop) {
      ctx.fillStyle = '#141926';
      ctx.fillRect(0, 0, TILE, 5);
      ctx.fillStyle = crimsonZone ? '#4c2c44' : '#3a4a6e';
      ctx.fillRect(0, 0, TILE, 4);
      ctx.fillStyle = crimsonZone ? '#7e4866' : '#657eb5';
      ctx.fillRect(0, 0, TILE, 1);
      ctx.fillStyle = '#101420';
      ctx.fillRect(variant === 0 ? 15 : 21, 0, 2, 5);
      if (!crimsonZone) {
        ctx.fillStyle = '#285249';
        ctx.fillRect(2 + variant * 4, 1, 8, 3);
        ctx.fillRect(20, 1, 7, 2);
        ctx.fillStyle = '#417d6e';
        ctx.fillRect(3 + variant * 4, 1, 4, 1);
        ctx.fillRect(21, 1, 4, 1);
      } else {
        ctx.fillStyle = '#5c2038';
        ctx.fillRect(4 + variant * 3, 1, 7, 2);
        ctx.fillStyle = '#9f3355';
        ctx.fillRect(6 + variant * 3, 1, 3, 1);
      }
    }
    return c;
  }

  _buildOneWayTile() {
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#231712';
    ctx.fillRect(0, 0, TILE, 10);
    ctx.fillStyle = '#4b3326';
    ctx.fillRect(0, 1, TILE, 7);
    ctx.fillStyle = '#6c4b37';
    ctx.fillRect(0, 1, TILE, 2);
    ctx.fillStyle = '#8b634b';
    ctx.fillRect(1, 1, 13, 1);
    ctx.fillRect(18, 1, 13, 1);
    ctx.fillStyle = '#1c120d';
    ctx.fillRect(15, 0, 2, 9);
    for (const bx of [2, 26]) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(bx, 0, 4, 12);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(bx, 0, 1, 11);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(bx + 1, 2, 2, 1);
      ctx.fillRect(bx + 1, 7, 2, 1);
    }
    return c;
  }

  _buildSpikeTile() {
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, TILE - 5, TILE, 5);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, TILE - 5, TILE, 1);
    for (let x = 2; x < TILE; x += 8) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(x - 1, TILE - 3);
      ctx.lineTo(x + 3, 9);
      ctx.lineTo(x + 7, TILE - 3);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(x, TILE - 4);
      ctx.lineTo(x + 3, 11);
      ctx.lineTo(x + 6, TILE - 4);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x + 2, 12, 1, 14);
      ctx.fillStyle = '#9f1239';
      ctx.fillRect(x + 2, 11, 2, 5);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(x + 3, 11, 1, 2);
    }
    return c;
  }

  _buildGateTile() {
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(10, 12, 24, 0.65)';
    ctx.fillRect(4, 0, 24, TILE);
    for (const bx of [6, 14, 22]) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, 0, 4, TILE);
      ctx.fillStyle = '#475569';
      ctx.fillRect(bx + 1, 0, 2, TILE);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(bx + 1, 0, 1, TILE);
    }
    ctx.fillStyle = '#334155';
    ctx.fillRect(2, 12, 28, 6);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(2, 12, 28, 1);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(15, 14, 2, 2);
    return c;
  }

  _buildFallbackSky() {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 360;
    const ctx = c.getContext('2d');
    const bands = ['#060913', '#0a1020', '#0f172d', '#15203b', '#1b2949', '#213154'];
    const bh = Math.ceil(360 / bands.length);
    bands.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(0, i * bh, 640, bh);
    });
    for (let i = 0; i < 70; i++) {
      const sx = (i * 97 + 13) % 640;
      const sy = (i * 53 + 7) % 180;
      ctx.fillStyle = i % 5 === 0 ? '#bae6fd' : '#64748b';
      ctx.fillRect(sx, sy, i % 9 === 0 ? 2 : 1, 1);
    }
    ctx.fillStyle = 'rgba(125, 211, 252, 0.14)';
    ctx.beginPath(); ctx.arc(470, 90, 56, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dbeafe';
    ctx.beginPath(); ctx.arc(470, 90, 32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#090e1c';
    ctx.beginPath();
    ctx.moveTo(0, 270);
    const peaks = [0,270, 60,210, 120,240, 185,178, 255,228, 325,190, 395,244, 460,200, 535,232, 600,185, 640,225, 640,360, 0,360];
    for (let i = 0; i < peaks.length; i += 2) ctx.lineTo(peaks[i], peaks[i + 1]);
    ctx.closePath();
    ctx.fill();
    return c;
  }

  _getSeamlessBackdrop(key, assets) {
    if (!assets) return null;
    if (this._seamlessBgCache.has(key)) return this._seamlessBgCache.get(key);
    const img = assets.get(key);
    if (!img) return null;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 360;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, 640, 360);
    ctx.save();
    ctx.translate(1280, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0, 640, 360);
    ctx.restore();
    const fade = ctx.createLinearGradient(0, 180, 0, 360);
    fade.addColorStop(0, 'rgba(6, 9, 18, 0.08)');
    fade.addColorStop(1, 'rgba(6, 9, 18, 0.65)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 180, 1280, 180);
    this._seamlessBgCache.set(key, c);
    return c;
  }

  renderBackground(ctx, cam, time, assets) {
    const bgMoon = this._getSeamlessBackdrop('bg_moonlit', assets);
    const bgThrone = this._getSeamlessBackdrop('bg_throne', assets);
    const px = -Math.round((cam.renderX * 0.14) % 1280);
    const crimsonAlpha = Math.max(0, Math.min(1, (cam.renderX - 3150) / 1050));

    if (bgMoon) {
      if (crimsonAlpha < 1) {
        ctx.drawImage(bgMoon, px, 0);
        if (px < 0) ctx.drawImage(bgMoon, px + 1280, 0);
      }
      if (bgThrone && crimsonAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = crimsonAlpha;
        ctx.drawImage(bgThrone, px, 0);
        if (px < 0) ctx.drawImage(bgThrone, px + 1280, 0);
        ctx.restore();
      } else if (crimsonAlpha > 0) {
        ctx.fillStyle = `rgba(60, 10, 36, ${crimsonAlpha * 0.42})`;
        ctx.fillRect(0, 0, cam.viewW, cam.viewH);
      }
    } else {
      const pxF = -Math.round((cam.renderX * 0.14) % 640);
      ctx.drawImage(this.fallbackSky, pxF, 0);
      ctx.drawImage(this.fallbackSky, pxF + 640, 0);
    }

    if (crimsonAlpha > 0) {
      ctx.fillStyle = `rgba(42, 8, 34, ${crimsonAlpha * 0.28})`;
      ctx.fillRect(0, 0, cam.viewW, cam.viewH);
    } else {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.22)';
      ctx.fillRect(0, 0, cam.viewW, cam.viewH);
    }

    const drift = (time * 9) % 640;
    ctx.fillStyle = crimsonAlpha > 0.5 ? 'rgba(136, 19, 55, 0.08)' : 'rgba(148, 163, 184, 0.06)';
    for (let i = 0; i < 3; i++) {
      const mx = Math.round(((i * 260 - drift) % 760) - 120);
      const my = 278 + i * 24 + Math.round(Math.sin(time * 0.9 + i) * 3);
      ctx.fillRect(mx, my, 220, 18);
      ctx.fillRect(mx + 24, my - 5, 160, 6);
    }

    this._renderMidgroundArchitecture(ctx, cam, assets);
  }

  _renderMidgroundArchitecture(ctx, cam, assets) {
    const parX = cam.renderX * 0.42;
    const parY = cam.renderY * 0.35;
    const viewW = cam.viewW;
    const bayW = 96;
    const firstBay = Math.floor((parX - 120) / bayW);
    const lastBay = Math.ceil((parX + viewW + 120) / bayW);

    for (let b = firstBay; b <= lastBay; b++) {
      const sx = Math.round(b * bayW - parX);
      const approxWorldX = (b * bayW) / 0.42;

      if (approxWorldX < 1440) {
        const hVar = 82 + ((Math.abs(b * 37) % 4) * 34);
        const topY = Math.round(284 - hVar - parY * 0.4);
        ctx.fillStyle = '#0f1526';
        ctx.fillRect(sx + 6, topY, 18, 360 - topY);
        ctx.fillStyle = '#1b2642';
        ctx.fillRect(sx + 8, topY + 2, 3, 360 - topY);
        ctx.fillStyle = '#090d18';
        ctx.fillRect(sx + 20, topY, 3, 360 - topY);
        ctx.fillStyle = '#253357';
        ctx.fillRect(sx + 4, topY, 22, 5);
        ctx.fillRect(sx + 8, topY - 4, 8, 4);

        const wallY = Math.round(256 - parY * 0.4);
        ctx.fillStyle = '#11182b';
        ctx.fillRect(sx + 24, wallY, bayW - 18, 120);
        ctx.fillStyle = '#1f2b4a';
        ctx.fillRect(sx + 24, wallY, bayW - 18, 4);
        for (let ix = sx + 30; ix < sx + bayW - 4; ix += 10) {
          ctx.fillStyle = '#1c2438';
          ctx.fillRect(ix, wallY - 22, 2, 22);
          ctx.fillStyle = '#334155';
          ctx.fillRect(ix - 1, wallY - 24, 4, 4);
        }
        if (b % 2 === 0) {
          ctx.fillStyle = '#1e3f3a';
          ctx.fillRect(sx + 10, topY + 8, 3, 24);
          ctx.fillRect(sx + 13, topY + 14, 2, 16);
        }
      } else if (approxWorldX < 3104) {
        const topY = Math.round(76 - parY * 0.35);
        ctx.fillStyle = '#0d1221';
        ctx.fillRect(sx, topY, 20, 360 - topY);
        ctx.fillStyle = '#1a233d';
        ctx.fillRect(sx + 2, topY, 3, 360 - topY);
        ctx.fillStyle = '#101628';
        ctx.fillRect(sx + 18, topY - 8, bayW - 16, 14);
        ctx.beginPath();
        ctx.moveTo(sx + 20, topY + 6);
        ctx.lineTo(sx + bayW, topY + 6);
        ctx.lineTo(sx + bayW, topY + 52);
        ctx.quadraticCurveTo(sx + 20 + (bayW - 20) * 0.5, topY + 12, sx + 20, topY + 52);
        ctx.closePath();
        ctx.fill();
        const win = assets && assets.get('env_arch_moon');
        if (win && Math.abs(b) % 2 === 1) {
          ctx.save();
          ctx.globalAlpha = 0.72;
          ctx.drawImage(win, sx + 36, topY + 52);
          ctx.restore();
        } else {
          ctx.fillStyle = '#1e293b';
          for (let cy = topY + 16; cy < topY + 96; cy += 6) {
            ctx.fillRect(sx + 56, cy, 2, 4);
          }
        }
      } else if (approxWorldX < 3616) {
        const topY = Math.round(92 - parY * 0.35);
        ctx.fillStyle = '#0e1424';
        ctx.fillRect(sx, topY, 22, 360 - topY);
        ctx.fillStyle = '#1e2a48';
        ctx.fillRect(sx + 3, topY, 3, 360 - topY);
        ctx.fillStyle = '#151d33';
        ctx.fillRect(sx + 20, topY - 6, bayW - 18, 12);
      } else {
        const inThrone = approxWorldX >= 5536;
        const topY = Math.round((inThrone ? 32 : 54) - parY * 0.35);
        ctx.fillStyle = inThrone ? '#110d20' : '#121022';
        ctx.fillRect(sx, topY, 22, 360 - topY);
        ctx.fillStyle = inThrone ? '#281d44' : '#251c40';
        ctx.fillRect(sx + 3, topY, 3, 360 - topY);
        ctx.fillStyle = '#1b1430';
        ctx.fillRect(sx - 2, topY + 26, 26, 6);
        ctx.fillStyle = inThrone ? '#130e24' : '#141226';
        ctx.beginPath();
        ctx.moveTo(sx + 22, topY);
        ctx.lineTo(sx + bayW, topY);
        ctx.lineTo(sx + bayW, topY + 58);
        ctx.quadraticCurveTo(sx + 59, topY + 10, sx + 22, topY + 58);
        ctx.closePath();
        ctx.fill();

        const winC = assets && assets.get('env_arch_crimson');
        if (winC && Math.abs(b) % 2 === 0 && approxWorldX < 5700) {
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.drawImage(winC, sx + 36, topY + 52);
          ctx.restore();
        }
      }
    }
  }

  renderWorld(ctx, level, cam, time, player, assets) {
    const cx = cam.renderX;
    const cy = cam.renderY;

    const shafts = [
      { x: 180, col: 'rgba(125, 211, 252, 0.08)', w: 68 },
      { x: 520, col: 'rgba(125, 211, 252, 0.07)', w: 60 },
      { x: 2280, col: 'rgba(147, 197, 253, 0.09)', w: 72 },
      { x: 3312, col: 'rgba(56, 189, 248, 0.11)', w: 76 },
      { x: 4050, col: 'rgba(225, 29, 72, 0.09)', w: 68 },
      { x: 4720, col: 'rgba(192, 132, 252, 0.09)', w: 72 },
      { x: 6080, col: 'rgba(225, 29, 72, 0.12)', w: 120 },
      { x: 6880, col: level.bossCleared ? 'rgba(253, 224, 71, 0.24)' : 'rgba(253, 224, 71, 0.09)', w: 92 },
    ];
    for (const sh of shafts) {
      const sx = Math.round(sh.x - cx);
      if (sx < -160 || sx > cam.viewW + 160) continue;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(sx, 0, sx + 95, 448 - cy);
      grad.addColorStop(0, sh.col);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx - 20, 0);
      ctx.lineTo(sx + sh.w * 0.6, 0);
      ctx.lineTo(sx + sh.w + 90, 448 - cy);
      ctx.lineTo(sx + 10, 448 - cy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const bellX = Math.round(68.5 * TILE - cx);
    const bellY = Math.round(5.6 * TILE - cy);
    if (bellX > -120 && bellX < cam.viewW + 120) {
      const bell = assets && assets.get('env_belfry_bell');
      ctx.fillStyle = '#2d1e16';
      ctx.fillRect(bellX - 96, bellY - 6, 192, 12);
      ctx.fillStyle = '#4a3224';
      ctx.fillRect(bellX - 96, bellY - 6, 192, 3);
      if (bell) {
        const sway = Math.sin(time * 1.15) * 0.04;
        ctx.save();
        ctx.translate(bellX, bellY + 4);
        ctx.rotate(sway);
        ctx.drawImage(bell, -Math.round(bell.width * 0.5), 0);
        ctx.restore();
      }
    }

    const chandeliers = [119 * TILE, 141 * TILE, 151 * TILE, 181 * TILE, 202 * TILE];
    const chandImg = assets && assets.get('env_chandelier');
    for (const chWorldX of chandeliers) {
      const chX = Math.round(chWorldX - cx);
      const chY = Math.round(5.3 * TILE - cy);
      if (chX < -80 || chX > cam.viewW + 80) continue;
      ctx.fillStyle = '#334155';
      for (let y = 0; y < chY + 8; y += 5) ctx.fillRect(chX - 1, y, 2, 3);
      if (chandImg) {
        const swayX = Math.round(Math.sin(time * 1.4 + chWorldX * 0.01) * 1.5);
        ctx.drawImage(chandImg, chX - Math.round(chandImg.width * 0.5) + swayX, chY);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const rad = 42 + Math.sin(time * 12 + chWorldX) * 4;
        const g = ctx.createRadialGradient(chX + swayX, chY + 14, 2, chX + swayX, chY + 14, rad);
        g.addColorStop(0, 'rgba(251, 146, 60, 0.24)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(chX + swayX, chY + 14, rad, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    const statueImg = assets && assets.get('env_gargoyle_statue');
    if (statueImg) {
      const statueCols = [101.2, 105.8, 136.0, 154.0];
      for (const sc of statueCols) {
        const stX = Math.round(sc * TILE - cx);
        const stY = Math.round(14 * TILE - cy);
        if (stX < -60 || stX > cam.viewW + 60) continue;
        const flip = sc === 105.8 || sc === 154.0;
        const drawImg = flip ? assets.getFlipped('env_gargoyle_statue') : statueImg;
        if (drawImg) ctx.drawImage(drawImg, stX - Math.round(drawImg.width * 0.5), stY - drawImg.height);
      }
    }

    const rwX = Math.round(196.5 * TILE - cx);
    const rwY = Math.round(7.9 * TILE - cy);
    if (rwX > -160 && rwX < cam.viewW + 160) {
      const p2Boost = level.boss && level.boss.phase === 2 ? (0.34 + 0.14 * Math.sin(time * 5)) : 0.2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(rwX, rwY, 10, rwX, rwY, 96);
      g.addColorStop(0, `rgba(225, 29, 72, ${p2Boost})`);
      g.addColorStop(0.55, `rgba(126, 34, 206, ${p2Boost * 0.65})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(rwX, rwY, 96, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      const rwImg = assets && assets.get('env_rose_window');
      if (rwImg) {
        ctx.drawImage(rwImg, rwX - Math.round(rwImg.width * 0.5), rwY - Math.round(rwImg.height * 0.5));
      }
    }

    const throneX = Math.round(196.5 * TILE - cx);
    const throneY = Math.round(14 * TILE - cy);
    if (throneX > -160 && throneX < cam.viewW + 160) {
      const thImg = assets && assets.get('env_throne');
      if (thImg) {
        ctx.drawImage(thImg, throneX - Math.round(thImg.width * 0.5), throneY - thImg.height);
      }
    }

    for (const b of level.banners) {
      const bx = Math.round(b.x - cx);
      const by = Math.round(b.y - cy);
      if (bx < -40 || bx > cam.viewW + 40) continue;
      const bKey = b.violet ? 'env_banner_violet' : 'env_banner_crimson';
      const bImg = assets && assets.get(bKey);
      if (bImg) {
        ctx.drawImage(bImg, bx - Math.round(bImg.width * 0.5), by);
      } else {
        ctx.fillStyle = b.violet ? '#4c1d95' : '#7f1d1d';
        ctx.fillRect(bx - 9, by + 3, 18, 42);
      }
    }

    for (const t of level.torches) {
      const tx = Math.round(t.x - cx);
      const ty = Math.round(t.y - cy);
      if (tx < -60 || tx > cam.viewW + 60) continue;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(tx - 3, ty, 6, 17);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(tx - 5, ty - 1, 10, 3);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(tx - 2, ty + 3, 4, 2);

      const flicker = 0.8 + 0.2 * Math.sin(time * 16 + t.phase);
      const cMain = t.violet ? '#c084fc' : '#fb923c';
      const cCore = t.violet ? '#f5d0fe' : '#fef08a';

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rad = 46 * flicker;
      const grad = ctx.createRadialGradient(tx, ty - 4, 2, tx, ty - 4, rad);
      grad.addColorStop(0, t.violet ? 'rgba(192, 132, 252, 0.34)' : 'rgba(251, 146, 60, 0.34)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(tx, ty - 4, rad, 0, Math.PI * 2); ctx.fill();

      const hFlame = Math.round(7 + 3 * Math.sin(time * 18 + t.phase));
      ctx.fillStyle = cMain;
      ctx.fillRect(tx - 3, ty - 1 - hFlame, 6, hFlame);
      ctx.fillStyle = cCore;
      ctx.fillRect(tx - 1, ty - hFlame + 2, 2, Math.max(2, hFlame - 3));
      ctx.restore();
    }

    const rsImg = assets && assets.get('env_runestone');
    for (const rs of level.runestones) {
      const rx = Math.round(rs.x - cx);
      const ry = Math.round(rs.y - cy);
      if (rx < -40 || rx > cam.viewW + 40) continue;
      if (rsImg) {
        ctx.drawImage(rsImg, rx - Math.round(rsImg.width * 0.5), ry - rsImg.height);
      } else {
        ctx.fillStyle = '#252e42';
        ctx.fillRect(rx - 10, ry - 34, 20, 34);
      }
      const near = Math.abs(player.centerX - rs.x) < 46 && player.comboCounter === 0;
      const pulse = 0.65 + 0.35 * Math.sin(time * 4 + rs.x * 0.02);
      ctx.fillStyle = near ? '#67e8f9' : `rgba(56, 189, 248, ${pulse})`;
      ctx.fillRect(rx - 1, ry - 27, 2, 12);
      ctx.fillRect(rx - 5, ry - 23, 10, 2);
      ctx.fillRect(rx - 3, ry - 18, 6, 1);
      if (near) {
        const tx = Math.max(116, Math.min(cam.viewW - 116, rx));
        ctx.fillStyle = 'rgba(7, 10, 20, 0.92)';
        ctx.fillRect(tx - 108, ry - 88, 216, 22);
        ctx.strokeStyle = '#38bdf8';
        ctx.strokeRect(tx - 108, ry - 88, 216, 22);
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 9px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(rs.text, tx, ry - 74);
      }
    }

    const cStart = Math.max(0, Math.floor(cx / TILE));
    const cEnd = Math.min(COLS - 1, Math.ceil((cx + cam.viewW) / TILE));
    const rStart = Math.max(0, Math.floor(cy / TILE));
    const rEnd = Math.min(ROWS - 1, Math.ceil((cy + cam.viewH) / TILE));

    for (let r = rStart; r <= rEnd; r++) {
      for (let c = cStart; c <= cEnd; c++) {
        const t = level.grid[r][c];
        if (t === 0) continue;
        const dx = Math.round(c * TILE - cx);
        const dy = Math.round(r * TILE - cy);
        const h = tileHash(c, r);

        if (t === T_STONE) {
          const aboveEmpty = r > 0 && level.grid[r - 1][c] !== T_STONE;
          const leftEmpty = c > 0 && level.grid[r][c - 1] !== T_STONE;
          const rightEmpty = c < COLS - 1 && level.grid[r][c + 1] !== T_STONE;
          const crimsonZone = c >= 113;

          if (aboveEmpty) {
            const topSet = crimsonZone ? this.stoneTopCrimson : this.stoneTopMoon;
            ctx.drawImage(topSet[h & 1], dx, dy);
          } else if (r > 15 && (h & 3) === 0) {
            ctx.drawImage(this.stoneDeepTiles[h & 1], dx, dy);
          } else {
            ctx.drawImage(this.stoneVariants[h & 3], dx, dy);
          }

          if (leftEmpty) {
            ctx.fillStyle = '#475982';
            ctx.fillRect(dx, dy, 2, TILE);
            ctx.fillStyle = '#090c14';
            ctx.fillRect(dx, dy, 1, TILE);
          }
          if (rightEmpty) {
            ctx.fillStyle = '#090c14';
            ctx.fillRect(dx + TILE - 2, dy, 2, TILE);
          }
        } else if (t === T_ONEWAY) {
          ctx.drawImage(this.oneWayTile, dx, dy);
          const leftBridge = c > 0 && level.grid[r][c - 1] === T_ONEWAY;
          const rightBridge = c < COLS - 1 && level.grid[r][c + 1] === T_ONEWAY;
          if (!leftBridge) {
            ctx.fillStyle = '#2d1e15';
            ctx.fillRect(dx + 3, dy + 9, 4, 10);
            ctx.fillRect(dx + 7, dy + 9, 3, 6);
          }
          if (!rightBridge) {
            ctx.fillStyle = '#2d1e15';
            ctx.fillRect(dx + TILE - 7, dy + 9, 4, 10);
            ctx.fillRect(dx + TILE - 10, dy + 9, 3, 6);
          }
        } else if (t === T_SPIKE) {
          ctx.drawImage(this.spikeTile, dx, dy);
        } else if (t === T_GATE) {
          ctx.drawImage(this.gateTile, dx, dy);
        }
      }
    }

    const bfImg = assets && assets.get('env_bonfire');
    for (const bf of level.bonfires) {
      const bx = Math.round(bf.x - cx);
      const by = Math.round(bf.y - cy);
      if (bx < -50 || bx > cam.viewW + 50) continue;
      if (bfImg) {
        ctx.drawImage(bfImg, bx - Math.round(bfImg.width * 0.5), by - bfImg.height);
      } else {
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx - 12, by - 5, 24, 5);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(bx - 1, by - 28, 3, 24);
      }

      if (bf.lit) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const rad = 58 + Math.sin(time * 9) * 7;
        const g = ctx.createRadialGradient(bx, by - 14, 2, bx, by - 14, rad);
        g.addColorStop(0, 'rgba(77, 232, 255, 0.44)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(bx, by - 14, rad, 0, Math.PI * 2); ctx.fill();
        const fh = Math.round(13 + Math.sin(time * 17) * 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx - 6, by - 6 - fh, 12, fh);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(bx - 2, by - 4 - fh, 4, fh - 3);
        ctx.restore();
      } else if (Math.abs(player.centerX - bf.x) < 46) {
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 9px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('按 E 点燃篝火', bx, by - 48);
      }
    }

    for (const rel of level.relics) {
      if (rel.collected) continue;
      const rx = Math.round(rel.x - cx);
      const ry = Math.round(rel.y - cy + Math.sin(time * 3.5) * 3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rel.kind === 'hp' ? 'rgba(74, 222, 128, 0.35)' : 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath(); ctx.arc(rx, ry, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rel.kind === 'hp' ? '#4ade80' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(rx, ry - 9);
      ctx.lineTo(rx + 7, ry);
      ctx.lineTo(rx, ry + 9);
      ctx.lineTo(rx - 7, ry);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(rx - 2, ry - 3, 4, 6);
      ctx.restore();
    }

    for (const pr of level.props) {
      if (pr.hp <= 0) continue;
      const px = Math.round(pr.x - cx);
      const py = Math.round(pr.y - cy);
      if (px < -32 || px > cam.viewW + 32) continue;
      const pKey = pr.kind === 'crate' ? 'env_crate' : (pr.kind === 'urn' ? 'env_urn' : 'env_crystal');
      const pImg = assets && assets.get(pKey);
      if (pr.kind === 'crystal') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(px + pr.w * 0.5, py + pr.h * 0.5, 2, px + pr.w * 0.5, py + pr.h * 0.5, 24);
        g.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px + pr.w * 0.5, py + pr.h * 0.5, 24, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      if (pImg) {
        ctx.drawImage(pImg, px + Math.round((pr.w - pImg.width) * 0.5), py + pr.h - pImg.height);
      } else {
        ctx.fillStyle = '#5c3c24';
        ctx.fillRect(px, py, pr.w, pr.h);
      }
    }

    for (const pk of level.pickups) {
      const px = Math.round(pk.x - cx);
      const py = Math.round(pk.y - cy + Math.sin(pk.bob) * 2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = pk.kind === 'heal' ? '#4ade80' : pk.kind === 'rune' ? '#38bdf8' : '#fbbf24';
      ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px - 1, py - 1, 2, 2);
      ctx.restore();
    }

    const da = level.dawnAltar;
    const dax = Math.round(da.x - cx);
    const day = Math.round(da.y - TILE - cy);
    if (dax > -120 && dax < cam.viewW + 120) {
      const sunPulse = level.bossCleared ? (0.65 + 0.25 * Math.sin(time * 3)) : 0.28;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(dax + 24, day - 46, 6, dax + 24, day - 46, level.bossCleared ? 96 : 64);
      g.addColorStop(0, `rgba(253, 224, 71, ${sunPulse})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(dax + 24, day - 46, level.bossCleared ? 96 : 64, 0, Math.PI * 2); ctx.fill();

      if (level.bossCleared) {
        const beam = ctx.createLinearGradient(dax, 0, dax + 48, day);
        beam.addColorStop(0, 'rgba(254, 240, 138, 0.26)');
        beam.addColorStop(1, 'rgba(251, 191, 36, 0.04)');
        ctx.fillStyle = beam;
        ctx.fillRect(dax + 2, 0, 44, day);
      }
      ctx.restore();

      const daImg = assets && assets.get('env_dawn_altar');
      if (daImg) {
        ctx.drawImage(daImg, dax + 24 - Math.round(daImg.width * 0.5), day - daImg.height);
      } else {
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(dax + 22, day - 54, 4, 48);
      }
      if (level.bossCleared) {
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 10px "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('触碰黎明祭坛 · 通关', dax + 24, day - 102);
      }
    }
  }

  renderForeground(ctx, level, cam, time) {
    const fgX = cam.renderX * 1.24;
    const spacing = 580;
    const first = Math.floor((fgX - 80) / spacing);
    const last = Math.ceil((fgX + cam.viewW + 80) / spacing);

    ctx.save();
    for (let i = first; i <= last; i++) {
      if (i <= 0) continue;
      const sx = Math.round(i * spacing - fgX);
      ctx.fillStyle = 'rgba(5, 7, 14, 0.62)';
      ctx.fillRect(sx, 0, 26, 62 + ((i * 23) % 28));
      ctx.fillRect(sx - 6, 0, 38, 16);
      if (i % 2 === 1) {
        const sway = Math.round(Math.sin(time * 1.6 + i) * 2);
        for (let cy = 0; cy < 82; cy += 7) {
          ctx.fillRect(sx + 180 + sway, cy, 3, 5);
        }
      }
    }
    ctx.restore();
  }
}
