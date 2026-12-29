import { ENEMIES } from "./content";
import { projectToScreen } from "./projection";
import type { GameState, RenderView } from "./types";

/**
 * 2D fallback view. Used when WebGL is missing or the context is lost.
 * It does no drawing: the Phaser scene draws the flat sky, targets and effects.
 * It only projects 3D enemy positions to screen pixels so aim and lock still work.
 */
export class FlatView implements RenderView {
  readonly mode = "2d" as const;

  render(state: GameState): void {
    const s = state;
    for (const e of s.enemies) {
      e.screen = projectToScreen(e.pos, s.aspect, s.screenW, s.screenH, ENEMIES[e.type].worldRadius);
    }
  }

  resize(): void {}

  dispose(): void {}
}
