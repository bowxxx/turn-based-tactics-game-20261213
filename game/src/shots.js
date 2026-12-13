// Deterministic screenshot staging: ?shot=cover|volley|boss|victory puts
// the real game into rich mid-battle states — overlays, forecast, turn
// order, wounded units, log lines — exactly as a player sees them.

import { startMission, logLine, addFloater, burst } from "./state.js";
import { updateHover } from "./input.js";
import { reachableTiles } from "./pathfind.js";

function byName(game, name) {
  return game.units.find((u) => u.name === name);
}
function byCls(game, cls, nth = 0) {
  return game.units.filter((u) => u.cls === cls)[nth];
}
function place(game, unit, x, y, hp) {
  unit.x = x; unit.y = y;
  unit.px = 24 + x * 60 + 30;
  unit.py = 96 + y * 60 + 30;
  if (hp) unit.hp = hp;
}
function makeActive(game, unit) {
  const idx = game.order.indexOf(unit.id);
  if (idx >= 0) game.turnIdx = idx;
  unit.moved = false;
  unit.acted = false;
  game.phase = "select";
  game.cursor = { x: unit.x, y: unit.y };
  game.queue = [];
  game.banner = null;
}

export function stageShot(game, shot) {
  if (shot === "cover") {
    // Mission II mid-fight: Mira to move, blue reach, red targets, forecast.
    startMission(game, 1, 42);
    place(game, byName(game, "Mira"), 6, 4, 26);
    place(game, byName(game, "Tovin"), 7, 5, 21);
    place(game, byName(game, "Sella"), 4, 3, 21);
    place(game, byName(game, "Odde"), 4, 5, 17);
    place(game, byName(game, "Brand"), 3, 4, 19);
    place(game, byCls(game, "brute"), 7, 4, 31);
    place(game, byCls(game, "husk", 0), 6, 3, 13);
    const fallen = byCls(game, "husk", 1);
    place(game, fallen, 8, 6, 0);
    fallen.alive = false;
    fallen.deathT = 0.35;
    place(game, byCls(game, "cantor", 0), 9, 3, 19);
    place(game, byCls(game, "moth", 0), 7, 1, 9);
    game.round = 3;
    game.stats = { dealt: 58, taken: 27, kills: 1 };
    logLine(game, "Sella hits Ash Husk for 6. Ash Husk at 13 HP.");
    logLine(game, "Hollow Cantor misses Odde — rolled 71 vs 65% (Glasswood cover -20%).", "dim");
    logLine(game, "Tovin hits Ash Husk for 9. Ash Husk falls.");
    logLine(game, "— Round 3 —");
    makeActive(game, byName(game, "Mira"));
    game.reach = reachableTiles(game, byName(game, "Mira"));
    updateHover(game, { x: 7, y: 4 }); // forecast Mira -> brute, flanked by Tovin
    game.hover = { x: 7, y: 4 };
  } else if (shot === "volley") {
    // Sella arms Chime Volley over a clustered choir: violet range + cross.
    startMission(game, 0, 7);
    place(game, byName(game, "Sella"), 5, 4, 21);
    place(game, byName(game, "Mira"), 5, 5, 29);
    place(game, byName(game, "Tovin"), 6, 6, 24);
    place(game, byName(game, "Odde"), 4, 6, 23);
    place(game, byName(game, "Brand"), 4, 3, 15);
    place(game, byCls(game, "husk", 0), 8, 4, 16);
    place(game, byCls(game, "husk", 1), 8, 5, 20);
    place(game, byCls(game, "cantor"), 9, 4, 12);
    place(game, byCls(game, "moth", 0), 8, 3, 15);
    game.round = 2;
    logLine(game, "Brand's Deafening Toll: Brand hits Ash Husk for 5. STUNNED.");
    logLine(game, "Mira raises Shieldwall over 3 wardens (+3 DEF).", "good");
    logLine(game, "— Round 2 —");
    const sella = byName(game, "Sella");
    makeActive(game, sella);
    game.phase = "ability";
    game.message = "Choose the centre tile — the cross shows who is caught.";
    updateHover(game, { x: 8, y: 4 });
    game.hover = { x: 8, y: 4 };
  } else if (shot === "boss") {
    // Mission III: the Ninth Cantor, Brand about to toll, shrine held.
    startMission(game, 2, 99);
    place(game, byName(game, "Mira"), 6, 4, 24);
    place(game, byName(game, "Tovin"), 6, 6, 18);
    place(game, byName(game, "Sella"), 5, 3, 14);
    place(game, byName(game, "Odde"), 5, 5, 20);
    place(game, byName(game, "Brand"), 6, 3, 19);
    place(game, byCls(game, "ninth"), 8, 4, 41);
    place(game, byCls(game, "brute"), 8, 6, 33);
    place(game, byCls(game, "cantor", 0), 9, 2, 19);
    place(game, byCls(game, "cantor", 1), 9, 6, 11);
    place(game, byCls(game, "moth", 0), 7, 1, 15);
    byName(game, "Mira").guarded = true;
    game.round = 5;
    game.stats = { dealt: 121, taken: 64, kills: 3 };
    logLine(game, "The Ninth Cantor unleashes Final Toll!", "bad");
    logLine(game, "Final Toll: The Ninth Cantor hits Mira for 6. Mira at 24 HP.");
    logLine(game, "Odde mends Tovin for 13 HP.", "good");
    logLine(game, "— Round 5 —");
    const brand = byName(game, "Brand");
    makeActive(game, brand);
    game.reach = reachableTiles(game, brand);
    updateHover(game, { x: 8, y: 4 }); // forecast Brand -> boss
    game.hover = { x: 8, y: 4 };
    burst(game, 8, 4, "#ffd76a", 10, 60);
    addFloater(game, 6, 4, "GUARDED", "#4fd1c0");
  } else if (shot === "victory") {
    startMission(game, 1, 5);
    place(game, byName(game, "Mira"), 4, 4, 22);
    place(game, byName(game, "Tovin"), 3, 6, 16);
    place(game, byName(game, "Sella"), 2, 3, 21);
    place(game, byName(game, "Odde"), 3, 5, 19);
    place(game, byName(game, "Brand"), 2, 4, 12);
    for (const u of game.units.filter((v) => v.side === "enemy")) {
      u.alive = false; u.hp = 0; u.deathT = 0.4;
    }
    game.round = 6;
    game.stats = { dealt: 148, taken: 71, kills: 8 };
    game.mode = "victory";
    game.result = { rounds: 6, dealt: 148, taken: 71, kills: 8,
      survivors: ["Mira", "Tovin", "Sella", "Odde", "Brand"] };
    game.banner = null;
    game.queue = [];
  }
  window.__shotReady = true;
  window.__shotMode = game.mode;
}
