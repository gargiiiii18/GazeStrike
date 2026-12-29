"use client";

import * as Phaser from "phaser";
import { acquisitionRadius } from "@/lib/engine/ai";
import type { GameEngine } from "@/lib/engine/engine";
import { lockStateLabel } from "@/lib/engine/lock";
import { getSession } from "../session";
import { css, palette, type HudPalette } from "../systems/palette";
import { drawRadar } from "../systems/radar";

const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace';
const DISPLAY = '"Rajdhani", "Segoe UI", Arial, sans-serif';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

/**
 * HUD scene. Draws reticle, lock ring, target brackets, radar, bars and text
 * on Phaser's transparent canvas above the Three.js WebGL view.
 * It only reads the shared GameState.
 */
export class HudScene extends Phaser.Scene {
  private engine!: GameEngine;
  private g!: Phaser.GameObjects.Graphics;
  private pal: HudPalette = palette(false);

  private scoreText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private objectiveText!: Phaser.GameObjects.Text;
  private subText!: Phaser.GameObjects.Text;
  private stateText!: Phaser.GameObjects.Text;
  private bossText!: Phaser.GameObjects.Text;
  private allyText!: Phaser.GameObjects.Text;
  private confText!: Phaser.GameObjects.Text;
  private confReason!: Phaser.GameObjects.Text;
  private hullText!: Phaser.GameObjects.Text;
  private shieldText!: Phaser.GameObjects.Text;
  private heatText!: Phaser.GameObjects.Text;
  private weaponText!: Phaser.GameObjects.Text;
  private autoText!: Phaser.GameObjects.Text;
  private altText!: Phaser.GameObjects.Text;
  private targetLabel!: Phaser.GameObjects.Text;
  private targetSub!: Phaser.GameObjects.Text;
  private trainLabel!: Phaser.GameObjects.Text;
  private modeTag!: Phaser.GameObjects.Text;
  private popupTexts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super({ key: "Hud" });
  }

  private makeText(size: number, color: number, family: string = MONO, bold = false): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, "", {
        fontFamily: family,
        fontSize: `${size}px`,
        color: css(color),
        fontStyle: bold ? "bold" : "normal",
      })
      .setDepth(10);
  }

  create(): void {
    const session = getSession();
    if (!session) return;
    this.engine = session.engine;
    this.pal = palette(session.colorblind);
    const pal = this.pal;

    this.g = this.add.graphics().setDepth(5);

    this.scoreText = this.makeText(30, pal.white, MONO, true);
    this.comboText = this.makeText(15, pal.yellow, MONO, true);
    this.objectiveText = this.makeText(18, pal.white, DISPLAY, true).setOrigin(0.5, 0);
    this.subText = this.makeText(15, pal.yellow, MONO, true).setOrigin(0.5, 0);
    this.stateText = this.makeText(17, pal.green, DISPLAY, true).setOrigin(0.5, 0);
    this.bossText = this.makeText(14, pal.red, MONO, true).setOrigin(0.5, 0);
    this.allyText = this.makeText(12, pal.orange, MONO, true).setOrigin(0.5, 0);
    this.confText = this.makeText(12, pal.green, MONO, true);
    this.confReason = this.makeText(11, pal.yellow, MONO).setOrigin(1, 0);
    this.hullText = this.makeText(12, pal.green, MONO, true);
    this.shieldText = this.makeText(12, pal.cyan, MONO, true);
    this.heatText = this.makeText(12, pal.yellow, MONO, true);
    this.weaponText = this.makeText(18, pal.cyan, DISPLAY, true).setOrigin(0.5, 0);
    this.autoText = this.makeText(11, pal.muted, MONO).setOrigin(0.5, 0);
    this.altText = this.makeText(12, pal.muted, MONO).setOrigin(1, 0);
    this.targetLabel = this.makeText(14, pal.cyan, DISPLAY, true).setOrigin(0.5, 0);
    this.targetSub = this.makeText(11, pal.yellow, MONO).setOrigin(0.5, 0);
    this.trainLabel = this.makeText(13, pal.white, DISPLAY, true).setOrigin(0.5, 0);
    this.modeTag = this.makeText(11, pal.muted, MONO).setOrigin(1, 0);

    for (let i = 0; i < 12; i++) {
      this.popupTexts.push(this.makeText(16, pal.green, MONO, true).setOrigin(0.5, 0.5).setVisible(false));
    }
    this.targetLabel.setVisible(false);
    this.targetSub.setVisible(false);
    this.trainLabel.setVisible(false);
    this.bossText.setVisible(false);
    this.allyText.setVisible(false);
  }

  private set(t: Phaser.GameObjects.Text, value: string, color?: number): void {
    if (t.text !== value) t.setText(value);
    if (color !== undefined) {
      const c = css(color);
      if (t.style.color !== c) t.setColor(c);
    }
  }

  update(): void {
    const engine = this.engine;
    if (!engine) return;
    const s = engine.state;
    const W = this.scale.width;
    const H = this.scale.height;
    const pal = this.pal;
    const g = this.g;
    const t = s.camera.time;
    const m = 22;
    const session = getSession();

    g.clear();

    // ---------------------------------------------------------- edge warnings
    if (s.hitFlash > 0.02) {
      g.fillStyle(pal.red, s.hitFlash * 0.3);
      g.fillRect(0, 0, W, 14);
      g.fillRect(0, H - 14, W, 14);
      g.fillRect(0, 0, 14, H);
      g.fillRect(W - 14, 0, 14, H);
    }
    if (s.evadeFlash > 0.02) {
      g.fillStyle(pal.orange, s.evadeFlash * 0.26);
      g.fillRect(0, 0, W, 8);
      g.fillRect(0, H - 8, W, 8);
    }
    if (s.lowHullFlash > 0.02) {
      g.fillStyle(pal.red, s.lowHullFlash * 0.12);
      g.fillRect(0, 0, 24, H);
      g.fillRect(W - 24, 0, 24, H);
      g.fillRect(0, 0, W, 18);
      g.fillRect(0, H - 18, W, 18);
    }

    // ---------------------------------------------------------- jammer static
    if (s.jammerLevel > 0.04) {
      for (let i = 0; i < 10; i++) {
        const y = Math.random() * H;
        const leftSide = Math.random() < 0.5;
        const x = leftSide ? Math.random() * W * 0.22 : W - Math.random() * W * 0.22;
        const w = 40 + Math.random() * 180;
        g.fillStyle(pal.white, 0.04 + 0.12 * s.jammerLevel);
        g.fillRect(x, y, w, 1.5);
      }
    }

    // ---------------------------------------------------------------- training
    if (s.training) {
      const tr = s.training;
      if (tr.target) {
        const tg = tr.target;
        const col = pal.cyan;
        g.lineStyle(2, pal.yellow, 0.3);
        g.strokeCircle(tg.x, tg.y, tg.radius);
        g.lineStyle(2, col, 0.95);
        g.strokeCircle(tg.x, tg.y, tg.radius * 1.28);
        // progress arc
        g.lineStyle(4, col, 0.95);
        g.beginPath();
        g.arc(tg.x, tg.y, tg.radius * 1.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(tg.progress, 0, 1), false);
        g.strokePath();
        // inner dot + ticks
        g.fillStyle(col, 0.9);
        g.fillCircle(tg.x, tg.y, 5 + Math.sin(t * 6) * 1.2);
        g.lineStyle(2, col, 0.7);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          g.lineBetween(
            tg.x + Math.cos(a) * (tg.radius - 6),
            tg.y + Math.sin(a) * (tg.radius - 6),
            tg.x + Math.cos(a) * (tg.radius + 6),
            tg.y + Math.sin(a) * (tg.radius + 6)
          );
        }
        this.set(this.trainLabel, `TARGET ${tg.id}/${tr.total}  ${tg.label}  ${Math.round(tg.progress * 100)}%`, pal.white);
        this.trainLabel.setPosition(tg.x, tg.y + tg.radius * 1.6 + 6).setVisible(true);
      } else {
        this.trainLabel.setVisible(false);
      }
    } else {
      this.trainLabel.setVisible(false);
    }

    // ------------------------------------------------- lock ring on the target
    const lock = s.lock;
    const cand = lock.candidateId !== null ? s.enemies.find((e) => e.id === lock.candidateId && e.alive) : undefined;
    if (cand) {
      const locked = lock.state === "LOCKED";
      const holding = !locked && lock.progress >= 1;
      const col = locked ? pal.cyan : pal.yellow;
      const rr = acquisitionRadius(cand, s.aim.source === "gaze");
      const jitter = s.jammerLevel * 3;
      const cx = cand.screen.x + Math.sin(t * 37 + cand.id) * jitter;
      const cy = cand.screen.y + Math.cos(t * 31 + cand.id * 2) * jitter;
      const br = Math.max(9, rr * 0.4);

      // corner brackets
      g.lineStyle(2, col, 0.95);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          g.lineBetween(cx + sx * rr, cy + sy * rr, cx + sx * (rr - br), cy + sy * rr);
          g.lineBetween(cx + sx * rr, cy + sy * rr, cx + sx * rr, cy + sy * (rr - br));
        }
      }
      // base ring
      g.lineStyle(1.5, col, 0.25);
      g.strokeCircle(cx, cy, rr);
      // progress arc (clockwise from top)
      const prog = clamp(lock.progress, 0, 1);
      if (prog > 0.002) {
        g.lineStyle(3, col, 0.95);
        g.beginPath();
        g.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog, false);
        g.strokePath();
      }
      // quarter ticks
      g.lineStyle(1.5, col, 0.65);
      for (const k of [0.25, 0.5, 0.75]) {
        const a = -Math.PI / 2 + k * Math.PI * 2;
        g.lineBetween(cx + Math.cos(a) * (rr - 5), cy + Math.sin(a) * (rr - 5), cx + Math.cos(a) * (rr + 5), cy + Math.sin(a) * (rr + 5));
      }
      if (locked) {
        g.lineStyle(2, pal.cyan, 0.5 + 0.35 * Math.sin(t * 7));
        g.strokeCircle(cx, cy, rr + 6);
      } else if (holding) {
        g.lineStyle(2, pal.yellow, 0.9);
        g.strokeCircle(cx, cy, rr + 5);
      }

      this.set(this.targetLabel, cand.label, locked ? pal.cyan : pal.yellow);
      this.targetLabel.setPosition(cx, cy + rr + 10).setVisible(true);
      this.set(
        this.targetSub,
        locked ? "LOCKED — FIRING" : holding ? "LOCK SLIP — HOLD HEAD STEADY" : `${Math.round(prog * 100)}%`,
        locked ? pal.cyan : pal.yellow
      );
      this.targetSub.setPosition(cx, cy + rr + 28).setVisible(true);
    } else {
      this.targetLabel.setVisible(false);
      this.targetSub.setVisible(false);
    }

    // ----------------------------------------------------------------- reticle
    const ax = s.aim.x;
    const ay = s.aim.y;
    const valid = s.aim.valid;
    const stCol = lock.state === "LOCKED" ? pal.cyan : lock.state === "ACQUIRING" ? pal.yellow : lock.state === "LOST" ? pal.red : pal.white;
    const pulseR = lock.state === "LOCKED" ? Math.sin(t * 9) * 1.5 : 0;
    const r = 15 + pulseR;
    g.lineStyle(2, stCol, valid ? 0.95 : 0.5);
    g.strokeCircle(ax, ay, r);
    g.lineBetween(ax - r - 9, ay, ax - r + 2, ay);
    g.lineBetween(ax + r - 2, ay, ax + r + 9, ay);
    g.lineBetween(ax, ay - r - 9, ax, ay - r + 2);
    g.lineBetween(ax, ay + r - 2, ax, ay + r + 9);
    g.fillStyle(stCol, valid ? 1 : 0.5);
    g.fillCircle(ax, ay, 2.2);

    if (lock.pulse > 0.01) {
      g.lineStyle(2, pal.cyan, lock.pulse);
      g.strokeCircle(ax, ay, r + (1 - lock.pulse) * 36);
    }
    if (lock.justLost || (lock.state === "LOST" && s.aim.source === "gaze")) {
      g.lineStyle(2, pal.red, 0.55 + 0.4 * Math.sin(t * 18));
      g.strokeCircle(ax, ay, r + 5);
    }
    if (s.lockFlash > 0.02) {
      g.lineStyle(1.5, pal.cyan, s.lockFlash * 0.5);
      g.strokeCircle(ax, ay, 26 + (1 - s.lockFlash) * 30);
    }

    // ----------------------------------------------------------------- popups
    for (let i = 0; i < this.popupTexts.length; i++) {
      const pt = this.popupTexts[i];
      if (i < s.popups.length) {
        const p = s.popups[i];
        const k = clamp(p.age / p.life, 0, 1);
        this.set(pt, p.text, undefined);
        if (pt.style.color !== p.color) pt.setColor(p.color);
        pt.setPosition(p.x, p.y - k * 34).setAlpha(1 - k * k).setVisible(true);
      } else if (pt.visible) {
        pt.setVisible(false);
      }
    }

    // ------------------------------------------------------- top-left: score
    g.fillStyle(pal.dark, 0.42);
    g.fillRect(m - 8, 14, 236, 76);
    g.lineStyle(1, pal.cyan, 0.25);
    g.lineBetween(m - 8, 14, m + 30, 14);
    g.fillStyle(s.combo >= 2 ? pal.yellow : pal.red, 0.9);
    g.fillRect(m - 8, 14, 3, 76);

    const mult = 1 + Math.min(Math.max(s.combo - 1, 0), 10) * 0.1;
    this.set(this.scoreText, s.score.toString().padStart(6, "0"), pal.white);
    this.scoreText.setPosition(m, 30);
    this.set(this.comboText, s.combo >= 2 ? `COMBO x${mult.toFixed(1)}  (${s.combo})` : "COMBO —", s.combo >= 2 ? pal.yellow : pal.muted);
    this.comboText.setPosition(m, 66);

    // ---------------------------------------------------- top-center: mission
    const panelW = 540;
    g.fillStyle(pal.dark, 0.42);
    g.fillRect(W / 2 - panelW / 2, 12, panelW, 80);

    const objValue = s.objectiveTotal > 0 ? `${s.objective}  ${Math.min(s.objectiveKills, s.objectiveTotal)}/${s.objectiveTotal}` : s.objective;
    this.set(this.objectiveText, objValue, pal.white);
    this.objectiveText.setPosition(W / 2, 20);

    let sub = "";
    if (s.mode === "survival") sub = `WAVE ${s.wave}`;
    else if (s.mode === "boss" || (s.mode === "campaign" && s.boss)) sub = s.boss ? `LEVIATHAN  ${s.boss.hp}/${s.boss.maxHp}` : "BOSS";
    if (s.timeLimit > 0) {
      const timeStr = `T-${fmtTime(s.timeLeft)}`;
      sub = sub ? `${sub}   ${timeStr}` : timeStr;
    }
    if (s.mode === "training" && s.training) sub = `DRILL ${Math.min(s.training.index + 1, s.training.total)}/${s.training.total}`;
    if (s.intermission > 0) sub = `${sub}   NEXT WAVE ${s.intermission.toFixed(1)}s`;
    this.set(this.subText, sub, s.timeLimit > 0 && s.timeLeft <= 10 ? pal.red : pal.yellow);
    this.subText.setPosition(W / 2, 43);

    this.set(this.stateText, lockStateLabel(lock.state), stCol);
    this.stateText.setPosition(W / 2, 65);

    let bottomY = 96;
    if (s.boss) {
      const b = s.boss;
      const phaseTxt = b.phase === "shield" ? "SHIELD UP — WAIT" : b.phase === "rage" ? "RAGE — WEAK POINTS OPEN" : "WEAK POINTS EXPOSED";
      g.fillStyle(pal.dark, 0.42);
      g.fillRect(W / 2 - 240, bottomY, 480, 40);
      this.set(this.bossText, `${b.name}   ${phaseTxt}   ${Math.max(0, b.timer).toFixed(1)}s`, b.phase === "shield" ? pal.yellow : pal.red);
      this.bossText.setPosition(W / 2, bottomY + 4).setVisible(true);
      g.fillStyle(pal.white, 0.12);
      g.fillRect(W / 2 - 210, bottomY + 24, 420, 8);
      g.fillStyle(b.phase === "shield" ? pal.yellow : pal.red, 0.95);
      g.fillRect(W / 2 - 210, bottomY + 24, 420 * clamp(b.hp / b.maxHp, 0, 1), 8);
      bottomY += 46;
    } else {
      this.bossText.setVisible(false);
    }
    if (s.maxAllyHull > 0) {
      const frac = clamp(s.allyHull / s.maxAllyHull, 0, 1);
      g.fillStyle(pal.dark, 0.42);
      g.fillRect(W / 2 - 170, bottomY, 340, 32);
      this.set(this.allyText, `ALLY HULL  ${Math.ceil(s.allyHull)} / ${s.maxAllyHull}`, frac < 0.35 ? pal.red : pal.orange);
      this.allyText.setPosition(W / 2, bottomY + 3).setVisible(true);
      g.fillStyle(pal.white, 0.12);
      g.fillRect(W / 2 - 140, bottomY + 21, 280, 6);
      g.fillStyle(frac < 0.35 ? pal.red : pal.orange, 0.95);
      g.fillRect(W / 2 - 140, bottomY + 21, 280 * frac, 6);
    } else {
      this.allyText.setVisible(false);
    }

    // ------------------------------------------------ top-right: aim chip
    const chipX = W - m - 150;
    const chipY = 16;
    const chipW = 100;
    const chipH = 42;
    const chipCol = s.aim.source === "mouse" ? pal.cyan : valid && s.aim.confidence >= 0.7 ? pal.green : s.aim.confidence >= 0.4 ? pal.yellow : pal.red;
    g.fillStyle(pal.dark, 0.5);
    g.fillRect(chipX, chipY, chipW, chipH);
    g.lineStyle(1, chipCol, 0.85);
    g.strokeRect(chipX, chipY, chipW, chipH);
    g.fillStyle(chipCol, 0.95);
    g.fillCircle(chipX + 12, chipY + 13, 4);
    g.fillStyle(pal.white, 0.12);
    g.fillRect(chipX + 8, chipY + 30, chipW - 16, 4);
    g.fillStyle(chipCol, 0.95);
    g.fillRect(chipX + 8, chipY + 30, (chipW - 16) * (s.aim.source === "mouse" ? 1 : clamp(s.aim.confidence, 0, 1)), 4);
    this.set(this.confText, s.aim.source === "mouse" ? "MOUSE AIM" : `HEAD ${Math.round(s.aim.confidence * 100)}%`, chipCol);
    this.confText.setPosition(chipX + 22, chipY + 7);
    this.set(this.confReason, s.aim.source === "gaze" && !valid ? s.aim.reason : "", pal.yellow);
    this.confReason.setPosition(W - m - 46, chipY + chipH + 4);

    const tag = s.viewMode === "2d" ? "2D FALLBACK MODE" : s.aim.source === "mouse" ? "SIMULATED AIM" : "";
    this.set(this.modeTag, tag, pal.muted);
    this.modeTag.setPosition(W - m - 46, chipY + chipH + (s.aim.source === "gaze" && !valid ? 20 : 4));

    // ---------------------------------------------------- bottom-left: bars
    const bw = 250;
    const baseY = H - m;
    g.fillStyle(pal.dark, 0.45);
    g.fillRect(m - 10, baseY - 92, bw + 20, 100);

    const hullFrac = clamp(s.hull / s.maxHull, 0, 1);
    const hullCol = hullFrac > 0.5 ? pal.green : hullFrac > 0.25 ? pal.yellow : pal.red;
    const shieldFrac = s.maxShield > 0 ? clamp(s.shield / s.maxShield, 0, 1) : 0;
    const heatCol = s.overheating ? (Math.sin(t * 18) > 0 ? pal.red : pal.orange) : s.heat > 0.7 ? pal.orange : pal.yellow;

    g.fillStyle(pal.white, 0.1);
    g.fillRect(m, baseY - 54, bw, 8);
    g.fillStyle(hullCol, 0.95);
    g.fillRect(m, baseY - 54, bw * hullFrac, 8);

    g.fillStyle(pal.white, 0.1);
    g.fillRect(m, baseY - 28, bw, 6);
    g.fillStyle(pal.cyan, 0.9);
    g.fillRect(m, baseY - 28, bw * shieldFrac, 6);

    g.fillStyle(pal.white, 0.1);
    g.fillRect(m, baseY - 8, bw, 6);
    g.fillStyle(heatCol, 0.95);
    g.fillRect(m, baseY - 8, bw * clamp(s.heat, 0, 1), 6);

    this.set(this.hullText, `HULL   ${Math.ceil(s.hull)} / ${s.maxHull}`, hullCol);
    this.hullText.setPosition(m, baseY - 72);
    this.set(this.shieldText, `SHIELD ${Math.ceil(s.shield)} / ${s.maxShield}`, pal.cyan);
    this.shieldText.setPosition(m, baseY - 43);
    this.set(this.heatText, s.overheating ? "HEAT   OVERHEAT" : `HEAT   ${Math.round(s.heat * 100)}%`, heatCol);
    this.heatText.setPosition(m, baseY - 21);

    // --------------------------------------------- bottom-center: fire prompt
    let prompt = "POINT YOUR HEAD AT A TARGET";
    let promptCol = pal.muted;
    if (s.overheating) {
      prompt = "WEAPON OVERHEAT — COOLING";
      promptCol = pal.red;
    } else if (lock.state === "LOCKED") {
      prompt = s.aim.source === "mouse" ? "CLICK / SPACE — FIRE" : "LOCKED — FIRING";
      promptCol = pal.cyan;
    } else if (lock.state === "ACQUIRING") {
      prompt = lock.progress >= 1 ? "LOCK SLIP — HOLD HEAD STEADY" : "HOLD STEADY — LOCKING";
      promptCol = pal.yellow;
    } else if (lock.state === "LOST" && s.aim.source === "gaze") {
      prompt = "TRACKING LOST — FACE THE CAMERA";
      promptCol = pal.red;
    } else if (s.mode === "training") {
      prompt = "POINT AT THE RING AND HOLD";
      promptCol = pal.cyan;
    }
    const promptAlpha = lock.state === "LOCKED" ? 0.75 + 0.25 * Math.sin(t * 9) : 1;
    this.set(this.weaponText, prompt, promptCol);
    this.weaponText.setPosition(W / 2, H - m - 32).setAlpha(promptAlpha);
    this.set(
      this.autoText,
      s.aim.source === "gaze" ? "HEAD AIM AUTO-FIRE — HOLD ON TARGET" : session?.autoFire ? "AUTO-FIRE ON — LOCK STILL REQUIRED" : "MANUAL FIRE",
      pal.muted
    );
    this.autoText.setPosition(W / 2, H - m - 10);

    // ------------------------------------------ bottom-right: radar + tapes
    const R = 66;
    const cx = W - m - R - 8;
    const cy = H - m - R - 8;
    g.fillStyle(pal.dark, 0.4);
    g.fillRect(cx - R - 14, cy - R - 44, R * 2 + 28, R * 2 + 58);
    drawRadar(g, s, cx, cy, R, pal);

    const alt = Math.round(4200 + Math.sin(t * 0.21) * 180 + (s.env === "orbital" ? 12000 : 0) + (s.env === "storm" ? -1500 : 0));
    const spd = Math.round(640 + Math.sin(t * 0.6) * 36 + Math.sin(t * 0.13) * 55);
    this.set(this.altText, `ALT ${alt.toLocaleString("en-US")}   SPD ${spd}`, pal.muted);
    this.altText.setPosition(W - m - 8, cy - R - 34);
  }
}
