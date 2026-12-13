// Keyboard and mouse. Clicking is contextual: a blue tile moves, a red
// enemy attacks, the ability button arms an aimed ability, and every
// hover updates the forecast panel before anything is committed.

import { COLS, ROWS, TILE, BOARD_X, BOARD_Y } from "./config.js";
import { unitAt, canHitFrom, crossTiles, lineTiles, manhattan } from "./pathfind.js";
import {
  activeUnit, executeMove, executeAttack, executeAbility, executeWait,
  undoMove, refreshReach, busy, startMission, logLine,
} from "./state.js";
import { buttons } from "./render.js";
import * as sfx from "./audio.js";

export function tileFromPixel(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function playerControl(game) {
  const unit = activeUnit(game);
  return game.mode === "battle" && unit && unit.side === "player" &&
    !busy(game) && !game.help;
}

export function updateHover(game, tile) {
  game.hover = tile;
  game.hoverUnit = tile ? unitAt(game, tile.x, tile.y) : null;
  game.forecastFor = null;
  game.previewTiles = null;
  const unit = activeUnit(game);
  if (!tile || !unit || unit.side !== "player" || game.mode !== "battle") return;
  if ((game.phase === "select" || game.phase === "attack") && !unit.acted &&
      game.hoverUnit && game.hoverUnit.side === "enemy" &&
      canHitFrom(game, unit, unit.x, unit.y, game.hoverUnit)) {
    game.forecastFor = { attacker: unit, target: game.hoverUnit };
  }
  if (game.phase === "ability") {
    const ab = unit.ability;
    if (ab.kind === "aoe") game.previewTiles = crossTiles(tile.x, tile.y, ab.radius || 1);
    else if (ab.kind === "line") {
      game.previewTiles = lineTiles(unit.x, unit.y, tile.x, tile.y, ab.range[1]);
    }
  }
}

function say(game, msg) { game.message = msg; }

export function pressButton(game, id) {
  const unit = activeUnit(game);
  if (id.startsWith("mission")) {
    const idx = Number(id.slice(7));
    if (idx < game.campaign.unlocked) {
      sfx.bell(game, 2);
      startMission(game, idx, 1 + Math.floor(Math.random() * 100000));
    }
    return;
  }
  switch (id) {
    case "help": game.help = true; sfx.select(game); return;
    case "closeHelp": game.help = false; sfx.select(game); return;
    case "title": game.mode = "title"; game.banner = null; sfx.select(game); return;
    case "next": startMission(game, game.missionIdx + 1, 1 + Math.floor(Math.random() * 100000)); return;
    case "retry": startMission(game, game.missionIdx, 1 + Math.floor(Math.random() * 100000)); return;
  }
  if (!playerControl(game) || !unit) return;
  if (id === "attack" && !unit.acted) {
    game.phase = game.phase === "attack" ? "select" : "attack";
    say(game, game.phase === "attack" ? "Choose a target in the red tiles." : "");
    sfx.select(game);
  } else if (id === "ability" && !unit.acted && unit.cd === 0) {
    armAbility(game, unit);
  } else if (id === "wait") {
    say(game, "");
    executeWait(game, unit);
  } else if (id === "undo") {
    if (undoMove(game)) say(game, "Move taken back.");
  }
}

function armAbility(game, unit) {
  const ab = unit.ability;
  if (ab.kind === "self") {
    say(game, "");
    executeAbility(game, unit, null);
    return;
  }
  if (ab.kind === "aoeSelf") {
    say(game, "");
    executeAbility(game, unit, { x: unit.x, y: unit.y });
    return;
  }
  game.phase = game.phase === "ability" ? "select" : "ability";
  say(game, game.phase === "ability"
    ? ab.kind === "heal" ? "Choose an ally to mend."
      : ab.kind === "line" ? "Aim along a straight line."
      : "Choose the centre tile — the cross shows who is caught."
    : "");
  sfx.select(game);
}

export function clickTile(game, tile) {
  if (!playerControl(game) || !tile) return;
  const unit = activeUnit(game);
  const clicked = unitAt(game, tile.x, tile.y);
  game.cursor = tile;
  say(game, "");

  if (game.phase === "ability") {
    const ab = unit.ability;
    if (ab.kind === "heal") {
      if (clicked && clicked.side === "player" &&
          manhattan(unit.x, unit.y, clicked.x, clicked.y) >= ab.range[0] &&
          manhattan(unit.x, unit.y, clicked.x, clicked.y) <= ab.range[1]) {
        game.phase = "select";
        executeAbility(game, unit, clicked);
      } else say(game, "Mend needs an ally at range 1-3.");
      return;
    }
    if (ab.kind === "line") {
      const tiles = lineTiles(unit.x, unit.y, tile.x, tile.y, ab.range[1]);
      const victims = tiles.map((t) => unitAt(game, t.x, t.y))
        .filter((u) => u && u.side === "enemy");
      if (tiles.length && victims.length) {
        game.phase = "select";
        executeAbility(game, unit, tile);
      } else say(game, "The Lunge needs an enemy in a straight line.");
      return;
    }
    if (ab.kind === "aoe") {
      const d = manhattan(unit.x, unit.y, tile.x, tile.y);
      if (d >= ab.range[0] && d <= ab.range[1]) {
        game.phase = "select";
        executeAbility(game, unit, tile);
      } else say(game, `${ab.name} reaches range ${ab.range[0]}-${ab.range[1]}.`);
      return;
    }
  }

  // Attack: click an enemy in range (from select or attack phase).
  if (!unit.acted && clicked && clicked.side === "enemy") {
    if (canHitFrom(game, unit, unit.x, unit.y, clicked)) {
      game.phase = "select";
      executeAttack(game, unit, clicked);
    } else {
      const d = manhattan(unit.x, unit.y, clicked.x, clicked.y);
      say(game, d < unit.range[0]
        ? `Too close — ${unit.name} strikes at range ${unit.range[0]}-${unit.range[1]}.`
        : `${clicked.name} is out of range (${d} tiles; reach ${unit.range[1]}). Move closer or flank.`);
      sfx.miss(game);
    }
    return;
  }

  // Move: click a reachable blue tile.
  if (!unit.moved && game.reach && game.reach.dist.has(tile.x + "," + tile.y) &&
      !(tile.x === unit.x && tile.y === unit.y)) {
    game.phase = "select";
    executeMove(game, unit, tile.x, tile.y, () => {
      refreshReach(game);
      updateHover(game, game.hover);
    });
    return;
  }

  if (clicked && clicked.side === "player" && clicked.id !== unit.id) {
    say(game, `${clicked.name} acts later in the order — ${unit.name} is up now.`);
  } else if (!unit.moved) {
    say(game, "That tile is out of reach this turn (blue tiles are in reach).");
  }
}

export function attachInput(canvas, game) {
  const toLocal = (ev) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (canvas.width / rect.width),
      y: (ev.clientY - rect.top) * (canvas.height / rect.height),
    };
  };
  canvas.addEventListener("mousemove", (ev) => {
    const p = toLocal(ev);
    updateHover(game, tileFromPixel(p.x, p.y));
  });
  canvas.addEventListener("click", (ev) => {
    const p = toLocal(ev);
    const btn = [...buttons].reverse()
      .find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
    if (btn) { pressButton(game, btn.id); return; }
    clickTile(game, tileFromPixel(p.x, p.y));
  });
  window.addEventListener("keydown", (ev) => {
    const k = ev.key.toLowerCase();
    if (k === "h") { game.help = !game.help; return; }
    if (k === "m") { game.muted = !game.muted; say(game, game.muted ? "Sound off." : "Sound on."); return; }
    if (k === "escape") {
      if (game.help) game.help = false;
      else if (game.phase !== "select") { game.phase = "select"; say(game, ""); }
      return;
    }
    if (game.mode === "title") {
      if (k === "1" || k === "2" || k === "3") pressButton(game, "mission" + (Number(k) - 1));
      return;
    }
    if (!playerControl(game)) return;
    const unit = activeUnit(game);
    const dirs = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (dirs[k]) {
      ev.preventDefault();
      game.cursor = {
        x: Math.max(0, Math.min(COLS - 1, game.cursor.x + dirs[k][0])),
        y: Math.max(0, Math.min(ROWS - 1, game.cursor.y + dirs[k][1])),
      };
      updateHover(game, game.cursor);
    } else if (k === "enter" || k === " ") {
      ev.preventDefault();
      clickTile(game, game.cursor);
      updateHover(game, game.cursor);
    } else if (k === "1") pressButton(game, "attack");
    else if (k === "2") pressButton(game, "ability");
    else if (k === "3" || k === "e") pressButton(game, "wait");
    else if (k === "u") pressButton(game, "undo");
    else if (k === "tab") {
      ev.preventDefault();
      // Cycle the cursor through enemies this warden can strike.
      const foes = game.units.filter((u) => u.alive && u.side === "enemy" &&
        canHitFrom(game, unit, unit.x, unit.y, u));
      if (foes.length) {
        const idx = foes.findIndex((u) => u.x === game.cursor.x && u.y === game.cursor.y);
        const next = foes[(idx + 1) % foes.length];
        game.cursor = { x: next.x, y: next.y };
        updateHover(game, game.cursor);
      }
    }
  });
  logLine(game, "Input ready.");
}
