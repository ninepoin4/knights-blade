/**
 * Game — Main game loop, combat resolution, hitstop, arena triggers,
 * checkpoint/respawn flow, and UI state synchronization.
 */
import { AssetLoader } from '../engine/AssetLoader.js';
import { Camera } from '../engine/Camera.js';
import { ParticleSystem } from '../engine/ParticleSystem.js';
import { InputManager } from '../engine/InputManager.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { Player } from './Player.js';
import { ProjectileManager } from './Projectiles.js';
import { SanctumLevel } from '../level/SanctumLevel.js';
import { LevelRenderer } from '../level/LevelRenderer.js';

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.ui = ui;

    this.assets = new AssetLoader();
    this.cam = new Camera(640, 360);
    this.particles = new ParticleSystem();
    this.input = new InputManager();
    this.audio = new AudioEngine();
    this.projectiles = new ProjectileManager();
    this.level = new SanctumLevel();
    this.renderer = new LevelRenderer();
    this.player = new Player(96, 14 * 32 - 44);

    this.mode = 'loading'; // loading | title | playing | paused | gameover | victory
    this.hitstop = 0;
    this.time = 0;
    this.runTime = 0;
    this.deaths = 0;
    this.enemiesSlain = 0;
    this.lastZoneName = '';
    this.zoneToastTimer = 0;

    this.settings = {
      crt: true,
      shakeScale: 1,
      bgmVol: 0.48,
      sfxVol: 0.78,
    };

    this._lastTs = 0;
    this._acc = 0;
    this._raf = null;
  }

  async init() {
    const baseEntries = [
      ['knight_idle', './assets/sprites/knight_idle_raw_px.png'],
      ['skeleton', './assets/sprites/skeleton_raw_px.png'],
      ['crossbowman', './assets/sprites/crossbowman_raw_px.png'],
      ['gargoyle', './assets/sprites/gargoyle_raw_px.png'],
      ['halberdier', './assets/sprites/halberdier_raw_px.png'],
    ];

    // Load optional multi-frame AutoDL-derived sprites if present in manifest
    const manifest = await this.assets.loadManifest('./assets/sprites/manifest.json');
    if (manifest && Array.isArray(manifest.entries)) {
      for (const item of manifest.entries) {
        baseEntries.push([item.key, item.url]);
      }
    }

    await Promise.all([
      this.assets.loadAll(baseEntries, (ratio) => {
        this.ui.setLoadingProgress(ratio);
      }),
      this.audio.loadManifest('./assets/audio/manifest.json'),
    ]);

    this.cam.setWorldBounds(this.level.width, this.level.height);
    this.particles.initAmbient(this.level.width, this.level.height);
    this.cam.snapTo(this.player.centerX, this.player.centerY);

    this.mode = 'title';
    this.ui.showScreen('title');
    this.startLoop();
  }

  startLoop() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._lastTs = performance.now();
    const tick = (now) => {
      const rawDt = Math.min(0.05, (now - this._lastTs) / 1000);
      this._lastTs = now;
      this.frame(rawDt);
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }

  startNewGame() {
    this.audio.unlock();
    this.audio.play('uiClick');
    this.level = new SanctumLevel();
    this.projectiles.clear();
    this.player = new Player(96, 14 * 32 - 44);
    this.cam.setLockBounds(null);
    this.cam.setWorldBounds(this.level.width, this.level.height);
    this.cam.snapTo(this.player.centerX, this.player.centerY);
    this.particles.initAmbient(this.level.width, this.level.height);

    this.runTime = 0;
    this.deaths = 0;
    this.enemiesSlain = 0;
    this.lastZoneName = '';
    this.mode = 'playing';
    this.ui.showScreen('hud');
    this.audio.setMusicMode('explore');
    this._announceZone(this.level.getZoneForX(this.player.centerX));
  }

  respawnAtCheckpoint() {
    this.audio.play('uiClick');
    const sx = this.player.spawnX;
    const sy = this.player.spawnY;
    const maxHp = this.player.maxHp;
    const baseDamage = this.player.baseDamage;
    const souls = this.player.souls;
    const parryCount = this.player.parryCount;
    const maxCombo = this.player.maxCombo;

    this.player.reset(sx, sy);
    this.player.maxHp = maxHp;
    this.player.hp = maxHp;
    this.player.displayHp = maxHp;
    this.player.baseDamage = baseDamage;
    this.player.souls = souls;
    this.player.parryCount = parryCount;
    this.player.maxCombo = maxCombo;

    this.projectiles.clear();
    this.cam.setLockBounds(null);

    // Reset Boss & Guard Hall if unfinished so retry is fair
    if (!this.level.bossCleared) {
      this.level.boss.reset();
      this.level.bossStarted = false;
      this.level.setGateCols(173, false);
    }
    if (!this.level.guardHallCleared) {
      this.level.guardHallTriggered = false;
      this.level.setGateCols(134, false);
      this.level.setGateCols(156, false);
      for (const e of this.level.enemies) {
        if (e.arenaTag === 'guardHall') {
          e.x = e.spawnX; e.y = e.spawnY; e.hp = e.maxHp; e.state = 'patrol';
        }
      }
    }

    this.cam.snapTo(this.player.centerX, this.player.centerY);
    this.mode = 'playing';
    this.ui.showScreen('hud');
    this.audio.setMusicMode('explore');
  }

  togglePause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.audio.play('uiClick');
      this.ui.showScreen('pause');
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      this.audio.play('uiClick');
      this.ui.showScreen('hud');
    }
  }

  frame(rawDt) {
    this.time += rawDt;

    if (this.input.justPressed('pause') && (this.mode === 'playing' || this.mode === 'paused')) {
      this.togglePause();
      this.input.tick(rawDt);
      return;
    }

    if (this.mode === 'playing') {
      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - rawDt);
        this.cam.update(rawDt, this.player.centerX, this.player.centerY, this.player.facing, this.settings);
      } else {
        const FIXED = 1 / 60;
        this._acc = Math.min(0.1, this._acc + rawDt);
        while (this._acc >= FIXED) {
          this.fixedUpdate(FIXED);
          this._acc -= FIXED;
        }
      }
      this.ui.updateHud(this);
    } else if (this.mode === 'title') {
      this.cam.x = (this.cam.x + rawDt * 18) % 1200;
      this.particles.update(rawDt, this.level.width, this.level.height);
    }

    this.render();
    this.input.tick(rawDt);
  }

  fixedUpdate(dt) {
    this.runTime += dt;

    // Zone banner detection
    const z = this.level.getZoneForX(this.player.centerX);
    if (z.name !== this.lastZoneName) {
      this._announceZone(z);
    }
    if (this.zoneToastTimer > 0) {
      this.zoneToastTimer -= dt;
      if (this.zoneToastTimer <= 0) this.ui.hideZoneToast();
    }

    this.player.update(dt, this.input, this.level, this.particles, this.projectiles, this.audio, this.cam);

    // Spike / chasm check
    const spike = this.level.checkSpikeHit(this.player);
    if (spike) {
      const res = this.player.receiveAttack(18, spike.x, this.particles, this.audio, this.cam, true);
      if (res === 'killed') this._onPlayerKilled('深渊尖刺');
    }
    if (this.player.y > this.level.height + 40) {
      const res = this.player.receiveAttack(20, this.player.centerX, this.particles, this.audio, this.cam, true);
      if (res === 'killed') this._onPlayerKilled('坠入断崖');
    }

    // Bonfire interactions
    for (const bf of this.level.bonfires) {
      const near = Math.hypot(this.player.centerX - bf.x, this.player.footY - bf.y) < 42;
      if (near && (!bf.lit || this.input.justPressed('interact'))) {
        const firstLit = !bf.lit;
        bf.lit = true;
        this.player.restoreAtBonfire(bf.x - 11, bf.y);
        if (firstLit || this.input.justPressed('interact')) {
          this.audio.play('bonfireLit');
          this.particles.ring(bf.x, bf.y - 16, 48, '#38bdf8', 0.35, 3);
          this.particles.floatingText(bf.x, bf.y - 34, '圣火已点燃 · 生命与圣瓶恢复', '#7dd3fc', 0.95);
        }
      }
    }

    // Relic pickups
    for (const rel of this.level.relics) {
      if (rel.collected) continue;
      if (Math.hypot(this.player.centerX - rel.x, this.player.centerY - rel.y) < 26) {
        rel.collected = true;
        this.level.secretsFound += 1;
        if (rel.kind === 'hp') {
          this.player.maxHp += 25;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + 45);
        } else {
          this.player.baseDamage += 5;
        }
        this.audio.play('bonfireLit');
        this.particles.ring(rel.x, rel.y, 44, '#4ade80', 0.35, 3);
        this.particles.floatingText(rel.x, rel.y - 14, rel.label, '#fde047', 1.0);
      }
    }

    // Guard Hall Arena Gate Trigger
    if (!this.level.guardHallTriggered && !this.level.guardHallCleared && this.player.x > 136 * 32) {
      this.level.guardHallTriggered = true;
      this.level.setGateCols(134, true);
      this.level.setGateCols(156, true);
      this.audio.play('gateSlam');
      this.cam.addTrauma(0.28);
      this.ui.showZoneToast('守卫大厅封锁', '击败黑曜重甲卫士以开启铁闸');
      this.zoneToastTimer = 3.0;
    }
    if (this.level.guardHallTriggered && !this.level.guardHallCleared) {
      const remaining = this.level.enemies.some((e) => e.arenaTag === 'guardHall' && e.state !== 'dead');
      if (!remaining) {
        this.level.guardHallCleared = true;
        this.level.setGateCols(134, false);
        this.level.setGateCols(156, false);
        this.audio.play('gateSlam');
        this.cam.addTrauma(0.22);
        this.particles.floatingText(this.player.centerX, this.player.y - 16, '铁闸已升起', '#4ade80', 1.05);
      }
    }

    // Boss Arena Trigger
    if (!this.level.bossStarted && !this.level.bossCleared && this.player.x > 176.5 * 32) {
      this.level.bossStarted = true;
      this.level.setGateCols(173, true);
      this.cam.setLockBounds({ minX: 173 * 32, maxX: 211 * 32, minY: 0, maxY: 640 });
      this.level.boss.startEncounter(this.audio, this.cam);
      this.audio.setMusicMode('boss');
      this.ui.showZoneToast('黑曜守望者 · 莫德雷德', 'Mordred, The Obsidian Warden');
      this.zoneToastTimer = 3.2;
    }

    // Enemies update & combat
    for (const e of this.level.enemies) {
      e.update(dt, this.player, this.level, this.particles, this.projectiles, this.audio);
    }

    // Boss update
    this.level.boss.update(dt, this.player, this.level, this.particles, this.projectiles, this.audio, this.cam);
    if (this.level.boss.defeated && !this.level.bossCleared && this.level.boss.deadTimer > 1.2) {
      this.level.bossCleared = true;
      this.level.setGateCols(210, false);
      this.cam.setLockBounds(null);
      this.audio.setMusicMode('explore');
      this.player.souls += 500;
      this.ui.showZoneToast('誓约解放 · 前往黎明祭坛', '通往光明的石门已开启');
      this.zoneToastTimer = 3.5;
    }

    // Dawn Altar Victory Trigger
    if (this.level.bossCleared && !this.level.dawnAltar.activated) {
      const da = this.level.dawnAltar;
      if (Math.hypot(this.player.centerX - (da.x + 24), this.player.footY - da.y) < 42) {
        da.activated = true;
        this.player.state = 'victory';
        this.mode = 'victory';
        this.audio.setMusicMode('victory');
        this.ui.showVictory(this);
      }
    }

    // Player Melee Hitbox vs Enemies, Props, Boss
    const atkBox = this.player.getActiveAttackBox();
    if (atkBox) {
      // Destructible props
      for (const pr of this.level.props) {
        if (pr.hp <= 0) continue;
        if (rectsOverlap(atkBox, pr)) {
          pr.hp = 0;
          this.audio.play('crateBreak');
          this.particles.burst(pr.x + pr.w * 0.5, pr.y + pr.h * 0.5, 12, {
            color: pr.kind === 'crystal' ? ['#38bdf8', '#e0f2fe'] : ['#92400e', '#cbd5e1'],
            speedMin: 40,
            speedMax: 150,
          });
          if (pr.kind === 'crystal') {
            this.level.spawnPickup(pr.x + 8, pr.y + 8, 'heal', 22);
            this.level.spawnPickup(pr.x + 10, pr.y + 8, 'rune', 1);
          } else {
            this.level.spawnPickup(pr.x + 8, pr.y + 8, Math.random() < 0.35 ? 'heal' : 'soul', Math.random() < 0.35 ? 16 : 25);
          }
        }
      }

      // Enemies
      for (const e of this.level.enemies) {
        if (e.state === 'dead' || this.player.attackHitSet.has(e.id)) continue;
        if (rectsOverlap(atkBox, e)) {
          this.player.attackHitSet.add(e.id);
          const didHit = e.takeDamage(atkBox.damage, this.player.centerX, atkBox.heavy, this.particles, this.audio, this.cam);
          if (didHit) {
            this.player.registerComboHit();
            this.hitstop = atkBox.heavy ? 0.068 : 0.042;
            if (Math.random() < 0.5 || atkBox.heavy) {
              this.player.runes = Math.min(this.player.maxRunes, this.player.runes + (atkBox.heavy ? 0.5 : 0.35));
            }
            if (e.state === 'dead') {
              this.enemiesSlain += 1;
              this.level.spawnPickup(e.centerX, e.centerY, 'soul', e.soulsReward);
              if (Math.random() < 0.35) this.level.spawnPickup(e.centerX, e.centerY, 'heal', 18);
            }
          }
          if (this.player.state === 'plunge') this.player.vy = -245; // pogo bounce!
        }
      }

      // Boss
      const boss = this.level.boss;
      if (boss.active && !boss.defeated && !this.player.attackHitSet.has('boss')) {
        if (rectsOverlap(atkBox, boss)) {
          this.player.attackHitSet.add('boss');
          const didHit = boss.takeDamage(atkBox.damage, atkBox.heavy, this.particles, this.audio, this.cam);
          if (didHit) {
            this.player.registerComboHit();
            this.hitstop = atkBox.heavy ? 0.072 : 0.045;
            this.player.runes = Math.min(this.player.maxRunes, this.player.runes + 0.35);
          }
          if (this.player.state === 'plunge') this.player.vy = -255;
        }
      }
    }

    // Enemy Melee Hitboxes vs Player
    for (const e of this.level.enemies) {
      const eBox = e.getActiveAttackBox();
      if (eBox && rectsOverlap(eBox, this.player)) {
        e.attackDidHit = true;
        const res = this.player.receiveAttack(eBox.damage, e.centerX, this.particles, this.audio, this.cam);
        if (res === 'parried') {
          this.hitstop = 0.11;
          e.onParried(this.particles);
        } else if (res === 'killed') {
          this._onPlayerKilled(e.name);
        }
      }
    }

    // Boss Melee Hitbox vs Player
    const bBox = this.level.boss.getActiveAttackBox();
    if (bBox && rectsOverlap(bBox, this.player)) {
      this.level.boss.attackDidHit = true;
      const res = this.player.receiveAttack(bBox.damage, this.level.boss.centerX, this.particles, this.audio, this.cam);
      if (res === 'parried') {
        this.hitstop = 0.11;
        this.level.boss.onParried(this.particles);
      } else if (res === 'killed') {
        this._onPlayerKilled('黑曜守望者 · 莫德雷德');
      }
    }

    // Projectiles & Spikes
    this.projectiles.update(dt, this.level, this.particles, this.audio);
    for (let i = this.projectiles.items.length - 1; i >= 0; i--) {
      const pr = this.projectiles.items[i];
      const pRect = { x: pr.x - pr.w * 0.5, y: pr.y - pr.h * 0.5, w: pr.w, h: pr.h };
      if (pr.team === 'player') {
        for (const e of this.level.enemies) {
          if (e.state === 'dead' || pr.hitIds.has(e.id)) continue;
          if (rectsOverlap(pRect, e)) {
            pr.hitIds.add(e.id);
            e.takeDamage(pr.damage, pr.x - pr.dir * 20, true, this.particles, this.audio, this.cam, true);
            this.player.registerComboHit();
            if (e.state === 'dead') {
              this.enemiesSlain += 1;
              this.level.spawnPickup(e.centerX, e.centerY, 'soul', e.soulsReward);
            }
          }
        }
        const boss = this.level.boss;
        if (boss.active && !boss.defeated && !pr.hitIds.has('boss') && rectsOverlap(pRect, boss)) {
          pr.hitIds.add('boss');
          boss.takeDamage(pr.damage, true, this.particles, this.audio, this.cam);
          this.player.registerComboHit();
        }
      } else {
        if (rectsOverlap(pRect, this.player)) {
          const res = this.player.receiveAttack(pr.damage, pr.x, this.particles, this.audio, this.cam);
          if (res === 'parried' && pr.parryable) {
            // Reflect projectile back at enemies!
            pr.team = 'player';
            pr.vx = -pr.vx * 1.4;
            pr.vy = -pr.vy;
            pr.dir = -pr.dir;
            pr.damage = Math.round(pr.damage * 2.4);
            pr.color = '#fde047';
            this.hitstop = 0.08;
          } else if (res === 'hit' || res === 'blocked') {
            this.projectiles.items.splice(i, 1);
          } else if (res === 'killed') {
            this.projectiles.items.splice(i, 1);
            this._onPlayerKilled('远程投射物');
          }
        }
      }
    }

    for (const sp of this.projectiles.spikes) {
      if (sp.phase === 'erupt' && !sp.hitPlayer) {
        const sRect = { x: sp.x - 10, y: sp.groundY - 46, w: 20, h: 46 };
        if (rectsOverlap(sRect, this.player)) {
          sp.hitPlayer = true;
          const res = this.player.receiveAttack(sp.damage, sp.x, this.particles, this.audio, this.cam);
          if (res === 'killed') this._onPlayerKilled('黑曜地刺');
        }
      }
    }

    this.level.updatePickups(dt, this.player, this.particles, this.audio);
    this.particles.update(dt, this.level.width, this.level.height);
    this.cam.update(dt, this.player.centerX, this.player.centerY, this.player.facing, this.settings);
  }

  _announceZone(z) {
    this.lastZoneName = z.name;
    this.ui.showZoneToast(z.name, z.sub);
    this.zoneToastTimer = 2.8;
  }

  _onPlayerKilled(cause) {
    this.deaths += 1;
    this.mode = 'gameover';
    this.audio.setMusicMode('gameover');
    setTimeout(() => {
      if (this.mode === 'gameover') this.ui.showGameOver(cause, this.deaths);
    }, 650);
  }

  render() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, this.cam.viewW, this.cam.viewH);

    this.renderer.renderBackground(ctx, this.cam, this.time, this.assets);
    this.particles.renderAmbient(ctx, this.cam);
    this.renderer.renderWorld(ctx, this.level, this.cam, this.time, this.player, this.assets);

    this.particles.renderAfterimages(ctx, this.cam);
    for (const e of this.level.enemies) {
      e.render(ctx, this.cam, this.assets);
    }
    this.level.boss.render(ctx, this.cam, this.assets);
    this.player.render(ctx, this.cam, this.assets);
    this.projectiles.render(ctx, this.cam);
    this.particles.renderForeground(ctx, this.cam);
    this.renderer.renderForeground(ctx, this.level, this.cam, this.time);
  }
}
