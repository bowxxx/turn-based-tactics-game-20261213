// NINTH BELL — entry point. Wires state, rendering, input and the enemy
// AI together and runs the frame loop. Everything is static files: open
// index.html in a desktop browser and play, no network, no build step.

import { newGame, updateGame, startMission, activeUnit } from "./state.js";
import { render } from "./render.js";
import { attachInput } from "./input.js";
import { planEnemyTurn, planAutoTurn } from "./ai.js";
import { stageShot } from "./shots.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const game = newGame();

// The enemy phase is driven by the same action executors as the player.
game.onEnemyTurn = (unit) => planEnemyTurn(game, unit);

attachInput(canvas, game);

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
if (shot) stageShot(game, shot);

// QA hooks: lets an automated playtest drive full battles and read state.
window.__ninth = {
  game,
  startMission: (idx, seed) => startMission(game, idx, seed),
  autoStep: () => {
    const unit = activeUnit(game);
    if (game.mode === "battle" && unit && unit.side === "player" &&
        !game.queue.length) {
      planAutoTurn(game, unit);
      return true;
    }
    return false;
  },
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  updateGame(game, dt);
  render(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
