"use client";
/**
 * Phaser 3 arena renderer for TURN-BASED boss fights. The deterministic engine (src/lib/combat/engine.ts)
 * is the source of truth; this file only plays its events back in order: a top-down 3/4 tile courtyard,
 * Y-sorted sprites, the boss, the crowd of player echoes, additive-blend VFX and floating numbers.
 */
import type Phaser from "phaser";
import type { BattleEvent, HeroProfile } from "@/lib/combat/engine";
import type { StageSpec } from "@/lib/combat/stages";
import { ABILITIES, specOf } from "@/lib/combat/abilities";
import { composeHero, type HeroLook } from "@/lib/client/hero-compositor";
import { play } from "@/lib/client/sfx";
import { FRAME, POSE_INDEX, type PoseName } from "@/lib/sprites/hero-manifest";
import monsterSizes from "@/lib/sprites/monster-sizes.json";

/**
 * Logical arena size: 360×640 on a phone, widened (or lengthened) to match the screen's shape so the
 * arena always fills the whole screen — portrait phones get a taller floor, PCs a wide arena.
 */
let VIEW = { w: 360, h: 640 };
let HERO_POS = { x: 92, y: 450 };
let BOSS_POS = { x: 248, y: 360 };
function fitView(el: HTMLElement) {
  const aspect = Math.max(0.3, (el.clientWidth || 360) / (el.clientHeight || 640));
  VIEW = aspect < 360 / 640 ? { w: 360, h: Math.round(Math.min(900, 360 / aspect)) } : { w: Math.round(Math.min(1400, 640 * aspect)), h: 640 };
  const cx = VIEW.w / 2;
  HERO_POS = { x: Math.round(cx - Math.max(88, VIEW.w * 0.2)), y: 450 };
  BOSS_POS = { x: Math.round(cx + Math.max(68, VIEW.w * 0.14)), y: 360 };
}

