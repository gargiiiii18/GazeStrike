"use client";

import * as Phaser from "phaser";
import type { GameEngine } from "@/lib/engine/engine";
import type { RenderView } from "@/lib/engine/types";
import { getSession } from "../session";
import { drawFlatBackground } from "../systems/radar";
import { palette } from "../systems/palette";

/**
 * Phaser scene that owns the one and only game loop.
 * Each frame: engine.tick(dt, threeView) -> view draws the 3D world and projects targets
 * -> engine runs lock / weapons -> HudScene draws the HUD above it.
 * Nothing here imports Three.js. The view is passed through the scene session.
 */
export class PlayScene extends Phaser.Scene {
  private engine!: GameEngine;
  private view: RenderView | null = null;
  private bg!: Phaser.GameObjects.Graphics;
  private space: Phaser.Input.Keyboard.Key | null = null;
  private pKey: Phaser.Input.Keyboard.Key | null = null;
  private escKey: Phaser.Input.Keyboard.Key | null = null;

  constructor() {
    super({ key: "Play" });
  }

  create(): void {
    const session = getSession();
    if (!session) return;
    this.engine = session.engine;
    this.view = session.view;
    const pal = palette(session.colorblind);

    this.bg = this.add.graphics().setDepth(0);
    this.cameras.main.setBackgroundColor("rgba(0,0,0,0)");

    const kb = this.input.keyboard;
    if (kb) {
      this.space = kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
      this.pKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.P);
      this.escKey = kb.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    }

    // Fire on click / tap. Mouse aim is fed to the engine by the React bridge.
    this.input.on("pointerdown", () => {
      if (this.engine.state.phase === "playing") this.engine.requestFire();
    });

    this.scale.on("resize", this.onResize, this);
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.onResize, this);
    });

    // HUD runs as a scene above this one and reads the same shared state.
    this.scene.launch("Hud");

    // Make sure the flat fallback clears on first frame.
    drawFlatBackground(this.bg, this.engine.state, this.scale.width, this.scale.height, pal);
  }

  private onResize = (size: Phaser.Structs.Size): void => {
    this.engine.resize(size.width, size.height);
    this.view?.resize(size.width, size.height);
  };

  update(_time: number, delta: number): void {
    const engine = this.engine;
    if (!engine) return;
    const s = engine.state;
    const session = getSession();

    if (s.phase === "playing") {
      if (this.space?.isDown) engine.requestFire();
      if (this.input.activePointer.isDown) engine.requestFire();
      if (
        (this.pKey && Phaser.Input.Keyboard.JustDown(this.pKey)) ||
        (this.escKey && Phaser.Input.Keyboard.JustDown(this.escKey))
      ) {
        session?.onPause();
      }
    }

    // One tick: systems -> view (3D) -> lock/weapons.
    engine.tick(delta / 1000, this.view);

    if (s.viewMode === "2d") {
      const pal = palette(session?.colorblind ?? false);
      drawFlatBackground(this.bg, s, this.scale.width, this.scale.height, pal);
    } else if (this.bg.commandBuffer.length > 0) {
      this.bg.clear();
    }
  }
}
