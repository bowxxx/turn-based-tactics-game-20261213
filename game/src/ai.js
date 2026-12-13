// Enemy AI. Each husk weighs every tile it can reach against every warden
// it could strike from there: expected damage, a kill bonus, focus on the
// wounded and the fragile, cover and high ground for itself, and a penalty
// for ending its turn inside several wardens' reach. Abilities fire when
// they would catch two or more wardens (or finish one).

import { reachableTiles, terrainAt, canHitFrom, crossTiles, unitAt, manhattan } from "./pathfind.js";
import { forecastAttack } from "./combat.js";
import { executeMove, executeAttack, executeAbility, executeWait, logLine, pushStep, endUnitTurn } from "./state.js";

function dangerAt(game, unit, x, y) {
  let danger = 0;
  for (const foe of game.units) {
    if (!foe.alive || foe.side === unit.side) continue;
    const reach = foe.move + foe.range[1];
    if (manhattan(x, y, foe.x, foe.y) <= reach) danger += foe.atk;
  }
  return danger;
}

function tileScore(game, unit, x, y) {
  const terr = terrainAt(game, x, y);
  let score = (terr.cover || 0) * 0.12 + (terr.def || 0) * 2;
  if (terr.high) score += 5;
  if (terr.shrine) score += 4;
  score -= dangerAt(game, unit, x, y) * 0.35;
  return score;
}

function bestAttackFrom(game, unit, x, y) {
  let best = null;
  for (const foe of game.units) {
    if (!foe.alive || foe.side === unit.side) continue;
    if (!canHitFrom(game, unit, x, y, foe)) continue;
    const f = forecastAttack(game, unit, foe, { fromX: x, fromY: y });
    const expected = (f.hit / 100) * f.damage;
    let score = expected * 3;
    if (f.lethal) score += 60;                    // finish them
    score += (1 - foe.hp / foe.maxHp) * 14;        // focus the wounded
    if (foe.cls === "censer" || foe.cls === "bellringer") score += 8;
    if (f.counter && !f.counter.lethal) score -= (f.counter.hit / 100) * f.counter.damage * 1.6;
    if (!best || score > best.score) best = { foe, score, forecast: f };
  }
  return best;
}

function bestAbility(game, unit, x, y) {
  const ab = unit.ability;
  if (!ab || ab.kind === "none" || unit.cd > 0) return null;
  if (ab.kind === "aoeSelf") {
    const victims = crossTiles(x, y, ab.radius || 1)
      .map((t) => unitAt(game, t.x, t.y))
      .filter((u) => u && u.side !== unit.side);
    if (victims.length >= 2) return { target: { x, y }, score: victims.length * 26 };
    return null;
  }
  if (ab.kind !== "aoe") return null;
  let best = null;
  for (let ty = 0; ty < 9; ty++) {
    for (let tx = 0; tx < 12; tx++) {
      const d = manhattan(x, y, tx, ty);
      if (d < ab.range[0] || d > ab.range[1]) continue;
      const victims = crossTiles(tx, ty, ab.radius || 1)
        .map((t) => unitAt(game, t.x, t.y))
        .filter((u) => u && u.side !== unit.side);
      if (victims.length === 0) continue;
      let score = victims.length * 24;
      if (victims.some((v) => v.hp <= 8)) score += 25;
      if (ab.stun) score += victims.length * 7;
      if (!best || score > best.score) best = { target: { x: tx, y: ty }, score };
    }
  }
  // Only spend the ability on a crowd or a kill; otherwise save it.
  return best && best.score >= 44 ? best : null;
}

export function planEnemyTurn(game, unit) {
  if (!unit.alive) { endUnitTurn(game); return; }
  const reach = reachableTiles(game, unit);
  let best = null;
  for (const k of reach.dist.keys()) {
    const [x, y] = k.split(",").map(Number);
    const atk = bestAttackFrom(game, unit, x, y);
    const abl = bestAbility(game, unit, x, y);
    let score = tileScore(game, unit, x, y);
    // Prefer not to wander without purpose: a small pull toward the fight.
    const nearest = Math.min(...game.units
      .filter((u) => u.alive && u.side !== unit.side)
      .map((u) => manhattan(x, y, u.x, u.y)));
    score -= nearest * 1.1;
    if (atk) score += atk.score;
    if (abl) score += abl.score;
    if (!best || score > best.score) best = { x, y, atk, abl, score };
  }
  const act = () => {
    if (!unit.alive || game.mode !== "battle") return;
    const abl = bestAbility(game, unit, unit.x, unit.y);
    const atk = bestAttackFrom(game, unit, unit.x, unit.y);
    if (abl && (!atk || abl.score > atk.score)) {
      logLine(game, `${unit.name} unleashes ${unit.ability.name}!`, "bad");
      executeAbility(game, unit, abl.target, () =>
        pushStep(game, 0.3, null, null, () => endUnitTurn(game)));
    } else if (atk) {
      executeAttack(game, unit, atk.foe, () =>
        pushStep(game, 0.3, null, null, () => endUnitTurn(game)));
    } else {
      executeWait(game, unit);
    }
  };
  if (best && (best.x !== unit.x || best.y !== unit.y)) {
    executeMove(game, unit, best.x, best.y, () => act());
  } else {
    act();
  }
}

// The same planner, driving wardens — used by the QA autoplay test to prove
// a full battle resolves, and available as an "auto" demo on the title.
export function planAutoTurn(game, unit) {
  if (unit.ability.kind === "heal" && unit.cd === 0) {
    const hurt = game.units
      .filter((u) => u.alive && u.side === unit.side && u.hp < u.maxHp - 6 &&
        manhattan(unit.x, unit.y, u.x, u.y) <= unit.ability.range[1])
      .sort((a, b) => a.hp - b.hp)[0];
    if (hurt) {
      executeAbility(game, unit, hurt, () =>
        pushStep(game, 0.2, null, null, () => endUnitTurn(game)));
      return;
    }
  }
  planEnemyTurn(game, unit);
}
