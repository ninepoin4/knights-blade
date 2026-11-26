/**
 * AssetLoader — Preloads sprite sheets, parallax backdrops, and generates
 * flipped-X and white hit-flash offscreen canvas variants for crisp 60fps pixel rendering.
 */
export class AssetLoader {
  constructor() {
    this.images = new Map();
    this.flipped = new Map();
    this.flashWhite = new Map();
    this.manifest = null;
  }

  async loadManifest(url = './assets/sprites/manifest.json') {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      this.manifest = await res.json();
      return this.manifest;
    } catch {
      return null;
    }
  }

  loadImage(key, url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.images.set(key, img);
        this.flipped.set(key, this._createFlipped(img));
        this.flashWhite.set(key, this._createWhiteMask(img, false));
        this.flashWhite.set(`${key}__flip`, this._createWhiteMask(img, true));
        resolve({ key, ok: true, img });
      };
      img.onerror = () => {
        resolve({ key, ok: false, img: null });
      };
      img.src = url;
    });
  }

  async loadAll(entries, onProgress) {
    let loaded = 0;
    const total = Math.max(1, entries.length);
    const tasks = entries.map(async ([key, url]) => {
      const res = await this.loadImage(key, url);
      loaded += 1;
      if (onProgress) onProgress(loaded / total, key, res.ok);
      return res;
    });
    return Promise.all(tasks);
  }

  get(key) {
    return this.images.get(key) || null;
  }

  getFlipped(key) {
    return this.flipped.get(key) || null;
  }

  getFlash(key, flipX = false) {
    return this.flashWhite.get(flipX ? `${key}__flip` : key) || null;
  }

  _createFlipped(img) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, 0);
    return c;
  }

  _createWhiteMask(img, flipX) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    if (flipX) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(img, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }
}
