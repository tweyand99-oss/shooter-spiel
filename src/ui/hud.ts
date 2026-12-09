import type { HudState } from '../engine/game';

/** Anzeige im Spiel: Bildrand bei wenig Leben, Munition, Punkte, Runde, Hinweise. */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly vignette: HTMLDivElement;
  private readonly flash: HTMLDivElement;
  private readonly roundEl: HTMLDivElement;
  private readonly ammoEl: HTMLDivElement;
  private readonly pointsEl: HTMLDivElement;
  private readonly promptEl: HTMLDivElement;
  private readonly toastEl: HTMLDivElement;
  private readonly crossEl: HTMLDivElement;
  private readonly bossEl: HTMLDivElement;
  private readonly doubleEl: HTMLDivElement;
  private readonly specialEl: HTMLDivElement;
  private specialLeft = 0;
  private readonly bossName: HTMLDivElement;
  private readonly bossFill: HTMLElement;
  private toastLeft = 0;
  private flashLeft = 0;
  private lastRound = 0;
  /** Zuletzt geschriebene Werte: das DOM wird nur bei Änderungen angefasst. */
  private readonly last = new Map<string, string>();

  private changed(key: string, value: string): boolean {
    if (this.last.get(key) === value) return false;
    this.last.set(key, value);
    return true;
  }

  constructor(parent: HTMLElement = document.body) {
    this.root = el('div', 'hud');
    this.vignette = el('div', 'hud-vignette');
    this.flash = el('div', 'hud-flash');
    this.roundEl = el('div', 'hud-runde');
    this.ammoEl = el('div', 'hud-munition');
    this.pointsEl = el('div', 'hud-punkte');
    this.promptEl = el('div', 'hud-hinweis');
    this.toastEl = el('div', 'hud-meldung');
    this.crossEl = el('div', 'hud-fadenkreuz');
    this.bossEl = el('div', 'hud-boss');
    this.bossName = el('div', 'name');
    const bar = el('div', 'leiste');
    this.bossFill = document.createElement('i');
    bar.appendChild(this.bossFill);
    this.bossEl.append(this.bossName, bar);
    this.bossEl.hidden = true;
    this.doubleEl = el('div', 'hud-doppelt');
    this.doubleEl.hidden = true;
    this.specialEl = el('div', 'hud-sonder');
    this.specialEl.hidden = true;
    this.root.append(this.vignette, this.flash, this.roundEl, this.ammoEl, this.pointsEl, this.promptEl, this.toastEl, this.crossEl, this.bossEl, this.doubleEl, this.specialEl);
    parent.appendChild(this.root);
    this.visible = false;
  }

  set visible(v: boolean) { this.root.hidden = !v; }

  /** Kurze Meldung in der Bildmitte. */
  toast(text: string, sec = 3) {
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    this.toastLeft = sec;
  }

  /** Große Meldung für Sonderrunden. */
  special(text: string, cls = '', sec = 4) {
    this.specialEl.textContent = text;
    this.specialEl.className = `hud-sonder ${cls}`.trim();
    this.specialEl.hidden = false;
    this.specialLeft = sec;
  }

  hurtFlash() { this.flashLeft = 0.25; }

  update(s: HudState, dt: number, localIndex: number) {
    // Leben: roter Bildrand, stärker je weniger Leben
    const danger = s.dead ? 1 : Math.max(0, 1 - s.health / 70);
    const vig = danger.toFixed(2);
    if (this.changed('vig', vig)) this.vignette.style.opacity = vig;
    this.flashLeft = Math.max(0, this.flashLeft - dt);
    const fl = (this.flashLeft * 2.4).toFixed(2);
    if (this.changed('flash', fl)) this.flash.style.opacity = fl;

    if (s.round !== this.lastRound) {
      this.lastRound = s.round;
      this.roundEl.classList.remove('neu');
      void this.roundEl.offsetWidth; // Animation neu starten
      this.roundEl.classList.add('neu');
    }
    if (this.changed('round', `${s.round}|${s.roundPause}`)) {
      this.roundEl.textContent = strichliste(s.round);
      this.roundEl.title = `Runde ${s.round}`;
      this.roundEl.classList.toggle('pause', s.roundPause);
    }

    const reloadHint = s.ammo === 0 && s.reserve > 0 && !s.reloading ? ` · ${s.reloadKey} Nachladen` : '';
    const ammoHtml = `<span class="waffe">${s.weapon}</span><span class="zahl">${s.reloading ? 'Nachladen …' : `${s.ammo} <small>/ ${s.reserve === Infinity ? '∞' : s.reserve}</small>`}</span><span class="tipp">${reloadHint}</span>`;
    if (this.changed('ammo', ammoHtml)) {
      this.ammoEl.innerHTML = ammoHtml;
      this.ammoEl.classList.toggle('leer', s.ammo === 0);
    }

    const pts = s.points.map((p, i) => `<div class="${i === localIndex ? 'ich' : 'mit'}"><span>${i === localIndex ? 'Du' : 'Mitspieler'}</span><b>${p}</b></div>`).join('');
    if (this.changed('pts', pts)) this.pointsEl.innerHTML = pts;

    if (this.changed('prompt', s.prompt ?? '')) {
      this.promptEl.textContent = s.prompt ?? '';
      this.promptEl.hidden = !s.prompt;
    }
    if (this.changed('dead', String(s.dead))) this.crossEl.hidden = s.dead;

    const dbl = s.doubleSec !== undefined ? `2× Punkte · ${Math.ceil(s.doubleSec)} s` : '';
    if (this.changed('dbl', dbl)) {
      this.doubleEl.hidden = !dbl;
      this.doubleEl.textContent = dbl;
    }

    const boss = s.boss ? `${s.boss.name}|${(s.boss.frac * 100).toFixed(1)}` : '';
    if (this.changed('boss', boss)) {
      this.bossEl.hidden = !s.boss;
      if (s.boss) {
        this.bossName.textContent = s.boss.name;
        this.bossFill.style.width = `${(s.boss.frac * 100).toFixed(1)}%`;
      }
    }

    if (this.specialLeft > 0) {
      this.specialLeft -= dt;
      if (this.specialLeft <= 0) this.specialEl.hidden = true;
    }
    if (this.toastLeft > 0) {
      this.toastLeft -= dt;
      if (this.toastLeft <= 0) this.toastEl.hidden = true;
    }
  }
}

function el(tag: string, cls: string): HTMLDivElement {
  const e = document.createElement(tag) as HTMLDivElement;
  e.className = cls;
  return e;
}

/** Runden als Strichliste bis 5, danach Zahl (Kreide-Stil). */
function strichliste(n: number): string {
  if (n <= 5) return '|'.repeat(n);
  return String(n);
}
