// Combat maths and resolution. Every number the forecast panel shows comes
// from forecastAttack, and resolution uses the same numbers, so the preview
// never lies: cover, high ground and flanking are named, not hidden.

import { rollPercent } from "./random.js";
import { terrainAt, manhattan } from "./pathfind.js";

export function effectiveDef(game, unit) {
  const terr = terrainAt(game, unit.x, unit.y);
  return unit.def + (terr.def || 0) + (unit.guarded ? 3 : 0);
}

// Flanking: another living ally of the attacker stands beside the target.
export function isFlanked(game, attacker, target) {
  return game.units.some((u) =>
    u.alive && u.side === attacker.side && u.id !== attacker.id &&
    manhattan(u.x, u.y, target.x, target.y) === 1);
}

export function forecastAttack(game, attacker, target, opts = {}) {
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const scale = opts.scale ?? 1;
  const reasons = [];
  let hit = 85;
  const targetTerr = terrainAt(game, target.x, target.y);
  const fromTerr = terrainAt(game, fromX, fromY);
  if (targetTerr.cover) {
    hit -= targetTerr.cover;
    reasons.push(`${targetTerr.name} cover -${targetTerr.cover}%`);
  }
  let dmgBonus = 0;
  if (fromTerr.high) {
    hit += 15; dmgBonus += 2;
    reasons.push("High ground +15% hit, +2 dmg");
  }
  if (!opts.noFlank && isFlanked(game, attacker, target)) {
    hit += 15; dmgBonus += 2;
    reasons.push("Flanking +15% hit, +2 dmg");
  }
  if (target.guarded) reasons.push("Guarded by Shieldwall +3 DEF");
  hit = Math.max(35, Math.min(98, hit));
  const raw = Math.round((attacker.atk + dmgBonus) * scale);
  const damage = Math.max(1, raw - effectiveDef(game, target));
  const critDamage = Math.max(damage + 1, Math.floor(damage * 1.5));
  // Counterattack: only a plain attack can be answered, only if the
  // defender survives and the attacker stands inside the defender's range.
  let counter = null;
  if (!opts.noCounter) {
    const d = manhattan(target.x, target.y, fromX, fromY);
    if (d >= target.range[0] && d <= target.range[1] && damage < target.hp) {
      const back = forecastAttack(game, target, attacker, {
        fromX: target.x, fromY: target.y, scale: 0.6, noCounter: true, noFlank: true,
      });
      counter = { hit: back.hit, damage: back.damage };
    } else if (damage >= target.hp) {
      counter = { lethal: true };
    }
  }
  return { hit, damage, critDamage, critChance: 10, reasons, counter,
           lethal: damage >= target.hp };
}

// Resolve one strike. Returns an event the renderer animates and the log
// explains, including exactly why a shot missed.
export function resolveStrike(game, attacker, target, opts = {}) {
  const f = forecastAttack(game, attacker, target, opts);
  const roll = rollPercent();
  const ev = { attacker, target, forecast: f, roll, hit: roll <= f.hit,
               crit: false, damage: 0, killed: false, counter: null };
  if (ev.hit) {
    ev.crit = rollPercent() <= f.critChance;
    ev.damage = ev.crit ? f.critDamage : f.damage;
    target.hp -= ev.damage;
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      ev.killed = true;
      if (attacker.side === "player") attacker.kills++;
    }
  }
  return ev;
}

export function describeStrike(ev) {
  const a = ev.attacker.name, t = ev.target.name;
  if (!ev.hit) {
    const why = ev.forecast.reasons.length
      ? ` (${ev.forecast.reasons.join("; ")})` : "";
    return `${a} misses ${t} — rolled ${ev.roll} vs ${ev.forecast.hit}%${why}.`;
  }
  const crit = ev.crit ? " CRITICAL!" : "";
  const kill = ev.killed ? ` ${t} falls.` : ` ${t} at ${ev.target.hp} HP.`;
  return `${a} hits ${t} for ${ev.damage}.${crit}${kill}`;
}

export function healUnit(unit, amount) {
  const before = unit.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + amount);
  return unit.hp - before;
}
