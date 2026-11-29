"use client";
/**
 * Phaser 3 arena renderer. The deterministic engine (src/lib/combat/engine.ts) is the source of truth;
 * this file only draws it: a top-down 3/4 orthographic tile courtyard, Y-sorted sprites (lower on screen =
 * drawn on top), additive-blend VFX, ground telegraphs, floating numbers, shake and slow-mo.
 */
import type Phaser from "phaser";
import { ARENA, Battle, type Action, type BattleEvent, type InputLog } from "@/lib/combat/engine";
import type { HeroProfile } from "@/lib/combat/engine";
import type { StageSpec } from "@/lib/combat/stages";
import { composeHero, type HeroLook } from "@/lib/client/hero-compositor";
import { play } from "@/lib/client/sfx";
import { FRAME, POSE_INDEX, type PoseName } from "@/lib/sprites/hero-manifest";
import monsterSizes from "@/lib/sprites/monster-sizes.json";


export const VIEW = { w: 360, h: 640 };
/** Engine coordinates → screen: the arena sits under the top HUD. */
const OFFSET_Y = 150;

export interface ArenaOptions {
  seed: number;
  stage: StageSpec;
  profile: HeroProfile;
  heroLook: HeroLook;
  echoes: (HeroLook & { name: string })[];
  reducedMotion: boolean;
  onTick: (battle: Battle) => void;
  onEnd: (result: "win" | "loss", inputs: InputLog) => void;
  onBanner: (text: string, big?: boolean) => void;
}

export interface ArenaController {
  queue(action: Action): void;
  destroy(): void;
}


const MONSTER_SIZE = (sprite: string) => (monsterSizes as Record<string, number>)[sprite] ?? 48;
/** On-screen height: regular monsters ~64 px, bosses ~200 px, whatever the source grid. */
const displayScale = (sprite: string, boss: boolean) => (boss ? 200 : 64) / MONSTER_SIZE(sprite);

