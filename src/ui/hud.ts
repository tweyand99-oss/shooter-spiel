import type { HudState } from '../engine/game';

/** Anzeige im Spiel: Bildrand bei wenig Leben, Munition, Punkte, Runde, Hinweise. */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly vignette: HTMLDivElement;
  private readonly flash: HTMLDivElement;
  private readonly roundEl: HTMLDivElement;
  private readonly ammoEl: HTMLDivElement;
  private readonly pointsEl: HTMLDivElement;
  private readonly healthFill: HTMLElement;
  private readonly healthBar: HTMLDivElement;
  private readonly vestRow: HTMLDivElement;
  private readonly vestFill: HTMLElement;
  private readonly staminaBar: HTMLDivElement;
  private readonly staminaFill: HTMLElement;
  private readonly vestTier: HTMLSpanElement;
  private readonly matesEl: HTMLDivElement;
  private readonly holdFill: HTMLElement;
  private readonly promptText: HTMLSpanElement;
  private readonly downEl: HTMLDivElement;
  private readonly perksEl: HTMLDivElement;
  private readonly requestEl: HTMLDivElement;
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
    // unten links: Runde | Punkte, Lebensleiste, Westenleiste
    const left = el('div', 'hud-links');
    const status = el('div', 'hud-status');
    this.pointsEl = el('div', 'punkte');
    this.healthBar = el('div', 'hud-balken leben');
    this.healthFill = document.createElement('i');
    this.healthBar.appendChild(this.healthFill);
    this.vestRow = el('div', 'hud-weste');
    this.vestTier = document.createElement('span');
    const vestBar = el('div', 'hud-balken weste');
    this.vestFill = document.createElement('i');
    vestBar.appendChild(this.vestFill);
    this.vestRow.append(this.vestTier, vestBar);
    this.vestRow.hidden = true;
    this.staminaBar = el('div', 'hud-balken ausdauer');
    this.staminaFill = document.createElement('i');
    this.staminaBar.appendChild(this.staminaFill);
    this.staminaBar.hidden = true;
    this.perksEl = el('div', 'hud-perks');
    status.append(this.perksEl, this.pointsEl, this.healthBar, this.vestRow, this.staminaBar);
    left.append(this.roundEl, status);
    this.matesEl = el('div', 'hud-mitspieler');
    this.promptEl = el('div', 'hud-hinweis');
    this.promptText = document.createElement('span');
    const hold = el('div', 'halten');
    this.holdFill = document.createElement('i');
    hold.appendChild(this.holdFill);
    this.promptEl.append(this.promptText, hold);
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
    this.downEl = el('div', 'hud-boden');
    this.downEl.hidden = true;
    this.requestEl = el('div', 'hud-anfrage');
    this.requestEl.hidden = true;
    this.root.append(this.downEl, this.requestEl);
    this.root.append(this.vignette, this.flash, left, this.matesEl, this.ammoEl, this.promptEl, this.toastEl, this.crossEl, this.bossEl, this.doubleEl, this.specialEl);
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
    const typ = s.ammoType ? ` <em class="art">◆ ${s.ammoType}</em>` : '';
    const ammoHtml = `<span class="waffe"${s.weaponColor ? ` style="color:${s.weaponColor}"` : ''}>${s.weapon}${typ}</span><span class="zahl">${s.reloading ? 'Nachladen …' : `${s.ammo} <small>/ ${s.reserve === Infinity ? '∞' : s.reserve}</small>`}</span><span class="tipp">${reloadHint}</span>`;
    if (this.changed('ammo', ammoHtml)) {
      this.ammoEl.innerHTML = ammoHtml;
      this.ammoEl.classList.toggle('leer', s.ammo === 0);
    }

    const own = String(s.points[localIndex] ?? 0);
    if (this.changed('pts', own)) this.pointsEl.textContent = own;
    const perks = s.perks.map((p) => `<i title="${p.name}" style="background:${p.color}">${p.icon}</i>`).join('');
    if (this.changed('perks', perks)) this.perksEl.innerHTML = perks;
    const hp = Math.max(0, Math.min(1, s.health / s.maxHealth));
    const hpW = `${(hp * 100).toFixed(0)}%`;
    if (this.changed('hp', hpW)) {
      this.healthFill.style.width = hpW;
      this.healthBar.classList.toggle('knapp', hp < 0.35);
    }
    const vest = s.vest ? `${s.vest.tier}|${(s.vest.frac * 100).toFixed(0)}` : '';
    if (this.changed('vest', vest)) {
      this.vestRow.hidden = !s.vest;
      if (s.vest) {
        this.vestTier.textContent = ['I', 'II', 'III'][s.vest.tier - 1] ?? '';
        this.vestFill.style.width = `${(s.vest.frac * 100).toFixed(0)}%`;
      }
    }
    const st = `${Math.round(s.stamina * 50)}`; // 2-%-Schritte, DOM nur bei Änderung
    if (this.changed('stamina', st)) {
      this.staminaBar.hidden = s.stamina >= 1;
      this.staminaFill.style.width = `${(s.stamina * 100).toFixed(0)}%`;
      this.staminaBar.classList.toggle('leer', s.stamina < 0.3);
    }
    const mates = s.mates.map((m) => `<div><span>Mitspieler</span><b>${m.points}</b><div class="hud-balken"><i style="width:${(m.health * 100).toFixed(0)}%"></i></div></div>`).join('');
    if (this.changed('mates', mates)) this.matesEl.innerHTML = mates;

    if (this.changed('prompt', `${s.prompt ?? ''}|${s.promptAfford}`)) {
      this.promptText.textContent = s.prompt ?? '';
      this.promptEl.hidden = !s.prompt;
      this.promptEl.classList.toggle('arm', !s.promptAfford); // zu wenig Punkte → ausgegraut
    }
    // Paket 3: am Boden / ausgeblutet
    let down = '';
    if (s.down) {
      down = s.down.self !== null
        ? `AM BODEN · du stehst in ${Math.ceil(s.down.self)} s wieder auf`
        : s.down.revive > 0 ? `WIRST WIEDERBELEBT … ${Math.round(s.down.revive * 100)} %` : `AM BODEN · verblutest in ${Math.ceil(s.down.bleed)} s`;
    } else if (s.out) down = 'AUSGEBLUTET · zurück in der nächsten Runde';
    if (this.changed('down', down)) { this.downEl.textContent = down; this.downEl.hidden = !down; }
    if (this.changed('req', s.request ?? '')) { this.requestEl.textContent = s.request ?? ''; this.requestEl.hidden = !s.request; }

    const hold = `${(s.holdProgress * 100).toFixed(0)}%`;
    if (this.changed('hold', hold)) this.holdFill.style.width = hold;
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
