/**
 * SanctumLevel — Handcrafted 5-zone single-level layout ("黑曜圣所：断誓王座")
 * Tile size: 32px, Grid: 220 cols x 20 rows (7040 x 640 world units)
 * Zones:
 *   1. 月蚀外庭 (Cols 0..44)
 *   2. 断桥与钟楼废墟 (Cols 45..96)
 *   3. 圣火祭坛 (Cols 97..112) [Checkpoint #1]
 *   4. 血月回廊与守卫大厅 (Cols 113..172) [Encounter Gate + Checkpoint #2]
 *   5. 断誓王座 (Cols 173..219) [Boss Mordred + Dawn Altar]
 */
import { Enemy } from '../game/Enemies.js';
import { BossMordred } from '../game/BossMordred.js';

export const TILE = 32;
export const COLS = 220;
export const ROWS = 20;

export const T_EMPTY = 0;
export const T_STONE = 1;
export const T_ONEWAY = 2;
export const T_SPIKE = 3;
export const T_GATE = 4;

export const ZONES = [
  { minX: 0, maxX: 1440, name: '月蚀外庭', sub: 'Moonlit Courtyard' },
  { minX: 1440, maxX: 3104, name: '断桥与钟楼废墟', sub: 'Shattered Viaduct & Belfry' },
  { minX: 3104, maxX: 3616, name: '圣火祭坛', sub: 'Sanctum Bonfire' },
  { minX: 3616, maxX: 5536, name: '血月回廊 · 守卫大厅', sub: 'Crimson Cloister & Guard Hall' },
  { minX: 5536, maxX: 7040, name: '断誓王座', sub: 'Throne of Broken Oaths' },
];

export class SanctumLevel {
  constructor() {
    this.width = COLS * TILE;
    this.height = ROWS * TILE;
    this.grid = Array.from({ length: ROWS }, () => new Uint8Array(COLS));

    this.torches = [];
    this.banners = [];
    this.runestones = [];
    this.props = []; // crates, urns, crystals
    this.pickups = []; // soul orbs, heal orbs, relics
    this.bonfires = [];
    this.relics = [];
    this.enemies = [];
    this.boss = null;
    this.dawnAltar = { x: 215 * TILE, y: 14 * TILE, w: 48, h: 64, activated: false };

    this.guardHallTriggered = false;
    this.guardHallCleared = false;
    this.bossStarted = false;
    this.bossCleared = false;
    this.secretsFound = 0;
    this.totalSecrets = 2;

    this.build();
  }