/** Fully saturated colour for a hue 0–1 (as 0xRRGGBB), for the Mythic rainbow aura. */
function hueColor(h: number): number {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return Math.round(255 * (1 - 0.85 * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return (f(5) << 16) | (f(3) << 8) | f(1);
}
/** Pet rarity aura colours (Common has none; Mythic starts red and cycles the rainbow). */
const PET_AURA: Record<string, number> = { uncommon: 0x73cd4b, rare: 0x1ea7e1, epic: 0xa766e8, legendary: 0xff9a2e, mythic: 0xff3b3b };
const MONSTER_SIZE = (sprite: string) => (monsterSizes as Record<string, number>)[sprite] ?? 48;
/** On-screen height: elite bosses ~150 px, arch-bosses ~200 px, whatever the source grid. */
const displayScale = (sprite: string, archBoss: boolean) => (archBoss ? 200 : 150) / MONSTER_SIZE(sprite);

export interface ArenaOptions {
  stage: StageSpec;
  profile: HeroProfile;
  heroLook: HeroLook;
  echoes: (HeroLook & { name: string })[];
  reducedMotion: boolean;
  onBanner: (text: string, big?: boolean) => void;
  /** PvP: draw this hero (facing left) where the boss usually stands */
  opponentLook?: HeroLook;
}

export interface ArenaController {
  /** Animate one round's events; resolves when the playback is done. */
  playEvents(events: BattleEvent[]): Promise<void>;
  destroy(): void;
}

const wait = (scene: Phaser.Scene, ms: number) => new Promise<void>((r) => scene.time.delayedCall(ms, r));

export async function createArena(parent: HTMLElement, opts: ArenaOptions): Promise<ArenaController> {
  const PhaserLib = (await import("phaser")).default;
  fitView(parent);
  const heroSheet = await composeHero({ ...opts.heroLook, view: "side" });
  const echoSheets = await Promise.all(opts.echoes.slice(0, 18).map((e) => composeHero({ ...e, view: "side" }).catch(() => null)));
  const bossDef = opts.stage.enemies[0].def;
  const opponentSheet = opts.opponentLook ? await composeHero({ ...opts.opponentLook, view: "side" }) : null;
  const bossSize = opponentSheet ? 32 : MONSTER_SIZE(bossDef.sprite);
  const R = opts.reducedMotion;
  // hunters' wolf first, then captured pets (max 3 in total)
  const petSprites = [...(opts.profile.cls === "hunter" ? ["beast-wolf"] : []), ...opts.profile.pets.map((p) => p.sprite)].slice(0, 3);
  const petGrades = [...(opts.profile.cls === "hunter" ? [undefined] : []), ...opts.profile.pets.map((p) => p.grade)].slice(0, 3);
  const PET_SPOTS = [{ dx: -46, dy: 14 }, { dx: -30, dy: -26 }, { dx: -78, dy: -8 }];

  let ready!: (s: ArenaScene) => void;
  const sceneReady = new Promise<ArenaScene>((r) => (ready = r));

  class ArenaScene extends PhaserLib.Scene {
    hero!: Phaser.GameObjects.Sprite;
    boss!: Phaser.GameObjects.Sprite;
    bossShadow!: Phaser.GameObjects.Ellipse;
    pets: Phaser.GameObjects.Sprite[] = [];
    /** Mythic pets' glows cycle through the rainbow */
    petGlows: Phaser.FX.Glow[] = [];
    lastEffect: string | null = null;
    nextPet = 0;
    shieldBubble?: Phaser.GameObjects.Ellipse;
    telegraph?: Phaser.GameObjects.Container;
    echoes: Phaser.GameObjects.Sprite[] = [];
    heroPose: PoseName = "idle0";
    heroPoseUntil = 0;

    constructor() {
      super("arena");
    }

    preload() {
      const bg = opts.stage.zone.bg;
      this.load.spritesheet("floor", `/sprites/arena/floor-${bg}.png`, { frameWidth: 32, frameHeight: 32 });
      this.load.spritesheet("props", `/sprites/arena/props-${bg}.png`, { frameWidth: 32, frameHeight: 48 });
      if (!opponentSheet) this.load.spritesheet("boss", `/sprites/monsters/${bossDef.sprite}.png`, { frameWidth: bossSize, frameHeight: bossSize });
      petSprites.forEach((sp, i) => this.load.spritesheet(`pet-${i}`, `/sprites/monsters/${sp}.png`, { frameWidth: MONSTER_SIZE(sp), frameHeight: MONSTER_SIZE(sp) }));
      this.load.image("glow", "/sprites/fx/glow.png");
      this.load.image("spark", "/sprites/fx/spark.png");
    }

    addHeroTexture(key: string, canvas: HTMLCanvasElement) {
      const tex = this.textures.addCanvas(key, canvas)!;
      for (let i = 0; i < 10; i++) tex.add(i, 0, i * FRAME, 0, FRAME, FRAME);
    }

    create() {
      let s = opts.stage.id * 9973;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let y = 0; y < VIEW.h; y += 32) for (let x = 0; x < VIEW.w; x += 32) this.add.image(x + 16, y + 16, "floor", rnd() < 0.7 ? 0 : 1 + Math.floor(rnd() * 3)).setDepth(-1000);
      for (let x = 0; x < VIEW.w; x += 32) this.add.image(x + 16, 176, "props", x % 128 === 64 ? 1 : 0).setDepth(200);
      for (let i = 0; i < 4; i++) this.add.image(20 + rnd() * (VIEW.w - 40), 230 + rnd() * 300, "props", 2).setDepth(230).setAlpha(0.85);

      this.addHeroTexture("hero", heroSheet);
      // Echo crowd in a loose ring around the boss — other real players' heroes (cosmetic).
      echoSheets.forEach((c, i) => {
        if (!c) return;
        this.addHeroTexture(`echo-${i}`, c);
        const ang = Math.PI * 0.95 + (i / Math.max(1, echoSheets.length - 1)) * Math.PI * 1.1;
        const ring = 120 + (i % 3) * 26;
        const x = Math.min(VIEW.w - 20, Math.max(20, BOSS_POS.x + Math.cos(ang) * ring * 0.95));
        const y = Math.min(VIEW.h - 120, Math.max(220, BOSS_POS.y + 30 + Math.sin(ang) * ring * 0.55));
        const spr = this.add.sprite(x, y, `echo-${i}`, 0).setOrigin(0.5, 0.95).setAlpha(0.9).setDepth(y);
        spr.setFlipX(x > BOSS_POS.x);
        this.echoes.push(spr);
      });

      if (opponentSheet) {
        // boss frames 0/1 idle, 2 attack, 3 hurt → the opponent hero's poses
        const tex = this.textures.addCanvas("boss", opponentSheet)!;
        (["idle0", "idle1", "attack1", "hurt"] as PoseName[]).forEach((p, i) => tex.add(i, 0, POSE_INDEX[p] * FRAME, 0, FRAME, FRAME));
      }
      const scale = opponentSheet ? 2 : displayScale(bossDef.sprite, opts.stage.isBoss);
      this.bossShadow = this.add.ellipse(BOSS_POS.x, BOSS_POS.y + 2, bossSize * scale * 0.7, bossSize * scale * 0.16, 0x000000, 0.38).setDepth(BOSS_POS.y - 300);
      this.boss = this.add.sprite(BOSS_POS.x, BOSS_POS.y, "boss", 0).setOrigin(0.5, 0.95).setScale(scale).setDepth(BOSS_POS.y);
      if (opponentSheet) this.boss.setFlipX(true);
      this.add.ellipse(HERO_POS.x, HERO_POS.y + 2, 46, 12, 0x000000, 0.35).setDepth(HERO_POS.y - 300);
      this.hero = this.add.sprite(HERO_POS.x, HERO_POS.y, "hero", 0).setOrigin(0.5, 0.95).setScale(2).setDepth(HERO_POS.y); // 32-px chibi hero drawn 2×
      this.pets = petSprites.map((sp, i) => {
        const spot = PET_SPOTS[i];
        const y = HERO_POS.y + spot.dy;
        this.add.ellipse(HERO_POS.x + spot.dx, y + 2, 30, 8, 0x000000, 0.3).setDepth(y - 300);
        const pet = this.add.sprite(HERO_POS.x + spot.dx, y, `pet-${i}`, 0).setOrigin(0.5, 0.95).setScale(40 / MONSTER_SIZE(sp)).setFlipX(true).setDepth(y);
        // rarity aura (WebGL only; canvas renderers just skip it)
        const color = PET_AURA[petGrades[i] ?? ""];
        if (color !== undefined && pet.preFX) {
          const glow = pet.preFX.addGlow(color, 3, 0, false, 0.1, 12);
          if (petGrades[i] === "mythic") this.petGlows.push(glow);
        }
        return pet;
      });
      this.cameras.main.flash(300, 255, 255, 255);
      ready(this);
    }

    update() {
      const idle = (["idle0", "idle1", "idle2", "idle3"] as PoseName[])[Math.floor(this.time.now / 250) % 4];
      this.hero.setFrame(POSE_INDEX[this.time.now < this.heroPoseUntil ? this.heroPose : idle]);
      const bf = this.boss.frame.name;
      if (bf === "0" || bf === "1") this.boss.setFrame(Math.floor(this.time.now / 420) % 2);
      this.pets.forEach((p, i) => p.setFrame(Math.floor((this.time.now + i * 140) / 320) % 2));
      if (this.petGlows.length) {
        const c = hueColor((this.time.now / 2400) % 1);
        for (const g of this.petGlows) g.color = c;
      }
    }

    // ───────── effects ─────────
    floatText(x: number, y: number, text: string, color: string, size = 16, rise = 38) {
      const t = this.add.text(x + (Math.random() - 0.5) * 18, y, text, { fontFamily: "Pixelify Sans, monospace", fontSize: `${size}px`, color, stroke: "#140d08", strokeThickness: 4 }).setOrigin(0.5).setDepth(5000);
      this.tweens.add({ targets: t, y: y - rise, alpha: 0, duration: 1000, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
    }
    burst(x: number, y: number, tint: number, n = 12, spread = 34) {
      for (let i = 0; i < (R ? Math.ceil(n / 3) : n); i++) {
        const p = this.add.image(x, y, "spark").setBlendMode(PhaserLib.BlendModes.ADD).setTint(tint).setDepth(4000).setScale(0.6 + Math.random());
        const a = Math.random() * Math.PI * 2;
        this.tweens.add({ targets: p, x: x + Math.cos(a) * spread, y: y + Math.sin(a) * spread * 0.6, alpha: 0, duration: 450 + Math.random() * 300, onComplete: () => p.destroy() });
      }
    }
    magicCircle(x: number, y: number, tint: number, r = 30) {
      const g = this.add.graphics({ x, y }).setBlendMode(PhaserLib.BlendModes.ADD).setDepth(y - 1);
      g.lineStyle(2, tint, 0.95).strokeEllipse(0, 0, r * 2, r * 0.9);
      g.lineStyle(1, tint, 0.6).strokeEllipse(0, 0, r * 1.5, r * 0.65);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.fillStyle(tint, 0.95).fillRect(Math.cos(a) * r - 1, Math.sin(a) * r * 0.45 - 1, 3, 3);
      }
      this.tweens.add({ targets: g, alpha: 0, scaleX: 1.3, scaleY: 1.3, duration: 750, onComplete: () => g.destroy() });
    }
    lightning(x1: number, y1: number, x2: number, y2: number, tint = 0x9fffe0) {
      const g = this.add.graphics().setBlendMode(PhaserLib.BlendModes.ADD).setDepth(4500);
      g.lineStyle(3, tint, 1).beginPath().moveTo(x1, y1);
      for (let i = 1; i <= 6; i++) g.lineTo(x1 + ((x2 - x1) * i) / 6 + (i < 6 ? (Math.random() - 0.5) * 18 : 0), y1 + ((y2 - y1) * i) / 6 + (i < 6 ? (Math.random() - 0.5) * 18 : 0));
      g.strokePath();
      this.tweens.add({ targets: g, alpha: 0, duration: 280, onComplete: () => g.destroy() });
    }
    projectile(x1: number, y1: number, x2: number, y2: number, tint: number, size = 1) {
      return new Promise<void>((done) => {
        const p = this.add.image(x1, y1, "glow").setBlendMode(PhaserLib.BlendModes.ADD).setTint(tint).setScale(0.55 * size).setDepth(4500);
        this.tweens.add({ targets: p, x: x2, y: y2, duration: 260, onComplete: () => { this.burst(x2, y2, tint, 10, 26); p.destroy(); done(); } });
      });
    }
    shake(i = 0.007) {
      if (!R) this.cameras.main.shake(160, i);
    }
    pose(p: PoseName, ms = 420) {
      this.heroPose = p;
      this.heroPoseUntil = this.time.now + ms;
    }
    lunge(target: Phaser.GameObjects.Sprite, dx: number) {
      return new Promise<void>((done) => this.tweens.add({ targets: target, x: target.x + dx, duration: 140, yoyo: true, onComplete: () => done() }));
    }
    bossTop() {
      return { x: this.boss.x, y: this.boss.y - this.boss.displayHeight * 0.55 };
    }
    heroTop() {
      return { x: this.hero.x, y: this.hero.y - 52 };
    }
    cheer() {
      // the crowd reacts: a few echoes cast/attack with VFX
      for (const e of this.echoes) {
        if (Math.random() > 0.35) continue;
        e.setFrame(POSE_INDEX[Math.random() < 0.5 ? "attack1" : "cast1"]);
        this.time.delayedCall(260, () => e.setFrame(POSE_INDEX.idle0));
        if (R) continue;
        const r = Math.random();
        if (r < 0.3) this.magicCircle(e.x, e.y, 0x3f9bff, 18);
        else if (r < 0.55) this.lightning(e.x, e.y - 30, this.bossTop().x, this.bossTop().y, 0x7bff9e);
        else if (r < 0.75) this.floatText(e.x, e.y - 56, "Bless", "#ffe066", 11, 24);
        else this.floatText(e.x, e.y - 56, "♥", "#ff6fa8", 14, 30);
      }
    }

    async handle(ev: BattleEvent) {
      const bt = this.bossTop(), ht = this.heroTop();
      const cls = opts.profile.cls;
      switch (ev.t) {
        case "action": {
          if (ev.action === "defend") {
            this.pose("hurt", 300);
            break;
          }
          if (ev.action === "potion") {
            this.pose("cast1", 400);
            this.floatText(ht.x, ht.y - 10, "Potion!", "#ff8fa0", 14);
            break;
          }
          const isSkill = ev.action.startsWith("s");
          const ab = isSkill ? ABILITIES[opts.profile.abilities[Number(ev.action[1])]] : undefined;
          if (ab) {
            const color = specOf(cls, ab.spec)?.color ?? "#ffffff";
            const tint = parseInt(color.slice(1), 16);
            const big = ab.tier === "capstone";
            const selfOnly = !ab.ops.some((o) => o.op === "hit" || o.op === "dot" || o.op === "stun" || o.op === "slow");
            this.magicCircle(this.hero.x, this.hero.y, tint, big ? 48 : 34);
            this.floatText(ht.x, ht.y - 18, `${ab.icon} ${ev.name}`, "#fff3c4", 13, 26);
            play(ab.kind === "magic" ? "spell" : "hit");
            this.pose(ab.kind === "magic" ? "cast1" : "attack1", 520);
            if (big) {
              this.shake(0.012);
              this.cameras.main.flash(220, 255, 230, 160);
              opts.onBanner(ev.name);
            }
            await wait(this, 180);
            if (ab.spec === "storm" || ab.id === "chain-lightning") this.lightning(ht.x, ht.y, bt.x, bt.y);
            else if (!selfOnly) await this.projectile(ht.x, ht.y, bt.x, bt.y, tint, big ? 2.5 : 1);
          } else {
            this.pose("attack1", 380);
            play("hit");
            await this.lunge(this.hero, 26);
          }
          break;
        }
        case "attack":
          if (ev.source === "boss") {
            this.boss.setFrame(2);
            await this.lunge(this.boss, -22);
            this.time.delayedCall(220, () => this.boss.setFrame(0));
          } else if (ev.source === "pet" && this.pets.length) {
            const p = this.pets[this.nextPet++ % this.pets.length];
            await this.lunge(p, 34);
          }
          break;
        case "dmg":
          if (ev.target === "hero") {
            this.floatText(ht.x, ht.y - 6, `-${ev.amount}`, "#ff6b6b", 17);
            this.hero.setTintFill(0xffffff);
            this.time.delayedCall(80, () => this.hero.clearTint());
            this.pose("hurt", 260);
            if (ev.source !== "boss") {
              this.shake(0.016);
              this.burst(ht.x, ht.y + 24, 0xff8a1f, 24, 54);
            }
            play("hit");
            await wait(this, 220);
          } else {
            this.floatText(bt.x, bt.y, ev.crit ? `${ev.amount}!` : `${ev.amount}`, ev.dot ? "#7be38a" : ev.crit ? "#ffe066" : "#ffffff", ev.crit ? 22 : 16, ev.crit ? 50 : 38);
            this.boss.setFrame(3);
            this.time.delayedCall(100, () => this.boss.setFrame(0));
            if (ev.crit) {
              this.shake();
              play("crit");
            }
            await wait(this, 110);
          }
          break;
        case "heal":
          this.floatText(ht.x, ht.y - 6, `+${ev.amount}`, "#7be38a", 16);
          this.burst(ht.x, ht.y + 14, 0x7be38a, 10, 22);
          play("heal");
          await wait(this, 200);
          break;
        case "shield":
          this.magicCircle(this.hero.x, this.hero.y - 24, 0x8fd3ff, 22);
          break;
        case "defend":
          this.shieldBubble?.destroy();
          this.shieldBubble = this.add.ellipse(this.hero.x, this.hero.y - 30, 70, 74).setStrokeStyle(3, 0x8fd3ff, 0.95).setFillStyle(0x3f9bff, 0.18).setBlendMode(PhaserLib.BlendModes.ADD).setDepth(HERO_POS.y + 1);
          this.floatText(ht.x, ht.y - 16, "Defend!", "#8fd3ff", 15);
          await wait(this, 250);
          break;
        case "dodge":
          this.floatText(ht.x, ht.y - 14, "Dodge!", "#8fd3ff", 16);
          this.tweens.add({ targets: this.hero, x: this.hero.x - 18, duration: 120, yoyo: true });
          await wait(this, 200);
          break;
        case "charge": {
          this.telegraph?.destroy();
          const c = this.add.container(this.hero.x, this.hero.y).setDepth(HERO_POS.y - 200);
          const ring = this.add.ellipse(0, 0, 110, 52).setStrokeStyle(3, 0xff3b2e, 1).setFillStyle(0xff3b2e, 0.18);
          c.add(ring);
          this.tweens.add({ targets: ring, alpha: 0.4, duration: 400, yoyo: true, repeat: -1 });
          this.telegraph = c;
          this.boss.setTint(0xff8a6a);
          this.burst(bt.x, bt.y, 0xff3b2e, 20, 60);
          play("spell");
          await wait(this, 500);
          break;
        }
        case "unleash":
          this.telegraph?.destroy();
          this.telegraph = undefined;
          this.boss.clearTint();
          this.boss.setFrame(2);
          if (ev.kind === "breath") for (let k = 0; k < 4; k++) void this.projectile(bt.x - 30, bt.y + 20, ht.x + (Math.random() - 0.5) * 30, ht.y + 20, 0xff8a1f, 1.6);
          else if (ev.kind === "slam") {
            this.shake(0.02);
            this.burst(ht.x, HERO_POS.y, 0xc9a26b, 30, 70);
          } else this.burst(ht.x, HERO_POS.y, 0x7a5a3a, 24, 40);
          await wait(this, 380);
          this.boss.setFrame(0);
          break;
        case "interrupt":
          this.telegraph?.destroy();
          this.telegraph = undefined;
          this.boss.clearTint();
          this.floatText(bt.x, bt.y - 10, "Interrupted!", "#8fd3ff", 17);
          await wait(this, 300);
          break;
        case "stunned":
          this.floatText(ev.target === "hero" ? ht.x : bt.x, (ev.target === "hero" ? ht.y : bt.y) - 16, ev.target === "hero" ? "Rooted!" : this.lastEffect ?? "Stunned!", this.lastEffect?.startsWith("❄") ? "#8fd3ff" : "#c9a26b", 15);
          if (ev.target === "boss" && this.lastEffect?.startsWith("❄")) {
            // frozen: ice-blue for a moment
            this.boss.setTint(0x9fdcff);
            this.burst(bt.x, bt.y, 0x9fdcff, 16, 40);
            this.time.delayedCall(700, () => this.boss.clearTint());
          }
          this.lastEffect = null;
          await wait(this, 300);
          break;
        case "banner":
          if (/^(❄|🔥|💀|☀|⚡|✨)/.test(ev.text)) {
            this.lastEffect = ev.text.replace(/!$/, "!");
            if (ev.text.startsWith("🔥")) this.burst(bt.x, bt.y, 0xff7a1f, 14, 36);
            if (ev.text.startsWith("💀")) this.burst(bt.x, bt.y, 0x8e5bb5, 14, 36);
          }
          opts.onBanner(ev.text);
          break;
        case "weakness":
          opts.onBanner(`Patch notes: weak to ${ev.kind.toUpperCase()}!`);
          break;
        case "death":
          if (ev.target === "boss") {
            this.burst(bt.x, bt.y, 0xffffff, 36, 80);
            this.cameras.main.flash(260, 255, 255, 255);
            if (!R) await wait(this, 500);
          } else this.hero.setAlpha(0.45);
          break;
        case "revive":
          this.burst(bt.x, bt.y, 0xff4d5e, 34, 80);
          this.shake(0.014);
          opts.onBanner("REVIVED!", true);
          await wait(this, 600);
          break;
        case "end":
          if (ev.result === "win") {
            play("victory");
            this.pose("cast1", 3000);
            this.tweens.add({ targets: [this.boss, this.bossShadow], alpha: 0, duration: 700 });
            this.cheer();
          } else play("defeat");
          break;
        case "turn":
          if (ev.who === "boss") {
            const bubble = this.shieldBubble;
            if (bubble) this.time.delayedCall(700, () => { bubble.destroy(); if (this.shieldBubble === bubble) this.shieldBubble = undefined; });
            await wait(this, 260);
          }
          break;
      }
    }
  }

  const game = new PhaserLib.Game({
    type: PhaserLib.AUTO,
    parent,
    width: VIEW.w,
    height: VIEW.h,
    pixelArt: true,
    backgroundColor: "#1a1626",
    scale: { mode: PhaserLib.Scale.FIT, autoCenter: PhaserLib.Scale.CENTER_BOTH },
    scene: ArenaScene,
    audio: { noAudio: true },
    banner: false,
  });
  const scene = await sceneReady;
  opts.onBanner(`${opts.stage.isBoss ? "WORLD BOSS" : "ELITE BOSS"} · ${bossDef.name}`, true);

  return {
    async playEvents(events: BattleEvent[]) {
      for (const ev of events) await scene.handle(ev);
      scene.cheer();
    },
    destroy() {
      game.destroy(true);
    },
  };
}