export async function createArena(parent: HTMLElement, opts: ArenaOptions): Promise<ArenaController> {
  const PhaserLib = (await import("phaser")).default;
  const battle = new Battle(opts.seed, opts.stage, opts.profile);
  const inputs: InputLog = [];
  const pending: Action[] = [];
  let ended = false;

  // Pre-compose hero sheets (player + echoes) as canvases.
  const heroSheet = await composeHero(opts.heroLook);
  const echoSheets = await Promise.all(opts.echoes.slice(0, 20).map((e) => composeHero(e).catch(() => null)));

  class ArenaScene extends PhaserLib.Scene {
    hero!: Phaser.GameObjects.Sprite;
    heroAura?: Phaser.GameObjects.Image;
    pet?: Phaser.GameObjects.Sprite;
    enemies = new Map<string, { sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Ellipse; size: number; baseX: number; baseY: number }>();
    echoes: { sprite: Phaser.GameObjects.Sprite; next: number; key: string; x: number; y: number }[] = [];
    telegraphs = new Map<string, Phaser.GameObjects.Container>();
    acc = 0;
    timeScale = 1;
    heroPoseUntil = 0;
    heroPose: PoseName = "idle0";

    constructor() {
      super("arena");
    }

    preload() {
      const bg = opts.stage.zone.bg;
      this.load.spritesheet("floor", `/sprites/arena/floor-${bg}.png`, { frameWidth: 32, frameHeight: 32 });
      this.load.spritesheet("props", `/sprites/arena/props-${bg}.png`, { frameWidth: 32, frameHeight: 48 });
      for (const e of opts.stage.enemies) {
        const size = MONSTER_SIZE(e.def.sprite);
        this.load.spritesheet(`m-${e.def.sprite}`, `/sprites/monsters/${e.def.sprite}.png`, { frameWidth: size, frameHeight: size });
      }
      if (opts.profile.cls === "hunter") this.load.spritesheet("m-beast-wolf", "/sprites/monsters/beast-wolf.png", { frameWidth: MONSTER_SIZE("beast-wolf"), frameHeight: MONSTER_SIZE("beast-wolf") });
      this.load.image("glow", "/sprites/fx/glow.png");
      this.load.image("spark", "/sprites/fx/spark.png");
    }

    addHeroTexture(key: string, canvas: HTMLCanvasElement) {
      const tex = this.textures.addCanvas(key, canvas)!;
      for (let i = 0; i < 10; i++) tex.add(i, 0, i * FRAME, 0, FRAME, FRAME);
    }

    create() {
      this.cameras.main.setBackgroundColor("#1a1626");
      // Floor tiles (seeded so it's the same every time for a stage).
      let s = opts.stage.id * 9973;
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let y = 0; y < VIEW.h; y += 32) for (let x = 0; x < VIEW.w; x += 32) this.add.image(x + 16, y + 16, "floor", rnd() < 0.7 ? 0 : 1 + Math.floor(rnd() * 3)).setDepth(-1000);
      // Back wall with arches across the top of the courtyard, debris scattered.
      for (let x = 0; x < VIEW.w; x += 32) this.add.image(x + 16, OFFSET_Y + 24, "props", x % 128 === 64 ? 1 : 0).setDepth(OFFSET_Y + 40);
      for (let i = 0; i < 5; i++) this.add.image(20 + rnd() * 320, OFFSET_Y + 90 + rnd() * 200, "props", 2).setDepth(OFFSET_Y + 90).setAlpha(0.85);

      this.addHeroTexture("hero", heroSheet);
      echoSheets.forEach((c, i) => c && this.addHeroTexture(`echo-${i}`, c));

      // Echo crowd: real players' heroes, cosmetic only.
      echoSheets.forEach((c, i) => {
        if (!c) return;
        const ang = (i / Math.max(1, echoSheets.length)) * Math.PI * 1.6 + 0.6;
        const ring = 95 + (i % 3) * 22;
        const x = 250 + Math.cos(ang) * ring * 0.9 - 40;
        const y = OFFSET_Y + 135 + Math.sin(ang) * ring * 0.55;
        const spr = this.add.sprite(Math.min(340, Math.max(20, x)), Math.min(VIEW.h - 140, Math.max(OFFSET_Y + 70, y)), `echo-${i}`, 0).setOrigin(0.5, 0.95);
        spr.setFlipX(spr.x > 250);
        spr.setAlpha(0.92);
        this.echoes.push({ sprite: spr, next: 20 + i * 7, key: `echo-${i}`, x: spr.x, y: spr.y });
      });

      // Enemies
      for (const e of battle.enemies) {
        const size = MONSTER_SIZE(e.spec.def.sprite);
        const scale = displayScale(e.spec.def.sprite, e.spec.isBoss);
        const shadow = this.add.ellipse(e.x, OFFSET_Y + e.y + 2, size * 0.7 * scale, size * 0.18 * scale, 0x000000, 0.35);
        const sprite = this.add.sprite(e.x, OFFSET_Y + e.y, `m-${e.spec.def.sprite}`, 0).setOrigin(0.5, 0.95).setScale(scale);
        this.enemies.set(e.key, { sprite, shadow, size, baseX: e.x, baseY: OFFSET_Y + e.y });
      }

      // Hero (+ aura glow and pet)
      this.add.ellipse(0, 0, 1, 1); // keeps the display list warm
      this.hero = this.add.sprite(battle.hero.x, OFFSET_Y + battle.hero.y, "hero", 0).setOrigin(0.5, 0.95);
      if (opts.profile.cls === "hunter") this.pet = this.add.sprite(battle.hero.x - 26, OFFSET_Y + battle.hero.y + 8, "m-beast-wolf", 0).setOrigin(0.5, 0.95).setScale(40 / MONSTER_SIZE("beast-wolf")).setFlipX(true);

      this.input.keyboard?.on("keydown", (ev: KeyboardEvent) => {
        const map: Record<string, Action> = { Digit1: "s0", Digit2: "s1", Digit3: "s2", Digit4: "s3", KeyQ: "potion" };
        if (map[ev.code]) pending.push(map[ev.code]);
      });

      if (opts.stage.isBoss) {
        opts.onBanner(`WORLD BOSS · ${opts.stage.enemies[0].def.name}`, true);
        this.cameras.main.flash(300, 255, 255, 255);
      }
    }

    floatText(x: number, y: number, text: string, color: string, size = 14, rise = 34) {
      const t = this.add
        .text(x + (Math.random() - 0.5) * 16, y, text, { fontFamily: "Pixelify Sans, monospace", fontSize: `${size}px`, color, stroke: "#140d08", strokeThickness: 4 })
        .setOrigin(0.5)
        .setDepth(5000);
      this.tweens.add({ targets: t, y: y - rise, alpha: 0, duration: 900, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
    }

    burst(x: number, y: number, tint: number, n = 10, spread = 30) {
      for (let i = 0; i < (opts.reducedMotion ? Math.ceil(n / 3) : n); i++) {
        const p = this.add.image(x, y, "spark").setBlendMode(PhaserLib.BlendModes.ADD).setTint(tint).setDepth(4000).setScale(0.6 + Math.random());
        const a = Math.random() * Math.PI * 2;
        this.tweens.add({ targets: p, x: x + Math.cos(a) * spread, y: y + Math.sin(a) * spread * 0.6, alpha: 0, duration: 450 + Math.random() * 300, onComplete: () => p.destroy() });
      }
    }

    magicCircle(x: number, y: number, tint: number, r = 30) {
      const g = this.add.graphics({ x, y }).setBlendMode(PhaserLib.BlendModes.ADD).setDepth(y - 1);
      g.lineStyle(2, tint, 0.9).strokeEllipse(0, 0, r * 2, r * 0.9);
      g.lineStyle(1, tint, 0.6).strokeEllipse(0, 0, r * 1.5, r * 0.65);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.fillStyle(tint, 0.9).fillRect(Math.cos(a) * r - 1, Math.sin(a) * r * 0.45 - 1, 3, 3);
      }
      this.tweens.add({ targets: g, alpha: 0, scaleX: 1.3, scaleY: 1.3, duration: 700, onComplete: () => g.destroy() });
    }

    lightning(x1: number, y1: number, x2: number, y2: number, tint = 0x9fffe0) {
      const g = this.add.graphics().setBlendMode(PhaserLib.BlendModes.ADD).setDepth(4500);
      g.lineStyle(3, tint, 1);
      g.beginPath();
      g.moveTo(x1, y1);
      const steps = 6;
      for (let i = 1; i <= steps; i++) g.lineTo(x1 + ((x2 - x1) * i) / steps + (i < steps ? (Math.random() - 0.5) * 18 : 0), y1 + ((y2 - y1) * i) / steps + (i < steps ? (Math.random() - 0.5) * 18 : 0));
      g.strokePath();
      g.lineStyle(1, 0xffffff, 1).strokePath();
      this.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() });
    }

    projectile(x1: number, y1: number, x2: number, y2: number, tint: number, size = 1) {
      const p = this.add.image(x1, y1, "glow").setBlendMode(PhaserLib.BlendModes.ADD).setTint(tint).setScale(0.5 * size).setDepth(4500);
      this.tweens.add({ targets: p, x: x2, y: y2, duration: 220, onComplete: () => { this.burst(x2, y2, tint, 8, 22); p.destroy(); } });
    }

    shake(intensity = 0.006) {
      if (!opts.reducedMotion) this.cameras.main.shake(140, intensity);
    }

    setHeroPose(pose: PoseName, ms = 260) {
      this.heroPose = pose;
      this.heroPoseUntil = this.time.now + ms;
    }

    enemyPos(key: string) {
      const e = this.enemies.get(key);
      if (!e) return { x: 250, y: OFFSET_Y + 120 };
      return { x: e.sprite.x, y: e.sprite.y - (e.size * e.sprite.scaleY) / 2 };
    }

    handle(ev: BattleEvent) {
      const hx = this.hero.x, hy = this.hero.y - 30;
      switch (ev.t) {
        case "cast": {
          const tint = [0xff7a1f, 0x8fd3ff, 0xb45cff, 0xffe066][ev.skill];
          this.setHeroPose(ev.skill === 1 && opts.profile.cls !== "rogue" ? "cast1" : "attack1", 420);
          this.magicCircle(this.hero.x, this.hero.y, tint, 28 + ev.skill * 6);
          play(opts.profile.cls === "wizard" || opts.profile.cls === "shaman" ? "spell" : "hit");
          const tgt = battle.enemies.find((e) => e.alive && e.hp > 0);
          if (tgt) {
            const p = this.enemyPos(tgt.key);
            if (opts.profile.cls === "shaman" && ev.skill === 0) for (const e of battle.enemies.filter((x) => x.alive)) { const q = this.enemyPos(e.key); this.lightning(hx, hy, q.x, q.y); }
            else if (opts.profile.cls !== "warrior" || ev.skill !== 1) this.projectile(hx, hy, p.x, p.y, tint, ev.skill === 3 ? 2.5 : 1);
          }
          if (ev.skill === 3) { this.shake(0.012); this.cameras.main.flash(200, 255, 230, 160); opts.onBanner(ev.name); }
          break;
        }
        case "attack":
          if (ev.source === "hero") this.setHeroPose("attack1", 200);
          else {
            const e = this.enemies.get(ev.source);
            if (e) {
              e.sprite.setFrame(2);
              this.tweens.add({ targets: e.sprite, x: e.baseX - 14, duration: 90, yoyo: true });
            }
          }
          break;
        case "dmg": {
          if (ev.target === "hero") {
            this.floatText(hx, hy - 10, `-${ev.amount}`, "#ff6b6b", 15);
            this.hero.setTintFill(0xffffff);
            this.time.delayedCall(70, () => this.hero.clearTint());
            this.setHeroPose("hurt", 180);
            if (ev.source.includes(":")) { this.shake(0.014); this.burst(hx, hy + 20, 0xff8a1f, 20, 50); }
            play("hit");
          } else {
            const p = this.enemyPos(ev.target);
            const e = this.enemies.get(ev.target);
            this.floatText(p.x, p.y - 10, ev.crit ? `${ev.amount}!` : `${ev.amount}`, ev.dot ? "#7be38a" : ev.crit ? "#ffe066" : "#ffffff", ev.crit ? 20 : 14, ev.crit ? 46 : 34);
            if (e) {
              e.sprite.setFrame(3);
              this.time.delayedCall(90, () => e.sprite.setFrame(0));
            }
            if (ev.crit) { this.shake(); play("crit"); }
            if (ev.source === "pet" && this.pet) this.tweens.add({ targets: this.pet, x: this.pet.x + 18, duration: 80, yoyo: true });
          }
          break;
        }
        case "heal":
          this.floatText(hx, hy - 6, `+${ev.amount}`, "#7be38a", 15);
          this.burst(hx, hy + 10, 0x7be38a, 8, 20);
          play("heal");
          break;
        case "shield":
          this.magicCircle(this.hero.x, this.hero.y - 20, 0x8fd3ff, 22);
          break;
        case "potion":
          this.floatText(hx, hy - 20, "Potion!", "#ff8fa0", 13);
          break;
        case "dodge":
          this.floatText(hx, hy - 14, "Dodge!", "#8fd3ff", 14);
          break;
        case "death": {
          const e = this.enemies.get(ev.target);
          if (e) {
            this.burst(e.sprite.x, e.sprite.y - 20, 0xffffff, 24, 50);
            const dead = battle.enemies.find((x) => x.key === ev.target);
            if (!dead?.revived || !dead.alive) {
              this.tweens.add({ targets: [e.sprite, e.shadow], alpha: 0, duration: 500 });
            } else e.sprite.setAlpha(0.35);
          }
          // slow-mo on the killing blow
          if (battle.enemies.every((x) => !x.alive || x.hp <= 0) && !battle.enemies.some((x) => x.reviveAt)) {
            if (!opts.reducedMotion) {
              this.timeScale = 0.25;
              this.time.delayedCall(900, () => (this.timeScale = 1));
            }
            this.cameras.main.flash(250, 255, 255, 255);
          }
          break;
        }
        case "revive": {
          const e = this.enemies.get(ev.target);
          if (e) { e.sprite.setAlpha(1); this.burst(e.sprite.x, e.sprite.y - 40, 0xff4d5e, 30, 70); this.shake(0.012); }
          opts.onBanner("REVIVED!", true);
          break;
        }
        case "telegraph": {
          const c = this.add.container(ev.aoe.x, OFFSET_Y + ev.aoe.y).setDepth(OFFSET_Y + ev.aoe.y - 200);
          const ring = this.add.ellipse(0, 0, ev.aoe.r * 2, ev.aoe.r * 1.1).setStrokeStyle(2, 0xff3b2e, 1).setFillStyle(0xff3b2e, 0.12);
          const fill = this.add.ellipse(0, 0, 2, 1.1, 0xff3b2e, 0.35);
          c.add([ring, fill]);
          this.tweens.add({ targets: fill, displayWidth: ev.aoe.r * 2, displayHeight: ev.aoe.r * 1.1, duration: ev.ticks * 100 });
          this.telegraphs.set(ev.source, c);
          this.time.delayedCall(ev.ticks * 100 + 120, () => { c.destroy(); this.telegraphs.delete(ev.source); });
          if (ev.kind === "breath") opts.onBanner("LAG BREATH! Move out or defend!");
          if (ev.kind === "root") opts.onBanner("Roots! Step aside!");
          break;
        }
        case "interrupt":
          this.telegraphs.get(ev.source)?.destroy();
          this.floatText(this.enemyPos(ev.source).x, this.enemyPos(ev.source).y - 30, "Interrupted!", "#8fd3ff", 15);
          break;
        case "stunned":
          if (ev.target === "hero") this.floatText(hx, hy - 20, "Rooted!", "#c9a26b", 14);
          break;
        case "banner":
          opts.onBanner(ev.text);
          break;
        case "weakness":
          opts.onBanner(`Patch notes: weak to ${ev.kind.toUpperCase()}!`);
          break;
        case "end":
          break;
      }
    }

    update(_time: number, delta: number) {
      if (!ended) {
        this.acc += delta * this.timeScale;
        while (this.acc >= 100 && !battle.over) {
          this.acc -= 100;
          const acts = pending.splice(0);
          for (const a of acts) if (battle.canUse(a)) inputs.push([battle.tick, a]);
          const events = battle.step(acts);
          for (const ev of events) this.handle(ev);
          opts.onTick(battle);
          // cosmetic echo crowd: attack poses and VFX
          for (const e of this.echoes) {
            if (battle.tick >= e.next) {
              e.next = battle.tick + 14 + Math.floor(Math.random() * 20);
              const pose: PoseName = Math.random() < 0.5 ? "attack1" : "cast1";
              e.sprite.setFrame(POSE_INDEX[pose]);
              this.time.delayedCall(220, () => e.sprite.setFrame(POSE_INDEX.idle0));
              if (!opts.reducedMotion && Math.random() < 0.35) {
                const r = Math.random();
                if (r < 0.3) this.magicCircle(e.sprite.x, e.sprite.y, 0x3f9bff, 20);
                else if (r < 0.55) { const tgt = battle.enemies.find((x) => x.alive && x.hp > 0); if (tgt) { const p = this.enemyPos(tgt.key); this.lightning(e.sprite.x, e.sprite.y - 30, p.x, p.y, 0x7bff9e); } }
                else if (r < 0.75) this.floatText(e.sprite.x, e.sprite.y - 52, "Bless", "#ffe066", 11, 24);
                else if (r < 0.9) this.floatText(e.sprite.x, e.sprite.y - 52, "♥", "#ff6fa8", 14, 30);
                else this.burst(e.sprite.x, e.sprite.y - 30, 0xffe066, 10, 26);
              }
            }
          }
        }
        if (battle.over && !ended) {
          ended = true;
          const result = battle.result!;
          this.time.delayedCall(1000, () => opts.onEnd(result, inputs));
          if (result === "win") { play("victory"); this.setHeroPose("cast1", 2000); }
          else { play("defeat"); this.hero.setAlpha(0.5); }
        }
      }
      // smooth movement + idle animation
      const tx = battle.hero.x, ty = OFFSET_Y + battle.hero.y;
      this.hero.x += (tx - this.hero.x) * 0.35;
      this.hero.y += (ty - this.hero.y) * 0.35;
      if (battle.hero.move[0]) this.hero.setFlipX(battle.hero.move[0] < 0);
      const idle = (["idle0", "idle1", "idle2", "idle3"] as PoseName[])[Math.floor(this.time.now / 250) % 4];
      this.hero.setFrame(POSE_INDEX[this.time.now < this.heroPoseUntil ? this.heroPose : idle]);
      if (this.pet) {
        this.pet.x += (this.hero.x - 30 - this.pet.x) * 0.15;
        this.pet.y += (this.hero.y + 10 - this.pet.y) * 0.15;
        this.pet.setFrame(Math.floor(this.time.now / 300) % 2);
      }
      for (const [, e] of this.enemies) if (e.sprite.frame.name === "0" || e.sprite.frame.name === "1") e.sprite.setFrame(Math.floor(this.time.now / 400) % 2);
      // Y-sorting: lower on screen draws on top
      this.hero.setDepth(this.hero.y);
      this.pet?.setDepth(this.pet.y);
      for (const e of this.echoes) e.sprite.setDepth(e.sprite.y);
      for (const [, e] of this.enemies) { e.sprite.setDepth(e.sprite.y); e.shadow.setDepth(e.sprite.y - 400); }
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

  return {
    queue(action: Action) {
      pending.push(action);
    },
    destroy() {
      game.destroy(true);
    },
  };
}

export { ARENA };
