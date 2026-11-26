import { Game } from './game/Game.js';

const screens = {
  loading: document.getElementById('screen-loading'),
  title: document.getElementById('screen-title'),
  pause: document.getElementById('screen-pause'),
  controls: document.getElementById('screen-controls'),
  settings: document.getElementById('screen-settings'),
  gameover: document.getElementById('screen-gameover'),
  victory: document.getElementById('screen-victory'),
};

const hudEl = document.getElementById('hud');
const crtEl = document.getElementById('crt-overlay');
const loadBar = document.getElementById('load-bar');
const loadText = document.getElementById('load-text');

const hpFill = document.getElementById('hud-hp-fill');
const hpDelay = document.getElementById('hud-hp-delay');
const hpText = document.getElementById('hud-hp-text');
const runesEl = document.getElementById('hud-runes');
const flasksEl = document.getElementById('hud-flasks');
const soulsEl = document.getElementById('hud-souls');
const comboEl = document.getElementById('hud-combo');
const comboNum = document.getElementById('hud-combo-num');
const zoneToast = document.getElementById('zone-toast');
const zoneTitle = document.getElementById('zone-toast-title');
const zoneSub = document.getElementById('zone-toast-sub');

const bossHud = document.getElementById('boss-hud');
const bossPhaseTag = document.getElementById('boss-phase-tag');
const bossHpFill = document.getElementById('boss-hp-fill');
const bossHpDelay = document.getElementById('boss-hp-delay');

let settingsReturnTarget = 'title';