  _fillRect(c0, r0, c1, r1, val) {
    for (let r = Math.max(0, r0); r <= Math.min(ROWS - 1, r1); r++) {
      for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1); c++) {
        this.grid[r][c] = val;
      }
    }
  }

  build() {
    for (let r = 0; r < ROWS; r++) this.grid[r].fill(T_EMPTY);
    this.torches = [];
    this.banners = [];
    this.runestones = [];
    this.props = [];
    this.pickups = [];
    this.bonfires = [];
    this.relics = [];
    this.enemies = [];
    this.guardHallTriggered = false;
    this.guardHallCleared = false;
    this.bossStarted = false;
    this.bossCleared = false;
    this.secretsFound = 0;

    // Boundary walls
    this._fillRect(0, 0, 0, 19, T_STONE);
    this._fillRect(COLS - 1, 0, COLS - 1, 19, T_STONE);

    // === ZONE 1: 月蚀外庭 (Cols 1..44) ===
    this._fillRect(1, 14, 44, 19, T_STONE);
    this._fillRect(10, 12, 14, 12, T_ONEWAY);
    this._fillRect(16, 10, 21, 10, T_ONEWAY);
    this._fillRect(30, 12, 33, 12, T_ONEWAY);

    this.runestones.push(
      { x: 4 * TILE, y: 14 * TILE, title: '剑士基础', text: 'A / D 移动 · Space 跳跃 · S+Space 下落' },
      { x: 10 * TILE, y: 14 * TILE, title: '誓约之剑', text: 'J 连续三段斩 · 空中 S+J 下劈重击' },
      { x: 21 * TILE, y: 14 * TILE, title: '暗影闪避 & 弹反', text: 'K 闪避无敌 · L 举剑弹反（完美弹反回能）' },
      { x: 37 * TILE, y: 14 * TILE, title: '苍蓝剑气 & 圣瓶', text: 'U 消耗符文释放剑气 · H 饮用圣瓶回血' }
    );

    // Relic #1 (Max HP +25) on high balcony
    this.relics.push({
      id: 'relic_vitality',
      kind: 'hp',
      x: 18.5 * TILE,
      y: 10 * TILE - 22,
      label: '古老生命徽记 · 最大生命 +25',
      collected: false,
    });

    this.props.push(
      { kind: 'crate', x: 7 * TILE, y: 14 * TILE - 22, w: 22, h: 22, hp: 1 },
      { kind: 'urn', x: 13 * TILE, y: 14 * TILE - 20, w: 16, h: 20, hp: 1 },
      { kind: 'crate', x: 31 * TILE, y: 12 * TILE - 22, w: 22, h: 22, hp: 1 },
      { kind: 'crystal', x: 41 * TILE, y: 14 * TILE - 24, w: 18, h: 24, hp: 1 }
    );

    this.enemies.push(
      new Enemy('skeleton', 25 * TILE, 14 * TILE - 42, 22 * TILE, 29 * TILE),
      new Enemy('skeleton', 35 * TILE, 14 * TILE - 42, 32 * TILE, 41 * TILE)
    );

    // === ZONE 2: 断桥与钟楼废墟 (Cols 45..96) ===
    // Pit 1 (45..47) -> Pillar (48..52) -> Pit 2 (53..55) -> Courtyard (56..63)
    this._fillRect(45, 18, 47, 19, T_STONE);
    this._fillRect(45, 17, 47, 17, T_SPIKE);
    this._fillRect(48, 14, 52, 19, T_STONE);
    this._fillRect(53, 18, 55, 19, T_STONE);
    this._fillRect(53, 17, 55, 17, T_SPIKE);
    this._fillRect(56, 14, 63, 19, T_STONE);

    // Belfry lower & upper routes (64..82)
    this._fillRect(64, 14, 66, 19, T_STONE);
    this._fillRect(67, 18, 68, 19, T_STONE);
    this._fillRect(67, 17, 68, 17, T_SPIKE);
    this._fillRect(69, 14, 73, 19, T_STONE);
    this._fillRect(74, 18, 75, 19, T_STONE);
    this._fillRect(74, 17, 75, 17, T_SPIKE);
    this._fillRect(76, 14, 82, 19, T_STONE);

    // Upper scaffolding in Belfry
    this._fillRect(63, 12, 67, 12, T_ONEWAY);
    this._fillRect(69, 10, 73, 10, T_ONEWAY);
    this._fillRect(75, 8, 80, 8, T_ONEWAY);

    // Relic #2 (+5 Blade Attack) at upper Belfry
    this.relics.push({
      id: 'relic_blade',
      kind: 'atk',
      x: 78 * TILE,
      y: 8 * TILE - 22,
      label: '誓约砥石 · 剑刃攻击 +5',
      collected: false,
    });

    // Bridge gap (83..85) with small wooden mid-platform
    this._fillRect(83, 18, 85, 19, T_STONE);
    this._fillRect(83, 17, 85, 17, T_SPIKE);
    this._fillRect(84, 13, 84, 13, T_ONEWAY);
    this._fillRect(86, 14, 96, 19, T_STONE);

    this.props.push(
      { kind: 'urn', x: 58 * TILE, y: 14 * TILE - 20, w: 16, h: 20, hp: 1 },
      { kind: 'crystal', x: 71 * TILE, y: 10 * TILE - 24, w: 18, h: 24, hp: 1 },
      { kind: 'crate', x: 88 * TILE, y: 14 * TILE - 22, w: 22, h: 22, hp: 1 }
    );

    this.enemies.push(
      new Enemy('crossbowman', 59 * TILE, 14 * TILE - 44, 57 * TILE, 62 * TILE),
      new Enemy('gargoyle', 70 * TILE, 9 * TILE, 64 * TILE, 76 * TILE),
      new Enemy('crossbowman', 76 * TILE, 8 * TILE - 44, 75 * TILE, 79 * TILE),
      new Enemy('skeleton', 78 * TILE, 14 * TILE - 42, 76 * TILE, 81 * TILE),
      new Enemy('crossbowman', 93 * TILE, 14 * TILE - 44, 89 * TILE, 95 * TILE)
    );

    // === ZONE 3: 圣火祭坛 (Cols 97..112) ===
    this._fillRect(97, 14, 112, 19, T_STONE);
    this._fillRect(101, 11, 106, 11, T_ONEWAY);
    this.bonfires.push({
      id: 'bonfire_1',
      x: 103.5 * TILE,
      y: 14 * TILE,
      lit: false,
      label: '圣火祭坛 · 剑冢篝火',
    });
    this.props.push(
      { kind: 'crystal', x: 106 * TILE, y: 14 * TILE - 24, w: 18, h: 24, hp: 1 },
      { kind: 'urn', x: 102 * TILE, y: 11 * TILE - 20, w: 16, h: 20, hp: 1 }
    );

    // === ZONE 4: 血月回廊 & 守卫大厅 (Cols 113..172) ===
    this._fillRect(113, 14, 133, 19, T_STONE);
    this._fillRect(117, 12, 121, 12, T_ONEWAY);
    this._fillRect(123, 10, 128, 10, T_ONEWAY);
    this._fillRect(130, 12, 132, 12, T_ONEWAY);

    this.enemies.push(
      new Enemy('skeleton', 118 * TILE, 14 * TILE - 42, 114 * TILE, 124 * TILE),
      new Enemy('gargoyle', 124 * TILE, 7.5 * TILE, 118 * TILE, 130 * TILE),
      new Enemy('crossbowman', 125 * TILE, 10 * TILE - 44, 123 * TILE, 128 * TILE)
    );

    // Guard Hall Arena (Cols 134..156)
    this._fillRect(134, 14, 156, 19, T_STONE);
    this._fillRect(138, 11, 142, 11, T_ONEWAY);
    this._fillRect(148, 11, 152, 11, T_ONEWAY);

    const halberdier = new Enemy('halberdier', 146 * TILE, 14 * TILE - 56, 137 * TILE, 154 * TILE);
    halberdier.arenaTag = 'guardHall';
    const ghSkel = new Enemy('skeleton', 141 * TILE, 14 * TILE - 42, 137 * TILE, 152 * TILE);
    ghSkel.arenaTag = 'guardHall';
    const ghBow = new Enemy('crossbowman', 150 * TILE, 11 * TILE - 44, 148 * TILE, 152 * TILE);
    ghBow.arenaTag = 'guardHall';
    this.enemies.push(ghSkel, halberdier, ghBow);

    // Pre-Boss Sanctuary (Cols 157..172)
    this._fillRect(157, 14, 172, 19, T_STONE);
    this.bonfires.push({
      id: 'bonfire_2',
      x: 163 * TILE,
      y: 14 * TILE,
      lit: false,
      label: '前庭祈祷碑 · 最后的篝火',
    });
    this.props.push(
      { kind: 'crystal', x: 166 * TILE, y: 14 * TILE - 24, w: 18, h: 24, hp: 1 },
      { kind: 'crate', x: 160 * TILE, y: 14 * TILE - 22, w: 22, h: 22, hp: 1 }
    );

    // === ZONE 5: 断誓王座 Boss Arena (Cols 173..219) ===
    this._fillRect(173, 14, 219, 19, T_STONE);
    // Choir balconies in boss arena
    this._fillRect(180, 11, 185, 11, T_ONEWAY);
    this._fillRect(199, 11, 204, 11, T_ONEWAY);
    // Boss exit seal (blocks exit until Mordred falls)
    this._fillRect(210, 7, 210, 13, T_GATE);

    // Dawn Altar step
    this._fillRect(214, 13, 218, 13, T_STONE);

    this.boss = new BossMordred(189 * TILE, 14 * TILE - 68);

    // Populate ambient wall torches & gothic banners
    for (let c = 3; c < COLS - 4; c += 7) {
      if (this.grid[14][c] === T_STONE && this.grid[13][c] === T_EMPTY) {
        this.torches.push({
          x: c * TILE + 16,
          y: 12.2 * TILE,
          phase: c * 0.7,
          violet: c >= 173,
        });
      }
      if (c % 14 === 3 && c < 208) {
        this.banners.push({
          x: c * TILE + 16,
          y: 7.5 * TILE,
          violet: c >= 134,
        });
      }
    }
  }

  setGateCols(col, closed) {
    const val = closed ? T_GATE : T_EMPTY;
    for (let r = 7; r <= 13; r++) {
      this.grid[r][col] = val;
    }
  }

  getZoneForX(x) {
    return ZONES.find((z) => x >= z.minX && x < z.maxX) || ZONES[ZONES.length - 1];
  }

  isSolidTile(c, r) {
    if (c < 0 || c >= COLS || r < 0) return true;
    if (r >= ROWS) return true;
    const t = this.grid[r][c];
    return t === T_STONE || t === T_GATE;
  }

  isSolidAt(x, y) {
    const c = Math.floor(x / TILE);
    const r = Math.floor(y / TILE);
    return this.isSolidTile(c, r);
  }

  hasGroundAhead(x, y) {
    const c = Math.floor(x / TILE);
    const r = Math.floor(y / TILE);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
    const t = this.grid[r][c];
    return t === T_STONE || t === T_ONEWAY;
  }

  isOnOneWayPlatform(ent) {
    const r = Math.floor((ent.y + ent.h + 2) / TILE);
    const c0 = Math.floor((ent.x + 2) / TILE);
    const c1 = Math.floor((ent.x + ent.w - 2) / TILE);
    if (r < 0 || r >= ROWS) return false;
    for (let c = c0; c <= c1; c++) {
      if (this.grid[r][c] === T_ONEWAY) return true;
    }
    return false;
  }

  isSafeStandSpot(ent) {
    const r = Math.floor((ent.y + ent.h + 2) / TILE);
    const cx = Math.floor((ent.x + ent.w * 0.5) / TILE);
    if (r < 0 || r >= ROWS || cx < 0 || cx >= COLS) return false;
    if (this.grid[r][cx] !== T_STONE) return false;
    for (let dc = -1; dc <= 1; dc++) {
      const cc = cx + dc;
      if (cc >= 0 && cc < COLS && this.grid[r - 1][cc] === T_SPIKE) return false;
    }
    return true;
  }

  checkSpikeHit(ent) {
    const c0 = Math.floor((ent.x + 3) / TILE);
    const c1 = Math.floor((ent.x + ent.w - 3) / TILE);
    const r0 = Math.floor((ent.y + 8) / TILE);
    const r1 = Math.floor((ent.y + ent.h - 2) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (r >= 0 && r < ROWS && c >= 0 && c < COLS && this.grid[r][c] === T_SPIKE) {
          return { x: c * TILE + 16, y: r * TILE + 16 };
        }
      }
    }
    return null;
  }

  resolveHorizontal(ent) {
    const r0 = Math.floor((ent.y + 3) / TILE);
    const r1 = Math.floor((ent.y + ent.h - 3) / TILE);
    if (ent.vx > 0) {
      const c = Math.floor((ent.x + ent.w) / TILE);
      for (let r = r0; r <= r1; r++) {
        if (this.isSolidTile(c, r)) {
          ent.x = c * TILE - ent.w;
          ent.vx = 0;
          break;
        }
      }
    } else if (ent.vx < 0) {
      const c = Math.floor(ent.x / TILE);
      for (let r = r0; r <= r1; r++) {
        if (this.isSolidTile(c, r)) {
          ent.x = (c + 1) * TILE;
          ent.vx = 0;
          break;
        }
      }
    }
  }

  resolveVertical(ent, dropThrough = false) {
    const c0 = Math.floor((ent.x + 2) / TILE);
    const c1 = Math.floor((ent.x + ent.w - 2) / TILE);

    if (ent.vy >= 0) {
      const r = Math.floor((ent.y + ent.h) / TILE);
      const prevBottom = ent.y + ent.h - ent.vy * (1 / 60) - 2;
      for (let c = c0; c <= c1; c++) {
        const tile = (r >= 0 && r < ROWS && c >= 0 && c < COLS) ? this.grid[r][c] : T_STONE;
        if (tile === T_STONE || tile === T_GATE) {
          ent.y = r * TILE - ent.h;
          ent.vy = 0;
          ent.onGround = true;
          break;
        }
        if (tile === T_ONEWAY && !dropThrough && prevBottom <= r * TILE + 6) {
          ent.y = r * TILE - ent.h;
          ent.vy = 0;
          ent.onGround = true;
          break;
        }
      }
    } else {
      const r = Math.floor(ent.y / TILE);
      for (let c = c0; c <= c1; c++) {
        if (this.isSolidTile(c, r)) {
          ent.y = (r + 1) * TILE;
          ent.vy = 0;
          break;
        }
      }
    }
  }

  spawnPickup(x, y, kind, value) {
    this.pickups.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 80,
      vy: -130 - Math.random() * 50,
      kind, // 'heal' | 'soul' | 'rune'
      value,
      life: 14,
      bob: Math.random() * Math.PI * 2,
    });
  }

  updatePickups(dt, player, particles, audio) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.bob += dt * 5;
      if (p.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }
      p.vy = Math.min(360, p.vy + 760 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (this.isSolidAt(p.x, p.y + 6)) {
        p.y = Math.floor((p.y + 6) / TILE) * TILE - 6;
        p.vy = 0;
        p.vx *= 0.7;
      }

      const dist = Math.hypot(player.centerX - p.x, player.centerY - p.y);
      if (dist < 42) {
        p.x += (player.centerX - p.x) * Math.min(1, dt * 10);
        p.y += (player.centerY - p.y) * Math.min(1, dt * 10);
      }
      if (dist < 18) {
        if (p.kind === 'heal') {
          player.hp = Math.min(player.maxHp, player.hp + p.value);
          particles.floatingText(p.x, p.y - 8, `+${p.value} HP`, '#4ade80', 0.95);
        } else if (p.kind === 'rune') {
          player.runes = Math.min(player.maxRunes, player.runes + 1);
          particles.floatingText(p.x, p.y - 8, '+1 符文', '#4de8ff', 0.95);
        } else {
          player.souls += p.value;
          particles.floatingText(p.x, p.y - 8, `+${p.value} 魂晶`, '#fbbf24', 0.9);
        }
        audio.play('pickup');
        this.pickups.splice(i, 1);
      }
    }
  }
}