const ui = {
  setLoadingProgress(ratio) {
    loadBar.style.width = `${Math.round(ratio * 100)}%`;
    if (ratio >= 1) loadText.textContent = '准备就绪';
  },

  showScreen(name) {
    Object.values(screens).forEach((el) => el.classList.remove('active'));
    if (name === 'hud') {
      hudEl.classList.remove('hidden');
      return;
    }
    if (name === 'title' || name === 'loading') {
      hudEl.classList.add('hidden');
    } else {
      hudEl.classList.remove('hidden');
    }
    if (screens[name]) screens[name].classList.add('active');
  },

  showZoneToast(title, sub) {
    zoneTitle.textContent = title;
    zoneSub.textContent = sub;
    zoneToast.classList.remove('hidden');
  },

  hideZoneToast() {
    zoneToast.classList.add('hidden');
  },

  updateHud(game) {
    const p = game.player;
    hpFill.style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
    hpDelay.style.width = `${Math.max(0, (p.displayHp / p.maxHp) * 100)}%`;
    hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;

    const fullPips = Math.floor(p.runes);
    const pipNodes = runesEl.querySelectorAll('.pip');
    pipNodes.forEach((node, idx) => {
      node.classList.toggle('full', idx < fullPips);
    });

    flasksEl.textContent = String(p.flasks);
    soulsEl.textContent = String(p.souls);

    if (p.comboCounter >= 2) {
      comboEl.classList.remove('hidden');
      comboNum.textContent = String(p.comboCounter);
    } else {
      comboEl.classList.add('hidden');
    }

    const b = game.level.boss;
    if (b.active && !b.defeated) {
      bossHud.classList.remove('hidden');
      bossPhaseTag.textContent = b.phase === 2 ? '第二阶段 · 深渊觉醒' : '第一阶段';
      bossHpFill.style.width = `${Math.max(0, (b.hp / b.maxHp) * 100)}%`;
      bossHpDelay.style.width = `${Math.max(0, (b.displayHp / b.maxHp) * 100)}%`;
    } else {
      bossHud.classList.add('hidden');
    }
  },

  showGameOver(cause, deaths) {
    document.getElementById('death-cause').textContent = `败于 ${cause} · 累计陨落 ${deaths} 次`;
    this.showScreen('gameover');
  },

  showVictory(game) {
    const mins = String(Math.floor(game.runTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(game.runTime % 60)).padStart(2, '0');
    document.getElementById('stat-time').textContent = `${mins}:${secs}`;
    document.getElementById('stat-parry').textContent = String(game.player.parryCount);
    document.getElementById('stat-combo').textContent = String(game.player.maxCombo);
    document.getElementById('stat-dmg').textContent = String(game.player.damageTaken);
    document.getElementById('stat-secrets').textContent = `${game.level.secretsFound} / ${game.level.totalSecrets}`;
    document.getElementById('stat-souls').textContent = String(game.player.souls);

    let score = 100 - game.deaths * 20 - Math.floor(game.player.damageTaken / 18) + game.player.parryCount * 6 + game.level.secretsFound * 10;
    const rank = score >= 95 ? 'S' : score >= 75 ? 'A' : score >= 55 ? 'B' : 'C';
    document.getElementById('victory-rank').textContent = rank;
    this.showScreen('victory');
  },
};

const canvas = document.getElementById('game-canvas');
const game = new Game(canvas, ui);
window.__knightsBlade = game; // Helpful debug inspection hook

// UI Bindings
document.getElementById('btn-start').addEventListener('click', () => game.startNewGame());
document.getElementById('btn-controls').addEventListener('click', () => {
  game.audio.play('uiClick');
  ui.showScreen('controls');
});
document.getElementById('btn-controls-back').addEventListener('click', () => {
  game.audio.play('uiClick');
  ui.showScreen('title');
});

const openSettings = (from) => {
  settingsReturnTarget = from;
  game.audio.play('uiClick');
  ui.showScreen('settings');
};
document.getElementById('btn-settings-title').addEventListener('click', () => openSettings('title'));
document.getElementById('btn-settings-pause').addEventListener('click', () => openSettings('pause'));
document.getElementById('btn-settings-back').addEventListener('click', () => {
  game.audio.play('uiClick');
  ui.showScreen(settingsReturnTarget);
});

document.getElementById('btn-pause').addEventListener('click', () => game.togglePause());
document.getElementById('btn-resume').addEventListener('click', () => game.togglePause());
document.getElementById('btn-checkpoint').addEventListener('click', () => game.respawnAtCheckpoint());
document.getElementById('btn-restart-pause').addEventListener('click', () => game.startNewGame());
document.getElementById('btn-to-title').addEventListener('click', () => {
  game.audio.play('uiClick');
  game.mode = 'title';
  game.audio.setMusicMode('title');
  ui.showScreen('title');
});

document.getElementById('btn-respawn').addEventListener('click', () => game.respawnAtCheckpoint());
document.getElementById('btn-restart-death').addEventListener('click', () => game.startNewGame());
document.getElementById('btn-replay').addEventListener('click', () => game.startNewGame());
document.getElementById('btn-victory-title').addEventListener('click', () => {
  game.audio.play('uiClick');
  game.mode = 'title';
  game.audio.setMusicMode('title');
  ui.showScreen('title');
});

const muteBtn = document.getElementById('btn-mute');
muteBtn.addEventListener('click', () => {
  game.audio.muted = !game.audio.muted;
  game.audio.setVolumes(game.settings.bgmVol, game.settings.sfxVol, game.audio.muted);
  muteBtn.textContent = game.audio.muted ? '🔇' : '🔊';
});

document.getElementById('opt-bgm').addEventListener('input', (e) => {
  game.settings.bgmVol = parseFloat(e.target.value);
  game.audio.setVolumes(game.settings.bgmVol, game.settings.sfxVol, game.audio.muted);
});
document.getElementById('opt-sfx').addEventListener('input', (e) => {
  game.settings.sfxVol = parseFloat(e.target.value);
  game.audio.setVolumes(game.settings.bgmVol, game.settings.sfxVol, game.audio.muted);
});
document.getElementById('opt-crt').addEventListener('change', (e) => {
  game.settings.crt = e.target.checked;
  crtEl.classList.toggle('off', !e.target.checked);
});
document.getElementById('opt-shake').addEventListener('change', (e) => {
  game.settings.shakeScale = e.target.checked ? 1 : 0;
});

const touchEl = document.getElementById('touch-controls');
const touchChk = document.getElementById('opt-touch');
if ('ontouchstart' in window && navigator.maxTouchPoints > 0) {
  touchEl.classList.remove('hidden');
  touchChk.checked = true;
}
touchChk.addEventListener('change', (e) => {
  touchEl.classList.toggle('hidden', !e.target.checked);
});

for (const btn of touchEl.querySelectorAll('[data-act]')) {
  const act = btn.dataset.act;
  const start = (e) => { e.preventDefault(); game.input.setVirtual(act, true); };
  const end = (e) => { e.preventDefault(); game.input.setVirtual(act, false); };
  btn.addEventListener('touchstart', start, { passive: false });
  btn.addEventListener('touchend', end, { passive: false });
  btn.addEventListener('mousedown', start);
  btn.addEventListener('mouseup', end);
  btn.addEventListener('mouseleave', end);
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && game.mode === 'title') {
    game.startNewGame();
  }
});

window.__knightsBlade = game;
game.init();
